using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// POWIADOMIENIA (0067) — was neu ist, als ZAHLEN.
///
/// <para>
/// <b>Eine Frage, eine Antwort.</b> Der Browser (und die App) fragt
/// <c>/workspace/notifications</c> und bekommt in einem Rutsch: ungelesene
/// Nachrichten je Rozmowa, neue Anmeldungen je Formular, eingelöste Links,
/// offene Aufgaben. Keine Inhalte — die liegen versiegelt und gingen nur im
/// Browser auf. Wie oft gefragt wird, entscheidet der Browser
/// (<c>notify.ts</c>): sparsam, damit der Akku hält. <c>nextPollSeconds</c>
/// ist nur ein Rat.
/// </para>
///
/// <para>
/// <b>Das Gerät</b> (<c>app.notify_device</c>): die App auf dem Telefon fragt
/// auch geschlossen — ein Arbeiter des Systems ohne Sitzungscookie. Er weist
/// sich mit einem Zufallswert aus (<c>X-Notify-Token</c>), dessen Abdruck hier
/// liegt; er öffnet nur diese Zahlen.
/// </para>
/// </summary>
public static partial class Notify
{
    private const int MaxDevices = 20;

    public static void Map(WebApplication app)
    {
        app.MapGet("/workspace/notifications", DigestAsync);

        /* 0090 — „przejrzane" je Konto: alles, ein Formular, die Links. */
        app.MapPost("/workspace/notifications/seen", SeenAsync);
        app.MapGet("/workspace/notify-devices", DevicesAsync);
        app.MapPost("/workspace/notify-devices", RegisterAsync);
        app.MapDelete("/workspace/notify-devices/{id:guid}", RevokeAsync);

        /* Ohne Sitzung — für den Arbeiter der App. */
        app.MapGet("/notify/digest", DeviceDigestAsync);

        /* 0075 — die FCM-Kennung des Geräts (die App meldet sie selbst, auch wenn Firebase sie erneuert). */
        app.MapPost("/notify/push-token", PushTokenAsync);
    }

    public sealed record DeviceRequest(string Token, string? Label, string? Platform);

    public sealed record PushTokenRequest(string? PushToken);

    /// <summary>0090 — was gesehen ist: <c>all</c>, <c>form</c> (mit <c>subject</c>) oder <c>links</c>; bis <c>at</c> (ohne: jetzt).</summary>
    public sealed record SeenRequest(string? Kind, string? Subject, string? At);

    /// <summary>Weiter zurück als so viele Tage gilt nichts mehr als neu.</summary>
    private const int MaxNewDays = 60;

    /// <summary>So viel war vor 0090 neu — die erste Marke eines Kontos steht so weit zurück.</summary>
    private const int FirstNewDays = 3;

    /// <summary>Das Gerät nach seinem Kennzeichen (<c>X-Notify-Token</c>) — <c>null</c>: unbekannt oder zurückgezogen.</summary>
    private static async Task<Guid?> DeviceOfAsync(HttpContext ctx, SqlConnection connection)
    {
        var token = ctx.Request.Headers["X-Notify-Token"].ToString();
        if (!Base64Url.TryDecode(token, out var raw) || raw.Length != 32) return null;
        await using var cmd = new SqlCommand("SELECT id FROM app.notify_device WHERE token_sha256 = @hash AND revoked_at IS NULL;", connection);
        cmd.Parameters.AddWithValue("@hash", SHA256.HashData(raw));
        return await cmd.ExecuteScalarAsync(ctx.RequestAborted) as Guid?;
    }

