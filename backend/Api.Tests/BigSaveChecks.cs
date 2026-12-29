using System.Diagnostics;
using System.Security.Cryptography;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

/// <summary>
/// 2026-12-29 — LARGE LIBRARIES (<c>Library.Room.cs</c>, <c>Library.Pages.cs</c>), with the database and the helpers of <c>MoveTogetherChecks</c>:
/// the limit of the entries and what counts, what a save of many leaves behind, the sync in pages, and one import of ten thousand changes.
/// </summary>
internal static partial class MoveTogetherChecks
{
    public static async Task BigAsync(Action<bool, string> check)
    {
        var connection = Phase0Db.Connection("BigSaveChecks");
        if (connection is null) return;
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var scenario = new Scenario(connection, check);
        try { await scenario.BigSaveAsync(); }
        finally { await scenario.CleanAsync(); Environment.SetEnvironmentVariable("API_CONNECTION", before); }
    }

    private sealed partial class Scenario
    {
        private Task SeedAsync(Guid library, int n, int size, bool dead = false) => ExecAsync($"""
            INSERT INTO app.library_entry (id, library_id, kind, epoch, sealed, version, created_at, updated_at, deleted_at)
            SELECT TOP (@n) NEWID(), @l, N'question', 1, {(dead ? "NULL" : "CRYPT_GEN_RANDOM(@s)")}, 1, @then, @then, {(dead ? "@then" : "NULL")}
              FROM sys.all_columns a CROSS JOIN sys.all_columns b;
            """, ("@n", n), ("@l", library), ("@s", size), ("@then", now.AddDays(-1)));

        private async Task<List<Guid>> IdsAsync(Guid library, int n)
        {
            var ids = new List<Guid>();
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SELECT TOP (@n) id FROM app.library_entry WHERE library_id = @l AND deleted_at IS NULL ORDER BY id;", c);
            cmd.Parameters.AddWithValue("@l", library);
            cmd.Parameters.AddWithValue("@n", n);
            await using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync()) ids.Add(r.GetGuid(0));
            return ids;
        }

        private async Task<string> StageAllAsync(Actor who, Guid library, List<Library.SaveManyEntry> rows, List<Library.SaveManyRemove> gone)
        {
            string? token = null;
            var part = 0;
            foreach (var piece in rows.Chunk(2000))
                token = (await CallAsync(typeof(Library), "StageAsync", who, library, new Library.SaveStageRequest(token, part++, [.. piece]))).Json.GetProperty("token").GetString();
            foreach (var piece in gone.Chunk(2000))
                token = (await CallAsync(typeof(Library), "StageAsync", who, library, new Library.SaveStageRequest(token, part++, null, [.. piece]))).Json.GetProperty("token").GetString();
            return token!;
        }

