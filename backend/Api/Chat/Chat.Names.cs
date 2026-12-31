using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>Der Name einer Rozmowa und ihre Karte.</summary>
public static partial class Chat
{
    /* ======================================================================
       NAMEN UND VISITENKARTEN
       ====================================================================== */

    public sealed record NameRequest(string RoleId, string NameSealed, int Epoch, string ByRoleId);

    /// <summary>
    /// WIE JEMAND IN DIESEM BEREICH HEISST — versiegelt unter dessen Schluessel.
    /// Den eigenen Namen setzt man selbst; einen fremden setzt, wer im Bereich
    /// hineinlaesst (er weiss, wen er eben aufgenommen hat).
    /// </summary>
    private static async Task NameAsync(HttpContext ctx, Db db, Guid id, NameRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var wrong = ReadName(body, out var roleId, out var byRole, out var name);
        if (wrong is not null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, wrong);
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        var mine = (await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted)).Select(r => r.Id).ToList();
        if (!mine.Contains(byRole))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, NameNotMine);
            return;
        }

        /*
         * 0095 — IM BEREICH STEHT AUCH, WER ÜBER EINE ROLLE HEREINKOMMT: eine
         * Person, die „Rada" hält, schreibt in der Rozmowa der Rada — und ihr
         * Name soll dort lesbar sein, ohne dass sie selbst ein Zertifikat trägt.
         */
        var reach = (await Workspace.ClosureAsync(connection, [roleId], ctx.RequestAborted)).Select(r => r.Id).ToList();

        var refused = await MayNameAsync(roleId, byRole, reach,
            (roles, caps) => HoldingAsync(connection, roles, id, caps, ctx.RequestAborted));
        if (refused is { } no)
        {
            await Fail(ctx, no.Status, no.Error);
            return;
        }

        /* 0170 — a name in the area of a conversation between two people is a line of text for the other one. */
        await ContactRules.GuardAsync(connection, who.Value.AccountId, id, ctx.RequestAborted);

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        /* 0170 — in a described group the person says first whether the others see their name. */
        if (await Entry.NameRefusalAsync(connection, tx, id, roleId, byRole, ctx.RequestAborted) is { } unasked)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await unasked.WriteAsync(ctx);
            return;
        }
        await WriteNameAsync(connection, tx, id, roleId, name, body.Epoch, byRole, DateTimeOffset.UtcNow, ctx.RequestAborted);
        await tx.CommitAsync(ctx.RequestAborted);

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), roleId = Ids.ToText(roleId), named = true });
    }

    internal const string NameNotMine = "W imieniu tej roli nic nie ustawisz.";

    /// <summary>Was an einem Namen selbst nicht stimmt (alles 400) — oder <c>null</c>.</summary>
    internal static string? ReadName(NameRequest body, out Guid roleId, out Guid byRole, out byte[] name)
    {
        name = [];
        byRole = Guid.Empty;
        if (!Guid.TryParse(body.RoleId, out roleId) || !Guid.TryParse(body.ByRoleId, out byRole))
            return "Nieczytelny identyfikator.";

        try { name = Base64Url.Decode(body.NameSealed ?? string.Empty); }
        catch (FormatException) { return "Nieczytelna nazwa."; }

        return name.Length is 0 or > MaxName ? "Nazwa jest pusta albo za długa." : null;
    }

    /// <summary>
    /// Darf <paramref name="byRole"/> diesen Namen setzen, und steht <paramref name="roleId"/> im Bereich?
    /// <paramref name="holding"/>: welche dieser Rollen den Bereich mit einer der Stufen tragen. <c>null</c>: ja.
    /// </summary>
    internal static async Task<(int Status, string Error)?> MayNameAsync(
        Guid roleId, Guid byRole, IReadOnlyList<Guid> reach, Func<IReadOnlyList<Guid>, string[], Task<List<Guid>>> holding)
    {
        var own = roleId == byRole && (await holding(reach, Readers)).Count > 0;
        var certifies = (await holding([byRole], ["admin", "certify"])).Contains(byRole);

        if (!own && !certifies)
            return (StatusCodes.Status403Forbidden, "Nazwę ustawia sama osoba albo ten, kto wpuszcza do grupy.");

        /* Nur fuer jemanden, der wirklich im Bereich steht — selbst oder über eine Rolle, die er hält. */
        if ((await holding(reach, [.. Readers, "certify"])).Count == 0)
            return (StatusCodes.Status404NotFound, "Tej roli nie ma w grupie.");

        return null;
    }

    internal static async Task WriteNameAsync(
        SqlConnection connection, SqlTransaction? tx, Guid areaId, Guid roleId, byte[] name, int epoch, Guid byRole,
        DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            UPDATE app.area_member_name
               SET name_sealed = @name, epoch = @epoch, set_by_role_id = @by, updated_at = @now
             WHERE area_id = @area AND role_id = @role;
            IF @@ROWCOUNT = 0
                INSERT INTO app.area_member_name (area_id, role_id, name_sealed, epoch, set_by_role_id, updated_at)
                VALUES (@area, @role, @name, @epoch, @by, @now);
            """, connection, tx);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@role", roleId);
        cmd.Parameters.AddWithValue("@name", name);
        cmd.Parameters.AddWithValue("@epoch", epoch);
        cmd.Parameters.AddWithValue("@by", byRole);
        cmd.Parameters.AddWithValue("@now", now);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>Die Namen der Mitglieder eines Bereichs, versiegelt — fuer die Seite des Bereichs.</summary>
    private static async Task AreaNamesAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        /* Die Namen liegen unter dem Schlüssel des Bereichs — wer ihn hält (auch ein Link), öffnet sie (`Caller`). */
        var caller = await Callers.OfAsync(ctx, db, connection);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!await Area.MayAsync(connection, caller, id, Capability.Read, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma.");
            return;
        }

        var names = await NamesOfAsync(connection, [id], ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), names = names.TryGetValue(id, out var n) ? n : [] });
    }

    /// <summary>
    /// Die Visitenkarte einer Rolle: Art und oeffentlicher Schluessel. Mit
    /// Anmeldung; kein Konto (0040) — das nimmt nichts entgegen.
    /// </summary>
    private static async Task CardAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        await using var cmd = new SqlCommand(
            "SELECT kind, wrap_public_key FROM app.role WHERE id = @id AND revoked_at IS NULL;", connection);
        cmd.Parameters.AddWithValue("@id", id);

        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        if (!await reader.ReadAsync(ctx.RequestAborted) || reader.GetString(0) == "account")
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Nie ma osoby ani roli o takim kodzie.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            roleId = Ids.ToText(id),
            kind = reader.GetString(0),
            wrapPublicKey = Base64Url.Encode((byte[])reader[1])
        });
    }
}