    /// <summary>
    /// 0075 — die FCM-Kennung eines Geräts setzen (oder mit <c>null</c> löschen).
    /// Ohne Sitzung, mit dem Gerätekennzeichen: Firebase erneuert die Kennung
    /// auch, wenn die App zu ist, und dann meldet sie der Dienst der App selbst.
    /// </summary>
    private static async Task PushTokenAsync(HttpContext ctx, Db db, PushTokenRequest body)
    {
        var push = (body.PushToken ?? "").Trim();
        if (push.Length > 512 || push.Any(c => char.IsWhiteSpace(c) || char.IsControl(c)))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny token push.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var device = await DeviceOfAsync(ctx, connection);
        if (device is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using (var cmd = new SqlCommand("""
            UPDATE app.notify_device SET push_token = NULL, push_error = NULL WHERE push_token = @push AND id <> @id;
            UPDATE app.notify_device SET push_token = @push, push_error = NULL, last_seen_at = @now WHERE id = @id;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", device.Value);
            cmd.Parameters.Add("@push", System.Data.SqlDbType.NVarChar, 512).Value = push.Length == 0 ? DBNull.Value : push;
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        await ctx.Response.WriteAsJsonAsync(new { deviceId = Ids.ToText(device.Value), push = push.Length > 0 });
    }

    private static async Task DigestAsync(HttpContext ctx, Db db, IConfiguration config, string? since)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(await BuildAsync(connection, who.Value.AccountId, Asked(since), ctx.RequestAborted,
            config: config));
    }

    /// <summary>
    /// 0090 — GESEHEN, FÜR DAS KONTO. Die Marke wandert nur vorwärts: ein
    /// Gerät, das spät mit einer alten Zeit kommt, macht nichts wieder neu.
    /// „Alles" räumt die engeren Marken weg, die es jetzt einschliesst.
    /// </summary>
    private static async Task SeenAsync(HttpContext ctx, Db db, SeenRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var kind = body.Kind ?? "all";
        if (kind is not ("all" or "form" or "links"))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Rodzaj: all, form albo links.");
            return;
        }

        var subject = Guid.Empty;
        if (kind == "form" && !Guid.TryParse(body.Subject, out subject))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Którego formularza?");
            return;
        }

        var now = DateTimeOffset.UtcNow;
        var at = Asked(body.At) ?? now;

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        if (kind == "form")
        {
            await using var known = new SqlCommand("SELECT COUNT(*) FROM app.module WHERE id = @id;", connection);
            known.Parameters.AddWithValue("@id", subject);
            if ((int)(await known.ExecuteScalarAsync(ctx.RequestAborted))! == 0)
            {
                await Fail(ctx, StatusCodes.Status404NotFound, "Takiego formularza nie ma.");
                return;
            }
        }

        var before = await MarkAsync(connection, who.Value.AccountId, kind, subject, at, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new
        {
            kind,
            subjectId = kind == "form" ? Ids.ToText(subject) : null,
            seenAt = before is { } b && b > at ? b : at,
            before
        });
    }

    /// <summary>Eine Marke setzen (nie zurück) — gibt die vorige zurück, <c>null</c>: es gab keine.</summary>
    internal static async Task<DateTimeOffset?> MarkAsync(SqlConnection connection, Guid account, string kind, Guid subject, DateTimeOffset at, CancellationToken ct)
    {
        DateTimeOffset? before = null;
        await using (var cmd = new SqlCommand("""
            DECLARE @before datetimeoffset(7) = (SELECT seen_at FROM app.notify_seen WITH (UPDLOCK, HOLDLOCK)
                                                  WHERE account_id = @account AND kind = @kind AND subject_id = @subject);
            IF @before IS NULL
                INSERT INTO app.notify_seen (account_id, kind, subject_id, seen_at) VALUES (@account, @kind, @subject, @at);
            ELSE IF @before < @at
                UPDATE app.notify_seen SET seen_at = @at WHERE account_id = @account AND kind = @kind AND subject_id = @subject;
            IF @kind = N'all'
                DELETE FROM app.notify_seen WHERE account_id = @account AND kind <> N'all' AND seen_at <= @at;
            SELECT @before;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@account", account);
            cmd.Parameters.Add("@kind", System.Data.SqlDbType.NVarChar, 8).Value = kind;
            cmd.Parameters.AddWithValue("@subject", subject);
            cmd.Parameters.AddWithValue("@at", at);
            if (await cmd.ExecuteScalarAsync(ct) is DateTimeOffset found) before = found;
        }
        return before;
    }

    /// <summary>
    /// Die Marken eines Kontos: „alles" (fehlt sie, steht sie ab jetzt drei Tage
    /// zurück), die Links, je Formular.
    /// </summary>
    internal static async Task<(DateTimeOffset All, DateTimeOffset? Links)> MarksAsync(SqlConnection connection, Guid account, DateTimeOffset now, CancellationToken ct)
    {
        DateTimeOffset? all = null, links = null;
        await using (var cmd = new SqlCommand(
            "SELECT kind, seen_at FROM app.notify_seen WHERE account_id = @account AND kind IN (N'all', N'links');", connection))
        {
            cmd.Parameters.AddWithValue("@account", account);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                if (reader.GetString(0) == "all") all = reader.GetDateTimeOffset(1); else links = reader.GetDateTimeOffset(1);
            }
        }

        if (all is null)
        {
            all = now.AddDays(-FirstNewDays);
            await MarkAsync(connection, account, "all", Guid.Empty, all.Value, ct);
        }
        return (all.Value, links);
    }

    private static async Task DeviceDigestAsync(HttpContext ctx, Db db, string? since)
    {
        var token = ctx.Request.Headers["X-Notify-Token"].ToString();
        if (!Base64Url.TryDecode(token, out var raw) || raw.Length != 32)
        {
            ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        Guid account;
        bool rests;
        await using (var cmd = new SqlCommand("""
            DECLARE @seen TABLE (account_id uniqueidentifier NOT NULL);
            UPDATE app.notify_device SET last_seen_at = @now
            OUTPUT inserted.account_id INTO @seen
            WHERE token_sha256 = @hash AND revoked_at IS NULL;
            SELECT a.id, a.disabled_at FROM @seen s JOIN app.account a ON a.id = s.account_id;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@hash", SHA256.HashData(raw));
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            if (!await reader.ReadAsync(ctx.RequestAborted))
            {
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return;
            }
            account = reader.GetGuid(0);
            rests = !reader.IsDBNull(1);
        }

        /*
         * 2026-12-30 — a blocked account: nothing new, and nothing said about it. Not 401: the installed app throws its token away then and
         * never asks again, so notifications would not come back when the account is opened again.
         */
        if (rests)
        {
            await ctx.Response.WriteAsJsonAsync(new { now = DateTimeOffset.UtcNow, total = 0, chats = new { unread = 0, loud = 0 }, registrations = new { count = 0 }, links = 0, phoneOutbox = 0, nextPollSeconds = 120 });
            return;
        }

        await ctx.Response.WriteAsJsonAsync(await BuildAsync(connection, account, Asked(since), ctx.RequestAborted, countsOnly: true));
    }

    /// <summary>
    /// Eine Zeit vom Gerät — <c>null</c>: keine (oder unlesbar). Weiter zurück
    /// als 60 Tage fragt niemand sinnvoll, in der Zukunft liegt nichts.
    /// </summary>
    private static DateTimeOffset? Asked(string? text)
    {
        var now = DateTimeOffset.UtcNow;
        if (!DateTimeOffset.TryParse(text, System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.RoundtripKind, out var at)) return null;
        return at < now.AddDays(-MaxNewDays) ? now.AddDays(-MaxNewDays) : at > now ? now : at;
    }

    /// <summary>Die spätere von zwei Zeiten — <c>null</c> zählt nicht.</summary>
    private static DateTimeOffset Later(DateTimeOffset one, DateTimeOffset? other) => other is { } o && o > one ? o : one;

    /// <summary>
    /// Die Zahlen eines Kontos. <paramref name="countsOnly"/>: für das Gerät —
    /// ohne Namen von Bereichen und Formularen (die Benachrichtigung auf dem
    /// Sperrbildschirm sagt „3 nowe wiadomości", nicht wo).
    ///
    /// <para>
    /// 0090 — NEU IST, WAS DAS KONTO NOCH NICHT GESEHEN HAT. Die Marken liegen
    /// beim Dienst (<see cref="MarksAsync"/>); <paramref name="asked"/> (ein
    /// Gerät mit eigener, älterer Marke im Speicher) kann nur weiter nach vorn
    /// rücken, nie etwas wieder neu machen.
    /// </para>
    /// </summary>
    internal static async Task<object> BuildAsync(SqlConnection connection, Guid account, DateTimeOffset? asked, CancellationToken ct, bool countsOnly = false,
        IConfiguration? config = null)
    {
        var now = DateTimeOffset.UtcNow;
        var marks = await MarksAsync(connection, account, now, ct);
        var since = Later(Later(now.AddDays(-MaxNewDays), marks.All), asked);
        var linksSince = Later(since, marks.Links);
        var mine = (await Workspace.RolesOfAsync(connection, account, ct)).Select(r => r.Id).ToList();

        /* -- Rozmowy: ungelesen, was nicht von mir kommt (wie die Liste der Rozmowy). */
        /* 0097 — der Name am Platz geht versiegelt hinaus (unter dem Schlüssel seines Bereichs); das Gerät öffnet ihn, wie eine Nachricht. */
        var chats = new List<(Guid Id, string Area, string Kind, int Unread, DateTimeOffset? Last, bool Quiet, Guid AreaId,
            byte[]? SeatSealed, int? SeatEpoch, Guid? SeatArea, Guid? SeatId)>();
        if (mine.Count > 0)
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            var ruled = await ContactRules.HiddenSeatsAsync(connection, account, ct);
            await using var cmd = new SqlCommand($"""
                SELECT c.id, a.name, c.kind,
                       (SELECT COUNT(*) FROM app.chat_message m
                         WHERE m.chat_id = c.id AND m.schedule_state = N'sent' AND m.deleted_at IS NULL
                           AND m.created_at > {ChatReaders.AccountReadPoint("r.read_at", "c.id", names)}
                           AND (m.author_role_id IS NULL OR m.author_role_id NOT IN ({names})
                                /* 0095 — ein anderer aus derselben Gruppe: dieselbe Rolle, eine fremde Person */
                                OR (m.author_person_id IS NOT NULL AND m.author_person_id NOT IN ({names})))) AS unread,
                       c.last_message_at,
                       c.area_id,
                       seat.name_sealed, seat.name_epoch, seat.area_id, c.seat_id
                FROM app.chat c
                JOIN app.area a ON a.id = c.area_id
                LEFT JOIN app.chat_read r ON r.chat_id = c.id AND r.account_id = @account
                OUTER APPLY ({await Entry.SeatNameAsync(connection, "c.seat_id", "c.area_id", ct)}) seat
                WHERE c.last_message_at IS NOT NULL
                  AND c.last_message_at > {ChatReaders.AccountReadPoint("r.read_at", "c.id", names)}
                  AND c.area_id IN (
                    SELECT scope_id FROM app.certificate
                    WHERE scope_kind = N'area' AND revoked_at IS NULL AND expires_at > @now
                      AND capability IN (N'read', N'write', N'admin')
                      AND subject_role_id IN ({names}))
                  /* §14.3 — eine für sich gelöschte Rozmowa ohne Neues meldet sich nicht. */
                  AND {ChatHidden.ChatShown("c", "@account")}
                  /* 0170 — nor one with a person I made a rule against. */
                  AND {ContactRules.SeatShown("c", ruled)};
                """, connection);
            cmd.Parameters.AddWithValue("@account", account);
            cmd.Parameters.AddWithValue("@now", now);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var unread = reader.GetInt32(3);
                if (unread == 0) continue;
                chats.Add((reader.GetGuid(0), reader.GetString(1), reader.GetString(2), unread,
                    reader.IsDBNull(4) ? null : reader.GetDateTimeOffset(4), false,
                    reader.GetGuid(5),
                    reader.IsDBNull(6) ? null : (byte[])reader[6], Names.Int(reader, 7), reader.IsDBNull(8) ? null : reader.GetGuid(8),
                    reader.IsDBNull(9) ? null : reader.GetGuid(9)));
            }
        }

        /* Stumm, archiviert, ausserhalb der eigenen Zeiten: zählt mit, meldet sich aber nicht. */
        for (var i = 0; i < chats.Count; i++)
            if (await Chat.QuietAsync(connection, account, chats[i].Id, ct)) chats[i] = chats[i] with { Quiet = true };

        /*
         * -- 0081: WER AUF SEINEN SCHLÜSSEL WARTET. Rozmowy meiner Bereiche, in denen
         * ein Mensch mit Link schon da ist (seine Identität steht), aber den
         * Chatschlüssel der laufenden Epoche noch nicht hat — etwa weil er eben
         * selbst angefangen hat („Napisz do nas"). Die App eines Mitglieds gibt ihn
         * weiter, sobald sie das hier liest; niemand muss dafür die Rozmowa öffnen.
         */
        var waiting = new List<Guid>();
        if (!countsOnly && mine.Count > 0)
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT TOP 20 c.id FROM app.chat c
                JOIN app.area a ON a.id = c.area_id
                WHERE c.kind IN (N'area', N'channel', N'seat')
                  AND c.area_id IN (
                    SELECT scope_id FROM app.certificate
                    WHERE scope_kind = N'area' AND revoked_at IS NULL AND expires_at > @now
                      AND capability IN (N'read', N'write', N'admin') AND subject_role_id IN ({names}))
                  AND EXISTS (
                    SELECT 1 FROM app.access s JOIN app.seat_identity i ON i.access_id = s.id
                    WHERE {ChatRules.SeatOfChat} AND {Audience.LiveSeat("s")}
                      AND NOT EXISTS (SELECT 1 FROM app.chat_seat_key k
                                       WHERE k.chat_id = c.id AND k.access_id = s.id AND k.epoch = a.current_epoch));
                """, connection);
            cmd.Parameters.AddWithValue("@now", now);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) waiting.Add(reader.GetGuid(0));
        }

        /*
         * -- 0091: WER AUF DEN SCHLÜSSEL SEINER ROLLE WARTET. Formulare, deren Rolle ich
         * halte und deren Menschen ich öffnen kann (die Kanzlei): dort hat jemand
         * eingesandt und gehört schon dazu, aber den Schlüssel der Rolle hat er noch
         * nicht. Der Browser gibt ihn weiter, sobald er das hier liest (`memberRole.ts`).
         */
        var rolesWaiting = new List<Guid>();
        if (!countsOnly && mine.Count > 0)
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));