        /// <summary>The limit: what counts, what a save adds, and what the refusal says.</summary>
        private async Task RoomAsync(Actor writer, Actor reader, Guid area)
        {
            const string Limit = "Cogita:LibraryMaxEntries";
            check(Library.MaxEntriesOf((IConfiguration?)null) == 200_000 && Library.EntriesFit(5, 1, 6) && !Library.EntriesFit(5, 2, 6) && Library.EntriesFit(9, 0, 6) && Library.EntriesFit(int.MaxValue, -1, 6),
                "room: 200,000 unless told otherwise; exactly up to the limit; what adds nothing always goes");
            foreach (var odd in new[] { "", "x", "0", "-5", "1.5", "2000000" })
            {
                Settings[Limit] = odd;
                check(Library.MaxEntriesOf(Settings) == Library.DefaultMaxEntries, $"room: \"{odd}\" is no limit, the default holds");
            }

            var big = await BaseAsync(area);
            await SeedAsync(big, 4, 60);
            await SeedAsync(big, 5, 0, dead: true);
            var live = await IdsAsync(big, 4);
            var dead = (Guid)(await ScalarAsync("SELECT TOP (1) id FROM app.library_entry WHERE library_id = @l AND deleted_at IS NOT NULL;", ("@l", big)))!;
            Task<Reply> Save(List<Library.SaveManyEntry>? rows, List<Library.SaveManyRemove>? gone = null) => CallAsync(typeof(Library), "SaveManyAsync", writer, big, new Library.SaveManyRequest(rows, gone));
            Task<Reply> One(Guid id, int version) => CallAsync(typeof(Library), "SaveAsync", writer, big, id, new Library.EntryRequest("question", 1, Sealed(), version));
            Library.SaveManyRemove Gone(Guid id, int version = 1) => new(id.ToString(), version);
            (long, long, long) Said(Reply r) => (r.Json.GetProperty("now").GetInt64(), r.Json.GetProperty("after").GetInt64(), r.Json.GetProperty("max").GetInt64());

            Settings[Limit] = "6";
            var room = (await CallAsync(typeof(Library), "EntryRoomAsync", writer, big)).Json;
            check(room.GetProperty("entries").GetInt32() == 4 && room.GetProperty("max").GetInt32() == 6 && room.GetProperty("maxItems").GetInt32() == 20_000, "room: the preview learns what is there (removed ones not counted) and what may be");
            check((await CallAsync(typeof(Library), "EntryRoomAsync", reader, big)).Status == 403 && (await CallAsync(typeof(Library), "EntryRoomAsync", null, big)).Status == 401, "room: only for who may write");

            var state = await StateAsync();
            var full = await Save([Row(Guid.NewGuid()), Row(Guid.NewGuid()), Row(Guid.NewGuid())]);
            check(full.Status == 400 && full.Verdict == "full" && Said(full) == (4, 7, 6), "room: the refusal says how many there are, would be and may be");
            var token = await StageAllAsync(writer, big, [Row(Guid.NewGuid()), Row(Guid.NewGuid()), Row(Guid.NewGuid())], []);
            check((await CallAsync(typeof(Library), "SaveManyAsync", writer, big, new Library.SaveManyRequest(null, null, token))).Verdict == "full"
                && await CountAsync("SELECT COUNT(*) FROM app.library_save_stage WHERE library_id = @l;", ("@l", big)) == 0, "room: a staged save the same, and its pieces are gone");
            var together = await CallAsync(typeof(Library), "SaveTogetherAsync", writer, new Library.SaveTogetherRequest([new Library.SaveTogetherPart(big.ToString(), [Row(dead, 1), Row(Guid.NewGuid()), Row(Guid.NewGuid())])]));
            check(together.Verdict == "full" && Said(together) == (4, 7, 6) && together.Json.GetProperty("library").GetString() == Ids.ToText(big), "room: a removed entry that comes back counts, and a common save names the library");
            check(await StateAsync() == state, "room: nothing was written by the refusals");

            check((await Save([Row(Guid.NewGuid()), Row(dead, 1)])).Status == 200, "room: up to the limit");
            check((await One(Guid.NewGuid(), 0)).Verdict == "full" && (await One(live[0], 1)).Status == 200, "room: full: a single new entry is refused, a changed one goes");
            check((await Save([Row(Guid.NewGuid()), Row(Guid.NewGuid())], [Gone(live[1]), Gone(live[2])])).Status == 200, "room: full: what the same save removes makes room");
            Settings[Limit] = "2";
            check((await Save([Row(live[0], 2), Row(Guid.NewGuid())], [Gone(live[3])])).Status == 200, "room: over a lowered limit a save that adds nothing still goes");
            check((await Save([Row(Guid.NewGuid())])).Verdict == "full", "room: over the limit nothing new");
            Settings[Limit] = null;
            check((await Save([Row(Guid.NewGuid())])).Status == 200, "room: and with the limit back it goes again");
        }

