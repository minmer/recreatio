using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-25 (0151, common goal joint 4) — MY OWN NOTES, AND FORGETTING.
///
/// <para>
/// <b>The collection <c>notes</c></b> is a library like the others (sealed entries, versions, files), with one word that says
/// nothing about what it holds. Every entry in it carries the same readable kind (<see cref="NoteRowKind"/>); the real kind lies
/// inside the envelope. The service makes one only in a personal area, only one per area, and only for an account whose keys
/// were made in the browser (<see cref="OwnKeys.HasOwnKeysAsync"/> — until People &amp; Groups package 4 it says no, so none
/// can be made yet). Only the owner's account reaches it: <see cref="LibraryAsync"/> hides it from everyone else (a link, a
/// seat, the public, a temporary page session, Cogita, a form step). It is never part of an AI access (the AI queries name
/// the four other kinds), never moved (<see cref="MayMove"/>), never published, never found by <c>/library/where</c>.
/// </para>
///
/// <para>
/// <b>Forget</b> (<c>POST /workspace/library/{id}/forget</c>, every collection): the entries go with all their versions and
/// the named files, from the disk too; the browser rewrites the import records that named them (their old versions go as
/// well) and names the trash entries that held them. What stays is a mark in <c>app.library_forgotten</c>: the id and the
/// day, no kind. The other devices drop their sealed copy at their next sync. The AI copies of that collection are emptied
/// (the browser builds them again). A sealed copy stays in the database backups until they are overwritten — the app says so.
/// </para>
/// </summary>
public static partial class Library
{
    public const string NotesKind = "notes";
    /// <summary>The one readable kind of every entry in a collection <c>notes</c>.</summary>
    public const string NoteRowKind = "note";
    /// <summary>What a forgotten entry looks like in a sync: no kind of its own.</summary>
    public const string ForgottenRowKind = "gone";
    /// <summary>At most so many entries, files and rewritten records in one „forget".</summary>
    public const int MaxForget = 200;

    /// <summary>Why a collection <c>notes</c> may not be made here — <c>null</c>: it may. Pure, checked without a database.</summary>
    public static string? NotesCreateRefusal(bool personalArea, bool owner, bool ownKeys, bool already) =>
        !personalArea ? "Notatki zakłada się tylko w Twojej prywatnej przestrzeni („Tylko ja”)."
        : !owner ? "Notatki zakłada tylko właściciel tej przestrzeni."
        : !ownKeys ? "Notatki wymagają kluczy utworzonych w przeglądarce — tego konta jeszcze to nie dotyczy."
        : already ? "Ta przestrzeń ma już swoje notatki."
        : null;

    /// <summary>Is this the account whose personal area this is? Only its own roles reach the personal role.</summary>
    internal static async Task<bool> OwnsPersonalAreaAsync(SqlConnection connection, Guid accountId, Guid areaId, CancellationToken ct)
    {
        var personal = await Area.PersonalOwnerAsync(connection, areaId, ct);
        if (personal is null) return false;
        var mine = await Workspace.RolesOfAsync(connection, accountId, ct);
        return mine.Any(r => r.Id == personal.Value);
    }

    /// <summary>The checks of a new collection <c>notes</c>; writes the refusal and returns false, or returns true.</summary>
    private static async Task<bool> NotesMayBeMadeAsync(HttpContext ctx, SqlConnection connection, Guid accountId, Guid areaId)
    {
        var personal = await Area.PersonalOwnerAsync(connection, areaId, ctx.RequestAborted) is not null;
        var owner = personal && await OwnsPersonalAreaAsync(connection, accountId, areaId, ctx.RequestAborted);
        var ownKeys = owner && await OwnKeys.HasOwnKeysAsync(connection, accountId, ctx.RequestAborted);
        var already = false;
        if (ownKeys)
        {
            await using var taken = new SqlCommand("SELECT COUNT(*) FROM app.library WHERE area_id = @area AND kind = N'notes';", connection);
            taken.Parameters.AddWithValue("@area", areaId);
            already = (int)(await taken.ExecuteScalarAsync(ctx.RequestAborted))! > 0;
        }
        var refusal = NotesCreateRefusal(personal, owner, ownKeys, already);
        if (refusal is null) return true;
        await Fail(ctx, already ? StatusCodes.Status409Conflict : StatusCodes.Status403Forbidden, refusal);
        return false;
    }

    /// <summary>Every entry of a collection <c>notes</c> carries the one neutral kind; any other word is refused.</summary>
    public static bool NoteKindFits(string libraryKind, string? entryKind) => libraryKind != NotesKind || entryKind == NoteRowKind;

    /* -- Forget ---------------------------------------------------------------------------------------------------------- */

    public sealed record ForgetRequest(List<string>? Entries, List<string>? Files, List<SaveManyEntry>? Rewrite);