            /* 0120 — eine der Rollen des Formulars (vorher: die eine). */
            var ofForm = await Form.IsMemberRoleAsync(connection, "ar.module_id", "ar.role_id", ct);
            await using var cmd = new SqlCommand($"""
                SELECT DISTINCT TOP 20 ar.module_id FROM app.access_role ar
                JOIN app.access s ON s.id = ar.access_id
                WHERE ar.key_sealed IS NULL AND ar.role_id IN ({names}) AND ar.module_id IS NOT NULL
                  AND {ofForm} AND {Form.LiveMember} AND {Form.OpensSeat(names)};
                """, connection);
            cmd.Parameters.AddWithValue("@now", now);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) rolesWaiting.Add(reader.GetGuid(0));
        }

        /*
         * -- 0120: OBSZARY OSÓB, DIE NOCH FEHLEN. Virtuelle Bereiche, deren Regel eine
         * meiner Rollen anwenden darf (admin/certify) und denen etwas fehlt: der
         * Kleinbereich einer Einsendung, oder in einem Kleinbereich ein Zertifikat der
         * Regel. Der Browser legt an und trägt nach, sobald er das hier liest.
         */
        var virtualWaiting = new List<Guid>();
        if (!countsOnly && mine.Count > 0 && await Schema.VirtualAreasAsync(connection, ct))
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT TOP 20 v.area_id FROM app.virtual_area v
                WHERE EXISTS (SELECT 1 FROM app.certificate c
                               WHERE c.scope_kind = N'area' AND c.scope_id = v.area_id AND c.capability IN (N'admin', N'certify')
                                 AND c.revoked_at IS NULL AND c.expires_at > @now AND c.subject_role_id IN ({names}))
                  AND (EXISTS (SELECT 1 FROM app.registration g
                                WHERE g.part_id = v.module_id AND g.base_id IS NULL AND g.withdrawn_at IS NULL AND g.is_hidden = 0
                                  AND NOT EXISTS (SELECT 1 FROM app.area_instance ai
                                                   WHERE ai.virtual_area_id = v.area_id AND ai.registration_id = g.id))
                    OR EXISTS (SELECT 1 FROM app.area_instance ai
                                JOIN app.certificate vc ON vc.scope_kind = N'area' AND vc.scope_id = ai.virtual_area_id
                                                       AND vc.revoked_at IS NULL AND vc.expires_at > @now
                                WHERE ai.virtual_area_id = v.area_id
                                  AND NOT EXISTS (SELECT 1 FROM app.certificate ic
                                                   WHERE ic.scope_kind = N'area' AND ic.scope_id = ai.area_id
                                                     AND ic.subject_role_id = vc.subject_role_id AND ic.capability = vc.capability
                                                     AND ic.revoked_at IS NULL AND ic.expires_at > @now)));
                """, connection);
            cmd.Parameters.AddWithValue("@now", now);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) virtualWaiting.Add(reader.GetGuid(0));
        }

        /*
         * -- 2026-10-22: MITGLIEDSCHAFTEN, DIE ERNEUERT WERDEN WOLLEN. Bereiche, in denen
         * eine meiner Rollen aufnehmen darf (admin/certify) und deren Zertifikate
         * weniger als ein Jahr behalten (Area.Renew.cs). Der Browser unterschreibt
         * sie neu, sobald er das hier liest.
         */
        var renewWaiting = new List<Guid>();
        if (!countsOnly && mine.Count > 0)
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT DISTINCT TOP 20 m.scope_id FROM app.certificate m
                WHERE m.scope_kind = N'area' AND m.capability IN (N'admin', N'certify')
                  AND m.revoked_at IS NULL AND m.expires_at > @now AND m.subject_role_id IN ({names})
                  AND (EXISTS (SELECT 1 FROM ({Area.DueMemberships("m.scope_id")}) d WHERE {Area.RenewableBy("m.scope_id", names)}) {await AiAccess.DueKeysSqlAsync(connection, "m", ct)});
                """, connection);
            cmd.Parameters.AddWithValue("@now", now);
            cmd.Parameters.AddWithValue("@due", now + Area.RenewBefore);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) renewWaiting.Add(reader.GetGuid(0));
        }

        /*
         * -- Anmeldungen: neu seit `since`, in Formularen, deren Bereich ich lesen kann —
         *    und, 0090, nach der Marke des Formulars (die Kanzlei hat die Liste geöffnet).
         */
        var held = await Agenda.HeldAreasAsync(connection, account, ct);
        /* 0097 — der Name eines Formulars: versiegelt (Sealed, Epoch). */
        var forms = new List<(Guid Id, int Count, DateTimeOffset Last, DateTimeOffset Since, Guid? AreaId, byte[]? Sealed, int? Epoch)>();
        if (held.Count > 0)
        {
            var names = string.Join(", ", held.Select((_, i) => $"@h{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT m.id, COUNT(*), MAX(r.submitted_at), MAX(s.seen_at), m.area_id, m.name_sealed, m.name_epoch
                FROM app.registration r
                JOIN app.module m ON m.id = r.part_id
                LEFT JOIN app.notify_seen s ON s.account_id = @account AND s.kind = N'form' AND s.subject_id = m.id
                WHERE r.submitted_at > @since AND (s.seen_at IS NULL OR r.submitted_at > s.seen_at)
                  AND r.is_hidden = 0 AND r.withdrawn_at IS NULL
                  /*
                   * 0077 — nur, was ein MENSCH eingesandt hat. Was die Kanzlei
                   * selbst eintraegt (jemanden auf die Liste, eine Erweiterung
                   * „nur fuer den Koordinator", den Haken eines Monats), ist
                   * keine Neuigkeit fuer sie — sonst meldete die Glocke jeden
                   * eigenen Haken.
                   */
                  AND r.by_office = 0
                  AND (r.access_id IS NOT NULL OR r.role_id IS NOT NULL OR r.claim_sha256 IS NOT NULL)
                  AND m.area_id IN ({names})
                GROUP BY m.id, m.area_id, m.name_sealed, m.name_epoch
                ORDER BY MAX(r.submitted_at) DESC;
                """, connection);
            cmd.Parameters.AddWithValue("@since", since);
            cmd.Parameters.AddWithValue("@account", account);
            for (var i = 0; i < held.Count; i++) cmd.Parameters.AddWithValue($"@h{i}", held[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                forms.Add((reader.GetGuid(0), reader.GetInt32(1), reader.GetDateTimeOffset(2),
                    Later(since, reader.IsDBNull(3) ? null : reader.GetDateTimeOffset(3)),
                    reader.IsDBNull(4) ? null : reader.GetGuid(4),
                    reader.IsDBNull(5) ? null : (byte[])reader[5], Names.Int(reader, 6)));
            }
        }

        /* -- Links mit Zugang (0065): wer seit `linksSince` über einen meiner Links hereinkam. */
        var links = 0;
        if (mine.Count > 0)
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT COUNT(*) FROM app.invitation_redemption x
                JOIN app.invitation i ON i.id = x.invitation_id
                WHERE x.redeemed_at > @since AND i.purpose = N'area-link' AND i.created_by_role_id IN ({names});
                """, connection);
            cmd.Parameters.AddWithValue("@since", linksSince);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
            links = (int)(await cmd.ExecuteScalarAsync(ct))!;
        }

        /*
         * -- 0116: WAS DAS TELEFON SENDEN SOLL — im Browser geschrieben, in einem Bereich, in dem ich
         *    schreibe (also auch mein Telefon), oder abgesagt, nachdem ein Telefon es übernommen hatte.
         *    Nur eine Zahl: daran sieht ein Telefon beim Fragen im Takt, dass es nachsehen soll.
         *    Ohne Migration 0116 gibt es die Tabelle nicht — dann ist es 0.
         */
        var phoneOutbox = 0;
        bool outboxThere;
        await using (var there = new SqlCommand("SELECT CASE WHEN OBJECT_ID('app.phone_outbox', 'U') IS NULL THEN 0 ELSE 1 END;", connection))
        {
            outboxThere = (int)(await there.ExecuteScalarAsync(ct))! == 1;
        }
        if (outboxThere && mine.Count > 0)
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT COUNT(*) FROM app.phone_outbox o
                WHERE (o.state = N'waiting' OR (o.state = N'cancelled' AND o.taken_at IS NOT NULL AND o.closed_at IS NULL))
                  AND EXISTS (SELECT 1 FROM app.certificate c
                              WHERE c.scope_kind = N'area' AND c.scope_id = o.area_id AND c.revoked_at IS NULL
                                AND c.expires_at > @now AND c.capability IN (N'write', N'admin')
                                AND c.subject_role_id IN ({names}));
                """, connection);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
            phoneOutbox = (int)(await cmd.ExecuteScalarAsync(ct))!;
        }

        /*
         * -- 0094: WAS AUF EINE ENTSCHEIDUNG DER KANZLEI WARTET. Nur, wo ich schreibe —
         *    entscheiden kann nur, wer dort schreibt.
         *      bookings  Reservierungen, die auf ein Ja warten (noch nicht vorbei)
         *      steps     Schritte, die die Kanzlei abhakt, deren Frist vorbei ist
         */
        var bookings = new List<(Guid Id, string Name, Guid AreaId, int Count)>();
        var steps = new List<(Guid Id, Guid? AreaId, int Count, byte[]? Sealed, int? Epoch)>();
        if (!countsOnly && mine.Count > 0)
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            var writable = $"""
                SELECT scope_id FROM app.certificate
                WHERE scope_kind = N'area' AND revoked_at IS NULL AND expires_at > @now
                  AND capability IN (N'write', N'admin') AND subject_role_id IN ({names})
                """;

            await using (var cmd = new SqlCommand($"""
                SELECT TOP 30 r.id, r.name, r.area_id, COUNT(*)
                FROM app.claim c JOIN app.resource r ON r.id = c.resource_id
                WHERE c.status = N'pending' AND c.awaits = N'office' AND c.ends_at > @now
                  AND r.area_id IN ({writable})
                GROUP BY r.id, r.name, r.area_id
                ORDER BY COUNT(*) DESC;
                """, connection))
            {
                cmd.Parameters.AddWithValue("@now", now);
                for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct)) bookings.Add((reader.GetGuid(0), reader.GetString(1), reader.GetGuid(2), reader.GetInt32(3)));
            }

            await using (var cmd = new SqlCommand($"""
                SELECT TOP 30 m.id, m.area_id, COUNT(*), m.name_sealed, m.name_epoch
                FROM app.form_step st
                JOIN app.module m ON m.id = st.module_id
                JOIN app.registration g ON g.part_id = st.module_id AND g.withdrawn_at IS NULL AND g.is_hidden = 0
                WHERE st.done_by = N'office' AND st.due_at IS NOT NULL AND st.due_at < @now
                  AND NOT EXISTS (SELECT 1 FROM app.step_mark k WHERE k.step_id = st.id AND k.registration_id = g.id)
                  AND m.area_id IN ({writable})
                GROUP BY m.id, m.area_id, m.name_sealed, m.name_epoch
                ORDER BY COUNT(*) DESC;
                """, connection))
            {
                cmd.Parameters.AddWithValue("@now", now);
                for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct))
                    steps.Add((reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetGuid(1), reader.GetInt32(2),
                        reader.IsDBNull(3) ? null : (byte[])reader[3], Names.Int(reader, 4)));
            }
        }

        /*
         * 0132 — WAS AN TERMINEN AUF DIE KANZLEI WARTET: Einträge von aussen (eine
         * Anmeldung, eine Intention über eine Seite), die in einem Kalender warten,
         * dessen Bereich dieses Konto schreibt — und Kalender mit Plänen, deren
         * angelegte Termine in den nächsten zwei Wochen enden (seit über zwei
         * Monaten Beendete fragen nicht mehr: dort wird nicht mehr geplant). Ohne
         * 0132 steht hier nichts.
         */
        var recordsWaiting = new List<(Guid Calendar, string Title, Guid AreaId, int Count)>();
        var plansEnding = new List<(Guid Calendar, string Title, Guid AreaId, DateTimeOffset Until)>();
        if (!countsOnly && mine.Count > 0 && await Schema.RecordsAsync(connection, ct))
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            var writable = $"""
                SELECT scope_id FROM app.certificate
                WHERE scope_kind = N'area' AND revoked_at IS NULL AND expires_at > @now
                  AND capability IN (N'write', N'admin') AND subject_role_id IN ({names})
                """;

            await using (var cmd = new SqlCommand($"""
                SELECT TOP 30 c.id, c.title, c.area_id, COUNT(*)
                FROM app.occurrence_record r
                JOIN app.calendar_item i ON i.id = r.item_id
                JOIN app.calendar c ON c.id = i.calendar_id
                WHERE r.status = N'waiting' AND r.occurrence_at > @now AND c.archived_at IS NULL
                  AND c.area_id IN ({writable})
                GROUP BY c.id, c.title, c.area_id
                ORDER BY COUNT(*) DESC;
                """, connection))
            {
                cmd.Parameters.AddWithValue("@now", now);
                for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct)) recordsWaiting.Add((reader.GetGuid(0), reader.GetString(1), reader.GetGuid(2), reader.GetInt32(3)));
            }

            await using (var cmd = new SqlCommand($"""
                SELECT TOP 20 c.id, c.title, c.area_id, MAX(i.starts_at)
                FROM app.calendar c
                JOIN app.calendar_item i ON i.calendar_id = c.id AND i.plan_origin IS NOT NULL
                WHERE c.archived_at IS NULL AND c.area_id IN ({writable})
                  AND EXISTS (SELECT 1 FROM app.calendar_doc d WHERE d.calendar_id = c.id AND d.kind = N'plan')
                GROUP BY c.id, c.title, c.area_id
                HAVING MAX(i.starts_at) < @soon AND MAX(i.starts_at) > @gone;
                """, connection))
            {
                cmd.Parameters.AddWithValue("@now", now);
                cmd.Parameters.AddWithValue("@soon", now.AddDays(14));
                cmd.Parameters.AddWithValue("@gone", now.AddDays(-60));
                for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct)) plansEnding.Add((reader.GetGuid(0), reader.GetString(1), reader.GetGuid(2), reader.GetDateTimeOffset(3)));
            }
        }

        /*
         * 0109 — POWTÓRKA CZEKA [P01, P03]: je Bibliothek, was jetzt dran ist — aus
         * der einen offenen Zeit, die der Browser des Lernenden meldet. Ohne 0109
         * gibt es die Tabelle nicht; dann steht hier nichts.
         */
        var learn = new List<(Guid Library, int Count, DateTimeOffset Due)>();
        if (mine.Count > 0)
        {
            var learners = string.Join(", ", mine.Select((_, i) => $"@l{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT library_id, SUM(due_count), MIN(due_at) FROM app.learn_due
                WHERE holder_role_id IN ({learners}) AND due_at IS NOT NULL AND due_at <= @now AND due_count > 0
                GROUP BY library_id;
                """, connection);
            cmd.Parameters.AddWithValue("@now", now);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@l{i}", mine[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) learn.Add((reader.GetGuid(0), reader.GetInt32(1), reader.GetDateTimeOffset(2)));
        }

        var tasks = await Tasks.OpenNowAsync(connection, held, now, ct);

        /* 0129–0131 — was auf eine Entscheidung wartet: Administrator danych, Meldungen, gesperrte eigene Sachen, Listen. */
        var duties = countsOnly ? null : await DutiesAsync(connection, account, mine, now, config, ct);
        var unreadTotal = chats.Sum(c => c.Unread);
        var loudTotal = chats.Where(c => !c.Quiet).Sum(c => c.Unread);
        var formsTotal = forms.Sum(f => f.Count);

        return new
        {
            now,
            since,

            /* 0090 — seit wann Links als neu gelten (die Marke der Links kann später liegen). */
            linksSince,
            total = unreadTotal + formsTotal + links,
            chats = new
            {
                unread = unreadTotal,

                /* Was sich melden darf — ohne stumme und archivierte Rozmowy. */
                loud = loudTotal,

                /*
                 * 0076 — die jüngste ungelesene laute Nachricht, als Zeit. Daran
                 * sieht das Telefon (auch mit den blossen Zahlen) eine NEUE
                 * Nachricht, wenn die Summe gleich blieb — eine Rozmowa gelesen,
                 * in einer anderen etwas Neues —, und öffnet nur dann den Inhalt.
                 */
                newestAt = chats.Where(c => !c.Quiet).Select(c => c.Last).Max(),

                /* 0081 — wo ein Mensch mit Link auf seinen Schlüssel wartet: die App gibt ihn weiter. */
                waiting = waiting.Select(Ids.ToText).ToList(),
                list = countsOnly ? [] : chats.OrderByDescending(c => c.Last).Take(30).Select(c => (object)new
                {
                    chatId = Ids.ToText(c.Id),
                    areaName = c.Area,
                    kind = c.Kind,
                    unread = c.Unread,
                    lastMessageAt = c.Last,

                    /* 0097 — mit wem (eine Rozmowa mit einem Platz): versiegelt unter dem Schlüssel seines Bereichs. */
                    seatNameSealed = c.SeatSealed is null ? null : Base64Url.Encode(c.SeatSealed),
                    seatNameEpoch = c.SeatEpoch,
                    seatAreaId = c.SeatArea is null ? null : Ids.ToText(c.SeatArea.Value),
                    seatId = c.SeatId is null ? null : Ids.ToText(c.SeatId.Value),
                    quiet = c.Quiet,

                    /* 0094 — zu welchem Bereich (für den Widok obszaru). */
                    areaId = Ids.ToText(c.AreaId)
                }).ToList()
            },
            registrations = new
            {
                count = formsTotal,
                list = countsOnly ? [] : forms.Take(30).Select(f => (object)new
                {
                    moduleId = Ids.ToText(f.Id),
                    /* 0097 — der Name, versiegelt unter dem Schlüssel seines Bereichs; geöffnet wird auf dem Gerät. */
                    nameSealed = f.Sealed is null ? null : Base64Url.Encode(f.Sealed),
                    nameEpoch = f.Epoch,
                    count = f.Count,
                    lastAt = f.Last,

                    /* 0090 — seit wann hier neu gilt: die Marke des Formulars, sonst die allgemeine. */
                    since = f.Since,

                    /* 0094 — zu welchem Bereich (für den Widok obszaru). */
                    areaId = f.AreaId is null ? null : Ids.ToText(f.AreaId.Value)
                }).ToList()
            },
            links,
            tasks,

            /* 0109 — Powtórka czeka: je Bibliothek, wie viele Karten jetzt dran sind. */
            learn = new
            {
                count = learn.Sum(l => l.Count),
                list = countsOnly ? [] : learn.Select(l => (object)new { libraryId = Ids.ToText(l.Library), count = l.Count, dueAt = l.Due }).ToList()
            },

            /* 0116 — SMS, die im Browser auf das Telefon warten (oder dort abgesagt wurden). */
            phoneOutbox,

            /* 0091 — Formulare, deren Menschen auf den Schlüssel ihrer Rolle warten: die App gibt ihn weiter. */
            roles = new { waiting = rolesWaiting.Select(Ids.ToText).ToList() },

            /* 0120 — virtuelle Bereiche, deren Kleinbereiche fehlen oder hinter der Regel sind: die App legt an und trägt nach. */
            @virtual = new { waiting = virtualWaiting.Select(Ids.ToText).ToList() },

            /* 2026-10-22 — Bereiche, deren Mitgliedschaften erneuert werden wollen: die App unterschreibt sie neu. */
            renewals = new { waiting = renewWaiting.Select(Ids.ToText).ToList() },

            /* 0094 — was auf die Kanzlei wartet: Reservierungen zum Bestätigen, Schritte nach ihrer Frist. */
            bookings = new
            {
                count = bookings.Sum(b => b.Count),
                list = bookings.Select(b => (object)new { resourceId = Ids.ToText(b.Id), name = b.Name, areaId = Ids.ToText(b.AreaId), count = b.Count }).ToList()
            },
            steps = new
            {
                count = steps.Sum(x => x.Count),
                list = steps.Select(x => (object)new
                {
                    moduleId = Ids.ToText(x.Id),
                    nameSealed = x.Sealed is null ? null : Base64Url.Encode(x.Sealed), nameEpoch = x.Epoch,
                    areaId = x.AreaId is null ? null : Ids.ToText(x.AreaId.Value), count = x.Count
                }).ToList()
            },

            /* 0129–0131 — Sprawy do decyzji (Administrator danych, zgłoszone treści, zablokowane, listy wydarzeń). */
            duties,

            /* 0132 — Einträge von aussen, die auf die Kanzlei warten; Kalender, deren geplante Termine bald enden. */
            records = new
            {
                count = recordsWaiting.Sum(x => x.Count),
                list = recordsWaiting.Select(x => (object)new { calendarId = Ids.ToText(x.Calendar), title = x.Title, areaId = Ids.ToText(x.AreaId), count = x.Count }).ToList()
            },
            plans = new
            {
                list = plansEnding.Select(x => (object)new { calendarId = Ids.ToText(x.Calendar), title = x.Title, areaId = Ids.ToText(x.AreaId), until = x.Until }).ToList()
            },

            /* Ein Rat, kein Befehl: ist etwas offen, lohnt eine Minute; sonst reichen zwei. */
            nextPollSeconds = unreadTotal + formsTotal > 0 ? 60 : 120
        };
    }

    private static async Task DevicesAsync(HttpContext ctx, Db db, Push push)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        await using var cmd = new SqlCommand("""
            SELECT id, label, platform, created_at, last_seen_at, CASE WHEN push_token IS NULL THEN 0 ELSE 1 END, push_at, push_error FROM app.notify_device
            WHERE account_id = @account AND revoked_at IS NULL ORDER BY created_at DESC;
            """, connection);
        cmd.Parameters.AddWithValue("@account", who.Value.AccountId);

        var devices = new List<object>();
        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        while (await reader.ReadAsync(ctx.RequestAborted))
        {
            devices.Add(new
            {
                deviceId = Ids.ToText(reader.GetGuid(0)),
                label = reader.IsDBNull(1) ? null : reader.GetString(1),
                platform = reader.GetString(2),
                createdAt = reader.GetDateTimeOffset(3),
                lastSeenAt = reader.IsDBNull(4) ? (DateTimeOffset?)null : reader.GetDateTimeOffset(4),
                push = reader.GetInt32(5) == 1,
                pushAt = reader.IsDBNull(6) ? (DateTimeOffset?)null : reader.GetDateTimeOffset(6),
                pushError = reader.IsDBNull(7) ? null : reader.GetString(7)
            });
        }

        /* 0075 — schickt dieser Dienst Push? Ohne Firebase-Zugang nur das Fragen im Takt. */
        await ctx.Response.WriteAsJsonAsync(new { devices, push = new { available = push.Available } });
    }

    /// <summary>Ein Gerät anmelden — den Zufallswert erzeugt die App; hier liegt nur sein Abdruck.</summary>
    private static async Task RegisterAsync(HttpContext ctx, Db db, DeviceRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!Base64Url.TryDecode(body.Token, out var raw) || raw.Length != 32)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny klucz urządzenia.");
            return;
        }

        var platform = body.Platform is "web" ? "web" : "android";
        var label = (body.Label ?? "").Trim();
        if (label.Length > 100) label = label[..100];

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        await using (var count = new SqlCommand("SELECT COUNT(*) FROM app.notify_device WHERE account_id = @account AND revoked_at IS NULL;", connection))
        {
            count.Parameters.AddWithValue("@account", who.Value.AccountId);
            if ((int)(await count.ExecuteScalarAsync(ctx.RequestAborted))! >= MaxDevices)
            {
                await Fail(ctx, StatusCodes.Status409Conflict, $"Najwyżej {MaxDevices} urządzeń — usuń któreś w ustawieniach powiadomień.");
                return;
            }
        }

        var id = Ids.NewId();
        await using var insert = new SqlCommand("""
            INSERT INTO app.notify_device (id, account_id, token_sha256, label, platform, created_at)
            VALUES (@id, @account, @hash, @label, @platform, @now);
            """, connection);
        insert.Parameters.AddWithValue("@id", id);
        insert.Parameters.AddWithValue("@account", who.Value.AccountId);
        insert.Parameters.AddWithValue("@hash", SHA256.HashData(raw));
        insert.Parameters.AddWithValue("@label", label.Length == 0 ? DBNull.Value : label);
        insert.Parameters.AddWithValue("@platform", platform);
        insert.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);

        try
        {
            await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "To urządzenie już jest.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new { deviceId = Ids.ToText(id) });
    }

    private static async Task RevokeAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        await using var cmd = new SqlCommand("""
            UPDATE app.notify_device SET revoked_at = @now, push_token = NULL WHERE id = @id AND account_id = @account AND revoked_at IS NULL;
            """, connection);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@account", who.Value.AccountId);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var done = await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);

        await ctx.Response.WriteAsJsonAsync(new { deviceId = Ids.ToText(id), revoked = done > 0 });
    }

    private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
