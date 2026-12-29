using System.Diagnostics;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 2026-12-26 — THE SERVICE FOR SEVERAL WORLDS (documentation/COGITA-WORLDS.md §2 and §5): <c>move-together</c>
/// (<c>Library.MoveTogether.cs</c>) and <c>kinds=</c> of a learner's own lists (<c>Cogita.cs</c>).
///
/// <para><b>Without a database:</b> what a move may name, and which kinds a learner's list knows.</para>
///
/// <para>
/// <b>With a database</b> (<see cref="Phase0Db"/>, never production): the real endpoints by reflection. Rights (nobody learns
/// that a library exists which they cannot read), one area, a public area, stale plans, the answer that got lost, stages,
/// everything or nothing, history and order kept, what the other browsers' sync says, back again, a full library; a made-up
/// world of 5,000 moves and 500 changed entries with its time, while another browser goes on syncing. Rows are named
/// <c>zz-move</c> and go at the end.
/// </para>
/// </summary>
internal static partial class MoveTogetherChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        Pure(check);

        var connection = Phase0Db.Connection("MoveTogetherChecks");
        if (connection is null) { Console.WriteLine($"MoveTogetherChecks: {count} checks passed (no database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var scenario = new Scenario(connection, check);
        try { await scenario.RunAsync(); }
        finally
        {
            await scenario.CleanAsync();
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
        }
        Console.WriteLine($"MoveTogetherChecks: {count} checks passed (with database).");
    }

    private static string Sealed(int size = 96) => Base64Url.Encode(RandomNumberGenerator.GetBytes(size));

    private static void Pure(Action<bool, string> check)
    {
        Guid a = Guid.NewGuid(), b = Guid.NewGuid(), one = Guid.NewGuid(), two = Guid.NewGuid();
        Library.MoveTogetherItem Move(Guid id, Guid from, Guid to, int version = 1) => new(id.ToString(), from.ToString(), to.ToString(), version);
        string? Error(params Library.MoveTogetherItem[] moves) => Library.ReadMoveTogether(new([.. moves])).Error;

        var (read, parts, error) = Library.ReadMoveTogether(new([Move(two, a, b, 3), Move(one, b, a)]));
        check(error is null && parts is { Count: 0 } && read is [{ Version: 3 }, _] && read[0].Id == two && read[1].From == b, "move: the moves in their order, both directions at once, without parts");
        check(Library.ReadMoveTogether(null).Error is not null && Library.ReadMoveTogether(new(null)).Error is not null && Error() is not null, "move: at least one entry");
        check(Error(Move(one, a, b), Move(one, a, b)) is not null, "move: each entry once");
        check(Error(Move(one, a, a)) is not null && Error(Move(one, a, b, 0)) is not null, "move: to another library, at a version there is");
        check(Error(new Library.MoveTogetherItem("x", a.ToString(), b.ToString(), 1)) is not null && Error(new Library.MoveTogetherItem(one.ToString(), "x", b.ToString(), 1)) is not null, "move: only ids");
        Library.MoveTogetherRequest Many(int n) => new(Enumerable.Range(0, n).Select(_ => Move(Guid.NewGuid(), a, b)).ToList());
        check(Library.ReadMoveTogether(Many(Library.MaxMoves)).Error is null && Library.ReadMoveTogether(Many(Library.MaxMoves + 1)).Error is not null, "move: at most MaxMoves");
        var spread = Enumerable.Range(0, Library.MaxTogetherParts).Select(_ => Move(Guid.NewGuid(), a, Guid.NewGuid())).ToArray();
        check(Error(spread) is not null && Error(spread[1..]) is null, "move: at most MaxTogetherParts libraries in all");
        var part = new Library.SaveTogetherPart(b.ToString(), [new(one.ToString(), "question", 1, Sealed(), 1)]);
        check(Library.ReadMoveTogether(new([Move(one, a, b)], [part])).Parts is [{ Rows.Count: 1 }] && Library.ReadMoveTogether(new([Move(one, a, b)], [part, part])).Error is not null,
            "move: the parts are read like those of save-together");

        check(Cogita.ParseLearnKinds("position, answers,position") is ["position", "answers"] && Cogita.ParseLearnKinds("run") is ["run"], "kinds of batches: each once, spaces allowed");
        check(Cogita.ParseLearnKinds("") is null && Cogita.ParseLearnKinds("place") is null && Cogita.ParseLearnKinds("position,Answers") is null && Cogita.ParseLearnKinds("flags") is null,
            "kinds of batches: empty, unknown, or nobody's own: refused");
    }

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);

    private sealed record Reply(int Status, string Body)
    {
        public JsonElement Json => JsonDocument.Parse(Body).RootElement;
        public string? Verdict => Json.TryGetProperty("verdict", out var v) ? v.GetString() : null;
        public List<JsonElement> List(string name) => [.. Json.GetProperty(name).EnumerateArray()];
    }

    private sealed partial class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IConfigurationRoot Settings = new ConfigurationBuilder().AddInMemoryCollection().Build();
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().AddSingleton<IConfiguration>(Settings).BuildServiceProvider();
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> areas = [];

        /* -- the scaffolding ------------------------------------------------------------------------------------------ */

        private async Task<SqlConnection> OpenAsync()
        {
            var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            return c;
        }

        private async Task ExecAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c) { CommandTimeout = 300 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<object?> ScalarAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c) { CommandTimeout = 300 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            return await cmd.ExecuteScalarAsync();
        }

        private async Task<int> CountAsync(string sql, params (string Name, object? Value)[] args) => (int)(await ScalarAsync(sql, args))!;

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task<Actor> AccountAsync(string name)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at) VALUES (NEWID(), @root, N'role', @person, @b, @root, @now);
                """, ("@id", account), ("@login", $"zz-move-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@person", person), ("@hash", Token.HashSecret(secret)));
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-move {name} {stamp}"), ("@now", now));
            areas.Add(id);
            return id;
        }

        private Task MemberAsync(Actor who, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
            VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @role, @now);
            """, ("@role", who.Person), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private async Task<Guid> BaseAsync(Guid area, string kind = "knowledge", bool settled = true)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind, area_rule_at) VALUES (@id, @area, 1, @b, @now, @now, @kind, @rule);",
                ("@id", id), ("@area", area), ("@b", Blob), ("@now", now), ("@kind", kind), ("@rule", settled ? now : null));
            return id;
        }

        private async Task<Reply> CallAsync(Type type, string method, Actor? who, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            ctx.Request.Body = new MemoryStream();
            var response = new MemoryStream();
            ctx.Response.Body = response;
            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static) ?? throw new MissingMethodException(type.Name, method);
            await (Task)m.Invoke(null, [ctx, db, .. rest, .. new object?[m.GetParameters().Length - 2 - rest.Length]])!;
            return new Reply(ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()));
        }

        private Task<Reply> MoveAsync(Actor? who, IEnumerable<Library.MoveTogetherItem> moves, params Library.SaveTogetherPart[] parts) =>
            CallAsync(typeof(Library), "MoveTogetherAsync", who, new Library.MoveTogetherRequest([.. moves], parts.Length == 0 ? null : [.. parts]));

        private Task<Reply> SyncAsync(Actor who, Guid library, string? since = null) => CallAsync(typeof(Library), "EntriesAsync", who, library, since, null, null, null);

        private static Library.MoveTogetherItem Move(Guid id, Guid from, Guid to, int version = 1) => new(id.ToString(), from.ToString(), to.ToString(), version);
        private static Library.SaveManyEntry Row(Guid id, int version = 0, string kind = "question", int size = 96) => new(id.ToString(), kind, 1, Sealed(size), version);

        private async Task<Guid> EntryAsync(Actor who, Guid library, int saves = 1, string kind = "question")
        {
            var id = Guid.NewGuid();
            for (var version = 0; version < saves; version++)
                if ((await CallAsync(typeof(Library), "SaveAsync", who, library, id, new Library.EntryRequest(kind, 1, Sealed(), version))).Status != 200) throw new InvalidOperationException("setup: an entry could not be saved");
            return id;
        }

        private Task<int> LiesAsync(Guid library, params Guid[] ids) =>
            CountAsync($"SELECT COUNT(*) FROM app.library_entry WHERE library_id = @l AND deleted_at IS NULL AND id IN ({string.Join(", ", ids.Select(i => $"'{i}'"))});", ("@l", library));

        /// <summary>Every row of the entries, their versions, the moves and the stages of this run, as one text: equal means nothing changed.</summary>
        private async Task<string> StateAsync()
        {
            var mine = string.Join(", ", areas.Select(a => $"'{a}'"));
            return (string)(await ScalarAsync($"""
                SELECT CONCAT(
                    (SELECT COUNT(*) FROM app.library_entry e JOIN app.library l ON l.id = e.library_id WHERE l.area_id IN ({mine})), '/',
                    (SELECT CHECKSUM_AGG(CHECKSUM(e.id, e.library_id, e.kind, e.epoch, e.version, CONVERT(nvarchar(40), e.updated_at, 127), CONVERT(nvarchar(40), e.deleted_at, 127), HASHBYTES('SHA1', CONVERT(varbinary(8000), e.sealed))))
                       FROM app.library_entry e JOIN app.library l ON l.id = e.library_id WHERE l.area_id IN ({mine})), '/',
                    (SELECT COUNT(*) FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id JOIN app.library l ON l.id = e.library_id WHERE l.area_id IN ({mine})), '/',
                    (SELECT COUNT(*) FROM app.library_moved m JOIN app.library l ON l.id = m.from_library_id WHERE l.area_id IN ({mine})));
                """))!;
        }

        public async Task CleanAsync()
        {
            foreach (var area in areas)
                await ExecAsync("""
                    SELECT id INTO #l FROM app.library WHERE area_id = @area;
                    DELETE FROM app.library_save_stage WHERE library_id IN (SELECT id FROM #l);
                    DELETE FROM app.learn_batch WHERE library_id IN (SELECT id FROM #l) OR area_id = @area;
                    DELETE FROM app.library_moved WHERE from_library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library_file WHERE library_id IN (SELECT id FROM #l);
                    DELETE r FROM app.library_public_ref r JOIN app.library_entry e ON e.id IN (r.entry_id, r.ref_id) WHERE e.library_id IN (SELECT id FROM #l);
                    DELETE v FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library_entry WHERE library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library WHERE area_id = @area;
                    DELETE FROM app.access WHERE area_id = @area;
                    """, ("@area", area));
        }

        /* -- the checks ------------------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            var writer = await AccountAsync("writer");
            var reader = await AccountAsync("reader");
            var stranger = await AccountAsync("stranger");
            var area = await AreaAsync("world");
            var second = await AreaAsync("second");
            var closed = await AreaAsync("closed");
            await MemberAsync(writer, area, "write");
            await MemberAsync(writer, second, "write");
            await MemberAsync(reader, area, "read");
            await MemberAsync(stranger, closed, "write");
            var old = await BaseAsync(area);
            var cut = await BaseAsync(area);

            await RightsAsync(writer, reader, stranger, area, second, closed, old, cut);
            await PublicAreaAsync(writer, area, cut);
            await OneStepAsync(writer, reader, old, cut);
            await StaleAsync(writer, stranger, closed, old, cut);
            await StagesAsync(writer, reader, old, cut);
            await LockAsync(writer, area, old, cut);
            await BackAgainAsync(writer, area);
            await TogetherAsync(writer, area);
            await FullAsync(writer, area);
            await KindsAsync(writer, area, old);
            await RoomAsync(writer, reader, area);
            await WrittenAsync(writer, area);
            await PagesAsync(writer, area);
            await SizeAsync(writer, area);
        }

        private async Task RightsAsync(Actor writer, Actor reader, Actor stranger, Guid area, Guid second, Guid closed, Guid old, Guid cut)
        {
            var tower = await EntryAsync(writer, old);
            var hidden = await BaseAsync(closed);
            var secret = await EntryAsync(stranger, hidden);
            var elsewhere = await BaseAsync(second);
            var books = await BaseAsync(area, "books");
            var state = await StateAsync();

            check((await MoveAsync(null, [Move(tower, old, cut)])).Status == 401, "rights: nobody moves without an account");
            var noRight = await MoveAsync(stranger, [Move(tower, old, cut)]);
            var noLibrary = await MoveAsync(stranger, [Move(tower, Guid.NewGuid(), Guid.NewGuid())]);
            check(noRight.Status == 404 && noRight == noLibrary, "rights: who cannot read the libraries gets the answer for one that does not exist");
            check((await MoveAsync(reader, [Move(tower, old, cut)])).Status == 403, "rights: a reader of the area does not move");
            var into = await MoveAsync(writer, [Move(tower, old, hidden)]);
            var outOf = await MoveAsync(writer, [Move(secret, hidden, cut)]);
            var nowhere = await MoveAsync(writer, [Move(tower, old, Guid.NewGuid())]);
            var inParts = await MoveAsync(writer, [Move(tower, old, cut)], new Library.SaveTogetherPart(hidden.ToString(), [Row(Guid.NewGuid())]));
            check(into.Status == 404 && into == outOf && into == nowhere && into == inParts, "rights: a closed library as source, as target or among the parts looks like one that is not there");
            var foreign = await MoveAsync(writer, [Move(secret, old, cut)]);
            var never = await MoveAsync(writer, [Move(Guid.NewGuid(), old, cut)]);
            string Words(Reply r) => $"{r.Status} {r.Verdict} {r.List("problems")[0].GetProperty("error")} {r.List("problems")[0].GetProperty("version")} {r.List("problems")[0].GetProperty("there")}";
            check(foreign.Status == 409 && Words(foreign) == Words(never), "rights: an entry of a closed library looks like one that never was");

            check((await MoveAsync(writer, [Move(tower, old, elsewhere)])).Status == 400
                && (await MoveAsync(writer, [Move(tower, old, cut)], new Library.SaveTogetherPart(elsewhere.ToString(), [Row(Guid.NewGuid())]))).Status == 400, "one area: another area is refused, also among the parts");
            check((await MoveAsync(writer, [Move(tower, old, books)])).Status == 400, "one area: never from a knowledge base into the Library");
            check(await StateAsync() == state, "rights: nothing changed by all these refusals");
        }

        private async Task PublicAreaAsync(Actor writer, Guid area, Guid cut)
        {
            var unconfirmed = await BaseAsync(area, settled: false);
            var tower = await EntryAsync(writer, unconfirmed);
            await ExecAsync("UPDATE app.area SET public_level = N'read' WHERE id = @a; UPDATE app.area_epoch SET key_public = @b WHERE area_id = @a;", ("@a", area), ("@b", RandomNumberGenerator.GetBytes(32)));
            var refused = await MoveAsync(writer, [Move(tower, unconfirmed, cut)]);
            check(refused.Status == 409 && refused.Verdict == "rule" && await LiesAsync(unconfirmed, tower) == 1,
                "public area: out of an old base nobody opened yet, nothing goes into an open one");
            await ExecAsync("UPDATE app.library SET area_rule_at = @now WHERE id = @l;", ("@now", now), ("@l", unconfirmed));
            check((await MoveAsync(writer, [Move(tower, unconfirmed, cut)])).Status == 200 && await LiesAsync(cut, tower) == 1, "public area: once it is confirmed, it moves");
            var open = await CallAsync(typeof(Library), "OpenEntriesAsync", null, unconfirmed, now.AddMinutes(-1).ToString("O"), null, null);
            check(open.Status == 200 && open.List("entries").Any(e => e.GetProperty("entryId").GetString() == Ids.ToText(tower) && e.GetProperty("deletedAt").ValueKind != JsonValueKind.Null),
                "public area: a visitor's sync of the old base says the entry is gone");
            await ExecAsync("UPDATE app.area SET public_level = N'none' WHERE id = @a; UPDATE app.area_epoch SET key_public = NULL WHERE area_id = @a;", ("@a", area));
        }

        private async Task OneStepAsync(Actor writer, Actor reader, Guid old, Guid cut)
        {
            /* Four entries: the 1st saved three times; the 2nd and 3rd at the same moment (an import); the 4th is the oldest. */
            var e = new[] { await EntryAsync(writer, old, saves: 3), await EntryAsync(writer, old), await EntryAsync(writer, old), await EntryAsync(writer, old) };
            var stays = await EntryAsync(writer, old);
            var goes = await EntryAsync(writer, old);
            await ExecAsync("""
                UPDATE app.library_entry SET created_at = DATEADD(day, -30, @now),
                       updated_at = DATEADD(day, CASE WHEN id = @a THEN -1 WHEN id = @d THEN -9 ELSE -5 END, @now), written_by_account_id = @author WHERE id IN (@a, @b, @c, @d);
                UPDATE app.library_entry SET published_at = @now, published_as = N'explicit', public_json = N'{}' WHERE id = @b;
                INSERT INTO app.library_public_ref (entry_id, ref_id) VALUES (@b, @c);
                INSERT INTO app.library_file (id, library_id, epoch, size, created_at) VALUES (NEWID(), @old, 1, 8, @now);
                """, ("@a", e[0]), ("@b", e[1]), ("@c", e[2]), ("@d", e[3]), ("@now", now), ("@author", reader.Account), ("@old", old));
            var kept = """
                SELECT CONCAT(CHECKSUM_AGG(CHECKSUM(id, kind, epoch, version, CONVERT(nvarchar(40), created_at, 127), written_by_account_id, HASHBYTES('SHA1', CONVERT(varbinary(8000), sealed)))), '/', COUNT(*),
                       '/', (SELECT CHECKSUM_AGG(CHECKSUM(entry_id, version, CONVERT(nvarchar(40), written_at, 127), HASHBYTES('SHA1', CONVERT(varbinary(8000), sealed)))) FROM app.library_entry_version WHERE entry_id IN (@a, @b, @c, @d)),
                       '/', (SELECT COUNT(*) FROM app.library_entry_version WHERE entry_id IN (@a, @b, @c, @d)))
                  FROM app.library_entry WHERE id IN (@a, @b, @c, @d);
                """;
            (string, object?)[] four = [("@a", e[0]), ("@b", e[1]), ("@c", e[2]), ("@d", e[3])];
            var before = (string)(await ScalarAsync(kept, four))!;
            async Task<List<string?>> OrderAsync(Guid library) =>
                [.. (await SyncAsync(writer, library)).List("entries").Select(x => x.GetProperty("entryId").GetString()).Where(x => e.Any(i => Ids.ToText(i) == x))];
            var order = await OrderAsync(old);
            var firstVersion = (string?)(await CallAsync(typeof(Library), "VersionAsync", writer, old, e[0], 1)).Json.GetProperty("sealed").GetString();
            var since = DateTimeOffset.UtcNow.ToString("O");

            /* The same step also changes a moved entry, adds one to the new base, changes one that stays, and deletes one. */
            var copy = Guid.NewGuid();
            Library.MoveTogetherItem[] moves = [Move(e[2], old, cut), Move(e[0], old, cut, 3), Move(e[3], old, cut), Move(e[1], old, cut)];
            var plain = await MoveAsync(writer, moves);
            check(plain.Status == 200 && plain.Json.GetProperty("moved").GetInt32() == 4 && plain.List("parts").Count == 0, "one step: four entries move");
            check(await LiesAsync(cut, e) == 4 && await LiesAsync(old, e) == 0, "one step: they lie in the new base, and only there");
            check((string)(await ScalarAsync(kept, four))! == before, "one step: seal, kind, epoch, version, created_at, who wrote it and the old versions are untouched");
            check((await OrderAsync(cut)).SequenceEqual(order) && order.Count == 4 && order[0] == Ids.ToText(e[3]) && order[3] == Ids.ToText(e[0]), "one step: the order in which a reader gets them is the old one, also among equal times");
            check(await CountAsync("SELECT COUNT(DISTINCT updated_at) FROM app.library_entry WHERE id IN (@a, @b, @c, @d) AND updated_at >= @since;", [.. four, ("@since", DateTimeOffset.Parse(since))]) == 4, "one step: one tick each");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_moved m JOIN app.library_entry x ON x.id = m.entry_id AND x.updated_at = m.moved_at WHERE m.from_library_id = @old AND m.entry_id IN (@a, @b, @c, @d);", [.. four, ("@old", old)]) == 4,
                "one step: a row in library_moved each");
            check(await CountAsync("SELECT (SELECT COUNT(*) FROM app.library_public_ref WHERE entry_id = @b OR ref_id = @b) + (SELECT COUNT(*) FROM app.library_entry WHERE id = @b AND published_at IS NOT NULL);", ("@b", e[1])) == 0, "one step: no old open copy goes along");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_file WHERE library_id = @old;", ("@old", old)) == 1, "one step: the files stay with their base");

            var versions = await CallAsync(typeof(Library), "VersionsAsync", writer, cut, e[0]);
            var again = await CallAsync(typeof(Library), "VersionAsync", writer, cut, e[0], 1);
            check(versions.List("versions").Count == 2 && again.Json.GetProperty("sealed").GetString() == firstVersion && (await CallAsync(typeof(Library), "VersionsAsync", writer, old, e[0])).Status == 404,
                "history: the old versions are read in the new base, and no longer in the old one");

            var oldSync = (await SyncAsync(reader, old, since)).List("entries");
            var newSync = (await SyncAsync(reader, cut, since)).List("entries");
            check(e.All(i => oldSync.Any(x => x.GetProperty("entryId").GetString() == Ids.ToText(i) && x.GetProperty("deletedAt").ValueKind != JsonValueKind.Null))
                && e.All(i => newSync.Any(x => x.GetProperty("entryId").GetString() == Ids.ToText(i) && x.GetProperty("deletedAt").ValueKind == JsonValueKind.Null)),
                "sync: another browser hears it from both bases — gone here, there now");
            check((await CallAsync(typeof(Library), "WhereAsync", writer, e[0].ToString())).List("found").Single().GetProperty("libraryId").GetString() == Ids.ToText(cut), "where: it names the new base");

            var withParts = await MoveAsync(writer, [Move(stays, old, cut)],
                new Library.SaveTogetherPart(cut.ToString(), [Row(stays, 1), Row(copy)]),
                new Library.SaveTogetherPart(old.ToString(), [Row(Guid.NewGuid(), kind: "settings")], [new(goes.ToString(), 1)]));
            check(withParts.Status == 200 && withParts.List("parts").Sum(p => p.GetProperty("saved").GetInt32()) == 3, "with parts: moved, changed, added and deleted in one step");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id = @s AND library_id = @cut AND version = 2;", ("@s", stays), ("@cut", cut)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.library_entry_version WHERE entry_id = @s AND version = 1;", ("@s", stays)) == 1
                && await LiesAsync(cut, copy) == 1 && await LiesAsync(old, goes) == 0, "with parts: the moved entry carries its new text, the old one is a version");
        }

        private async Task StaleAsync(Actor writer, Actor stranger, Guid closed, Guid old, Guid cut)
        {
            var good = await EntryAsync(writer, old);
            var changed = await EntryAsync(writer, old, saves: 2);
            var deleted = await EntryAsync(writer, old);
            await CallAsync(typeof(Library), "RemoveAsync", writer, old, deleted);
            var state = await StateAsync();
            var added = new Library.SaveTogetherPart(cut.ToString(), [Row(Guid.NewGuid())]);

            var stale = await MoveAsync(writer, [Move(good, old, cut), Move(changed, old, cut), Move(deleted, old, cut, 2)], added);
            check(stale.Status == 409 && stale.Verdict == "stale" && stale.List("problems").Select(p => (p.GetProperty("entryId").GetString(), p.GetProperty("version").GetInt32())).ToHashSet()
                .SetEquals([(Ids.ToText(changed), 2), (Ids.ToText(deleted), 0)]), "stale: the answer names the changed and the deleted entry");
            check(await StateAsync() == state, "stale: nothing moved, nothing written");
            var partStale = await MoveAsync(writer, [Move(good, old, cut)], new Library.SaveTogetherPart(cut.ToString(), [Row(good, 7)]));
            check(partStale.Status == 409 && partStale.Verdict == "stale" && await StateAsync() == state, "stale: a part that does not fit takes the moves back too");
            var wrongHome = await MoveAsync(writer, [Move(good, old, cut)], new Library.SaveTogetherPart(old.ToString(), [Row(good, 1)]));
            check(wrongHome.Status == 409 && await StateAsync() == state, "stale: a moved entry is saved in its new base, not in the old one");

            var moves = new[] { Move(good, old, cut), Move(changed, old, cut, 2) };
            check((await MoveAsync(writer, moves, added)).Status == 200, "lost answer, setup: the step is done");
            state = await StateAsync();
            var twice = await MoveAsync(writer, moves, added);
            check(twice.Status == 409 && twice.Verdict == "stale" && twice.List("problems").Count == 2 && twice.List("problems").All(p => p.GetProperty("there").GetBoolean()) && await StateAsync() == state,
                "lost answer: a second try changes nothing and says of every entry that it is there already");
        }

        private async Task StagesAsync(Actor writer, Actor reader, Guid old, Guid cut)
        {
            var one = await EntryAsync(writer, old);
            var two = await EntryAsync(writer, old);
            async Task<string> StageAsync(Actor who, Guid library, params Library.SaveManyEntry[] rows)
            {
                string? token = null;
                for (var i = 0; i < rows.Length; i++)
                    token = (await CallAsync(typeof(Library), "StageAsync", who, library, new Library.SaveStageRequest(token, i, [rows[i]]))).Json.GetProperty("token").GetString();
                return token!;
            }
            Task<int> StagedAsync(string token) => CountAsync("SELECT COUNT(*) FROM app.library_save_stage WHERE token = @t;", ("@t", Guid.Parse(token)));

            var added = Guid.NewGuid();
            var token = await StageAsync(writer, cut, Row(one, 1), Row(added));
            check(await StagedAsync(token) == 2, "stages, setup: two pieces lie ready, one for an entry that is still in the old base");
            Library.MoveTogetherItem[] moves = [Move(one, old, cut), Move(two, old, cut)];
            var done = await MoveAsync(writer, moves, new Library.SaveTogetherPart(cut.ToString(), null, null, token));
            check(done.Status == 200 && await LiesAsync(cut, one, two, added) == 3 && await CountAsync("SELECT version FROM app.library_entry WHERE id = @e;", ("@e", one)) == 2 && await StagedAsync(token) == 0,
                "stages: the pieces are written with the moves, and are gone");
            var again = await MoveAsync(writer, moves, new Library.SaveTogetherPart(cut.ToString(), null, null, token));
            check(again.Status == 409 && again.Verdict == "stale" && again.List("problems").All(p => p.GetProperty("there").GetBoolean()), "stages, lost answer: the second try says it has happened, not that the pieces are missing");

            var three = await EntryAsync(writer, old, saves: 2);
            var late = await StageAsync(writer, cut, Row(Guid.NewGuid()));
            check((await MoveAsync(writer, [Move(three, old, cut)], new Library.SaveTogetherPart(cut.ToString(), null, null, late))).Verdict == "stale" && await StagedAsync(late) == 0, "stages: a stale plan drops its pieces, as save-together does");
            check((await MoveAsync(writer, [Move(three, old, cut, 2)], new Library.SaveTogetherPart(cut.ToString(), null, null, Guid.NewGuid().ToString()))).Status == 409 && await LiesAsync(old, three) == 1, "stages: pieces that are not there: nothing moves");
        }

        /// <summary>
        /// The whole table is locked before the entries get their new time: a move waits for a reader who is in the middle of ANY base.
        /// Otherwise that reader could finish without the moved entries, with a time later than theirs, and never ask for them again.
        /// </summary>
        private async Task LockAsync(Actor writer, Guid area, Guid old, Guid cut)
        {
            var one = await EntryAsync(writer, old);
            var elsewhere = await EntryAsync(writer, await BaseAsync(area));
            await using var c = await OpenAsync();
            var reading = (SqlTransaction)await c.BeginTransactionAsync();
            await using (var read = new SqlCommand("SELECT version FROM app.library_entry WITH (HOLDLOCK) WHERE id = @e;", c, reading))
            {
                read.Parameters.AddWithValue("@e", elsewhere);
                await read.ExecuteScalarAsync();
            }
            var moving = Task.Run(() => MoveAsync(writer, [Move(one, old, cut)]));
            var first = await Task.WhenAny(moving, Task.Delay(1500));
            var waited = first != moving;
            await reading.CommitAsync();
            check(waited && (await moving).Status == 200 && await LiesAsync(cut, one) == 1, "lock: a move waits for whoever is reading or saving, then goes through");
        }

        private async Task BackAgainAsync(Actor writer, Guid area)
        {
            var home = await BaseAsync(area);
            var part = await BaseAsync(area);
            var tower = await EntryAsync(writer, home, saves: 2);
            var other = await EntryAsync(writer, part);
            var since = DateTimeOffset.UtcNow.ToString("O");
            check((await MoveAsync(writer, [Move(tower, home, part, 2), Move(other, part, home)])).Status == 200 && await LiesAsync(home, other) == 1 && await LiesAsync(part, tower) == 1, "both ways at once: two entries change places");
            check((await MoveAsync(writer, [Move(tower, part, home, 2), Move(other, home, part)])).Status == 200, "back again: joining is the same step the other way round");
            bool Live(Reply r, Guid id) => r.List("entries").Where(x => x.GetProperty("entryId").GetString() == Ids.ToText(id)).All(x => x.GetProperty("deletedAt").ValueKind == JsonValueKind.Null)
                && r.List("entries").Any(x => x.GetProperty("entryId").GetString() == Ids.ToText(id));
            var atHome = await SyncAsync(writer, home, since);
            var atPart = await SyncAsync(writer, part, since);
            check(Live(atHome, tower) && !Live(atHome, other) && Live(atPart, other) && !Live(atPart, tower), "back again: the sync shows each entry alive where it lies, and gone only where it does not");
            check((await CallAsync(typeof(Library), "VersionsAsync", writer, home, tower)).List("versions").Count == 1, "back again: with its history");
        }

        /// <summary>save-together itself, whose two halves <c>move-together</c> now shares: as before.</summary>
        private async Task TogetherAsync(Actor writer, Guid area)
        {
            var a = await BaseAsync(area);
            var b = await BaseAsync(area);
            var one = await EntryAsync(writer, a);
            Guid two = Guid.NewGuid(), three = Guid.NewGuid();
            Task<Reply> Save(params Library.SaveTogetherPart[] parts) => CallAsync(typeof(Library), "SaveTogetherAsync", writer, new Library.SaveTogetherRequest([.. parts]));
            var saved = await Save(new Library.SaveTogetherPart(a.ToString(), [Row(one, 1), Row(two)]), new Library.SaveTogetherPart(b.ToString(), [Row(three)]));
            check(saved.Status == 200 && saved.Json.EnumerateObject().Single().Name == "parts" && saved.List("parts").Count == 2 && await LiesAsync(a, one, two) == 2 && await LiesAsync(b, three) == 1, "save-together: two libraries, one step, the same answer");
            var state = await StateAsync();
            var stale = await Save(new Library.SaveTogetherPart(a.ToString(), [Row(one, 1)]), new Library.SaveTogetherPart(b.ToString(), [Row(Guid.NewGuid())]));
            var conflict = await Save(new Library.SaveTogetherPart(b.ToString(), [Row(two, 1)]));
            check(stale.Status == 409 && stale.Verdict == "stale" && conflict.Status == 409 && conflict.Verdict == "conflict" && await StateAsync() == state, "save-together: stale or in another library — nothing written, the same words");
            check((await Save(new Library.SaveTogetherPart(a.ToString(), null, null, Guid.NewGuid().ToString()))).Status == 409 && (await Save(new Library.SaveTogetherPart(Guid.NewGuid().ToString(), [Row(Guid.NewGuid())]))).Status == 404, "save-together: missing pieces 409, an unknown library 404");
        }

        private async Task FullAsync(Actor writer, Guid area)
        {
            var full = await BaseAsync(area);
            var from = await BaseAsync(area);
            var one = await EntryAsync(writer, from);
            var two = await EntryAsync(writer, from);
            await ExecAsync("""
                INSERT INTO app.library_entry (id, library_id, kind, epoch, sealed, version, created_at, updated_at)
                SELECT TOP (99) NEWID(), @l, N'question', 1, 0x01, 1, @now, @now FROM sys.all_columns;
                INSERT INTO app.library_entry (id, library_id, kind, epoch, sealed, version, created_at, updated_at, deleted_at)
                SELECT TOP (50) NEWID(), @l, N'question', 1, NULL, 2, @now, @now, @now FROM sys.all_columns;
                """, ("@l", full), ("@now", now));
            Settings["Cogita:LibraryMaxEntries"] = "100";
            check((await MoveAsync(writer, [Move(one, from, full), Move(two, from, full)])).Status == 400 && await LiesAsync(from, one, two) == 2, "full: a base takes no more than the limit, and then nothing has moved");
            check((await MoveAsync(writer, [Move(one, from, full)])).Status == 200 && await LiesAsync(full, one) == 1, "full: the last place is given; removed entries take none");
            Settings["Cogita:LibraryMaxEntries"] = null;
            await ExecAsync("DELETE FROM app.library_entry WHERE library_id = @l;", ("@l", full));
        }

        private async Task KindsAsync(Actor learner, Guid area, Guid library)
        {
            var token = $"zz-move-{stamp}";
            var seat = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, origin, status) VALUES (@id, @area, @tok, @b, 1, @now, @b, N'office', N'active');
                """, ("@id", seat), ("@area", area), ("@tok", SHA256.HashData(Encoding.UTF8.GetBytes(token))), ("@b", Blob), ("@now", now));
            foreach (var bySeat in new[] { false, true })
                foreach (var (kind, i) in new[] { "answers", "position", "answers", "values" }.Select((k, i) => (k, i)))
                    await ExecAsync("""
                        INSERT INTO app.learn_batch (id, library_id, area_id, holder_role_id, holder_access_id, kind, sealed, key_for_holder, created_at)
                        VALUES (NEWID(), @lib, @area, @role, @seat, @kind, @b, @b, DATEADD(second, @i, @now));
                        """, ("@lib", library), ("@area", area), ("@role", bySeat ? (object)DBNull.Value : learner.Person), ("@seat", bySeat ? seat : (object)DBNull.Value), ("@kind", kind), ("@b", Blob), ("@now", now), ("@i", i));

            foreach (var bySeat in new[] { false, true })
            {
                var who = bySeat ? "seat" : "account";
                Task<Reply> ListAsync(string? kinds, string? after = null) => bySeat
                    ? CallAsync(typeof(Cogita), "SeatBatchesAsync", null, token, library.ToString(), null, after, kinds)
                    : CallAsync(typeof(Cogita), "MyBatchesAsync", learner, library.ToString(), null, after, kinds);
                string Kinds(Reply r) => string.Join(",", r.List("batches").Select(b => b.GetProperty("kind").GetString()));
                /* Without its two times, the answer is one text. */
                string Text(Reply r) => string.Join("|", r.Json.EnumerateObject().Where(p => p.Name != "now").Select(p => $"{p.Name}={p.Value.GetRawText()}"));
                var all = await ListAsync(null);
                check(all.Status == 200 && Kinds(all) == "answers,position,answers,values", $"kinds, {who}: absent — everything, as before");
                check(Text(await ListAsync("answers,position,values")) == Text(all), $"kinds, {who}: all named — the same answer, field for field");
                var places = await ListAsync("position");
                check(Kinds(places) == "position" && Kinds(await ListAsync("position,answers")) == "answers,position,answers" && Kinds(await ListAsync("run")) == "", $"kinds, {who}: only the kinds asked for, in the order of time");
                var total = places.Json.GetProperty("total");
                check(bySeat ? total.ValueKind == JsonValueKind.Null : total.GetInt32() == 1, $"kinds, {who}: the number on the first page counts the same kinds");
                check((await ListAsync("position,places")).Status == 400 && (await ListAsync("")).Status == 400 && (await ListAsync("counts")).Status == 400, $"kinds, {who}: an unknown kind is refused");
            }
        }

        /// <summary>5,000 moves with an old version each and 500 changed entries, about 3 kB per envelope — while another browser goes on syncing both bases.</summary>
        private async Task SizeAsync(Actor writer, Guid area)
        {
            const int moves = 5000, changed = 500;
            var big = await BaseAsync(area);
            var part = await BaseAsync(area);
            await ExecAsync("""
                INSERT INTO app.library_entry (id, library_id, kind, epoch, sealed, version, created_at, updated_at)
                SELECT TOP (@n) NEWID(), @l, N'question', 1, CRYPT_GEN_RANDOM(3000), 2, @then, @then FROM sys.all_columns a CROSS JOIN sys.all_columns b;
                INSERT INTO app.library_entry_version (entry_id, version, kind, epoch, sealed, written_at)
                SELECT id, 1, kind, 1, sealed, @then FROM app.library_entry WHERE library_id = @l;
                """, ("@n", moves), ("@l", big), ("@then", now.AddDays(-1)));
            var ids = new List<Guid>();
            await using (var c = await OpenAsync())
            await using (var cmd = new SqlCommand("SELECT id FROM app.library_entry WHERE library_id = @l ORDER BY updated_at, id;", c))
            {
                cmd.Parameters.AddWithValue("@l", big);
                await using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync()) ids.Add(r.GetGuid(0));
            }

            /* The other browser: asks each base for what is new since its last answer, again and again, and keeps what it hears. */
            var heard = new Dictionary<Guid, HashSet<string>> { [big] = [.. ids.Select(i => Ids.ToText(i)!)], [part] = [] };
            var asked = new Dictionary<Guid, string> { [big] = DateTimeOffset.UtcNow.ToString("O"), [part] = DateTimeOffset.UtcNow.ToString("O") };
            var longest = 0L;
            async Task HearAsync(Guid library)
            {
                var clock = Stopwatch.StartNew();
                var sync = await SyncAsync(writer, library, asked[library]);
                longest = Math.Max(longest, clock.ElapsedMilliseconds);
                asked[library] = sync.Json.GetProperty("now").GetString()!;
                foreach (var x in sync.List("entries"))
                {
                    var id = x.GetProperty("entryId").GetString()!;
                    if (x.GetProperty("deletedAt").ValueKind == JsonValueKind.Null) heard[library].Add(id); else heard[library].Remove(id);
                }
            }
            var over = false;
            var other = Task.Run(async () => { while (!Volatile.Read(ref over)) { await HearAsync(part); await HearAsync(big); await Task.Delay(20); } });

            var request = ids.Select(i => Move(i, big, part, 2)).ToList();
            var rows = ids.Where((_, i) => i % (moves / changed) == 0).Select(i => Row(i, 2, size: 3000)).ToList();
            var time = Stopwatch.StartNew();
            var done = await MoveAsync(writer, request, new Library.SaveTogetherPart(part.ToString(), rows));
            time.Stop();
            Volatile.Write(ref over, true);
            await other;
            await HearAsync(part);
            await HearAsync(big);

            check(done.Status == 200 && done.Json.GetProperty("moved").GetInt32() == moves && done.List("parts")[0].GetProperty("saved").GetInt32() == changed, "size: 5,000 entries moved and 500 of them changed in one step");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE library_id = @p AND version = 2;", ("@p", part)) == moves - changed
                && await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE library_id = @p AND version = 3;", ("@p", part)) == changed
                && await CountAsync("SELECT COUNT(*) FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id = @p;", ("@p", part)) == moves + changed, "size: every entry and every old version is there");
            var unchanged = ids.Where((_, i) => i % (moves / changed) != 0).Select(i => Ids.ToText(i)).ToList();
            var order = (await SyncAsync(writer, part)).List("entries").Select(x => x.GetProperty("entryId").GetString()).ToList();
            check(order.Take(moves - changed).SequenceEqual(unchanged), "size: in the old order, the changed ones after them");
            check(heard[part].Count == moves && heard[big].Count == 0, $"size: the other browser, syncing all the time, missed nothing ({heard[part].Count} there, {heard[big].Count} left)");
            Console.WriteLine($"MoveTogetherChecks: {moves} moves + {changed} changed entries in {time.ElapsedMilliseconds} ms; the longest sync of another browser meanwhile {longest} ms.");
        }
    }
}
