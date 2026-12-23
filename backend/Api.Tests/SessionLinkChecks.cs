using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

/// <summary>
/// 2026-12-23 — PHASE 0, P0.6 (PEOPLE-AND-GROUPS.md §14.6): DER LINK EINER SITZUNG. Ohne Datenbank: die Zeit in ihren Grenzen
/// (15 min bis 4 h, ohne Wahl 2 h), die Ableitung je Runde (dieselben Bytes wie <c>app-session-link-check.mjs</c>), was ein Teilnehmer
/// sieht und schickt, und die Grenze für falsche Codes. Mit Datenbank (PHASE0_DB, eine LocalDB): eine geführte Sitzung mit Link und
/// Code — Mitmachen bis zum Ende, „Zakończ link", „Nowy link", das Ende aus dem Takt, und B1 (die Plätze ohne STRING_AGG).
/// </summary>
internal static class SessionLinkChecks
{
    /// <summary>Wie der Browser ein Geheimnis ableitet (<c>sessionLink.ts</c>): HKDF-SHA-256, 24 Bytes, Base64url.</summary>
    private static string Secret(byte[] key, string sessionIdText, int round) =>
        Kernel.Base64Url.Encode(Kernel.Crypto.Derive(key, Cogita.JoinInfo(sessionIdText, round), 24));

    private static byte[] HashOf(string secret) => SHA256.HashData(Encoding.UTF8.GetBytes(secret));

