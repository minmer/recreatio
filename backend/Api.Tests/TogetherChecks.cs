using Api;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.SqlClient;

/// <summary>
/// 2026-12-27 (0161, documentation/LITURGY.md, „Together") — ONE TEXT FOR EVERYBODY. Without a database: who may write what, how many devices, how often
/// they ask. With one (PHASE0_DB, a LocalDB): only the newest place stays, and the end takes the text with it. The rights over HTTP — an edition
/// without „live" is refused also for a changed request — are rehearsed with the whole app (`LITURGY.md`, „Checked").
/// </summary>
internal static class TogetherChecks
{
    public static async Task RunAsync(Action<bool, string> outer)
    {
        var count = 0;
        void check(bool condition, string message) { outer(condition, message); count++; }

        check(Cogita.TogetherEvery(0) == 5_000 && Cogita.TogetherEvery(50) == 5_000 && Cogita.TogetherEvery(100) == 10_000 && Cogita.TogetherEvery(500) == 30_000,
            "together: without a WebSocket every 5 s, 100 devices every 10 s, never slower than 30 s");
        check(Cogita.TogetherRefuses(false, [("place", true, false)]) is not null, "together: who follows sends nothing");
        check(Cogita.TogetherRefuses(true, [("text", true, false), ("door", true, false), ("place", true, false)]) is null, "together: the leader sends text, door and place");
        check(Cogita.TogetherRefuses(true, [("place", true, true)]) is not null && Cogita.TogetherRefuses(true, [("place", false, true)]) is not null, "together: nothing open");
        check(Cogita.TogetherRefuses(true, [("config", true, false)]) is not null && Cogita.TogetherRefuses(true, [("text", true, false), ("chat", true, false)]) is not null, "together: no other kind");

        /* 2026-12-28 — „Share by link": everybody at their own pace, and the sheet music beside the session. */
        var then = new DateTimeOffset(2026, 12, 28, 12, 0, 0, TimeSpan.Zero);
        check(Cogita.OwnPaceUntil(then, 7) == then.AddDays(7) && Cogita.OwnPaceUntil(then, 0) == then.AddDays(1) && Cogita.OwnPaceUntil(then, 4000) == then.AddDays(31), "link: a day to a month, never longer");
        check(Cogita.TogetherFits(0, 0, Cogita.MaxTogetherPiece) && !Cogita.TogetherFits(0, 0, Cogita.MaxTogetherPiece + 1) && !Cogita.TogetherFits(0, 0, 0)
            && !Cogita.TogetherFits(Cogita.MaxTogetherBytes, 3, 1) && !Cogita.TogetherFits(10, 1500, 10), "link: no piece too large, no link over its limit");
        var root = Path.Combine(Path.GetTempPath(), "together-checks-" + Guid.NewGuid().ToString("N"));
        try
        {
            var (one, two, file) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
            foreach (var s in new[] { one, two }) Directory.CreateDirectory(Cogita.TogetherFolder(root, s));
            for (var n = 0; n < 3; n++) File.WriteAllBytes(Cogita.TogetherPiecePath(root, one, file, n), new byte[100 + n]);
            File.WriteAllBytes(Cogita.TogetherPiecePath(root, one, file, 3) + ".x.tmp", new byte[999]);
            check(Cogita.TogetherHolds(root, one) == (303, 3) && Cogita.TogetherHolds(root, one, Cogita.TogetherPiecePath(root, one, file, 1)) == (202, 2) && Cogita.TogetherHolds(root, Guid.NewGuid()) == (0, 0), "link: what it holds, without what is halfway and what is replaced");
            Cogita.DropTogetherFiles(root, one);
            check(!Directory.Exists(Cogita.TogetherFolder(root, one)) && Directory.Exists(Cogita.TogetherFolder(root, two)), "link: its end takes its own pages, nobody else's");
        }
        finally { if (Directory.Exists(root)) Directory.Delete(root, recursive: true); }

        var room = Guid.NewGuid();
        var long_ = TimeSpan.FromSeconds(150);
        check(LiveRoom.Admit(room, "a", 2, long_) && LiveRoom.Admit(room, "b", 2, long_) && !LiveRoom.Admit(room, "c", 2, long_), "together: the third of two is refused");
        check(LiveRoom.Admit(room, "a", 2, long_), "together: whoever is here stays");
        LiveRoom.Leave(room, "b");
        check(LiveRoom.Admit(room, "c", 2, long_) && !LiveRoom.Admit(room, "b", 2, long_), "together: a place that was left is free");
        var many = Guid.NewGuid();
        var let = 0;
        Parallel.For(0, 400, i => { if (LiveRoom.Admit(many, $"d{i}", 30, long_)) Interlocked.Increment(ref let); });
        check(let == 30, "together: 400 at the same moment, 30 places, 30 come in");
        LiveRoom.Close(room); LiveRoom.Close(many);

        var connection = Phase0Db.Connection("TogetherChecks");
        if (connection is not null) await StepsAsync(connection, check);
        Console.WriteLine($"TogetherChecks: {count} checks passed ({(connection is null ? "without" : "with")} database).");
    }