    /// <summary>What a „forget" names, read and checked without a database — or why not.</summary>
    public static (List<Guid>? Entries, List<Guid>? Files, string? Error) ReadForget(ForgetRequest? body)
    {
        var entries = new List<Guid>();
        foreach (var raw in body?.Entries ?? [])
        {
            if (!Guid.TryParse(raw, out var one)) return (null, null, "Nieczytelny identyfikator wpisu.");
            if (!entries.Contains(one)) entries.Add(one);
        }
        if (entries.Count is 0 or > MaxForget) return (null, null, $"Od 1 do {MaxForget} wpisów naraz.");
        var files = new List<Guid>();
        foreach (var raw in body?.Files ?? [])
        {
            if (!Guid.TryParse(raw, out var one)) return (null, null, "Nieczytelny identyfikator pliku.");
            if (!files.Contains(one)) files.Add(one);
        }
        if (files.Count > MaxForget || (body?.Rewrite?.Count ?? 0) > MaxForget) return (null, null, $"Najwyżej {MaxForget} plików i zapisów naraz.");
        return (entries, files, null);
    }

    private static async Task ForgetAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, ForgetRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var (entries, files, error) = ReadForget(body);
        if (entries is null || files is null) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapomniano: {error}"); return; }
        var (rows, rowsError) = body.Rewrite is { Count: > 0 } ? ReadSaveMany(new SaveManyRequest(body.Rewrite)) : ([], null);
        if (rows is null) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapomniano: {rowsError}"); return; }
        if (rows.Any(r => entries.Contains(r.Id))) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nic nie zapomniano: wpis albo się zapomina, albo zapisuje na nowo."); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;
        if (rows.Any(r => r.Epoch > library.Value.CurrentEpoch)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nic nie zapomniano: nie ma takiej epoki grupy."); return; }
        var kind = await KindOfLibraryAsync(connection, id, ctx.RequestAborted) ?? "";
        if (rows.Any(r => !NoteKindFits(kind, r.Kind))) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nic nie zapomniano: w notatkach każdy wpis ma ten sam rodzaj."); return; }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);

        /* The rewritten records must stand here already, at the version the browser saw. */
        var (problems, had, _) = await LockPartAsync(connection, tx, id, rows, [], [], ctx.RequestAborted);
        if (problems.Count > 0 || rows.Any(r => !had.ContainsKey(r.Id)))
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status409Conflict, "Nic nie zapomniano: zapisy importu zmieniły się w międzyczasie — spróbuj jeszcze raz.");
            return;
        }

        var names = string.Join(", ", entries.Select((_, i) => $"@e{i}"));
        var rewritten = rows.Count == 0 ? "" : string.Join(", ", rows.Select((_, i) => $"@w{i}"));
        var fileNames = files.Count == 0 ? "" : string.Join(", ", files.Select((_, i) => $"@f{i}"));
        int gone;
        await using (var drop = new SqlCommand($"""
            DELETE FROM app.library_entry_version
             WHERE entry_id IN (SELECT id FROM app.library_entry WHERE library_id = @id AND id IN ({names}))
                {(rows.Count == 0 ? "" : $"OR entry_id IN (SELECT id FROM app.library_entry WHERE library_id = @id AND id IN ({rewritten}))")};
            DELETE FROM app.library_public_ref
             WHERE entry_id IN (SELECT id FROM app.library_entry WHERE library_id = @id AND id IN ({names}))
                OR ref_id IN (SELECT id FROM app.library_entry WHERE library_id = @id AND id IN ({names}));
            IF OBJECT_ID(N'app.library_moved', N'U') IS NOT NULL
                DELETE FROM app.library_moved WHERE from_library_id = @id AND entry_id IN ({names});
            INSERT INTO app.library_forgotten (library_id, entry_id, forgotten_on)
            SELECT @id, e.id, CAST(SYSUTCDATETIME() AS date) FROM app.library_entry e
             WHERE e.library_id = @id AND e.id IN ({names})
               AND NOT EXISTS (SELECT 1 FROM app.library_forgotten f WHERE f.library_id = @id AND f.entry_id = e.id);
            DELETE FROM app.library_entry WHERE library_id = @id AND id IN ({names});
            SELECT @@ROWCOUNT;
            """, connection, tx))
        {
            drop.Parameters.AddWithValue("@id", id);
            for (var i = 0; i < entries.Count; i++) drop.Parameters.AddWithValue($"@e{i}", entries[i]);
            for (var i = 0; i < rows.Count; i++) drop.Parameters.AddWithValue($"@w{i}", rows[i].Id);
            gone = (int)(await drop.ExecuteScalarAsync(ctx.RequestAborted))!;
        }

        /* The import records, written again without the forgotten entries — no old version stays behind. */
        var now = DateTimeOffset.UtcNow;
        foreach (var row in rows)
        {
            await using var save = new SqlCommand("""
                UPDATE app.library_entry
                   SET kind = @kind, epoch = @epoch, sealed = @sealed, version = version + 1, updated_at = @now, written_by_account_id = @account
                 WHERE id = @entry AND library_id = @id AND deleted_at IS NULL;
                """, connection, tx);
            save.Parameters.AddWithValue("@id", id);
            save.Parameters.AddWithValue("@entry", row.Id);
            save.Parameters.AddWithValue("@kind", row.Kind);
            save.Parameters.AddWithValue("@epoch", row.Epoch);
            save.Parameters.AddBlob("@sealed", row.Sealed);
            save.Parameters.AddWithValue("@now", now);
            save.Parameters.AddWithValue("@account", who.Value.AccountId);
            await save.ExecuteNonQueryAsync(ctx.RequestAborted);
            /* 0172 — an import record is written again, never a whole text: this is no way around the rule for those (Library.Rights.cs). */
            if (!FullKinds.Contains(row.Kind) || await SettleAsync(connection, tx, id, "SELECT @one", moved: true, marked: false, ctx.RequestAborted, row.Id) is not { Count: > 0 } no) continue;
            await tx.RollbackAsync(ctx.RequestAborted);
            await FailUnmarkedAsync(ctx, id, no);
            return;
        }

        var droppedFiles = new List<Guid>();
        await using (var clean = new SqlCommand($"""
            {(files.Count == 0 ? "" : $"DELETE FROM app.library_file OUTPUT deleted.id WHERE library_id = @id AND id IN ({fileNames});")}
            """, connection, tx))
        {
            clean.Parameters.AddWithValue("@id", id);
            for (var i = 0; i < files.Count; i++) clean.Parameters.AddWithValue($"@f{i}", files[i]);
            if (files.Count > 0)
            {
                await using var reader = await clean.ExecuteReaderAsync(ctx.RequestAborted);
                while (await reader.ReadAsync(ctx.RequestAborted)) droppedFiles.Add(reader.GetGuid(0));
            }
        }

        /* Copies of the same envelopes elsewhere: staged pieces of an unfinished save, and the AI copies (built again by the browser). */
        await using (var copies = new SqlCommand("""
            IF OBJECT_ID(N'app.library_save_stage', N'U') IS NOT NULL DELETE FROM app.library_save_stage WHERE library_id = @id;
            IF OBJECT_ID(N'app.ai_access_text', N'U') IS NOT NULL DELETE FROM app.ai_access_text WHERE library_id = @id;
            IF OBJECT_ID(N'app.ai_access_part', N'U') IS NOT NULL
                UPDATE app.ai_access_part SET snapshot = NULL, mark = NULL, entries = NULL, made_at = NULL WHERE library_id = @id;
            """, connection, tx))
        {
            copies.Parameters.AddWithValue("@id", id);
            await copies.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        await tx.CommitAsync(ctx.RequestAborted);

        foreach (var file in droppedFiles) DropStoredFile(config, id, file);

        await ctx.Response.WriteAsJsonAsync(new { forgotten = gone, files = droppedFiles.Count, rewritten = rows.Count });
    }

    /// <summary>A file of a library off the disk: whole, its open copy, and every piece of a pieced one.</summary>
    internal static void DropStoredFile(IConfiguration config, Guid libraryId, Guid fileId)
    {
        DropFile(config, libraryId, fileId);
        var folder = FileFolder(config, libraryId);
        if (!Directory.Exists(folder)) return;
        try
        {
            foreach (var piece in Directory.EnumerateFiles(folder, "media-" + fileId.ToString("N") + ".part-*")) File.Delete(piece);
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    /// <summary>The marks a sync passes on: every entry forgotten on the day of <paramref name="since"/> or later, as a tombstone without a kind.</summary>
    private static async Task ForgottenSinceAsync(SqlConnection connection, Guid id, DateTimeOffset since, List<object> into, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            IF OBJECT_ID(N'app.library_forgotten', N'U') IS NOT NULL
                SELECT entry_id, forgotten_on FROM app.library_forgotten
                 WHERE library_id = @id AND forgotten_on >= CAST(SWITCHOFFSET(@since, '+00:00') AS date);
            """, connection);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@since", since);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var day = new DateTimeOffset(reader.GetDateTime(1), TimeSpan.Zero);
            into.Add(new
            {
                entryId = Ids.ToText(reader.GetGuid(0)),
                kind = ForgottenRowKind,
                epoch = 1,
                @sealed = (string?)null,
                version = 0,
                createdAt = day,
                updatedAt = day,
                deletedAt = (DateTimeOffset?)day,
                publishedAt = (DateTimeOffset?)null,
                publishedAs = (string?)null
            });
        }
    }
}
