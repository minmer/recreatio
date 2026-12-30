using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-23 — PHASE 0, P0.3 (documentation/PEOPLE-AND-GROUPS.md §12.2): DIE SCHLÜSSEL DER MENSCHEN MIT LINK.
///
/// <para>
/// <b>Der Befund (S1).</b> Der Schlüssel eines Platzes, den eine Person aus einem Link oder die Kanzlei angelegt hat,
/// lag unter dem Epochenschlüssel des Bereichs — und den hält jeder, der den Bereich liest. Mit dem Platzschlüssel
/// öffnete jeder Leser den persönlichen Link des Menschen und konnte als er auftreten.
/// </para>
///
/// <para>
/// <b>Was sich ändert</b>, nach der Regel des Eigentümers (das Neue neben das Alte, verglichen, das Alte bleibt):
/// </para>
/// <code>
///   1. Die Liste gibt seat_key_for_area und link_sealed nur noch dem, der den Bereich führt (admin).
///   2. Die Annahme bekommt einen zweiten Umschlag für eine führende Rolle (app.intake_holder, 0148) —
///      damit alle Mitleitenden sie öffnen, nicht nur, wer sie anlegte (B5).
///        GET  /workspace/area/{id}/intake/holders          die zweiten Umschläge (wer den Bereich liest — öffnen kann nur, wer die Rolle hält)
///        POST /workspace/area/{id}/intake/holders          einen hinzufügen (admin; nur für eine Rolle, die den Bereich führt)
///   3. Ein Platz bekommt seinen Schlüssel unter der Annahme dazu — der Browser eines Leitenden füllt nach:
///        POST /workspace/seat/{id}/intake-key              nur wo noch keiner ist, nur admin
///      und vergleicht danach beide Umschläge (app.move_check, Art seat — Area.MoveCheck.cs).
///   4. Der persönliche Link: link_renewed_at beim Erneuern (vom Menschen selbst oder der Leitung);
///      wer seit 30 Tagen nicht erneuert hat, steht für die Leitung in der Liste (linkStale).
/// </code>
///
/// <para>
/// <b>Was hier NICHT geschieht:</b> seat_key_for_area wird nie geleert. Das tut, nach der Bestätigung des Eigentümers,
/// ein eigenes Skript — und nur für Plätze, deren beide Umschläge verglichen und gleich sind.
/// </para>
/// </summary>
public static partial class Seat
{
    /// <summary>Wie lange ein persönlicher Link unerneuert bleibt, bevor die Leitung ihn in der Liste sieht.</summary>
    public static readonly TimeSpan LinkRenewAfter = TimeSpan.FromDays(30);

    /// <summary>Größer ist kein Umschlag eines 32-Byte-Schlüssels mehr (RSA-4096 ergibt 512 Bytes).</summary>
    private const int MaxEnvelope = 4096;

    public sealed record IntakeHolderRequest(string? RoleId, string? PrivateKeySealed);

    public sealed record IntakeKeyRequest(string? SeatKeyForIntake);

    private static void MapKeys(WebApplication app)
    {
        app.MapGet("/workspace/area/{id:guid}/intake/holders", IntakeHoldersAsync);
        app.MapPost("/workspace/area/{id:guid}/intake/holders", AddIntakeHolderAsync);
        app.MapPost("/workspace/seat/{id:guid}/intake-key", FillIntakeKeyAsync);

        /* Der Mensch selbst, mit seinem Link: muss er ihn erneuern (Seat.Own.cs)? */
        app.MapPost("/seat/{token}/renewal", RenewalAsync);
    }

    /* -- Ohne Datenbank (geprüft in SeatKeyChecks) ------------------------------------------------------------- */

    /// <summary>
    /// Was ein Rufer von den beiden Feldern bekommt, die einen Platz öffnen: den Umschlag unter dem Bereich und den
    /// versiegelten Link — beides nur, wer den Bereich führt.
    /// </summary>
    public static (byte[]? ForArea, byte[]? Link) ForCaller(bool admin, byte[]? forArea, byte[]? link) =>
        admin ? (forArea, link) : (null, null);

