using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

/// <summary>
/// 2026-12-30 — THE CHECK OF THE SIGNED RECORD (PEOPLE-AND-GROUPS.md §15.4; backend/Api/Record).
///
/// <para><b>Without a database:</b> the fingerprint (order, moment, prefixes), the file of the second place, when a run is due.</para>
///
/// <para>
/// <b>With a database</b> (<see cref="Phase0Db"/>, never production): chains of both kinds with real keys; an entry is
/// changed, one is missing in the middle, the end is missing, a whole chain is missing — each is found. What comes after a
/// finding is compared as well. Growth, a restored backup, a second place that is missing or damaged, a clock that was
/// ahead, keys, and 20,000 chains (<c>RECORD_CHAINS</c>) for time and memory.
/// The checks look only at their own chains; the rows are removed at the end.
/// </para>
/// </summary>
internal static class RecordChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        Pure(check);

        var connection = Phase0Db.Connection("RecordChecks");
        if (connection is null) return;
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        try { await new Scenario(connection, check).RunAsync(); }
        finally { Environment.SetEnvironmentVariable("API_CONNECTION", before); }
    }

    /* -- Without a database ----------------------------------------------------------------------------------------- */

    private static void Pure(Action<bool, string> check)
    {
        var (a, b) = (Guid.NewGuid(), Guid.NewGuid());
        check(!RecordSeal.Tag("page", a).SequenceEqual(RecordSeal.Tag("menu", a)) && !RecordSeal.Tag("page", a).SequenceEqual(RecordSeal.Tag("page", b)),
            "seal: every chain has a fingerprint of its own");

        static byte[] Row(string? x, string? y) { using var r = new RecordSeal.Row(); return r.Add(x).Add(y).Done(); }
        check(!Row("ab", "c").SequenceEqual(Row("a", "bc")) && !Row(null, "a").SequenceEqual(Row("", "a")),
            "seal: columns do not run into each other, and nothing is not the same as empty");

        static byte[] RootOf(params (byte[] Tag, long N, byte[] Running)[] chains)
        {
            using var r = new RecordSeal.Root();
            foreach (var c in chains) r.Add(c.Tag, c.N, c.Running);
            return r.Done();
        }
        var (ta, tb, h) = (RecordSeal.Tag("page", a), RecordSeal.Tag("page", b), new byte[32]);
        check(RootOf((ta, 1, h), (tb, 0, h)).SequenceEqual(RootOf((ta, 1, h))), "seal: a chain without an entry at that moment adds nothing");
        check(!RootOf((ta, 1, h), (tb, 1, h)).SequenceEqual(RootOf((tb, 1, h), (ta, 1, h))) && !RootOf((ta, 2, h)).SequenceEqual(RootOf((ta, 1, h))),
            "seal: order and number are part of it");

        var zone = Zones.Find(Zones.Home)!;
        DateTimeOffset T(string text) => DateTimeOffset.Parse(text);
        check(RecordWatch.Due(T("2026-12-30T12:00:00Z"), null, zone), "when: never done is due");
        check(!RecordWatch.Due(T("2026-12-30T12:00:00Z"), T("2026-12-30T02:12:00Z"), zone), "when: done today at 3:12 — not again");
        check(!RecordWatch.Due(T("2026-12-31T02:05:00Z"), T("2026-12-30T02:12:00Z"), zone), "when: not before 3:10");
        check(RecordWatch.Due(T("2026-12-31T02:11:00Z"), T("2026-12-30T02:12:00Z"), zone), "when: the next day at 3:11 it is due");
        check(RecordWatch.Due(T("2026-12-31T09:00:00Z"), T("2026-12-30T10:00:00Z"), zone), "when: a service that slept at night does it in the morning");
        check(RecordWatch.Due(T("2026-07-01T01:11:00Z"), T("2026-06-30T12:00:00Z"), zone) && !RecordWatch.Due(T("2026-07-01T01:09:00Z"), T("2026-06-30T12:00:00Z"), zone),
            "when: 3:10 is 3:10 in summer too");

        /* The file. */
        var folder = Path.Combine(Path.GetTempPath(), "zz-record-" + Guid.NewGuid().ToString("N"));
        try
        {
            check(RecordState.Load(folder, out var bad) is null && bad == Trouble.None, "file: none is not a damaged one");
            var state = new RecordState { Since = T("2026-12-01T03:10:00Z") };
            state.Chains[ChainTag.Of(ta)] = new KeptChain("page", 2, 2, ta[..16], 0, [1, 2, 3, 4, 5, 6]);
            state.Lost[ChainTag.Of(tb)] = [new KeptChain("page", 1, 1, tb[..16], 0, [7, 8, 9]), new KeptChain("page", 2, 2, tb[..16], 0, [7, 8, 9, 1, 2, 3])];
            state.Held["k"] = new RecordCheck.Finding("k", "late", "page", ChainTag.Of(ta).ToString(), 2, 1, 2);
            state.Notices.Add(new Notice("new", T("2026-12-01T03:10:00Z")));
            state.Seals.Add(new Seal(T("2026-12-01T03:00:00.123Z"), Crypto.ToHex(h), 1, 2, null));
            state.Save(folder);
            state.Save(folder);
            var back = RecordState.Load(folder, out bad);
            check(back is not null && back.Seals[0] == state.Seals[0] && back.Chains[ChainTag.Of(ta)].Trail.SequenceEqual(new byte[] { 1, 2, 3, 4, 5, 6 })
                  && back.Lost[ChainTag.Of(tb)].Select(l => l.Count).SequenceEqual([1, 2]) && back.Held["k"] == state.Held["k"] && back.Notices[0] == state.Notices[0]
                  && back.Waiting == 1, "file: comes back as it went");
            var text = File.ReadAllText(Path.Combine(folder, RecordState.File));
            check(!text.Contains(Ids.ToText(a)) && !text.Contains(a.ToString("N")), "file: no id of a thing in it");

            File.WriteAllText(Path.Combine(folder, RecordState.File), text.Replace("\"page.", "\"pagf."));
            check(RecordState.Load(folder, out bad) is not null && bad == Trouble.Older, "file: a changed one is not believed; the one before is used, and that is said");
            var good = File.ReadAllText(Path.Combine(folder, RecordState.Earlier));
            RecordState.PutAside(folder, T("2026-12-02T03:10:00Z"));
            check(!File.Exists(Path.Combine(folder, RecordState.File)) && Directory.GetFiles(folder, "unreadable-*").Length == 1, "file: the damaged one is put aside, the good one stays");
            state.Save(folder);
            check(File.ReadAllText(Path.Combine(folder, RecordState.Earlier)) == good && RecordState.Load(folder, out bad) is not null && bad == Trouble.None,
                "file: the next state is written beside the good one, not over it");
            File.Delete(Path.Combine(folder, RecordState.File));
            check(RecordState.Load(folder, out bad) is not null && bad == Trouble.Older, "file: the newest one missing is said as well");
            File.WriteAllText(Path.Combine(folder, RecordState.Earlier), "x");
            check(RecordState.Load(folder, out bad) is null && bad == Trouble.Unreadable, "file: both unreadable is said, not taken for a new beginning");
        }
        finally { if (Directory.Exists(folder)) Directory.Delete(folder, true); }

        /* A year of seals stays small. */
        var long1 = new RecordState { Since = T("2026-01-01T03:10:00Z") };
        for (var d = 0; d < 800; d++)
        {
            var at = T("2026-01-01T03:00:00Z").AddDays(d);
            var run = new RecordCheck.Outcome
            {
                Until = at, Root = h, Chains = 1, Entries = 1, Unchecked = 0, Findings = [], Found = 0, Known = 0, State = [], Lost = [], Held = [],
                Then = long1.Seals.ToList()
            };
            long1 = RecordState.After(long1, run, at, 1, "new");
        }
        check(long1.Seals.Count is > 45 and < 60 && long1.Seals[^1].At == T("2026-01-01T03:00:00Z").AddDays(799), "seals: a month of days and two years of months");
    }

    /* -- With a database -------------------------------------------------------------------------------------------- */

    private sealed record Key(Guid Id, RSA Rsa);

    /// <summary>What was written to the log as an error.</summary>
    private sealed class Lines : ILogger<RecordWatch>
    {
        public readonly List<Exception?> Errors = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (logLevel >= LogLevel.Error) Errors.Add(exception);
        }
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset start = DateTimeOffset.UtcNow.AddDays(-20);
        private readonly List<Guid> things = [];
        private readonly List<Guid> roles = [];
        private Key root = null!, leader = null!;
        private static readonly RecordCheck.Settings Fast = new() { Rest = _ => TimeSpan.Zero };

        private async Task<int> ExecAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c) { CommandTimeout = 300 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return await cmd.ExecuteNonQueryAsync();
        }

        /// <summary>A change past the service: the trigger off, the change, the trigger on.</summary>
        private Task<int> TamperAsync(string sql, params (string Name, object Value)[] args) =>
            ExecAsync($"ALTER TABLE app.change DISABLE TRIGGER tr_change_append_only; {sql}; ALTER TABLE app.change ENABLE TRIGGER tr_change_append_only;", args);

        private async Task<Key> RoleAsync(string kind)
        {
            var key = new Key(Guid.NewGuid(), RSA.Create(2048));
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @spki, @at, @b, @b, @b);
                """, ("@id", key.Id), ("@kind", kind), ("@b", new byte[] { 1, 2, 3, 4 }), ("@spki", key.Rsa.ExportSubjectPublicKeyInfo()), ("@at", start.AddDays(-1)));
            roles.Add(key.Id);
            return key;
        }

        private async Task<(byte[]? Link, int Seq)> EndAsync(string kind, Guid thing)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SELECT TOP 1 chain_sha256, seq FROM app.change WHERE thing_kind = @k AND thing_id = @t ORDER BY seq DESC;", c);
            cmd.Parameters.AddWithValue("@k", kind);
            cmd.Parameters.AddWithValue("@t", thing);
            await using var r = await cmd.ExecuteReaderAsync();
            return await r.ReadAsync() ? ((byte[])r[0], r.GetInt32(1)) : (null, 0);
        }

        /// <summary>One entry as the service writes it: a page with one signature, a role with two.</summary>
        private async Task WriteAsync(string kind, Guid thing, DateTimeOffset at, int salt, Key? by = null, Key? signed = null)
        {
            by ??= root;
            var (previous, last) = await EndAsync(kind, thing);
            var (record, act) = kind == "role"
                ? (new RoleActRecord { Act = "rename", RoleId = thing, Subject = "name:" + salt, At = at.ToUnixTimeSeconds(), SignerRoleId = leader.Id, ByRoleId = by.Id }.Bytes(), "rename")
                : (new ChangeRecord { Act = "page-text", Thing = kind + ":zz-rec", RoleId = leader.Id, ByRoleId = by.Id, Body = ChangeRecord.BodyOf([.. thing.ToByteArray(), .. BitConverter.GetBytes(salt)]), At = at.ToUnixTimeSeconds() }.Bytes(), "page-text");
            var hash = SHA256.HashData(record);
            await ExecAsync("""
                INSERT INTO app.change (id, thing_kind, thing_id, seq, act, role_id, by_role_id, record, record_sha256, role_signature, by_signature, prev_sha256, chain_sha256, at)
                VALUES (NEWID(), @k, @t, @seq, @act, @role, @by, @rec, @hash, CAST(@rs AS varbinary(1024)), @bs, CAST(@prev AS varbinary(32)), @chain, @at);
                """, ("@k", kind), ("@t", thing), ("@seq", last + 1), ("@act", act), ("@role", leader.Id), ("@by", by.Id), ("@rec", record), ("@hash", hash),
                ("@rs", kind == "role" ? LedgerEntry.Sign(leader.Rsa, hash) : new System.Data.SqlTypes.SqlBinary(null)), ("@bs", LedgerEntry.Sign((signed ?? by).Rsa, hash)),
                ("@prev", new System.Data.SqlTypes.SqlBinary(previous)), ("@chain", Roles.ChainOf(previous, hash)), ("@at", at));
        }

        private async Task<Guid> ChainAsync(string kind, int entries, int daysIn = 0)
        {
            var thing = kind == "role" ? (await RoleAsync("group")).Id : Guid.NewGuid();
            things.Add(thing);
            for (var i = 0; i < entries; i++) await WriteAsync(kind, thing, start.AddDays(daysIn).AddMinutes(i), i);
            return thing;
        }

        /// <summary>Links (and numbers) that fit the entries that are there.</summary>
        private async Task RelinkAsync(string kind, Guid thing, bool renumber)
        {
            var rows = new List<(Guid Id, byte[] Hash)>();
            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                await using var cmd = new SqlCommand("SELECT id, record_sha256 FROM app.change WHERE thing_kind = @k AND thing_id = @t ORDER BY seq;", c);
                cmd.Parameters.AddWithValue("@k", kind);
                cmd.Parameters.AddWithValue("@t", thing);
                await using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync()) rows.Add((r.GetGuid(0), (byte[])r[1]));
            }
            byte[]? previous = null;
            for (var i = 0; i < rows.Count; i++)
            {
                var chain = Roles.ChainOf(previous, rows[i].Hash);
                await TamperAsync($"UPDATE app.change SET prev_sha256 = CAST(@p AS varbinary(32)), chain_sha256 = @c {(renumber ? ", seq = @s" : "")} WHERE id = @id",
                    ("@p", new System.Data.SqlTypes.SqlBinary(previous)), ("@c", chain), ("@s", i + 1), ("@id", rows[i].Id));
                previous = chain;
            }
        }

        private async Task<RecordCheck.Outcome> LookAsync(RecordState? kept, DateTimeOffset until, RecordCheck.Settings? settings = null)
        {
            await using var c = await db.OpenAsync();
            return await RecordCheck.RunAsync(c, kept, until, [.. kept?.Seals.Select(s => s.At) ?? []], settings ?? Fast, CancellationToken.None);
        }

        private static string TagOf(string kind, Guid thing) => ChainTag.Of(RecordSeal.Tag(kind, thing)).ToString();

        /// <summary>The findings about this one chain, as "what@entry".</summary>
        private static string About(RecordCheck.Outcome run, string kind, Guid thing) =>
            string.Join(' ', run.Findings.Where(f => f.Tag == TagOf(kind, thing)).Select(f => $"{f.What}@{f.Seq}"));

        public async Task RunAsync()
        {
            root = await RoleAsync("account");
            leader = await RoleAsync("group");
            try
            {
                await FindingsAsync();
                await AfterFindingAsync();
                await LedgerAsync();
                await KeysAsync();
                await PlaceAsync();
                await ClockAsync();
                await BackupAsync();
                await ManyAsync();
            }
            finally
            {
                foreach (var thing in things) await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", thing));
                foreach (var role in roles) await ExecAsync("DELETE FROM app.role WHERE id = @t;", ("@t", role));
            }
        }

        /* -- The four, for a page (one signature) and a role (two) ---------------------------------------------------- */

        private async Task FindingsAsync()
        {
            foreach (var kind in new[] { "page", "role" })
            {
                var names = new[] { "calm", "growing", "changed", "changed-relinked", "signature", "middle", "middle-relinked", "end", "gone", "columns", "replaced", "exchanged" };
                var chains = new Dictionary<string, Guid>();
                foreach (var name in names) chains[name] = await ChainAsync(kind, 5);
                var seen = start.AddDays(1);

                var first = await LookAsync(null, seen);
                check(names.All(n => About(first, kind, chains[n]) == ""), $"{kind}: untouched chains are in order on the first run");
                var kept = RecordState.After(null, first, seen, 1, "new");
                check(names.All(name => kept.Chains.ContainsKey(ChainTag.Of(RecordSeal.Tag(kind, chains[name])))), $"{kind}: every chain is kept");
                /* Other checks may have left broken chains on this database: here only a clean state is wanted. */
                if (first.Found > 0) kept.Accept(seen);

                Guid Of(string name) => chains[name];
                await WriteAsync(kind, Of("growing"), start.AddDays(2), 77);
                var newborn = await ChainAsync(kind, 2, 2);

                /* 1 — an entry changed. */
                await TamperAsync("UPDATE app.change SET record = @r WHERE thing_id = @t AND seq = 3", ("@r", Encoding.UTF8.GetBytes("{}")), ("@t", Of("changed")));
                var nothing = Encoding.UTF8.GetBytes($"{{\"kind\":\"{kind}-{Of("changed-relinked")}\"}}");
                var other = SHA256.HashData(nothing);
                await TamperAsync("UPDATE app.change SET record = @r, record_sha256 = @h WHERE thing_id = @t AND seq = 3",
                    ("@r", nothing), ("@h", other), ("@t", Of("changed-relinked")));
                await RelinkAsync(kind, Of("changed-relinked"), false);
                await TamperAsync("UPDATE app.change SET by_signature = @s WHERE thing_id = @t AND seq = 2", ("@s", new byte[256]), ("@t", Of("signature")));
                await TamperAsync("UPDATE app.change SET by_role_id = @x WHERE thing_id = @t AND seq = 4", ("@x", leader.Id), ("@t", Of("columns")));

                /* 2 — one taken out of the middle. */
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq = 3", ("@t", Of("middle")));
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq = 3", ("@t", Of("middle-relinked")));
                await RelinkAsync(kind, Of("middle-relinked"), true);

                /* 3 — the end cut off; 4 — the whole chain. */
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq > 3", ("@t", Of("end")));
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", Of("gone")));

                /* Another last entry, signed with another key. */
                using var foreign = RSA.Create(2048);
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq = 5", ("@t", Of("replaced")));
                await WriteAsync(kind, Of("replaced"), start.AddMinutes(4), 99, signed: new Key(Guid.Empty, foreign));

                /* Another last entry, signed with the right key. */
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq = 5", ("@t", Of("exchanged")));
                await WriteAsync(kind, Of("exchanged"), start.AddMinutes(4), 98);

                var run = await LookAsync(kept, start.AddDays(3));
                string A(string name) => About(run, kind, Of(name));
                check(A("calm") == "" && A("growing") == "" && About(run, kind, newborn) == "", $"{kind}: growth and a new chain are no finding");
                check(A("changed") == "changed@3", $"{kind}: 1 — an entry changed: found, from entry 3 ({A("changed")})");
                check(A("changed-relinked") == "changed@3", $"{kind}: 1 — changed and everything after it reckoned anew: found, entry 3 ({A("changed-relinked")})");
                check(A("signature") == "signature@2", $"{kind}: 1 — another signature: found, entry 2 ({A("signature")})");
                check(A("columns") == "changed@4", $"{kind}: 1 — columns that say something else than the signed bytes: found, entry 4 ({A("columns")})");
                check(A("middle") == "missing@3", $"{kind}: 2 — one out of the middle: found, entry 3 ({A("middle")})");
                check(A("middle-relinked") == "other@3", $"{kind}: 2 — out of the middle, renumbered and relinked: found, from entry 3 ({A("middle-relinked")})");
                check(A("end") == "cut@4", $"{kind}: 3 — the end cut off: found, from entry 4 ({A("end")})");
                check(A("gone") == "gone@1", $"{kind}: 4 — a whole chain gone: found ({A("gone")})");
                check(A("replaced") == "signature@5", $"{kind}: another last entry, another key: found, entry 5 ({A("replaced")})");
                check(A("exchanged") == "other@5", $"{kind}: another last entry: found, entry 5 ({A("exchanged")})");
                check(run.Then[0].Root != kept.Seals[0].Root, $"{kind}: the one fingerprint of that day does not fit any more");

                /* Once more, with the state after it: the findings stay until the operator says that they are known. */
                var after = RecordState.After(kept, run, start.AddDays(3), 1, "new");
                check(!after.Last!.EndsEarlier && after.Seals.Count == 1, $"{kind}: this is not taken for a restored backup, and no new seal is made");
                var again = await LookAsync(after, start.AddDays(4));
                check(again.Found == run.Found, $"{kind}: the next run says the same again ({again.Found})");
                await using (var c = await db.OpenAsync())
                {
                    var told = await RecordCheck.ThingsAsync(c, [TagOf(kind, Of("gone"))], CancellationToken.None);
                    check(kind == "page" ? told.Count == 0 : told.Values.Single()!.Id == Ids.ToText(Of("gone")),
                        $"{kind}: a chain that is gone is named by its thing, if that is still there");
                }
                var accepted = RecordState.After(after, again, start.AddDays(4), 1, "new");
                accepted.Accept(start.AddDays(5));
                var calm = await LookAsync(accepted, start.AddDays(6));
                check(names.All(n => About(calm, kind, Of(n)) == "") && calm.Known > 0, $"{kind}: marked as known, they are counted and not found again");
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq = 5", ("@t", Of("signature")));
                check(About(await LookAsync(accepted, start.AddDays(6)), kind, Of("signature")) == "cut@5", $"{kind}: something new in a chain with a known finding is found");
            }
        }

        /* -- After a finding, and after "I know about this" ------------------------------------------------------------------- */

        private async Task AfterFindingAsync()
        {
            async Task<RecordState> Next(RecordState? k, double day) => RecordState.After(k, await LookAsync(k, start.AddDays(day)), start.AddDays(day), 1);
            async Task<RecordState> Clean(double day)
            {
                var k = await Next(null, day);
                if (k.Last!.Found > 0) k.Accept(start.AddDays(day));
                return k;
            }
            string Of(RecordState s, Guid t) => string.Join(' ', s.Last!.Findings.Where(f => f.Tag == TagOf("page", t)).Select(f => $"{f.What}@{f.Seq}:{f.Was}-{f.Now}"));
            Task Without(Guid t, int after) => TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq > @n", ("@t", t), ("@n", after));

            /* The end is missing, known, the chain grows to the same length, the end is missing again. */
            var a = await ChainAsync("page", 5);
            var k = await Clean(1);
            await Without(a, 3);
            k = await Next(k, 2);
            check(Of(k, a) == "cut@4:5-3", $"after: the end missing ({Of(k, a)})");
            k.Accept(start.AddDays(2));
            await WriteAsync("page", a, start.AddDays(2.5), 501);
            await WriteAsync("page", a, start.AddDays(2.6), 502);
            k = await Next(k, 3);
            check(k.Last!.Found == 0 && k.Seals[^1].At == start.AddDays(3), "after: known, and grown since — in order");
            await Without(a, 3);
            k = await Next(k, 4);
            check(Of(k, a) == "cut@4:5-3" && k.Last!.Missing == 2, $"after: the same end missing again is a new finding ({Of(k, a)}, {k.Last!.Missing})");
            k = await Next(k, 4.1);
            check(Of(k, a) == "cut@4:5-3", "after: and it stays until the operator knows");

            /* While one finding is open the chain is compared on. */
            await WriteAsync("page", a, start.AddDays(4.2), 503);
            await WriteAsync("page", a, start.AddDays(4.3), 504);
            await WriteAsync("page", a, start.AddDays(4.4), 505);
            k = await Next(k, 4.5);
            check(Of(k, a) == "other@4:5-6", $"after: open, and grown: still one finding ({Of(k, a)})");
            await Without(a, 4);
            k = await Next(k, 4.6);
            check(k.Last!.Findings.Any(f => f is { What: "cut", Seq: 5, Was: 6, Now: 4 }) && k.Last.Found == 2, $"after: open, grown, and the end missing: both are said ({Of(k, a)})");
            await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", a));
            k = await Next(k, 4.7);
            check(k.Last!.Findings.Count(f => f.What == "gone") == 3, $"after: open, and then the whole chain missing ({Of(k, a)})");
            k.Accept(start.AddDays(4.7));
            check((await Next(k, 4.8)).Last!.Found == 0, "after: known, and quiet");

            /* A new chain with a finding, then the whole chain missing. */
            var b = Guid.NewGuid();
            things.Add(b);
            k = await Clean(5);
            using var another = RSA.Create(2048);
            await WriteAsync("page", b, start.AddDays(5.5), 1);
            await WriteAsync("page", b, start.AddDays(5.6), 2, signed: new Key(Guid.Empty, another));
            k = await Next(k, 6);
            check(Of(k, b) == "signature@2:0-2", $"after: a new chain with a finding ({Of(k, b)})");
            await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", b));
            k = await Next(k, 7);
            check(Of(k, b) == "gone@1:2-0", $"after: and then missing as a whole ({Of(k, b)})");

            /* The same when it had its finding at the very first look. */
            var c = Guid.NewGuid();
            things.Add(c);
            await WriteAsync("page", c, start.AddDays(7), 1);
            await WriteAsync("page", c, start.AddDays(7).AddMinutes(1), 2, signed: new Key(Guid.Empty, another));
            k = await Next(null, 7.5);
            check(Of(k, c) == "signature@2:0-2", "after: a finding at the first look");
            await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", c));
            check(Of(await Next(k, 7.6), c) == "gone@1:2-0", "after: the first look knows every chain, also one with a finding");

            /* Entries that come back: nothing is missing any more. */
            var d = await ChainAsync("page", 3);
            k = await Clean(8);
            await ExecAsync("SELECT * INTO #kept FROM app.change WHERE thing_id = @t AND seq = 3; ALTER TABLE app.change DISABLE TRIGGER tr_change_append_only; DELETE FROM app.change WHERE thing_id = @t AND seq = 3; ALTER TABLE app.change ENABLE TRIGGER tr_change_append_only; SELECT * INTO app.zz_record_kept FROM #kept;", ("@t", d));
            try
            {
                k = await Next(k, 8.1);
                check(Of(k, d) == "cut@3:3-2", "after: one missing at the end");
                await ExecAsync("INSERT INTO app.change SELECT * FROM app.zz_record_kept;");
                k = await Next(k, 8.2);
                check(k.Last!.Found == 0 && k.Lost.Count == 0, $"after: it is back — in order ({Of(k, d)})");
            }
            finally { await ExecAsync("DROP TABLE app.zz_record_kept;"); }

            /* An entry dated before the last look stays a finding until it is known. */
            await WriteAsync("page", d, start.AddDays(3), 9);
            k = await Next(k, 8.3);
            check(Of(k, d) == "late@4:3-4", $"after: an entry that says it is older than the last look ({Of(k, d)})");
            k = await Next(k, 8.4);
            check(Of(k, d) == "late@4:3-4", "after: it is said again");
            k.Accept(start.AddDays(8.4));
            check((await Next(k, 8.5)).Last!.Found == 0, "after: until it is known");

            /* The one fingerprint does not fit, though no chain says anything. */
            k = await Next(k, 9);
            k.Seals[^1] = k.Seals[^1] with { Root = new string('0', 64) };
            k = await Next(k, 9.1);
            check(k.Last is { Found: 1 } && k.Last.Findings[0].What == "whole" && k.Waiting == 1, "whole: a fingerprint that does not fit is a finding, never in order");
            check((await Next(k, 9.2)).Last!.Found == 1, "whole: and it stays");
            k.Accept(start.AddDays(9.2));
            check((await Next(k, 9.3)).Last!.Found == 0, "whole: until it is known");

            /* The person in the columns belongs to the fingerprint of the entry. */
            var e = Guid.NewGuid();
            things.Add(e);
            var at = start.AddDays(9.4);
            var record = new ChangeRecord { Act = "page-text", Thing = "page:zz-rec", RoleId = leader.Id, ByRoleId = root.Id, PersonId = leader.Id, Body = ChangeRecord.BodyOf(e.ToByteArray()), At = at.ToUnixTimeSeconds() }.Bytes();
            var hash = SHA256.HashData(record);
            await ExecAsync("INSERT INTO app.change (id, thing_kind, thing_id, seq, act, role_id, by_role_id, person_role_id, record, record_sha256, by_signature, chain_sha256, at) VALUES (NEWID(), N'page', @t, 1, N'page-text', @l, @r, @l, @rec, @h, @s, @c, @at);",
                ("@t", e), ("@l", leader.Id), ("@r", root.Id), ("@rec", record), ("@h", hash), ("@s", LedgerEntry.Sign(root.Rsa, hash)), ("@c", Roles.ChainOf(null, hash)), ("@at", at));
            k = await Next(k, 10);
            check(Of(k, e) == "", "person: an entry with a person is in order");
            await TamperAsync("UPDATE app.change SET person_role_id = NULL WHERE thing_id = @t", ("@t", e));
            k = await Next(k, 10.1);
            check(Of(k, e) == "other@1:1-1", $"person: another person in the columns is found ({Of(k, e)})");

            /* More than can be listed: only what was listed is known, the rest comes next. */
            var many = new List<Guid>();
            for (var i = 0; i < RecordCheck.Listed + 5; i++) many.Add(await ChainAsync("page", 2));
            k = await Clean(11);
            /* Two different things at once, so that it is not the picture of a restored backup. */
            foreach (var m in many) await TamperAsync("UPDATE app.change SET by_signature = @s WHERE thing_id = @t AND seq = 2", ("@s", new byte[256]), ("@t", m));
            k = await Next(k, 11.1);
            check(k.Last!.Found == many.Count && k.Last.Findings.Count == RecordCheck.Listed, "many findings: all counted, a hundred listed");
            k.Accept(start.AddDays(11.1));
            check(k.Last!.Found == 5 && k.Waiting == 5, "many findings: only the listed ones are known");
            k = await Next(k, 11.2);
            check(k.Last!.Found == 5 && k.Last.Findings.Count == 5, "many findings: the next look lists the rest");
            k.Accept(start.AddDays(11.2));
            check((await Next(k, 11.3)).Last!.Found == 0, "many findings: then it is quiet");
            foreach (var one in many.Append(d).Append(e)) await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", one));
        }

        /* -- The operator's decisions ------------------------------------------------------------------------------------ */

        private async Task LedgerAsync()
        {
            /* One chain for the whole database: only on one where nobody has decided anything yet. */
            await using (var c = await db.OpenAsync())
            {
                await using var cmd = new SqlCommand("SELECT COUNT(*) FROM app.takedown_ledger;", c);
                if ((int)(await cmd.ExecuteScalarAsync())! > 0) { Console.WriteLine("RecordChecks: takedown_ledger is not empty — its part is left out."); return; }
            }

            byte[] previous = TakedownEntryRecord.Genesis;
            async Task AddAsync(long seq, DateTimeOffset at, RSA? key = null)
            {
                var step = new TakedownEntryRecord
                {
                    Sequence = seq, PreviousHash = previous, EntryId = Guid.NewGuid(), ReportId = Guid.NewGuid(), ItemKind = "page", ItemId = Guid.NewGuid(),
                    Action = "block", SignerRoleId = leader.Id, SignedUtc = DateTimeOffset.FromUnixTimeSeconds(at.ToUnixTimeSeconds())
                };
                await ExecAsync("""
                    INSERT INTO app.takedown_ledger (sequence, entry_id, previous_hash, entry_hash, report_id, item_kind, item_id, item_at, action, signer_role_id, signed_at, signature, recorded_at)
                    VALUES (@seq, @e, @p, @h, @r, N'page', @i, NULL, N'block', @s, @sa, @sig, @at);
                    """, ("@seq", seq), ("@e", step.EntryId), ("@p", previous), ("@h", step.EntryHash()), ("@r", step.ReportId), ("@i", step.ItemId),
                    ("@s", leader.Id), ("@sa", step.SignedUtc), ("@sig", LedgerEntry.Sign(key ?? leader.Rsa, step.EntryHash())), ("@at", at));
                previous = step.EntryHash();
            }
            async Task FillAsync()
            {
                await ExecAsync("DELETE FROM app.takedown_ledger;");
                previous = TakedownEntryRecord.Genesis;
                for (var i = 1; i <= 5; i++) await AddAsync(i, start.AddMinutes(i));
            }

            try
            {
                async Task<string> TryAsync(Func<Task> deed)
                {
                    await FillAsync();
                    var first = await LookAsync(null, start.AddDays(1));
                    var kept = RecordState.After(null, first, start.AddDays(1), 1, "new");
                    if (first.Found > 0) kept.Accept(start.AddDays(1));
                    var clean = About(first, "takedown", Guid.Empty);
                    await deed();
                    return clean + About(await LookAsync(kept, start.AddDays(3)), "takedown", Guid.Empty);
                }

                check(await TryAsync(() => AddAsync(6, start.AddDays(2))) == "", "ledger: untouched and growing is in order");
                var changed = await TryAsync(() => ExecAsync("UPDATE app.takedown_ledger SET action = N'reject' WHERE sequence = 3;"));
                check(changed == "changed@3", $"ledger: 1 — an entry changed: found ({changed})");
                var middle = await TryAsync(() => ExecAsync("DELETE FROM app.takedown_ledger WHERE sequence = 3;"));
                check(middle == "missing@3", $"ledger: 2 — one out of the middle: found ({middle})");
                var renumbered = await TryAsync(() => ExecAsync("DELETE FROM app.takedown_ledger WHERE sequence = 3; UPDATE app.takedown_ledger SET sequence = sequence - 1 WHERE sequence > 3;"));
                check(renumbered.StartsWith("changed@3", StringComparison.Ordinal), $"ledger: 2 — renumbered: found ({renumbered})");
                var cut = await TryAsync(() => ExecAsync("DELETE FROM app.takedown_ledger WHERE sequence > 3;"));
                check(cut == "cut@4", $"ledger: 3 — the end cut off: found ({cut})");
                var gone = await TryAsync(() => ExecAsync("DELETE FROM app.takedown_ledger;"));
                check(gone == "gone@1", $"ledger: 4 — the whole chain gone: found ({gone})");
                using var foreign = RSA.Create(2048);
                var other = await TryAsync(async () => await AddAsync(6, start.AddDays(2), foreign));
                check(other == "signature@6", $"ledger: a new entry, another key: found ({other})");
            }
            finally { await ExecAsync("DELETE FROM app.takedown_ledger;"); }
        }

        /* -- Keys -------------------------------------------------------------------------------------------------------- */

        private async Task KeysAsync()
        {
            var ghost = new Key(Guid.NewGuid(), RSA.Create(2048));
            var old = Guid.NewGuid();
            things.Add(old);
            await WriteAsync("page", old, start, 1);
            await WriteAsync("page", old, start.AddMinutes(1), 2, by: ghost);

            var first = await LookAsync(null, start.AddDays(1));
            check(About(first, "page", old) == "" && first.Unchecked >= 1, "keys: at the first look, entries whose key is not there are counted");
            var kept = RecordState.After(null, first, start.AddDays(1), 1, "new");
            if (first.Found > 0) kept.Accept(start.AddDays(1));
            check(About(await LookAsync(kept, start.AddDays(2)), "page", old) == "", "keys: and it stays that way");

            await WriteAsync("page", old, start.AddDays(2), 3, by: ghost);
            check(About(await LookAsync(kept, start.AddDays(3)), "page", old) == "key@3", "keys: a new entry whose key is not there is a finding, from this entry on");

            /* Minutes before the first look. */
            var young = Guid.NewGuid();
            things.Add(young);
            var began = start.AddDays(1);
            await WriteAsync("page", young, began.AddMinutes(-5), 1, by: ghost);
            var opening = RecordState.After(null, await LookAsync(null, began.AddMinutes(-10)), began, 1, "new");
            check(About(await LookAsync(opening, start.AddDays(2)), "page", young) == "", "keys: an entry from minutes before the first look belongs to the first look");
            await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", young));

            var leaver = await RoleAsync("account");
            var thing = Guid.NewGuid();
            things.Add(thing);
            await WriteAsync("page", thing, start, 1, by: leaver);
            await ExecAsync("UPDATE app.role SET revoked_at = @at, sign_private_sealed = NULL, wrap_private_sealed = NULL, display_name_sealed = NULL WHERE id = @id;",
                ("@at", start.AddHours(1)), ("@id", leaver.Id));
            check(About(await LookAsync(null, start.AddDays(1)), "page", thing) == "", "keys: the entries of a deleted account still verify");
            await WriteAsync("page", thing, start.AddDays(1), 2, by: leaver);
            check(About(await LookAsync(null, start.AddDays(2)), "page", thing) == "signature@2", "keys: a key counts until the role is taken back");

            /* The key of a role stays the same for life. */
            var victim = await RoleAsync("account");
            var third = Guid.NewGuid();
            things.Add(third);
            await WriteAsync("page", third, start, 1, by: victim);
            using var mine = RSA.Create(2048);
            await ExecAsync("UPDATE app.role SET sign_public_key = @k WHERE id = @id;", ("@k", mine.ExportSubjectPublicKeyInfo()), ("@id", victim.Id));
            await WriteAsync("page", third, start.AddMinutes(1), 2, by: victim with { Rsa = mine });
            check(About(await LookAsync(null, start.AddDays(1)), "page", third) == "signature@1", "keys: a role with another key than before is found");
            foreach (var bad in new[] { old, thing, third }) await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", bad));
        }

        /* -- The second place, through the service itself ---------------------------------------------------------------------- */

        private RecordWatch Watch(string folder) => new(db,
            new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["RecordCheck:Directory"] = folder }).Build(),
            NullLogger<RecordWatch>.Instance);

        private async Task PlaceAsync()
        {
            var folder = Path.Combine(Path.GetTempPath(), "zz-record-" + Guid.NewGuid().ToString("N"));
            try
            {
                var thing = await ChainAsync("page", 4);
                using var watch = Watch(folder);
                check(await watch.RunAsync(Fast, default), "place: the first run goes through");
                var one = RecordState.Load(folder, out _)!;
                check(one.Notices.Single().What == "new" && !one.Last!.Compared && RecordWatch.Findings >= 1, "place: the first run says that there was nothing to compare with, also in the bell");
                check(await watch.RunAsync(Fast, default) && RecordState.Load(folder, out _)!.Notices.Single().What == "new", "place: and says it again until the operator knows");
                one = RecordState.Load(folder, out _)!;
                check(!await watch.AcceptAsync("another", default) && await watch.AcceptAsync(one.Last!.Id, default), "place: only the last run can be marked as known");
                one = RecordState.Load(folder, out _)!;
                check(one.Notices.Count == 0 && RecordWatch.Findings == 0 && one.Acknowledged[^1].Notices.Single() == "new", "place: then it is quiet, and it stays written down");
                var seal = one.Seals[^1];

                await WriteAsync("page", thing, DateTimeOffset.UtcNow.AddMinutes(-9), 9);
                await Task.Delay(5);
                check(await watch.RunAsync(Fast, default, daily: true) && RecordState.Load(folder, out _)!.Last!.Id == one.Last!.Id, "place: the daily run is not repeated on the same day");

                /* An entry of the last ten minutes waits: it is verified, but it does not count for the state. */
                await WriteAsync("page", thing, DateTimeOffset.UtcNow, 10);
                check(await watch.InsideAsync(seal.At, seal.Root, default) == true, "browser: what it saw is one of the kept seals");
                check(await watch.InsideAsync(seal.At, new string('0', 64), default) == false, "browser: another root is not inside");

                /* A new server: no file. The state begins anew, and the browser still knows what it saw. */
                Directory.Delete(folder, true);
                using var second = Watch(folder);
                check(await second.RunAsync(Fast, default), "place: without its file the run goes through");
                var anew = RecordState.Load(folder, out _)!;
                check(anew.Notices.Single().What == "new" && !anew.Last!.Compared && anew.Since > one.Since, "place: it says that the comparison begins anew");
                check(await second.InsideAsync(seal.At, seal.Root, default) == true, "browser: its small seal alone proves that everything from then is still there");
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq = 4", ("@t", thing));
                using var third = Watch(folder);
                check(await third.InsideAsync(seal.At, seal.Root, default) == false, "browser: and with the file gone it notices that something is missing");

                /* Damaged: said, put aside, begun anew. */
                await File.WriteAllTextAsync(Path.Combine(folder, RecordState.File), "nothing");
                if (File.Exists(Path.Combine(folder, RecordState.Earlier))) File.Delete(Path.Combine(folder, RecordState.Earlier));
                using var fourth = Watch(folder);
                check(await fourth.RunAsync(Fast, default) && RecordState.Load(folder, out _)!.Notices.Single().What == "unreadable" && Directory.GetFiles(folder, "unreadable-*").Length == 1,
                    "place: a damaged file is put aside, and the state says why it begins anew");

                /* Only the newest damaged: the one before is taken, and what it knew is still compared. */
                check(await fourth.RunAsync(Fast, default), "place: one more run, so that there are two files");
                await File.WriteAllTextAsync(Path.Combine(folder, RecordState.File), "nothing");
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq > 5", ("@t", thing));
                check(await fourth.RunAsync(Fast, default), "place: a damaged newest file does not stop the run");
                var older = RecordState.Load(folder, out var trouble)!;
                check(trouble == Trouble.None && older.Notices.Any(n => n.What == "older") && older.Last!.Compared && Directory.GetFiles(folder, "unreadable-*").Length == 2,
                    "place: a damaged newest file is put aside and said, and the one before is compared with");
                check(older.Last!.Findings.Any(f => f.Tag == TagOf("page", thing) && f.What == "cut"), "place: what the one before knew is still missed");

                /* How often. */
                using var often = Watch(folder);
                var answers = new List<bool?>();
                for (var i = 0; i <= RecordWatch.Questions; i++) answers.Add(await often.InsideAsync(seal.At.AddMinutes(-i - 1), new string('0', 64), default));
                check(answers.Take(RecordWatch.Questions).All(a => a == false) && answers[^1] is null, "browser: so many passes through the record in ten minutes, then no answer for now");
                var noon = DateTimeOffset.UtcNow;
                check(often.MayRun(noon) && !often.MayRun(noon.AddSeconds(30)) && often.MayRun(noon.AddSeconds(61)), "place: by hand once a minute");

                /* Two processes with one place. */
                using (new FileStream(Path.Combine(folder, "record-check.lock"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None))
                    check(!await fourth.RunAsync(Fast, default), "place: while another process is at it, this one leaves it alone");
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", thing));
            }
            finally { if (Directory.Exists(folder)) Directory.Delete(folder, true); }

            /* A place that is no folder: written to the log, and the check itself goes on. */
            var file = Path.GetTempFileName();
            try
            {
                var log = new Lines();
                using var nowhere = new RecordWatch(db, new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["RecordCheck:Directory"] = file }).Build(), log);
                check(await nowhere.RunAsync(Fast, default) && log.Errors.Any(e => e is IOException), "place: a folder that cannot be used is written to the log, and the run goes through");
            }
            finally { File.Delete(file); }

            /* A database that does not answer disturbs nobody. */
            Environment.SetEnvironmentVariable("API_CONNECTION", "Server=(localdb)\\zz-none;Database=none;Integrated Security=true;Connect Timeout=2");
            var broken = new RecordWatch(new Db(new ConfigurationBuilder().Build()),
                new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["RecordCheck:Directory"] = folder }).Build(), NullLogger<RecordWatch>.Instance);
            Environment.SetEnvironmentVariable("API_CONNECTION", connectionString);
            check(!await broken.RunAsync(Fast, default), "place: a run that fails is not an error of the service");
            if (Directory.Exists(folder)) Directory.Delete(folder, true);
        }

        /* -- A clock that was ahead --------------------------------------------------------------------------------------------- */

        private async Task ClockAsync()
        {
            var now = DateTimeOffset.UtcNow;
            check(RecordWatch.Due(now, now.AddDays(300), Zones.Find(Zones.Home)!) && !RecordWatch.Due(now, now.AddMinutes(1), Zones.Find(Zones.Home)!),
                "clock: a last run in the future does not put off the next one");

            var folder = Path.Combine(Path.GetTempPath(), "zz-record-" + Guid.NewGuid().ToString("N"));
            try
            {
                /* The look of a clock that was thirty days ahead. */
                var thing = await ChainAsync("page", 3);
                var ahead = RecordState.After(null, await LookAsync(null, now.AddDays(30)), now.AddDays(30).AddMinutes(10), 1);
                if (ahead.Last!.Found > 0) ahead.Accept(now.AddDays(30));
                ahead.Save(folder);

                await WriteAsync("page", thing, now.AddMinutes(-30), 7);
                using var watch = Watch(folder);
                check(await watch.RunAsync(Fast, default, daily: true), "clock: the daily run goes on");
                var first = RecordState.Load(folder, out _)!;
                check(first.Notices.Single().What == "clock" && first.Last!.Found == 0 && first.Seals.Count == 1 && first.Seals[0].At <= DateTimeOffset.UtcNow,
                    $"clock: it is said, and an ordinary entry is no finding ({first.Last!.Found})");
                check(await watch.AcceptAsync(first.Last.Id, default), "clock: marked as known");

                await WriteAsync("page", thing, DateTimeOffset.UtcNow.AddMinutes(-1), 8);
                check(await watch.RunAsync(Fast, default), "clock: the next run");
                var second = RecordState.Load(folder, out _)!;
                check(second.Notices.Count == 0 && second.Last!.Found == 0, "clock: said once, then quiet");
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t AND seq = 5", ("@t", thing));
                check(await watch.RunAsync(Fast, default) && RecordState.Load(folder, out _)!.Last!.Findings.Single() is { What: "cut", Seq: 5 }, "clock: and what goes missing is found as before");
                await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", thing));
            }
            finally { if (Directory.Exists(folder)) Directory.Delete(folder, true); }
        }

        /* -- A restored backup ------------------------------------------------------------------------------------------------- */

        private async Task BackupAsync()
        {
            var chains = new List<Guid>();
            for (var i = 0; i < 3; i++) chains.Add(await ChainAsync("page", 2));
            var kept = RecordState.After(null, await LookAsync(null, start.AddDays(1)), start.AddDays(1), 1, "new");
            if (kept.Last!.Found > 0) kept.Accept(start.AddDays(1));
            /* Other checks leave entries here whose roles they have removed; the second look names them, and they are not the matter here. */
            var others = RecordState.After(kept, await LookAsync(kept, start.AddDays(1).AddMinutes(1)), start.AddDays(1).AddMinutes(1), 1, "new");
            if (others.Last!.Found > 0) { others.Accept(start.AddDays(1).AddMinutes(1)); kept = others; }
            for (var day = 2; day <= 4; day++)
            {
                foreach (var chain in chains) await WriteAsync("page", chain, start.AddDays(day).AddHours(1), day);
                kept = RecordState.After(kept, await LookAsync(kept, start.AddDays(day + 1)), start.AddDays(day + 1), 1, "new");
            }
            var late = await ChainAsync("page", 1, 6);
            kept = RecordState.After(kept, await LookAsync(kept, start.AddDays(7)), start.AddDays(7), 1, "new");
            check(kept.Seals.Count >= 4 && kept.Last!.Found == 0, "backup: four quiet days");

            /* The backup of day 3: everything after it is not there. */
            await TamperAsync("DELETE FROM app.change WHERE thing_id IN (@a, @b, @c, @d) AND at > @t",
                ("@a", chains[0]), ("@b", chains[1]), ("@c", chains[2]), ("@d", late), ("@t", start.AddDays(3).AddHours(2)));
            var restored = RecordState.After(kept, await LookAsync(kept, start.AddDays(8)), start.AddDays(8), 1, "new");
            check(restored.Last is { EndsEarlier: true, Missing: 4 } last && last.AgreesUntil == start.AddDays(4),
                $"backup: said as what it is — ends earlier, 4 entries missing, agrees with the look of day 4 ({restored.Last!.Missing}, {restored.Last.AgreesUntil})");

            /* Life goes on after the restore, before the next look. */
            await WriteAsync("page", chains[0], start.AddDays(7).AddHours(5), 50);
            var grown = RecordState.After(kept, await LookAsync(kept, start.AddDays(8)), start.AddDays(8), 1, "new");
            check(grown.Last is { EndsEarlier: true }, "backup: also when something new was written since");
            grown.Accept(start.AddDays(8));
            var calm = RecordState.After(grown, await LookAsync(grown, start.AddDays(9)), start.AddDays(9), 1, "new");
            check(calm.Last!.Found == 0 && calm.Acknowledged[^1].Missing > 0 && calm.Seals.Any(s => s.At == start.AddDays(4)),
                "backup: once known it is quiet, it stays written down, and the seals that still fit stay");

            /* One chain cut short while the others went on is no backup. */
            await TamperAsync("DELETE FROM app.change WHERE thing_id = @a AND seq = 2", ("@a", chains[1]));
            await TamperAsync("DELETE FROM app.change WHERE thing_id = @a AND seq = 3", ("@a", chains[1]));
            var targeted = RecordState.After(calm, await LookAsync(calm, start.AddDays(10)), start.AddDays(10), 1, "new");
            check(targeted.Last is { Found: > 0, EndsEarlier: false }, "backup: one thing cut short is not called a backup");
            foreach (var chain in chains.Append(late)) await TamperAsync("DELETE FROM app.change WHERE thing_id = @t", ("@t", chain));
        }

        /* -- Many ---------------------------------------------------------------------------------------------------------------- */

        private async Task ManyAsync()
        {
            var count = int.TryParse(Environment.GetEnvironmentVariable("RECORD_CHAINS"), out var n) ? n : 2000;
            var table = new System.Data.DataTable();
            foreach (var (name, type) in new (string, Type)[]
                { ("id", typeof(Guid)), ("thing_kind", typeof(string)), ("thing_id", typeof(Guid)), ("seq", typeof(int)), ("act", typeof(string)), ("role_id", typeof(Guid)),
                  ("by_role_id", typeof(Guid)), ("record", typeof(byte[])), ("record_sha256", typeof(byte[])), ("by_signature", typeof(byte[])), ("prev_sha256", typeof(byte[])),
                  ("chain_sha256", typeof(byte[])), ("at", typeof(DateTimeOffset)) }) table.Columns.Add(name, type);

            /* Signed with several copies of the key at once; three entries per chain. */
            var spare = new System.Collections.Concurrent.ConcurrentBag<RSA>();
            var rows = new System.Collections.Concurrent.ConcurrentBag<object[]>();
            var pkcs = root.Rsa.ExportPkcs8PrivateKey();
            Parallel.For(0, count, i =>
            {
                if (!spare.TryTake(out var rsa)) { rsa = RSA.Create(); rsa.ImportPkcs8PrivateKey(pkcs, out _); }
                var thing = Guid.NewGuid();
                byte[]? previous = null;
                for (var seq = 1; seq <= 3; seq++)
                {
                    var at = start.AddMinutes(seq);
                    var record = new ChangeRecord { Act = "page-text", Thing = "page:zz-many", RoleId = leader.Id, ByRoleId = root.Id, Body = ChangeRecord.BodyOf(thing.ToByteArray()), At = at.ToUnixTimeSeconds() }.Bytes();
                    var hash = SHA256.HashData(record);
                    var link = Roles.ChainOf(previous, hash);
                    rows.Add([Guid.NewGuid(), "page", thing, seq, "page-text", leader.Id, root.Id, record, hash, LedgerEntry.Sign(rsa, hash), (object?)previous ?? DBNull.Value, link, at]);
                    previous = link;
                }
                spare.Add(rsa);
            });
            foreach (var row in rows) table.Rows.Add(row);
            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                using var bulk = new SqlBulkCopy(c) { DestinationTableName = "app.change", BatchSize = 5000, BulkCopyTimeout = 300 };
                foreach (System.Data.DataColumn column in table.Columns) bulk.ColumnMappings.Add(column.ColumnName, column.ColumnName);
                await bulk.WriteToServerAsync(table);
            }
            table.Clear();
            rows.Clear();

            var folder = Path.Combine(Path.GetTempPath(), "zz-record-" + Guid.NewGuid().ToString("N"));
            try
            {
                long peak = 0;
                GC.Collect();
                var floor = GC.GetTotalMemory(true);
                var measured = new RecordCheck.Settings { Rest = _ => TimeSpan.Zero, Progress = p => { if (p % 6000 < 300) peak = Math.Max(peak, GC.GetTotalMemory(true) - floor); } };
                using var watch = Watch(folder);
                var clock = Stopwatch.StartNew();
                check(await watch.RunAsync(measured, default), "many: the first run goes through");
                var first = clock.Elapsed;
                clock.Restart();
                check(await watch.RunAsync(measured, default), "many: the second run goes through");
                var secondTime = clock.Elapsed;
                clock.Restart();
                var state = RecordState.Load(folder, out _)!;
                var seal = state.Seals.Count > 0 ? state.Seals[^1] : null;
                using var fresh = Watch(Path.Combine(folder, "other"));
                if (seal is not null) check(await fresh.InsideAsync(seal.At, seal.Root, default) == true, "many: the seal of a browser is reckoned again from the record alone");
                var size = new FileInfo(Path.Combine(folder, RecordState.File)).Length;
                Console.WriteLine($"RecordChecks: {state.Last!.Chains} chains, {state.Last.Entries} entries — first run {first.TotalSeconds:0.0} s, second {secondTime.TotalSeconds:0.0} s, "
                    + $"one seal {clock.Elapsed.TotalSeconds:0.0} s (without rests); at most {peak / 1048576.0:0.0} MB in memory; the file {size / 1048576.0:0.0} MB.");
                check(state.Last.Chains >= count && peak < 64 * 1048576L, "many: the memory stays small");
            }
            finally
            {
                if (Directory.Exists(folder)) Directory.Delete(folder, true);
                await TamperAsync("DELETE FROM app.change WHERE by_role_id = @r", ("@r", root.Id));
            }
        }
    }
}