        /// <summary>What a save of many leaves in the database: the same as one entry after the other.</summary>
        private async Task WrittenAsync(Actor writer, Guid area)
        {
            var big = await BaseAsync(area);
            var changed = await EntryAsync(writer, big, 2);
            var gone = await EntryAsync(writer, big);
            var back = await EntryAsync(writer, big);
            var other = await EntryAsync(writer, big);
            await CallAsync(typeof(Library), "RemoveAsync", writer, big, back);
            await ExecAsync("""
                INSERT INTO app.library_public_ref (entry_id, ref_id) VALUES (@g, @o), (@o, @g), (@o, @c);
                UPDATE app.library_entry SET published_at = @now, published_as = N'explicit', public_sort = N'x', public_json = N'{}' WHERE id IN (@g, @c);
                """, ("@g", gone), ("@o", other), ("@c", changed), ("@now", now));
            var before = (byte[])(await ScalarAsync("SELECT sealed FROM app.library_entry WHERE id = @id;", ("@id", changed)))!;
            var lost = (byte[])(await ScalarAsync("SELECT sealed FROM app.library_entry WHERE id = @id;", ("@id", gone)))!;
            var made = Guid.NewGuid();
            var rows = new List<Library.SaveManyEntry> { Row(made, 0, "slide"), Row(changed, 2, "flow"), Row(back, 2) };
            var done = await CallAsync(typeof(Library), "SaveManyAsync", writer, big, new Library.SaveManyRequest(rows, [new(gone.ToString(), 1)]));
            check(done.Status == 200 && done.List("entries").Select(e => (e.GetProperty("entryId").GetString(), e.GetProperty("version").GetInt32())).SequenceEqual([(Ids.ToText(made), 1), (Ids.ToText(changed), 3), (Ids.ToText(back), 3)])
                && done.List("removed").Single().GetProperty("version").GetInt32() == 2, "written: the answer names every entry in its order with its new version");
            var at = done.List("entries")[0].GetProperty("updatedAt").GetDateTimeOffset();
            async Task<bool> Is(Guid id, string what, params (string, object?)[] more) =>
                await CountAsync($"SELECT COUNT(*) FROM app.library_entry WHERE id = @id AND updated_at = @at AND {what};", [("@id", id), ("@at", at), .. more]) == 1;
            check(await Is(made, "kind = N'slide' AND version = 1 AND created_at = @at AND sealed = @s AND written_by_account_id = @a", ("@s", Base64Url.Decode(rows[0].Sealed!)), ("@a", writer.Account)), "written: a new entry");
            check(await Is(changed, "kind = N'flow' AND version = 3 AND created_at < @at AND sealed = @s AND published_at IS NOT NULL", ("@s", Base64Url.Decode(rows[1].Sealed!))), "written: a changed one, the rest of its row untouched");
            check(await Is(back, "version = 3 AND deleted_at IS NULL AND sealed = @s", ("@s", Base64Url.Decode(rows[2].Sealed!))), "written: a removed one is there again");
            check(await Is(gone, "version = 2 AND deleted_at = @at AND sealed IS NULL AND published_at IS NULL AND published_as IS NULL AND public_sort IS NULL AND public_json IS NULL"), "written: a removed one is a mark, nothing of it stays open");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_entry_version WHERE entry_id = @id AND version = 2 AND sealed = @s AND written_by_account_id = @a;", ("@id", changed), ("@s", before), ("@a", writer.Account)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.library_entry_version WHERE entry_id = @id AND version = 1 AND sealed = @s;", ("@id", gone), ("@s", lost)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.library_entry_version WHERE entry_id IN (@m, @b);", ("@m", made), ("@b", back)) == 1, "written: the old seals stay as versions, each once");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_public_ref WHERE entry_id = @o AND ref_id = @c;", ("@o", other), ("@c", changed)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.library_public_ref WHERE entry_id = @g OR ref_id = @g;", ("@g", gone)) == 0, "written: only the open references of the removed one go");
        }

        /// <summary>A library read in pages is the library read at once.</summary>
        private async Task PagesAsync(Actor writer, Guid area)
        {
            var big = await BaseAsync(area);
            var part = await BaseAsync(area);
            await SeedAsync(big, 7, 60);
            var moved = await EntryAsync(writer, big);
            await EntryAsync(writer, big);
            Task<Reply> Page(string? since, string? after, string? kinds = null) => CallAsync(typeof(Library), "EntriesAsync", writer, big, since, "1", null, kinds, "1", after);
            async Task<(List<string> Ids, int Pages, string Now)> Walk(string? since, Func<int, Task>? between = null, string? kinds = null)
            {
                var ids = new List<string>();
                string? after = null, first = null;
                for (var n = 1; ; n++)
                {
                    var page = await Page(since, after, kinds);
                    first ??= page.Json.GetProperty("now").GetString();
                    ids.AddRange(page.List("entries").Select(e => e.GetProperty("entryId").GetString()!));
                    after = page.Json.GetProperty("next").GetString();
                    if (after is null) return (ids, n, first!);
                    check(page.Body.IndexOf("\"next\"", StringComparison.Ordinal) < page.Body.IndexOf("\"entries\"", StringComparison.Ordinal), "pages: what comes next stands before the rows (the browser cuts the answer there)");
                    if (between is not null) await between(n);
                }
            }

            var (rows, bytes) = (Library.PageRows, Library.PageBytes);
            try
            {
                var whole = (await SyncAsync(writer, big)).List("entries").Select(e => e.GetProperty("entryId").GetString()!).ToList();
                var one = await Walk(null);
                check(one.Pages == 1 && whole.Count == 9 && one.Ids.Order().SequenceEqual(whole.Order()), "pages: a small library is one page");
                Library.PageRows = 2;
                var many = await Walk(null);
                check(many.Pages == 5 && many.Ids.SequenceEqual(one.Ids), "pages: many pages, the same rows in the same order, seven of them with one time");
                Library.PageRows = rows; Library.PageBytes = 150;
                check((await Walk(null)).Ids.SequenceEqual(one.Ids) && (await Walk(null)).Pages > 3, "pages: a page ends by its size too");
                Library.PageBytes = bytes; Library.PageRows = 2;
                check((await Walk(null, kinds: "question")).Ids.SequenceEqual(one.Ids) && (await Walk(null, kinds: "slide")).Ids.Count == 0, "pages: with kinds as well");

                var late = Guid.Parse(one.Ids[0]);
                var during = await Walk(null, async n => { if (n == 1) await CallAsync(typeof(Library), "SaveAsync", writer, big, late, new Library.EntryRequest("question", 1, Sealed(), 1)); });
                check(during.Ids.Count(i => i == one.Ids[0]) == 2 && during.Ids[^1] == one.Ids[0] && during.Ids.Distinct().Count() == 9, "pages: an entry changed meanwhile comes again, later");

                check((await MoveAsync(writer, [Move(moved, big, part)])).Status == 200, "pages: one entry moves to another base");
                var since = await Walk(now.AddDays(-2).ToString("O"));
                check(since.Pages > 3 && since.Ids.Count(i => i == Ids.ToText(moved)) == 1 && since.Ids[^1] == Ids.ToText(moved), "pages: what moved away comes once, on the last page");
                check((await Page(null, "x")).Status == 400 && (await Page(null, "12_x")).Status == 400 && (await Page(null, "99999999999999999999_" + moved)).Status == 400, "pages: only a place this service named");
            }
            finally { (Library.PageRows, Library.PageBytes) = (rows, bytes); }
        }