    /// <summary>
    /// Steht der Link in der Liste „seit 30 Tagen nicht erneuert"? Nur ein lebender Platz, dessen Schlüssel je unter dem
    /// Bereich lag (<paramref name="exposed"/>) — einer, der nie offen lag, muss nicht neu.
    /// </summary>
    public static bool LinkStale(bool live, bool exposed, DateTimeOffset createdAt, DateTimeOffset? renewedAt, DateTimeOffset now) =>
        live && exposed && (renewedAt ?? createdAt) <= now - LinkRenewAfter;

    /// <summary>
    /// P0.3, Schritt 2 — welche Umschläge ein NEUER Platz einer Person aus einem Link bekommt (<c>/links/person</c>).
    /// Hat der Bereich eine Annahme und kam ein Umschlag unter ihr: nur dieser — der unter dem Bereich wird verworfen
    /// (ein neuer Browser schickt ihn für einen Dienst von vorher mit). Sonst der unter dem Bereich, wie bisher (ein alter
    /// Browser, oder ein Bereich ohne Annahme — dann hält <c>ck_access_office_way_in</c> über ihn). <c>null</c>: keiner taugt.
    /// </summary>
    public static (byte[]? ForArea, byte[]? ForIntake)? LinkSeatEnvelopes(byte[]? forArea, byte[]? forIntake, bool areaHasIntake) =>
        forIntake is not null && areaHasIntake ? (null, forIntake)
        : forArea is not null ? (forArea, null)
        : null;

    /// <summary>Ein Umschlag aus einer Anfrage — <c>null</c>, wenn er leer, unlesbar oder zu groß ist.</summary>
    public static byte[]? Envelope(string? text) =>
        Blob(text, out var bytes) && bytes.Length is > 0 and <= MaxEnvelope ? bytes : null;