    public static async Task RunAsync(Action<bool, string> outer)
    {
        var count = 0;
        void check(bool condition, string message) { outer(condition, message); count++; }

        /* -- Die Zeit des Links -------------------------------------------------------------------------------------------- */
        check(Cogita.JoinMinutes(null) == 120, "session link: without a choice 2 h");
        check(Cogita.JoinMinutes(5) == 15 && Cogita.JoinMinutes(-3) == 15 && Cogita.JoinMinutes(15) == 15 && Cogita.JoinMinutes(16) == 16,
            "session link: at least 15 minutes");
        check(Cogita.JoinMinutes(240) == 240 && Cogita.JoinMinutes(241) == 240 && Cogita.JoinMinutes(100_000) == 240 && Cogita.JoinMinutes(int.MaxValue) == 240,
            "session link: at most 240 minutes");
        check(Cogita.JoinCeiling == TimeSpan.FromHours(4) && (int)Cogita.JoinCeiling.TotalMinutes == 240, "session link: the one ceiling is 4 h");
        var t0 = new DateTimeOffset(2026, 12, 23, 10, 0, 0, TimeSpan.Zero);
        check(Cogita.JoinUntilFrom(t0, null) == t0.AddHours(2) && Cogita.JoinUntilFrom(t0, 15) == t0.AddMinutes(15) && Cogita.JoinUntilFrom(t0, 9_999) == t0.AddHours(4),
            "session link: the end is now + the chosen time, never past 4 h");

        /* -- Die Runde des Geheimnisses ------------------------------------------------------------------------------------- */
        const string id = "0f0e0d0c-0b0a-4908-8706-050403020100";
        check(Cogita.JoinInfo(id, 0) == $"recreatio:v1:cogita-session-join:{id}", "session link: round 0 is exactly the derivation of before");
        check(Cogita.JoinInfo(id, 1) == $"recreatio:v1:cogita-session-join:{id}:1" && Cogita.JoinInfo(id, 12) == $"recreatio:v1:cogita-session-join:{id}:12",
            "session link: every later round names its number");
        var vectorKey = Enumerable.Range(0, 32).Select(i => (byte)i).ToArray();
        check(Secret(vectorKey, id, 0) == "FoqaQ1nD3LxmnIm8_OXydUOnVoTgYVdU" && Secret(vectorKey, id, 1) == "QcvpP6q0r7ZNDnkmxVUGAKtN5Afq7jPL"
            && Secret(vectorKey, id, 2) == "TXMY5TFF2ZJQBVwAhfNHViqASPc_UZm9", "session link: the same bytes as the browser (app-session-link-check.mjs)");

        /* -- Was ein Teilnehmer sieht und schickt -------------------------------------------------------------------------- */
        var row = new Cogita.SessionRow(Guid.NewGuid(), Guid.NewGuid(), null, "live", "running", 1, null, Guid.NewGuid(), null, new byte[32], "ABCDEF", null,
            t0, t0, null, null, t0.AddHours(1), 3);
        using (var guest = JsonDocument.Parse(JsonSerializer.Serialize(Cogita.Told(row, false))))
        using (var host = JsonDocument.Parse(JsonSerializer.Serialize(Cogita.Told(row, true))))
        {
            var g = guest.RootElement;
            var h = host.RootElement;
            check(g.GetProperty("joinCode").ValueKind == JsonValueKind.Null && g.GetProperty("joinHash").ValueKind == JsonValueKind.Null
                && g.GetProperty("joinRound").ValueKind == JsonValueKind.Null && g.GetProperty("joinable").GetBoolean(),
                "session link: a participant sees neither the code, nor the hash, nor the round");
            check(h.GetProperty("joinCode").GetString() == "ABCDEF" && h.GetProperty("joinRound").GetInt32() == 3 && h.GetProperty("joinHash").ValueKind == JsonValueKind.String
                && h.GetProperty("joinUntil").GetDateTimeOffset() == t0.AddHours(1), "session link: the host sees code, round and end");
            check(g.GetProperty("joinUntil").GetDateTimeOffset() == t0.AddHours(1), "session link: everyone may know until when the link lives");
        }
        check(new[] { "question", "reveal", "state", "config", "kick", "rejoin", "alias" }.All(k => !Cogita.IsParticipantKind(k))
            && new[] { "join", "answer", "leave" }.All(Cogita.IsParticipantKind), "session link: who comes by link sends only participant events (host kinds stay open to hosts)");

        /* -- Lebt der Link? ------------------------------------------------------------------------------------------------- */
        check(Cogita.JoinOpen(row, t0) && !Cogita.JoinOpen(row, t0.AddHours(1)) && !Cogita.JoinOpen(row, t0.AddHours(2)), "session link: open until join_until, not at it");
        check(Cogita.JoinOpen(row with { JoinUntil = null }, t0.AddYears(1)), "session link: without an end (made before) it lives — until the clock gives one");
        check(Cogita.JoinOpen(row with { HostRoleId = null, JoinUntil = t0.AddDays(-1) }, t0), "session link: the temporary session (0147) keeps its own end");
        var codeOnly = row with { JoinHash = null };
        check(Cogita.JoinAdmits(codeOnly, "code:abcdef", t0) && !Cogita.JoinAdmits(codeOnly, "code:ABCDEF", t0.AddHours(1))
            && !Cogita.JoinAdmits(codeOnly with { State = "closed" }, "code:ABCDEF", t0), "session link: a code admits while it lives and the session is not closed");

        /* -- Falsche Codes -------------------------------------------------------------------------------------------------- */
        var at = DateTime.UtcNow;
        var who = $"test:sessions:{Guid.NewGuid():N}";
        check(Enumerable.Range(0, 20).All(_ => Cogita.TakeCodeTry(who, at)), "wrong codes: 20 tries in ten minutes");
        check(!Cogita.TakeCodeTry(who, at.AddMinutes(1)) && !Cogita.TakeCodeTry(who, at.AddMinutes(9.9)), "wrong codes: the 21st is refused within the ten minutes");
        check(Cogita.CodeTriesWait(who, at.AddMinutes(1)) is { } wait && wait > TimeSpan.FromMinutes(8.9) && wait <= TimeSpan.FromMinutes(9), "wrong codes: the address is told how long to wait");
        check(Cogita.TakeCodeTry(who, at.AddMinutes(10)) && Cogita.CodeTriesWait(who, at.AddMinutes(10)) is null, "wrong codes: after ten minutes it may try again");
        var right = $"test:sessions:{Guid.NewGuid():N}";
        var rightOk = Enumerable.Range(0, 19).All(_ => Cogita.TakeCodeTry(right, at));
        for (var i = 0; i < 10; i++) { rightOk &= Cogita.TakeCodeTry(right, at); Cogita.GiveBackCodeTry(right); }
        check(rightOk && Cogita.TakeCodeTry(right, at) && !Cogita.TakeCodeTry(right, at), "wrong codes: right codes do not count, the 20th wrong one is the last");

        /* -- B1: keine STRING_AGG mehr (der SQL Server der Produktion kennt sie nicht; LocalDB schon, deshalb im Quelltext gesucht) -- */
        var api = Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "..", "Api"));
        if (Directory.Exists(api))
        {
            var using_ = Directory.GetFiles(api, "*.cs", SearchOption.AllDirectories)
                .Where(f => !f.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}") && !f.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}"))
                .Where(f => File.ReadAllText(f).Contains("STRING_AGG(", StringComparison.OrdinalIgnoreCase)).Select(Path.GetFileName).ToList();
            check(using_.Count == 0, $"B1: no SQL in backend/Api uses STRING_AGG — found in {string.Join(", ", using_)}");
        }
        else Console.WriteLine("SessionLinkChecks: backend/Api not found from here — the STRING_AGG scan is skipped.");

        var connection = Phase0Db.Connection("SessionLinkChecks");
        if (connection is not null) await new Scenario(connection, check).RunAsync();
        Console.WriteLine($"SessionLinkChecks: {count} checks passed ({(connection is null ? "without" : "with")} database).");
    }

    /// <summary>Ein Hub, der nur mitschreibt, wer welche Gruppe verlässt.</summary>
    private sealed class FakeHub : IHubContext<CogitaHub>, IGroupManager
    {
        public readonly List<(string Connection, string Group)> Removed = [];
        public IHubClients Clients => throw new NotSupportedException("no clients in the checks");
        public IGroupManager Groups => this;
        public Task AddToGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task RemoveFromGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default)
        {
            Removed.Add((connectionId, groupName));
            return Task.CompletedTask;
        }
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> sessions = [];
        private readonly List<Guid> seats = [];
        private readonly List<Guid> roles = [];
        private readonly List<Guid> areas = [];

        private async Task<SqlConnection> OpenAsync()
        {
            var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            return c;
        }

        private async Task ExecAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, SYSDATETIMEOFFSET(), @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob));
            roles.Add(id);
            return id;
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, SYSDATETIMEOFFSET());
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', SYSDATETIMEOFFSET());
                """, ("@id", id), ("@name", name));
            areas.Add(id);
            return id;
        }

        /// <summary>Ein lebender Platz des Bereichs (ein Mensch ohne Konto, mit seinem Link) — mit Identität. Gibt den Link-Ausweis.</summary>
        private async Task<(Guid Id, string Token)> SeatAsync(Guid area)
        {
            var id = Guid.NewGuid();
            var token = $"p0-sessions-seat-{stamp}-{Guid.NewGuid():N}";
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area)
                VALUES (@id, @area, @token, @b, 1, SYSDATETIMEOFFSET(), @b);
                INSERT INTO app.seat_identity (access_id, wrap_public_key, sign_public_key, private_sealed, created_at)
                VALUES (@id, @b, @b, @b, SYSDATETIMEOFFSET());
                """, ("@id", id), ("@area", area), ("@token", SHA256.HashData(Encoding.UTF8.GetBytes(token))), ("@b", Blob));
            seats.Add(id);
            return (id, token);
        }

        /// <summary>Ein Code, den noch keine Sitzung hat.</summary>
        private async Task<string> FreeCodeAsync()
        {
            await using var c = await OpenAsync();
            while (true)
            {
                var code = RandomNumberGenerator.GetString("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);
                if (await Cogita.SessionByCodeAsync(c, code, CancellationToken.None) is null
                    && await new SqlCommand($"SELECT COUNT(*) FROM app.cogita_session WHERE join_code = N'{code}';", c).ExecuteScalarAsync() is 0) return code;
            }
        }

        private async Task<Guid> SessionAsync(Guid area, Guid? host, byte[]? hash, string? code, DateTimeOffset? joinUntil, DateTimeOffset? endsAt = null, string state = "running")
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.cogita_session (id, area_id, kind, state, epoch, host_role_id, join_sha256, join_code, ends_at, created_at, updated_at, join_until)
                VALUES (@id, @area, N'live', @state, 1, @host, @hash, @code, @ends, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET(), @until);
                """, ("@id", id), ("@area", area), ("@state", state), ("@host", (object?)host ?? DBNull.Value), ("@hash", (object?)hash ?? System.Data.SqlTypes.SqlBinary.Null),
                ("@code", (object?)code ?? DBNull.Value), ("@ends", (object?)endsAt ?? DBNull.Value), ("@until", (object?)joinUntil ?? DBNull.Value));
            sessions.Add(id);
            return id;
        }

        public async Task RunAsync()
        {
            try { await StepsAsync(); }
            finally { await CleanAsync(); }
        }

        private async Task StepsAsync()
        {
            var ct = CancellationToken.None;
            /* Der Dienst öffnet die Datenbank in diesen Prüfungen nie über Db (kein Keks): nur die Verbindung unten. */
            var db = new Db(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Api:ConnectionString"] = connectionString }).Build());
            var ctx = new DefaultHttpContext();
            await using var c = await OpenAsync();
            Cogita.Credentials Join(string join) => new(null, null, join);
            async Task<Cogita.Presence?> PresenceAsync(Guid session, Cogita.Credentials cred) => await Cogita.PresenceAsync(ctx, db, c, session, cred);

            var area = await AreaAsync($"p0-sessions-{stamp}");
            var host = await RoleAsync("person");
            var (seatId, seatToken) = await SeatAsync(area);
            var sessionKey = RandomNumberGenerator.GetBytes(32);
            var areaKey = RandomNumberGenerator.GetBytes(32);
            var code0 = await FreeCodeAsync();
            var sid = await SessionAsync(area, host, null, code0, null);
            var idText = Kernel.Ids.ToText(sid);
            var secret0 = Secret(sessionKey, idText, 0);
            await ExecAsync("UPDATE app.cogita_session SET join_sha256 = @h, join_until = @u WHERE id = @id;",
                ("@h", HashOf(secret0)), ("@u", Cogita.JoinUntilFrom(DateTimeOffset.UtcNow, 60)), ("@id", sid));

            /* 1. Vor dem Ende: mit Geheimnis und mit Code dabei; ein falsches Geheimnis nicht; der Platz als Mitglied. */
            check(await PresenceAsync(sid, Join(secret0)) is { ByJoin: true, Host: false, SeatId: null }, "session link: before join_until the secret lets in");
            check(await PresenceAsync(sid, Join($"code:{code0.ToLowerInvariant()}")) is { ByJoin: true }, "session link: before join_until the code lets in");
            check(await PresenceAsync(sid, Join(Secret(sessionKey, idText, 1))) is null, "session link: another secret does not");
            check(await Cogita.SessionByCodeAsync(c, code0, ct) is { } byCode && byCode.Id == sid && Cogita.JoinOpen(byCode, DateTimeOffset.UtcNow),
                "session link: /cogita/join finds the session while the code lives");
            check(await PresenceAsync(sid, new Cogita.Credentials(null, seatToken, null)) is { ByJoin: false, SeatId: { } s1 } && s1 == seatId,
                "session link: a seat of the area is a member");

            /* 2. „Zakończ link": gleich draußen — auch aus dem Raum (20 s) und dem Hub; der Platz bleibt, die Sitzung läuft weiter. */
            var hub = new FakeHub();
            Cogita.NoteLinkConnection(sid, $"conn-{stamp}-a");
            var roomBefore = await LiveRoom.PresenceAsync(ctx, db, c, sid, Join(secret0));
            check(roomBefore is { ByJoin: true }, "session link: the room lets the link in before its end");
            check(await Cogita.EndLinkRowAsync(c, sid, DateTimeOffset.UtcNow, ct), "end link: the link lived and ends now");
            await Cogita.DropLinkConnectionsAsync(hub, sid, ct);
            check(hub.Removed.Contains(($"conn-{stamp}-a", CogitaHub.All(sid))), "end link: who is in the hub only by the link leaves the session's group");
            check(await PresenceAsync(sid, Join(secret0)) is null && await PresenceAsync(sid, Join($"code:{code0}")) is null,
                "end link: neither the secret nor the code lets in any more");
            check(Cogita.StillIn(await LiveRoom.PresenceAsync(ctx, db, c, sid, Join(secret0)), Join(secret0)) is null,
                "end link: the room's 20 s of trust do not keep the link holder in");
            check(await Cogita.SessionByCodeAsync(c, code0, ct) is { } ended && !Cogita.JoinOpen(ended, DateTimeOffset.UtcNow), "end link: the code is found but no longer lives (410)");
            check(await PresenceAsync(sid, new Cogita.Credentials(null, seatToken, null)) is { SeatId: { } } && (await Cogita.SessionAsync(c, sid, ct))?.State == "running",
                "end link: members stay, the session goes on");
            check(!await Cogita.EndLinkRowAsync(c, sid, DateTimeOffset.UtcNow.AddMinutes(5), ct), "end link: a second time changes nothing (never later)");

            /* 3. „Nowy link": die nächste Runde — das alte Geheimnis und der alte Code sind wertlos, die neuen gelten. */
            var r0 = (await Cogita.SessionAsync(c, sid, ct))!;
            var secret1 = Secret(areaKey, idText, 1);
            var now = DateTimeOffset.UtcNow;
            check(!await Cogita.NewLinkRowAsync(c, r0, 2, HashOf(secret1), 30, now, ct) && !await Cogita.NewLinkRowAsync(c, r0, 0, HashOf(secret1), 30, now, ct),
                "new link: only the next round");
            check(!await Cogita.NewLinkRowAsync(c, r0, 1, null, 30, now, ct), "new link: a session with a link needs the new hash");
            check(await Cogita.NewLinkRowAsync(c, r0, 1, HashOf(secret1), 30, now, ct), "new link: made");
            check(!await Cogita.NewLinkRowAsync(c, r0, 1, HashOf(Secret(areaKey, idText, 9)), 30, now, ct), "new link: a second device with the old row loses (reads again)");
            var r1 = (await Cogita.SessionAsync(c, sid, ct))!;
            check(r1.JoinRound == 1 && r1.JoinCode is { Length: 6 } code1 && code1 != code0 && r1.JoinUntil is { } u1 && Math.Abs((u1 - now.AddMinutes(30)).TotalSeconds) < 1,
                "new link: round 1, a new code, the end now + 30 min");
            check(await PresenceAsync(sid, Join(secret0)) is null && await Cogita.SessionByCodeAsync(c, code0, ct) is null,
                "new link: the old secret and the old code are useless");
            check(await PresenceAsync(sid, Join(secret1)) is { ByJoin: true } && await PresenceAsync(sid, Join($"code:{r1.JoinCode}")) is { ByJoin: true },
                "new link: the new secret and the new code let in");
            check(await PresenceAsync(sid, Join(Secret(sessionKey, idText, 1))) is null,
                "new link: the new secret is not the one the old link's session key would give");

            /* 4. Die eine Grenze: mehr als 4 h gibt es nicht. */
            var secret2 = Secret(areaKey, idText, 2);
            now = DateTimeOffset.UtcNow;
            check(await Cogita.NewLinkRowAsync(c, r1, 2, HashOf(secret2), 100_000, now, ct)
                && (await Cogita.SessionAsync(c, sid, ct))?.JoinUntil is { } u2 && Math.Abs((u2 - now.Add(Cogita.JoinCeiling)).TotalSeconds) < 1,
                "new link: 4 h is the ceiling");

            /* 5. Sitzungen von vorher (ohne Ende): bis zum Takt offen, dann jetzt + 2 h; vorübergehende und ohne Link bleiben ohne. */
            var oldSecret = Secret(sessionKey, Kernel.Ids.ToText(Guid.Empty), 0);
            var old = await SessionAsync(area, host, HashOf(oldSecret + stamp), await FreeCodeAsync(), null);
            var noLink = await SessionAsync(area, host, null, null, null);
            var temporary = await SessionAsync(area, null, HashOf(oldSecret + stamp + "t"), null, null, endsAt: DateTimeOffset.UtcNow.AddHours(2));
            check(await PresenceAsync(old, Join(oldSecret + stamp)) is { ByJoin: true }, "old sessions: without an end the link still works (nothing breaks at once)");
            now = DateTimeOffset.UtcNow;
            check(await Cogita.GiveLinksAnEndAsync(c, now, ct) >= 1, "the clock: links without an end get one");
            async Task<DateTimeOffset?> UntilAsync(Guid s) => (await Cogita.SessionAsync(c, s, ct))?.JoinUntil;
            check(await UntilAsync(old) is { } uo && Math.Abs((uo - now.AddHours(2)).TotalSeconds) < 1, "the clock: now + 2 h");
            check(await UntilAsync(noLink) is null && await UntilAsync(temporary) is null, "the clock: not for sessions without a link, nor the temporary ones (0147)");
            check(await UntilAsync(sid) is { } stays && stays > DateTimeOffset.UtcNow.AddHours(3.9), "the clock: never changes an end that is set (never extended, never shortened)");

            /* 6. Von selbst um: der Takt nimmt die Verbindungen aus dem Hub; lebende Links bleiben. */
            await ExecAsync("UPDATE app.cogita_session SET join_until = DATEADD(minute, -1, SYSDATETIMEOFFSET()) WHERE id = @id;", ("@id", old));
            check(await PresenceAsync(old, Join(oldSecret + stamp)) is null, "session link: after join_until the secret is refused");
            Cogita.NoteLinkConnection(old, $"conn-{stamp}-old");
            Cogita.NoteLinkConnection(sid, $"conn-{stamp}-live");
            await Cogita.SweepLinkConnectionsAsync(c, hub, ct);
            check(hub.Removed.Contains(($"conn-{stamp}-old", CogitaHub.All(old))), "the clock: link holders leave the hub when the link ends by itself");
            check(!hub.Removed.Contains(($"conn-{stamp}-live", CogitaHub.All(sid))), "the clock: a living link keeps its connections");
            await Cogita.DropLinkConnectionsAsync(hub, sid, ct);

            /* 7. B1 — die Plätze mit ihren Epochen, ohne STRING_AGG. */
            await ExecAsync("""
                INSERT INTO app.cogita_session_key (session_id, access_id, epoch, key_sealed, sealed_at) VALUES (@s, @a, 1, @b, SYSDATETIMEOFFSET()), (@s, @a, 2, @b, SYSDATETIMEOFFSET());
                """, ("@s", sid), ("@a", seatId), ("@b", Blob));
            var (other, _) = await SeatAsync(area);
            var epochs = new Dictionary<Guid, string?>();
            await using (var cmd = new SqlCommand(Cogita.SeatEpochsSql, c))
            {
                cmd.Parameters.AddWithValue("@session", sid);
                cmd.Parameters.AddWithValue("@area", area);
                cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
                await using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync()) epochs[reader.GetGuid(0)] = reader.IsDBNull(2) ? null : reader.GetString(2);
            }
            check(epochs.TryGetValue(seatId, out var both) && both is not null && both.Split(',').Select(int.Parse).Order().SequenceEqual([1, 2]),
                "B1: a seat's epochs as one list (FOR XML PATH)");
            check(epochs.TryGetValue(other, out var none) && none is null, "B1: a seat without keys has none");
        }

        private async Task CleanAsync()
        {
            try
            {
                foreach (var s in sessions)
                    await ExecAsync("DELETE FROM app.cogita_session_key WHERE session_id = @id; DELETE FROM app.cogita_session_event WHERE session_id = @id; DELETE FROM app.cogita_session WHERE id = @id;", ("@id", s));
                foreach (var a in seats) await ExecAsync("DELETE FROM app.cogita_session_key WHERE access_id = @id; DELETE FROM app.seat_identity WHERE access_id = @id; DELETE FROM app.access WHERE id = @id;", ("@id", a));
                foreach (var a in areas) await ExecAsync("DELETE FROM app.area_epoch WHERE area_id = @id; DELETE FROM app.area WHERE id = @id;", ("@id", a));
                foreach (var r in roles) await ExecAsync("DELETE FROM app.role WHERE id = @id;", ("@id", r));
            }
            catch (SqlException e) { Console.WriteLine($"SessionLinkChecks: cleanup left rows ({e.Message})."); }
        }
    }
}