        /// <summary>The import that failed on 2026-12-28 (4,720 new, 4,751 changed, 534 removed) into a large library, with its times; and what a real failure is called.</summary>
        public async Task BigSaveAsync()
        {
            var writer = await AccountAsync("big");
            var area = await AreaAsync("big");
            await MemberAsync(writer, area, "write");
            var big = await BaseAsync(area);
            var live = int.Parse(Environment.GetEnvironmentVariable("BIG_LIVE") ?? "12000");
            await SeedAsync(big, live, 2500);
            var ids = await IdsAsync(big, 4751 + 534);
            var rows = Enumerable.Range(0, 4720).Select(_ => Row(Guid.NewGuid(), size: 2500)).Concat(ids.Take(4751).Select(i => Row(i, 1, size: 2500))).ToList();
            var clock = Stopwatch.StartNew();
            var token = await StageAllAsync(writer, big, rows, [.. ids.Skip(4751).Select(i => new Library.SaveManyRemove(i.ToString(), 1))]);
            var staged = clock.ElapsedMilliseconds;
            clock.Restart();
            var done = await CallAsync(typeof(Library), "SaveManyAsync", writer, big, new Library.SaveManyRequest(null, null, token));
            var saved = clock.ElapsedMilliseconds;
            check(done.Status == 200 && done.Json.GetProperty("saved").GetInt32() == 9471 && done.List("removed").Count == 534, "big: ten thousand changes in one save");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE library_id = @l AND deleted_at IS NULL;", ("@l", big)) == live + 4720 - 534
                && await CountAsync("SELECT COUNT(*) FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id = @l;", ("@l", big)) == 4751 + 534, "big: every one is there, and every old seal");

            clock.Restart();
            var room = (await CallAsync(typeof(Library), "EntryRoomAsync", writer, big)).Json.GetProperty("entries").GetInt32();
            var counted = clock.ElapsedMilliseconds;
            clock.Restart();
            var seen = new HashSet<string>();
            string? after = null;
            int pages = 0, most = 0;
            do
            {
                var page = await CallAsync(typeof(Library), "EntriesAsync", writer, big, null, "1", null, null, "1", after);
                foreach (var e in page.List("entries")) seen.Add(e.GetProperty("entryId").GetString()!);
                after = page.Json.GetProperty("next").GetString();
                (pages, most) = (pages + 1, Math.Max(most, page.Body.Length));
            } while (after is not null);
            check(seen.Count == room && most < 40 * 1024 * 1024, "big: the pages bring the whole library, none of them huge");
            Console.WriteLine($"BigSaveChecks: {live} entries; staged in {staged} ms, saved in {saved} ms, counted in {counted} ms, read in {clock.ElapsedMilliseconds} ms ({pages} pages, the largest {most / 1048576} MB).");

            await using var c = await OpenAsync();
            await using var wait = new SqlCommand("WAITFOR DELAY '00:00:05';", c) { CommandTimeout = 1 };
            string? named = null;
            try { await wait.ExecuteNonQueryAsync(); }
            catch (SqlException e) { named = ServiceFault.Of(e)?.Code; }
            check(named == "dbTimeout", "big: a statement that takes too long is called by its name");
        }
    }
}
