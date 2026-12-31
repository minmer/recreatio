using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0137 — DIE EINRICHTUNG EINER WSPÓLNOTA (<c>frontend/src/app/communities/</c>): je Bereich ein
/// versiegeltes Dokument, die vorigen Fassungen zum Rückgängigmachen, und das Umhängen eines
/// Bereichs unter einen anderen.
///
/// <para>
/// <b>Der Dienst liest das Dokument nie.</b> Es liegt unter dem Epochenschlüssel des Bereichs;
/// lesen darf, wer den Bereich liest — auch ein Link ohne Konto (<see cref="Callers"/>), denn wer
/// seinen persönlichen Link öffnet, soll sehen, wo er ist und in welcher Rolle. Schreiben darf,
/// wer den Bereich führt (admin).
/// </para>
///
/// <para>
/// <b>2026-12-23 — Phase 0 (PEOPLE-AND-GROUPS.md §12.2, P0.4, B8).</b> Die Wurzel einer Wspólnota wird im Browser in
/// eine neue Form gebracht (das Ganze in einem inneren Umschlag nur für die Leitenden). Die Fassung davor darf dabei
/// nicht verloren gehen: wer speichert, sagt <c>keepPrevious</c>, und die vorige Fassung geht als <b>kept</b> in den
/// Verlauf (0148) — das Kürzen auf zwanzig überspringt sie, bis der Eigentümer bestätigt. <c>keeps</c> beim Lesen sagt
/// dem Browser, ob dieser Dienst das kann; ein Dienst ohne 0148 lehnt <c>keepPrevious</c> ab, statt still zu kürzen.
/// Das Umhängen schreibt seit Phase 0 die Geschichte (<c>area_parent_ended</c> für den alten Vater,
/// <c>area.parent_since</c> für den neuen) in derselben Transaktion — damit „wer stand am Tag X dafür gerade" nach einem
/// Umzug dieselbe Antwort gibt wie vorher.
/// </para>
/// </summary>
public static partial class Area
{
    public sealed record SetupRequest(int Epoch, string? Sealed, int? Version, string? RoleId, bool? KeepPrevious = null);
    public sealed record ParentRequest(string? ParentAreaId);

    /// <summary>Was ein Speichern ergab: 200 mit der neuen Fassung, sonst der Fehler, wie die Oberfläche ihn zeigt.</summary>
    internal sealed record SetupSaved(int Status, string? Error, int Version, DateTimeOffset At, bool Kept);

    /// <summary>Was ein Umhängen ergab: 200, oder der Fehler.</summary>
    internal sealed record ParentMoved(int Status, string? Error, Guid? ParentAreaId, bool Changed);

    /// <summary>So viele vorige Fassungen bleiben je Bereich.</summary>
    private const int SetupHistoryKeep = 20;

    /// <summary>Ein Dokument ist klein (die Struktur, keine Inhalte) — 2 MB genügen für Hunderte Einheiten und Personen.</summary>
    private const int SetupMaxBytes = 2 * 1024 * 1024;

    internal static void MapSetup(WebApplication app)
    {
        app.MapGet("/workspace/area/{id:guid}/setup", SetupAsync);
        app.MapPost("/workspace/area/{id:guid}/setup", SetSetupAsync);
        app.MapGet("/workspace/area/{id:guid}/setup/history", SetupHistoryAsync);
        app.MapPost("/workspace/area/{id:guid}/parent", SetParentAsync);
    }