    /// <summary>
    /// A3 (§14.3) — einen persönlichen Link neu ausstellen oder zurücknehmen darf, wer den Bereich des Platzes führt.
    /// Wer ihn nur liest oder darin schreibt, bekommt 403 mit Grund; wer ihn nicht sieht, 404 wie bisher.
    /// </summary>
    internal static async Task<bool> MayManageLinkAsync(HttpContext ctx, SqlConnection connection, Guid accountId, Guid seatId)
    {
        var area = await AreaOfAsync(connection, seatId, ctx.RequestAborted);
        if (area is null || !await Area.MayAsync(connection, accountId, area.Value, Capability.Read, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego miejsca nie ma.");
            return false;
        }
        if (!await Area.MayAsync(connection, accountId, area.Value, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, LinkNeedsAdmin);
            return false;
        }
        return true;
    }

    /// <summary>Was gesagt wird, wenn jemand ohne admin einen Link ändern will — eine Stelle.</summary>
    public const string LinkNeedsAdmin = "Link osobisty wystawia na nowo i cofa tylko ten, kto prowadzi grupę.";

    /* -- SQL-Bausteine (Alias s = app.access) --------------------------------------------------------------- */

    /// <summary>SQL: führt eine der Rollen <c>{roles}</c> den Bereich des Platzes <c>s</c> (admin)? Braucht <c>@now</c>.</summary>
    internal static string AdminOfSeat(string roles) => $"""
        EXISTS (SELECT 1 FROM app.certificate ce_adm
                 WHERE ce_adm.scope_kind = N'area' AND ce_adm.scope_id = s.area_id AND ce_adm.capability = N'admin'
                   AND ce_adm.revoked_at IS NULL AND ce_adm.expires_at > @now AND ce_adm.subject_role_id IN ({roles}))
        """;

    /// <summary>SQL: hält eine der Rollen <c>{roles}</c> einen Umschlag der Annahme des Bereichs von <c>s</c> — den ersten oder einen zweiten (0148)?</summary>
    internal static string HoldsIntakeOfSeat(string roles) => $"""
        EXISTS (SELECT 1 FROM app.intake i_own
                 WHERE i_own.area_id = s.area_id
                   AND (i_own.sealed_for_role_id IN ({roles})
                        OR EXISTS (SELECT 1 FROM app.intake_holder i_more
                                    WHERE i_more.area_id = i_own.area_id AND i_more.role_id IN ({roles}))))
        """;

    /// <summary>SQL: lag der Schlüssel des Platzes <paramref name="a"/> je unter dem Bereich — heute noch, oder verglichen und danach geleert?</summary>
    internal static string ExposedSeat(string a) => $"""
        ({a}.seat_key_for_area IS NOT NULL
         OR EXISTS (SELECT 1 FROM app.move_check mc WHERE mc.kind = N'seat' AND mc.ref_id = {a}.id))
        """;

    /* -- Die zweiten Umschläge der Annahme (B5) ---------------------------------------------------------------- */

    /// <summary>
    /// Die zweiten Umschläge der Annahme eines Bereichs — wie <c>Intake.OfficeAsync</c> den ersten: an jeden, der den
    /// Bereich liest. Öffnen kann ihn nur, wer den Schlüssel der genannten Rolle hält.
    /// </summary>
    private static async Task IntakeHoldersAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await Area.MayAsync(connection, who.Value.AccountId, id, Capability.Read, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), holders = await HoldersOfAsync(connection, id, ctx.RequestAborted) });
    }

    internal static async Task<List<object>> HoldersOfAsync(SqlConnection connection, Guid areaId, CancellationToken ct)
    {
        var holders = new List<object>();
        await using var cmd = new SqlCommand("""
            SELECT role_id, private_key_sealed, made_at, made_by_role_id FROM app.intake_holder
            WHERE area_id = @area ORDER BY made_at;
            """, connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            holders.Add(new
            {
                roleId = Ids.ToText(reader.GetGuid(0)),
                privateKeySealed = Base64Url.Encode((byte[])reader[1]),
                madeAt = reader.GetDateTimeOffset(2),
                madeByRoleId = reader.IsDBNull(3) ? null : Ids.ToText(reader.GetGuid(3))
            });
        }
        return holders;
    }

    /// <summary>
    /// EIN ZWEITER UMSCHLAG DER ANNAHME — für eine Rolle, die den Bereich führt.
    ///
    /// <para>
    /// <b>Warum.</b> Der erste Umschlag liegt unter der Rolle, die die Annahme anlegte — oft die Person der Lehrerin. Wer
    /// mit ihr leitet, öffnet ihn nicht, und sobald die Plätze unter der Annahme liegen, auch keinen Gast mehr. Der
    /// zweite liegt unter einer Rolle, die alle Leitenden halten.
    /// </para>
    ///
    /// <para>
    /// <b>Neben, nie über.</b> Der erste bleibt, wie er ist; einen vorhandenen zweiten ersetzt dieser Aufruf nicht. Der
    /// Browser versiegelt, öffnet zur Probe und hält den Vergleich fest (<c>move_check</c>, Art <c>intake</c>).
    /// </para>
    /// </summary>
    private static async Task AddIntakeHolderAsync(HttpContext ctx, Db db, Guid id, IntakeHolderRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!Guid.TryParse(body.RoleId, out var roleId))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator roli.");
            return;
        }
        var sealedKey = Envelope(body.PrivateKeySealed);
        if (sealedKey is null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny klucz.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);

        if (!await Area.MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ctx.RequestAborted))
        {
            var reads = await Area.MayAsync(connection, who.Value.AccountId, id, Capability.Read, ctx.RequestAborted);
            await Fail(ctx, reads ? StatusCodes.Status403Forbidden : StatusCodes.Status404NotFound,
                reads ? "Klucz przyjmowania udostępnia ten, kto prowadzi grupę." : "Takiej grupy nie ma.");
            return;
        }

        /* Versiegelt hat der Browser unter dem Schlüssel dieser Rolle — also hält er sie. */
        if (!mine.Any(r => r.Id == roleId))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "To nie jest Twoja rola.");
            return;
        }
        if (Workspace.IsAccount(mine, roleId))
        {
            await Fail(ctx, StatusCodes.Status409Conflict, Workspace.AccountTakesNothing);
            return;
        }

        await using (var cmd = new SqlCommand("""
            SELECT (SELECT sealed_for_role_id FROM app.intake WHERE area_id = @area),
                   (SELECT COUNT(*) FROM app.certificate
                     WHERE scope_kind = N'area' AND scope_id = @area AND subject_role_id = @role AND capability = N'admin'
                       AND revoked_at IS NULL AND expires_at > @now);
            """, connection))
        {
            cmd.Parameters.AddWithValue("@area", id);
            cmd.Parameters.AddWithValue("@role", roleId);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            await reader.ReadAsync(ctx.RequestAborted);
            if (reader.IsDBNull(0))
            {
                await Fail(ctx, StatusCodes.Status409Conflict, "Ta grupa nie ma jeszcze klucza przyjmowania.");
                return;
            }
            if (reader.GetGuid(0) == roleId)
            {
                await Fail(ctx, StatusCodes.Status409Conflict, "Ta rola ma już klucz przyjmowania.");
                return;
            }
            if (reader.GetInt32(1) == 0)
            {
                await Fail(ctx, StatusCodes.Status409Conflict, "Ta rola nie prowadzi tej grupy.");
                return;
            }
        }

        Guid? by = mine.Where(r => r.IsPersonal).Select(r => (Guid?)r.Id).FirstOrDefault();
        int made;
        try
        {
            made = await InsertIntakeHolderAsync(connection, null, id, roleId, sealedKey, by, DateTimeOffset.UtcNow, ctx.RequestAborted);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            made = 0;
        }

        if (made == 0)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Ta rola ma już klucz przyjmowania.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), roleId = Ids.ToText(roleId), made = true });
    }

    /// <summary>One more envelope of an intake, once per role — also for a group that is made in one go (Groups.cs). 0: the role had one.</summary>
    internal static async Task<int> InsertIntakeHolderAsync(
        SqlConnection connection, SqlTransaction? tx, Guid area, Guid roleId, byte[] sealedKey, Guid? by, DateTimeOffset now, CancellationToken ct)
    {
        await using var insert = new SqlCommand("""
            INSERT INTO app.intake_holder (area_id, role_id, private_key_sealed, made_at, made_by_role_id)
            SELECT @area, @role, @key, @now, @by
            WHERE NOT EXISTS (SELECT 1 FROM app.intake_holder WHERE area_id = @area AND role_id = @role);
            """, connection, tx);
        insert.Parameters.AddWithValue("@area", area);
        insert.Parameters.AddWithValue("@role", roleId);
        insert.Parameters.AddBlob("@key", sealedKey);
        insert.Parameters.AddWithValue("@now", now);
        insert.Parameters.Add("@by", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)by ?? DBNull.Value;
        return await insert.ExecuteNonQueryAsync(ct);
    }

    /* -- Der Platz unter der Annahme (P0.3, Schritt 3) ---------------------------------------------------------- */

    /// <summary>
    /// DEN SCHLÜSSEL EINES PLATZES UNTER DIE ANNAHME LEGEN — einen Platz je Anfrage, aus dem Browser eines Leitenden,
    /// der ihn mit dem Bereich geöffnet und unter der öffentlichen Hälfte der Annahme neu verpackt hat.
    ///
    /// <para>
    /// <b>Nur wo noch keiner ist</b>, und nur neben einem Umschlag unter dem Bereich: ein zweiter Lauf ändert nichts,
    /// und der alte Umschlag bleibt Byte für Byte, wie er war. Ob der neue dasselbe öffnet, stellt der Vergleich fest.
    /// </para>
    /// </summary>
    private static async Task FillIntakeKeyAsync(HttpContext ctx, Db db, Guid id, IntakeKeyRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var envelope = Envelope(body.SeatKeyForIntake);
        if (envelope is null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny zapieczętowany klucz miejsca.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        var area = await AreaOfAsync(connection, id, ctx.RequestAborted);
        if (area is null || !await Area.MayAsync(connection, who.Value.AccountId, area.Value, Capability.Read, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego miejsca nie ma.");
            return;
        }
        if (!await Area.MayAsync(connection, who.Value.AccountId, area.Value, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Klucze miejsc zabezpiecza ten, kto prowadzi grupę.");
            return;
        }
        if (await Intake.PublicKeyAsync(connection, area.Value, ctx.RequestAborted) is null)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Ta grupa nie ma jeszcze klucza przyjmowania.");
            return;
        }

        await using var cmd = new SqlCommand("""
            UPDATE app.access SET seat_key_for_intake = @key
             WHERE id = @id AND seat_key_for_intake IS NULL AND seat_key_for_area IS NOT NULL;
            """, connection);
        cmd.Parameters.AddBlob("@key", envelope);
        cmd.Parameters.AddWithValue("@id", id);
        var written = await cmd.ExecuteNonQueryAsync(ctx.RequestAborted) == 1;

        await ctx.Response.WriteAsJsonAsync(new { seatId = Ids.ToText(id), written });
    }
}