    private sealed class SilentHub : IHubContext<CogitaHub>, IGroupManager
    {
        public IHubClients Clients => throw new NotSupportedException("no clients in the checks");
        public IGroupManager Groups => this;
        public Task AddToGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task RemoveFromGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default) => Task.CompletedTask;
    }

    private static async Task StepsAsync(string connectionString, Action<bool, string> check)
    {
        var ct = CancellationToken.None;
        await using var c = new SqlConnection(connectionString);
        await c.OpenAsync();
        async Task<int> SqlAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return await cmd.ExecuteScalarAsync() is int n ? n : 0;
        }
        var area = Guid.NewGuid();
        var host = Guid.NewGuid();
        byte[] blob = [1, 2, 3, 4, 5, 6, 7, 8];
        await SqlAsync("""
            INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@a, N'zz-together', 1, SYSDATETIMEOFFSET());
            INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@a, 1, N'initial', SYSDATETIMEOFFSET());
            INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
            VALUES (@h, N'person', @b, @b, SYSDATETIMEOFFSET(), @b, @b, @b);
            """, ("@a", area), ("@h", host), ("@b", blob));
        async Task<Guid> SessionAsync(int minutes, int agoHours = 0, bool own = false)
        {
            var id = Guid.NewGuid();
            await SqlAsync("""
                INSERT INTO app.cogita_session (id, area_id, kind, state, epoch, host_role_id, join_sha256, created_at, updated_at, join_until, max_devices, ends_at)
                VALUES (@id, @a, N'together', N'lobby', 1, @h, @hash, DATEADD(hour, -@ago, SYSDATETIMEOFFSET()), SYSDATETIMEOFFSET(), DATEADD(minute, @m, SYSDATETIMEOFFSET()), 7, CASE WHEN @own = 1 THEN DATEADD(minute, @m, SYSDATETIMEOFFSET()) END);
                """, ("@ago", agoHours), ("@own", own ? 1 : 0), ("@id", id), ("@a", area), ("@h", host), ("@hash", System.Security.Cryptography.RandomNumberGenerator.GetBytes(32)), ("@m", minutes));
            return id;
        }
        Task<int> EventsAsync(Guid s, string kind) => SqlAsync("SELECT COUNT(*) FROM app.cogita_session_event WHERE session_id = @s AND kind = @k;", ("@s", s), ("@k", kind));
        async Task<List<Cogita.EventRow>> PutAsync(Guid s, params string[] kinds)
        {
            var rows = await Cogita.AppendAsync(c, s, kinds.Select(k => (Guid.NewGuid(), k, (Guid?)host, (Guid?)null, (Guid?)null, 1, (byte[]?)blob, (string?)null)).ToList(), ct);
            await Cogita.KeepNewestAsync(c, s, rows, ct);
            return rows;
        }
        var live = await SessionAsync(60);
        var over = await SessionAsync(-1);
        var week = await SessionAsync(7 * 24 * 60, 48, own: true);
        var stale = await SessionAsync(60, 6);
        var halfway = await SessionAsync(7 * 24 * 60, 4, own: true);
        var library = Guid.NewGuid();
        var (scoreOpen, scoreShut, edition) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        try
        {
            /* The guard: a score like an edition, and a link for days only for who writes. */
            await SqlAsync("INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind) VALUES (@l, @a, 1, @b, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET(), N'liturgy');", ("@l", library), ("@a", area), ("@b", blob));
            foreach (var (id, kind) in new[] { (scoreOpen, "work"), (scoreShut, "work"), (edition, "lit_edition") })
                await SqlAsync("INSERT INTO app.library_entry (id, library_id, kind, epoch, version, created_at, updated_at, sealed) VALUES (@i, @l, @k, 1, 1, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET(), @b);", ("@i", id), ("@l", library), ("@k", kind), ("@b", blob));
            foreach (var id in new[] { scoreOpen, edition }) await SqlAsync("INSERT INTO app.library_live (entry_id, devices, granted_at) VALUES (@i, 12, SYSDATETIMEOFFSET());", ("@i", id));
            async Task<int> GateAsync(string right, bool own, params Guid[] texts)
            {
                await SqlAsync("""
                    INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                    VALUES (NEWID(), @r, N'area', @a, @c, @r, @b, SYSDATETIMEOFFSET(), DATEADD(day, 700, SYSDATETIMEOFFSET()));
                    """, ("@a", area), ("@r", host), ("@c", right), ("@b", blob));
                var caller = new Caller(Guid.NewGuid(), [new Workspace.RoleRow(host, "person", true, 0)]);
                var said = await Cogita.TogetherGateAsync(c, caller, texts.Select(t => t.ToString()).ToList(), own, ct);
                await SqlAsync("DELETE FROM app.certificate WHERE scope_id = @a;", ("@a", area));
                return said.Status;
            }
            check(await GateAsync("read", false, scoreOpen, edition) == 200, "link: who reads leads with an opened score and an opened edition");
            check(await GateAsync("read", true, scoreOpen, edition) == 403 && await GateAsync("write", true, scoreOpen, edition) == 200, "link: for days only who writes in the collection");
            check(await GateAsync("write", true, scoreOpen, scoreShut) == 403 && await GateAsync("write", false, scoreShut) == 403, "link: a score nobody opened is refused, also to who writes");
            check(await GateAsync("write", false, Guid.NewGuid()) == 403 && await GateAsync("write", false) == 400, "link: nothing unknown, not nothing");

            await PutAsync(live, "text", "text", "text", "door", "place");
            for (var i = 0; i < 12; i++) await PutAsync(live, "place");
            check(await EventsAsync(live, "text") == 3 && await EventsAsync(live, "door") == 1 && await EventsAsync(live, "place") == 1, "together: all pieces of the text, and of the places only the newest");
            await PutAsync(live, "text", "text");
            check(await EventsAsync(live, "text") == 2, "together: a new text replaces the old one");
            await PutAsync(over, "text", "place"); await PutAsync(week, "text"); await PutAsync(stale, "text");
            var hub = new SilentHub();
            check(await Cogita.SweepTogetherAsync(c, hub, ct) >= 1, "together: the clock ends what has passed its time");
            check(await Cogita.SessionAsync(c, over, ct) is null && await EventsAsync(over, "text") == 0, "together: nothing of it is left");
            check(await Cogita.SessionAsync(c, live, ct) is { State: "lobby" }, "together: another one goes on");
            check(await Cogita.SessionAsync(c, week, ct) is { State: "lobby" } && await Cogita.SessionAsync(c, stale, ct) is null, "link: after two days the own-pace link stands, a led one of six hours does not");
            check(await Cogita.SessionAsync(c, halfway, ct) is null, "link: one whose text never came is taken away");
            await Cogita.EndTogetherAsync(c, hub, (await Cogita.SessionAsync(c, live, ct))!, ct);
            check(await Cogita.SessionAsync(c, live, ct) is null && await EventsAsync(live, "text") == 0 && await EventsAsync(live, "place") == 0, "together: „End\" leaves nothing behind");
        }
        finally
        {
            await SqlAsync("""
                DELETE FROM app.cogita_session_event WHERE session_id IN (@x, @y, @w, @z, @v); DELETE FROM app.cogita_session WHERE id IN (@x, @y, @w, @z, @v);
                DELETE FROM app.library_live WHERE entry_id IN (SELECT id FROM app.library_entry WHERE library_id = @l); DELETE FROM app.library_entry WHERE library_id = @l; DELETE FROM app.library WHERE id = @l;
                DELETE FROM app.area_epoch WHERE area_id = @a; DELETE FROM app.area WHERE id = @a; DELETE FROM app.role WHERE id = @h;
                """, ("@x", live), ("@y", over), ("@w", week), ("@z", stale), ("@v", halfway), ("@l", library), ("@a", area), ("@h", host));
        }
    }
}