    internal static async Task<bool> SetupTablesAsync(SqlConnection connection, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID('app.area_setup_history') IS NULL THEN 0 ELSE 1 END;", connection);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    internal const string NoSetupTables = "Migracja 0137 (wspólnoty) nie jest jeszcze zastosowana na serwerze.";

    internal const string NoKeptColumn =
        "Migracja 0148 nie jest jeszcze zastosowana na serwerze — poprzednia wersja nie zostałaby zachowana, więc nic nie zapisano.";

    /// <summary>0148: kann der Verlauf eine Fassung als „kept" halten?</summary>
    internal static async Task<bool> SetupKeepsAsync(SqlConnection connection, SqlTransaction? tx, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('app.area_setup_history', 'kept') IS NULL THEN 0 ELSE 1 END;", connection, tx);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    /// <summary>0148: kennt <c>app.area</c> schon <c>parent_since</c>?</summary>
    private static async Task<bool> ParentSinceAsync(SqlConnection connection, SqlTransaction? tx, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('app.area', 'parent_since') IS NULL THEN 0 ELSE 1 END;", connection, tx);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    /// <summary>Das Dokument eines Bereichs — <c>null</c>, wenn es keines gibt.</summary>
    private static async Task SetupAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var caller = await Callers.OfAsync(ctx, db, connection);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (!await MayAsync(connection, caller, id, Capability.Read, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma.");
            return;
        }
        if (!await SetupTablesAsync(connection, ctx.RequestAborted))
        {
            await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), setup = (object?)null, missing = true });
            return;
        }
        /* Phase 0: ob dieser Dienst die vorige Fassung behalten kann — ohne das bleibt der Browser bei der alten Form. */
        var keeps = await SetupKeepsAsync(connection, null, ctx.RequestAborted);

        await using var cmd = new SqlCommand(
            "SELECT epoch, sealed_blob, version, updated_at FROM app.area_setup WHERE area_id = @area;", connection);
        cmd.Parameters.AddWithValue("@area", id);
        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        object? setup = null;
        if (await reader.ReadAsync(ctx.RequestAborted))
        {
            setup = new
            {
                epoch = reader.GetInt32(0),
                @sealed = Base64Url.Encode((byte[])reader[1]),
                version = reader.GetInt32(2),
                updatedAt = reader.GetFieldValue<DateTimeOffset>(3)
            };
        }
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), setup, keeps });
    }

    /// <summary>
    /// Ein neues Dokument — nur, wenn <c>version</c> die jetzige ist (sonst 409: jemand war schneller).
    /// Die vorige Fassung geht in den Verlauf; <c>sealed</c> leer löscht das Dokument.
    /// </summary>
    private static async Task SetSetupAsync(HttpContext ctx, Db db, Guid id, SetupRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (ReadSetup(body, out var blob, out var roleId) is { } wrong) { await Fail(ctx, wrong.Status, wrong.Error); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var saved = await SaveSetupAsync(connection, who.Value.AccountId, id, body.Epoch, blob, body.Version, roleId, body.KeepPrevious == true, ctx.RequestAborted);
        if (saved.Status != StatusCodes.Status200OK) { await Fail(ctx, saved.Status, saved.Error!); return; }
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), version = saved.Version, updatedAt = saved.At, kept = saved.Kept });
    }

    /// <summary>
    /// DAS SPEICHERN SELBST — ohne HTTP, damit es sich prüfen lässt (Api.Tests <c>CommunityChecks</c>).
    /// Nur wer den Bereich führt; nur auf die gelesene Fassung. <paramref name="keepPrevious"/>: die Fassung davor geht
    /// als <b>kept</b> in den Verlauf, und das Kürzen auf zwanzig lässt sie stehen (0148). Ohne 0148 wird das abgelehnt,
    /// statt die Fassung später still wegzukürzen.
    /// </summary>
    internal static async Task<SetupSaved> SaveSetupAsync(
        SqlConnection connection, Guid accountId, Guid id, int epoch, byte[] blob, int? readVersion, Guid? roleId, bool keepPrevious, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        if (!await MayAsync(connection, accountId, id, Capability.Admin, ct))
            return new(StatusCodes.Status403Forbidden, SetupNotAdmin, 0, now, false);
        if (!await SetupTablesAsync(connection, ct)) return new(StatusCodes.Status503ServiceUnavailable, NoSetupTables, 0, now, false);
        var keeps = await SetupKeepsAsync(connection, null, ct);
        if (keepPrevious && !keeps) return new(StatusCodes.Status503ServiceUnavailable, NoKeptColumn, 0, now, false);

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        int? had = null;
        await using (var read = new SqlCommand(
            "SELECT version FROM app.area_setup WITH (UPDLOCK, HOLDLOCK) WHERE area_id = @area;", connection, tx))
        {
            read.Parameters.AddWithValue("@area", id);
            if (await read.ExecuteScalarAsync(ct) is int v) had = v;
        }
        if ((readVersion ?? 0) != (had ?? 0))
        {
            await tx.RollbackAsync(ct);
            return new(StatusCodes.Status409Conflict, SetupConflict, 0, now, false);
        }

        var kept = keepPrevious && had is not null;
        if (had is not null)
        {
            /*
             * Die vorige Fassung in den Verlauf — und nur die letzten zwanzig behalten. Eine Fassung, die als „kept"
             * hineingeht (Phase 0: die alte Form vor der Umwandlung), zählt nicht mit und wird nie gekürzt; den Vermerk
             * nimmt erst ein eigener Schritt weg, wenn der Eigentümer bestätigt.
             */
            await using var keep = new SqlCommand(keeps
                ? """
                  INSERT INTO app.area_setup_history (id, area_id, epoch, sealed_blob, version, created_at, kept)
                  SELECT @hid, area_id, epoch, sealed_blob, version, @now, @kept FROM app.area_setup WHERE area_id = @area;
                  DELETE FROM app.area_setup_history
                   WHERE area_id = @area AND kept = 0 AND id NOT IN (
                       SELECT TOP (@keep) id FROM app.area_setup_history WHERE area_id = @area AND kept = 0 ORDER BY created_at DESC, version DESC);
                  """
                : """
                  INSERT INTO app.area_setup_history (id, area_id, epoch, sealed_blob, version, created_at)
                  SELECT @hid, area_id, epoch, sealed_blob, version, @now FROM app.area_setup WHERE area_id = @area;
                  DELETE FROM app.area_setup_history
                   WHERE area_id = @area AND id NOT IN (
                       SELECT TOP (@keep) id FROM app.area_setup_history WHERE area_id = @area ORDER BY created_at DESC, version DESC);
                  """, connection, tx);
            keep.Parameters.AddWithValue("@hid", Ids.NewId());
            keep.Parameters.AddWithValue("@area", id);
            keep.Parameters.AddWithValue("@now", now);
            keep.Parameters.AddWithValue("@keep", SetupHistoryKeep);
            if (keeps) keep.Parameters.AddWithValue("@kept", kept);
            await keep.ExecuteNonQueryAsync(ct);
        }

        var version = (had ?? 0) + 1;
        await WriteSetupAsync(connection, tx, id, epoch, blob, version, roleId, now, ct);
        await tx.CommitAsync(ct);
        return new(StatusCodes.Status200OK, null, blob.Length == 0 ? 0 : version, now, kept);
    }

    internal const string SetupNotAdmin = "Ustawienia wspólnoty zmienia ten, kto prowadzi tę grupę.";
    internal const string SetupConflict = "Ktoś zmienił ustawienia wspólnoty w międzyczasie — odśwież i spróbuj jeszcze raz.";

    /// <summary>Was am Dokument selbst nicht stimmt (400, zu groß 413) — oder <c>null</c>.</summary>
    internal static (int Status, string Error)? ReadSetup(SetupRequest body, out byte[] blob, out Guid? roleId)
    {
        blob = [];
        roleId = null;
        if (!string.IsNullOrEmpty(body.Sealed))
        {
            try { blob = Base64Url.Decode(body.Sealed); }
            catch (FormatException) { return (StatusCodes.Status400BadRequest, "Nieczytelny dokument."); }
            if (blob.Length > SetupMaxBytes) return (StatusCodes.Status413PayloadTooLarge, "Dokument wspólnoty jest za duży (najwyżej 2 MB).");
        }
        if (body.Epoch < 1) return (StatusCodes.Status400BadRequest, "Nieczytelna epoka.");
        if (body.RoleId is not null)
        {
            if (!Guid.TryParse(body.RoleId, out var parsed)) return (StatusCodes.Status400BadRequest, "Nieczytelna rola.");
            roleId = parsed;
        }
        return null;
    }

    /// <summary>Die neue Fassung schreiben; <paramref name="blob"/> leer löscht das Dokument.</summary>
    internal static async Task WriteSetupAsync(
        SqlConnection connection, SqlTransaction tx, Guid id, int epoch, byte[] blob, int version, Guid? roleId,
        DateTimeOffset now, CancellationToken ct)
    {
        await using var write = new SqlCommand(blob.Length == 0
            ? "DELETE FROM app.area_setup WHERE area_id = @area;"
            : """
              UPDATE app.area_setup SET epoch = @epoch, sealed_blob = @blob, version = @version, role_id = @role, updated_at = @now WHERE area_id = @area;
              IF @@ROWCOUNT = 0
                  INSERT INTO app.area_setup (area_id, epoch, sealed_blob, version, role_id, updated_at)
                  VALUES (@area, @epoch, @blob, @version, @role, @now);
              """, connection, tx);
        write.Parameters.AddWithValue("@area", id);
        write.Parameters.AddWithValue("@epoch", epoch);
        write.Parameters.AddWithValue("@blob", blob);
        write.Parameters.AddWithValue("@version", version);
        write.Parameters.AddWithValue("@role", (object?)roleId ?? DBNull.Value);
        write.Parameters.AddWithValue("@now", now);
        await write.ExecuteNonQueryAsync(ct);
    }

    /// <summary>Die vorigen Fassungen (neueste zuerst) — für den, der den Bereich führt.</summary>
    private static async Task SetupHistoryAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma.");
            return;
        }
        if (!await SetupTablesAsync(connection, ctx.RequestAborted)) { await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), history = Array.Empty<object>() }); return; }
        /* Phase 0: „kept" sagt dem Browser, welche Fassung die alte Seite ist (für den Vergleich alt ↔ neu). */
        var keeps = await SetupKeepsAsync(connection, null, ctx.RequestAborted);
        await using var cmd = new SqlCommand($"""
            SELECT id, epoch, sealed_blob, version, created_at, {(keeps ? "kept" : "CAST(0 AS bit)")} FROM app.area_setup_history
             WHERE area_id = @area ORDER BY created_at DESC, version DESC;
            """, connection);
        cmd.Parameters.AddWithValue("@area", id);
        var history = new List<object>();
        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        while (await reader.ReadAsync(ctx.RequestAborted))
        {
            history.Add(new
            {
                id = Ids.ToText(reader.GetGuid(0)), epoch = reader.GetInt32(1), @sealed = Base64Url.Encode((byte[])reader[2]),
                version = reader.GetInt32(3), at = reader.GetFieldValue<DateTimeOffset>(4), kept = reader.GetBoolean(5)
            });
        }
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), history });
    }

    /// <summary>
    /// UMHÄNGEN: ein Bereich kommt unter einen anderen (oder ganz nach aussen). Wer das tut, führt den
    /// Bereich UND den neuen Vater (wie beim Anlegen, 0035) — sonst hängte jeder seinen Bereich unter
    /// fremde Ordnung. Kein Kreis, kein privater Bereich; Rollen und Zugänge bleiben, wie sie sind.
    /// </summary>
    private static async Task SetParentAsync(HttpContext ctx, Db db, Guid id, ParentRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        Guid? parent = null;
        if (!string.IsNullOrEmpty(body.ParentAreaId))
        {
            if (!Guid.TryParse(body.ParentAreaId, out var p)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator grupy wyżej."); return; }
            parent = p;
        }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var moved = await MoveAreaAsync(connection, who.Value.AccountId, id, parent, ctx.RequestAborted);
        if (moved.Status != StatusCodes.Status200OK) { await Fail(ctx, moved.Status, moved.Error!); return; }
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), parentAreaId = parent is null ? null : Ids.ToText(parent.Value) });
    }

    /// <summary>
    /// DAS UMHÄNGEN SELBST — ohne HTTP (Api.Tests <c>CommunityChecks</c>). B8: in EINER Transaktion endet die
    /// Verbindung zum alten Vater sichtbar (<c>area_parent_ended</c>, 0129) und die zum neuen beginnt mit Datum
    /// (<c>area.parent_since</c>, 0148). Ohne Wechsel wird nichts geschrieben. Ohne 0148 fehlt nur das Datum des neuen.
    /// </summary>
    internal static async Task<ParentMoved> MoveAreaAsync(SqlConnection connection, Guid accountId, Guid id, Guid? parent, CancellationToken ct)
    {
        if (parent == id) return new(StatusCodes.Status409Conflict, "Grupa nie może leżeć w sobie samej.", null, false);
        var mine = await Workspace.RolesOfAsync(connection, accountId, ct);
        if (!await MayAsync(connection, new Caller(accountId, mine), id, Capability.Admin, ct))
            return new(StatusCodes.Status403Forbidden, "Przenosi ten, kto prowadzi tę grupę.", null, false);
        if (await PersonalOwnerAsync(connection, id, ct) is not null)
            return new(StatusCodes.Status409Conflict, PersonalStaysPersonal, null, false);
        if (await Entry.NarrowAsync(connection, id, Entry.Act.Move, ct) is { } narrow)
            return new(StatusCodes.Status409Conflict, narrow.Error, null, false);
        if (parent is { } target)
        {
            if (!await MayAsync(connection, new Caller(accountId, mine), target, Capability.Admin, ct))
                return new(StatusCodes.Status404NotFound, "Takiej grupy wyżej nie ma — przenosi ten, kto prowadzi obie.", null, false);
            if (await PersonalOwnerAsync(connection, target, ct) is not null)
                return new(StatusCodes.Status409Conflict, PersonalStaysPersonal, null, false);
        }

        var since = await ParentSinceAsync(connection, null, ct);
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);

        /* Der jetzige Vater — gesperrt, damit zwei Umzüge zugleich nicht beide „den alten" beenden. */
        Guid? old;
        await using (var read = new SqlCommand("SELECT parent_area_id FROM app.area WITH (UPDLOCK, HOLDLOCK) WHERE id = @area;", connection, tx))
        {
            read.Parameters.AddWithValue("@area", id);
            var got = await read.ExecuteScalarAsync(ct);
            if (got is null) { await tx.RollbackAsync(ct); return new(StatusCodes.Status404NotFound, "Takiej grupy nie ma.", null, false); }
            old = got is Guid g ? g : null;
        }
        if (old == parent) { await tx.CommitAsync(ct); return new(StatusCodes.Status200OK, null, parent, false); }

        if (parent is { } into)
        {
            /* Kein Kreis: der neue Vater liegt nicht in diesem Bereich. */
            await using var loop = new SqlCommand("""
                WITH up AS (
                    SELECT id, parent_area_id, 0 AS depth FROM app.area WHERE id = @target
                    UNION ALL
                    SELECT a.id, a.parent_area_id, up.depth + 1 FROM app.area a JOIN up ON a.id = up.parent_area_id WHERE up.depth < 64)
                SELECT COUNT(*) FROM up WHERE id = @area;
                """, connection, tx);
            loop.Parameters.AddWithValue("@target", into);
            loop.Parameters.AddWithValue("@area", id);
            if ((int)(await loop.ExecuteScalarAsync(ct))! > 0)
            {
                await tx.RollbackAsync(ct);
                return new(StatusCodes.Status409Conflict, "Ta grupa leży już w nowym miejscu (albo wyżej) — tak powstałoby koło.", null, false);
            }
        }

        /*
         * B8 — die Geschichte im selben Schritt wie der Umzug. Was „am Tag X" galt, liest Controllers.cs aus der Kette:
         * die Verbindung von heute (seit parent_since), und die beendeten (bis ended_at).
         */
        var now = DateTimeOffset.UtcNow;
        await using (var write = new SqlCommand($"""
            IF @old IS NOT NULL
                INSERT INTO app.area_parent_ended (area_id, parent_area_id, ended_at) VALUES (@area, @old, @now);
            UPDATE app.area SET parent_area_id = @parent{(since ? ", parent_since = @now" : "")} WHERE id = @area;
            """, connection, tx))
        {
            write.Parameters.AddWithValue("@area", id);
            write.Parameters.Add("@old", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)old ?? DBNull.Value;
            write.Parameters.Add("@parent", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)parent ?? DBNull.Value;
            write.Parameters.AddWithValue("@now", now);
            await write.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct);
        return new(StatusCodes.Status200OK, null, parent, true);
    }
}
