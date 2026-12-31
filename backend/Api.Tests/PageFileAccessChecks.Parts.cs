using System.Collections.Concurrent;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.Json;
using Api;
using Microsoft.Extensions.DependencyInjection;
using Kernel;
using Microsoft.Data.SqlClient;

/// <summary>
/// 2026-12-30 — A FILE IN A PART FOR ONE GROUP GOES TO THIS GROUP, also when the page is public; and the script that lists what that changes
/// (<c>Sql/diagnostics/part-files.sql</c>) says the same as the service.
/// </summary>
internal static partial class PageFileAccessChecks
{
    /// <summary>Counts the questions to the database while it lives.</summary>
    private sealed class Questions : IObserver<DiagnosticListener>, IObserver<KeyValuePair<string, object?>>, IDisposable
    {
        private readonly ConcurrentBag<IDisposable> held = [];
        private int count;
        public int Count => Volatile.Read(ref count);
        public Questions() => held.Add(DiagnosticListener.AllListeners.Subscribe(this));
        public void OnNext(DiagnosticListener one) { if (one.Name == "SqlClientDiagnosticListener") held.Add(one.Subscribe(this)); }
        public void OnNext(KeyValuePair<string, object?> one) { if (one.Key.EndsWith("WriteCommandBefore", StringComparison.Ordinal)) Interlocked.Increment(ref count); }
        public void OnCompleted() { }
        public void OnError(Exception error) { }
        public void Dispose() { foreach (var one in held) one.Dispose(); }
    }

    private sealed partial class Scenario
    {
        private static object Input(Guid id, string config, Guid? audience = null, string layout = "{}", Guid? module = null, string kind = "image") =>
            new { id = Ids.ToText(id), kind, layout, config, moduleId = module is { } one ? Ids.ToText(one) : null, audienceAreaId = audience is { } area ? Ids.ToText(area) : null };

        private Task<Reply> PutAsync(string path, Actor who, params object[] parts) => SaveAsync(HttpMethod.Put, "/workspace/parts", who, new { path, parts });

        /// <summary>A link with access that reads an area; what the browser sends for it.</summary>
        private async Task<(string Asks, Guid Id)> LinkAsync(Guid area, Actor by)
        {
            var (role, id, proof) = (await RoleAsync("role"), Guid.NewGuid(), RandomNumberGenerator.GetBytes(32));
            await MayAsync(role, area, "read");
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, max_uses)
                VALUES (@id, @r, @t, @b, @by, @now, DATEADD(day, 30, @now), N'area-link', 50);
                """, ("@id", id), ("@r", role), ("@t", SHA256.HashData(proof)), ("@b", Blob), ("@by", by.Person), ("@now", now));
            return ($"links={Base64Url.Encode(proof)}", id);
        }

        public async Task GroupOnlyAsync()
        {
            var leader = await AccountAsync("leads7");
            var member = await AccountAsync("reads7");
            var stranger = await AccountAsync("other7");
            var (group, theirs) = (await RoleAsync("group"), await RoleAsync("group"));
            await HoldsAsync(leader.Person, group);
            await HoldsAsync(stranger.Person, theirs);
            var area = await AreaAsync("parents");
            await MayAsync(member.Person, area, "read");
            await MayAsync(leader.Person, area, "read");
            var seat = await SeatAsync(area);
            var link = await LinkAsync(area, leader);
            var page = await PageAsync("gopen", group, null);
            /* A public page is only saved where somebody answers for it. */
            var office = await AreaAsync("goffice");
            await ExecAsync("""
                INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, N'made-up', @since);
                INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
                """, ("@id", Guid.NewGuid()), ("@area", office), ("@since", now.AddMinutes(-5)));
            Task AnsweredAsync(Guid one) => ExecAsync("UPDATE app.slug SET controller_area_id = @a WHERE id = @id;", ("@a", office), ("@id", one));
            await AnsweredAsync(page.Id);

            /* Everywhere a part can name a file: what it says, how it looks, the module behind it, an address that was copied into it. */
            var (photo, ground, inModule, copied) = (await FileOfAsync(page.Id), await FileOfAsync(page.Id), await FileOfAsync(page.Id), await FileOfAsync(page.Id));
            var film = await FileOfAsync(page.Id, "video/mp4", Film);
            var paper = await FileOfAsync(page.Id, "application/pdf", "%PDF-1.7 made up"u8.ToArray());
            var (forAll, both, behind, unused) = (await FileOfAsync(page.Id), await FileOfAsync(page.Id), await FileOfAsync(page.Id), await FileOfAsync(page.Id));
            var linkedByAll = await FileOfAsync(page.Id);
            var module = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, created_at, config) VALUES (@m, N'image', @now, @c);", ("@m", module), ("@now", now), ("@c", Shot(inModule)));
            var (mine, second, third, open) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
            var many = JsonSerializer.Serialize(new { items = new[] { photo, film, paper, both }.Select((one) => new { url = $"page-image:{one}" }) });
            object[] Whole(Guid? audience) =>
            [
                Input(mine, many, audience, JsonSerializer.Serialize(new { slide = new { image = $"page-image:{ground}" } }), kind: "gallery"),
                Input(second, Shot(inModule), audience, module: module),
                Input(third, JsonSerializer.Serialize(new { body = $"[here]({http.BaseAddress}page-image/{copied})" }), audience, kind: "text"),
                Input(open, JsonSerializer.Serialize(new { items = new[] { forAll, both }.Select((one) => new { url = $"page-image:{one}" }), more = $"https://service.example/page-image/{linkedByAll}" }), kind: "gallery")
            ];
            await ExecAsync("UPDATE app.slug SET page_theme = @t WHERE id = @id;", ("@id", page.Id), ("@t", $"{{\"style\":{{\"groundImage\":\"page-image:{behind}\"}}}}"));
            var saved = await PutAsync(page.Path, leader, Whole(area));
            Guid[] hidden = [photo, ground, inModule, copied, film, paper];
            Guid[] shown = [forAll, both, behind, linkedByAll];
            check(saved.Status == 200, $"group part: saved ({saved.Status} {saved.Body})");
            check(hidden.All((one) => saved.Key(one) is not null) && shown.Append(unused).All((one) => saved.Key(one) is null), "group part: the answer to the save brings the editor the keys of exactly what only the group sees");

            /* A stranger, with and without an account, in every way a file is given out. */
            foreach (var one in hidden)
                check(await FileAsync(one) is { Status: 404, Headers.CacheControl.NoStore: true } && await StatusAsync(one, null, stranger) == 404, "group part: a stranger who knows the address gets nothing, like for a file that does not exist");
            check((await FileAsync(photo)).Body == (await FileAsync(Guid.NewGuid())).Body, "… with the very same words");
            check((await FileAsync(film, null, null, ("Range", "bytes=10-19"))).Status == 404, "… nor a piece of a film");
            foreach (var one in shown) check(await FileAsync(one) is { Status: 200, Headers.CacheControl.Public: true }, "what a part for all shows, too, or stands behind the page, stays public");
            check(await FileAsync(unused) is { Status: 200, Headers.CacheControl.Public: true }, "uploaded and placed nowhere: as before, whoever knows the address");

            var plain = await AskAsync($"/page/{page.Path}?keys=1");
            check(plain.Status == 200 && plain.Json.GetProperty("fileKeys").ValueKind == JsonValueKind.Null
                  && hidden.Append(unused).All((one) => !plain.Body.Contains(one.ToString(), StringComparison.OrdinalIgnoreCase)), "the page itself names none of them to a stranger");

            /* The group: account, seat, link. */
            var byMember = await AskAsync($"/page/{page.Path}?keys=1", member);
            var bySeat = await AskAsync($"/page/{page.Path}?keys=1&seats={seat.Token}");
            var byLink = await AskAsync($"/page/{page.Path}?keys=1&{link.Asks}");
            foreach (var (name, reply) in new[] { ("member", byMember), ("seat", bySeat), ("link", byLink) })
            {
                var all = true;
                foreach (var one in hidden) all &= reply.Key(one) is { } key && await FileAsync(one, key, name == "member" ? member : null) is { Status: 200, Headers.CacheControl: { Private: true, Public: false } };
                check(all, $"{name}: a key for every file of the parts for their group, kept only in this browser");
                check(shown.All((one) => reply.Key(one) is null) && reply.Key(unused) is null, $"{name}: none for what everybody sees, none for what is not shown");
            }
            check((await FileAsync(film, bySeat.Key(film), null, ("Range", "bytes=10-19"))).Status == 206 && (await FileAsync(paper, byLink.Key(paper))).Content.ContentDisposition?.DispositionType == "attachment", "pieces of films and papers, too");
            var tag = (await FileAsync(photo, bySeat.Key(photo))).Headers.ETag!.ToString();
            check((await FileAsync(photo, null, null, ("If-None-Match", tag))).Status == 404 && (await FileAsync(photo, bySeat.Key(photo), null, ("If-None-Match", tag))).Status == 304, "asked again: only whoever may hears that it is the same");

            /* Without a key: the session decides, also for an older app. */
            foreach (var one in hidden) check(await FileAsync(one, null, member) is { Status: 200, Headers.CacheControl: { Private: true, NoCache: true } }, "member signed in, without a key: the session is enough");
            check(await StatusAsync(photo, null, leader) == 200, "the editor signed in, without a key");
            foreach (var (name, asks, who) in new[] { ("seat", $"?seats={seat.Token}", (Actor?)null), ("link", $"?{link.Asks}", null), ("member", "", member) })
            {
                var older = await AskAsync($"/page/{page.Path}{asks}", who);
                check(older.Body.Contains($"/page-image/{photo}?k=", StringComparison.Ordinal) && older.Body.Contains($"/page-image/{ground}?k=", StringComparison.Ordinal), $"an older app, {name}: the page carries addresses that open");
            }
            check((await AskAsync($"/page/{page.Path}", leader)).Body.Contains($"page-image:{photo}", StringComparison.Ordinal), "an older app of the editor keeps the names, so nothing else is saved");

            /* Keys that say something else than the part. */
            PageFiles.Reader Seat() => new(PageFiles.ReaderKind.Seat, seat.Id);
            var config = ConfigOf(folder);
            check(await StatusAsync(photo, PageFiles.Sign(config, photo, PageFiles.Place.Page(page.Id), Seat(), now)) == 404, "a key for the page is not enough for a part of it");
            check(await StatusAsync(inModule, PageFiles.Sign(config, inModule, PageFiles.Place.Part(mine), Seat(), now)) == 404, "a key for a part that does not show the file is none");
            check(await StatusAsync(photo, bySeat.Key(film)) == 404, "a key of another file is none");

            /* The report form: what is there to choose. */
            async Task<string> TargetAsync(Actor? who) => (await AskAsync($"/report/target?address={page.Path}", who)).Body;
            var (toStranger, toMember) = (await TargetAsync(null), await TargetAsync(member));
            check(hidden.Append(mine).Append(second).All((one) => !toStranger.Contains(Ids.ToText(one), StringComparison.Ordinal)) && toStranger.Contains(Ids.ToText(forAll), StringComparison.Ordinal) && toStranger.Contains(Ids.ToText(open), StringComparison.Ordinal),
                "reporting: a stranger is offered neither the part nor its files");
            check(hidden.Append(mine).All((one) => toMember.Contains(Ids.ToText(one), StringComparison.Ordinal)), "reporting: the group is offered both");
            check((await AskAsync($"/report/target?kind=file&id={photo}")).Status == 404 && (await AskAsync($"/report/target?kind=file&id={photo}", member)).Status == 200 && (await AskAsync($"/report/target?kind=file&id={forAll}")).Status == 200, "reporting: nor by the id");

            /* From the group to everybody and back: at once, without waiting for what is remembered. */
            check((await PutAsync(page.Path, leader, Whole(null))).Status == 200, "switched to everybody");
            var nowAll = true;
            foreach (var one in hidden) nowAll &= await StatusAsync(one) == 200;
            check(nowAll, "… everybody gets the files at once");
            check((await PutAsync(page.Path, leader, Whole(area))).Status == 200, "switched back");
            var nowNone = true;
            foreach (var one in hidden) nowNone &= await StatusAsync(one) == 404;
            check(nowNone, "… nobody else gets them, at once");
            check(await StatusAsync(photo, bySeat.Key(photo)) == 200 && await StatusAsync(photo, null, member) == 200, "… and the group goes on");

            /* Who left the group. */
            await RemovedAsync(member.Person, area);
            await ExecAsync("UPDATE app.access SET revoked_at = SYSDATETIMEOFFSET() WHERE id = @id; UPDATE app.invitation SET revoked_at = SYSDATETIMEOFFSET() WHERE id = @l;", ("@id", seat.Id), ("@l", link.Id));
            PageFiles.Forget();
            check(await StatusAsync(photo, byMember.Key(photo)) == 404 && await StatusAsync(photo, null, member) == 404, "former member: neither by the old address nor by the session, although the page is public");
            check(await StatusAsync(photo, bySeat.Key(photo)) == 404 && await StatusAsync(photo, byLink.Key(photo)) == 404, "a seat and a link taken back: the same");
            check((await AskAsync($"/page/{page.Path}?keys=1", member)).Status == 200, "… the page itself stays open for them");

            /* Somebody else's page. */
            var alien = await PageAsync("galien", theirs, null);
            await AnsweredAsync(alien.Id);
            check((await PutAsync(alien.Path, stranger, Input(Guid.NewGuid(), Shot(photo)))).Status == 403, "a stranger cannot name such a file on a page of their own");
            check((await PutAsync(alien.Path, stranger, Input(Guid.NewGuid(), JsonSerializer.Serialize(new { body = $"https://x.example/page-image/{photo}" }), kind: "text"))).Status == 403, "… nor by its address");
            check((await PutAsync(alien.Path, stranger, Input(Guid.NewGuid(), Shot(forAll)))).Status == 200, "… a file everybody sees they can");

            /* A public place that names it makes it public, whoever leads that place: also when the member who placed it has left the group. */
            var placed = await PartAsync(alien.Id, paper);
            PageFiles.Forget();
            check(await StatusAsync(paper) == 200 && await StatusAsync(photo) == 404, "it stands on somebody else's public page: public, whoever leads that page");
            var again7 = await PutAsync(alien.Path, stranger, Input(placed, Shot(paper)));
            check(again7.Status == 200, $"… and stays there when that page is saved again ({again7.Status} {again7.Body})");
            await ExecAsync("DELETE FROM app.slug_part WHERE id = @id;", ("@id", placed));
            PageFiles.Forget();
            check(await StatusAsync(paper) == 404, "… gone from there: the group only");
            await PartAsync(alien.Id, copied);
            PageFiles.Forget();

            /* A public place of somebody who may: public there, and so everywhere. */
            var ours = await PageAsync("gours", group, null);
            await AnsweredAsync(ours.Id);
            check((await PutAsync(ours.Path, leader, Input(Guid.NewGuid(), Shot(ground)))).Status == 200 && await FileAsync(ground) is { Status: 200, Headers.CacheControl.Public: true }, "shown on another public page of the same leader: public, at once");
            var cardArea = await AreaAsync("gevent");
            await MayAsync(group, cardArea, "admin");
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, slug_id, image_id, created_at, updated_at) VALUES (@a, N'event', @s, @i, @now, @now);", ("@a", cardArea), ("@s", ours.Id), ("@i", inModule), ("@now", now));
            PageFiles.Forget();
            check(await StatusAsync(inModule) == 200, "on a public card: public");

            /* A picture that was taken over from a public page and has gone from it stays where it is shown. */
            var (from, taken) = (await PageAsync("gfrom", theirs, null), Guid.Empty);
            taken = await FileOfAsync(from.Id);
            await ShowsAsync(ours.Id, taken);
            PageFiles.Forget();
            check(await StatusAsync(taken) == 200, "taken over from somebody else's public page that does not show it any more: it stays");

            /* The same file in parts for the group on two pages: the second opens it, too. */
            var singers = await AreaAsync("gsingers");
            var singer = await AccountAsync("gsinger");
            await MayAsync(singer.Person, singers, "read");
            var twice = await PageAsync("gtwice", group, null);
            await PartAsync(twice.Id, film, singers);
            PageFiles.Forget();
            var bySinger = await AskAsync($"/page/{twice.Path}?keys=1", singer);
            check(await StatusAsync(film, bySinger.Key(film), singer) == 200 && await StatusAsync(film, null, singer) == 200 && await StatusAsync(film) == 404 && await StatusAsync(photo, null, singer) == 404, "in a part for another group on another page: that group gets this file, and only this one");

            /* A page with limited access, with a part for a smaller group; one browser holds a link for the page and a seat for the group. */
            var (readers, few) = (await AreaAsync("greaders"), await AreaAsync("gfew"));
            var guest = await AccountAsync("gguest");
            await MayAsync(guest.Person, readers, "read");
            var closed = await PageAsync("gclosed", group, readers);
            var (wide, narrow) = (await FileOfAsync(closed.Id), await FileOfAsync(closed.Id));
            await PartAsync(closed.Id, wide);
            await PartAsync(closed.Id, narrow, few);
            var (pageLink, fewSeat) = (await LinkAsync(readers, leader), await SeatAsync(few));
            PageFiles.Forget();
            check(await StatusAsync(wide, null, guest) == 200 && await StatusAsync(narrow, null, guest) == 404, "a page with limited access: whoever opens it gets its files, but not those of a part for a smaller group");
            var mixed = await AskAsync($"/page/{closed.Path}?keys=1&seats={fewSeat.Token}&{pageLink.Asks}");
            check(mixed.Status == 200 && mixed.Key(narrow) is not null && await StatusAsync(narrow, mixed.Key(narrow)) == 200, "the page through a link, the part through a seat: the key holds for both together");
            check(await StatusAsync(narrow, PageFiles.Sign(config, narrow, PageFiles.Place.Page(closed.Id), new(PageFiles.ReaderKind.Link, pageLink.Id), now)) == 404, "… the link alone does not open the file");
            await ExecAsync("UPDATE app.invitation SET revoked_at = SYSDATETIMEOFFSET() WHERE id = @l;", ("@l", pageLink.Id));
            PageFiles.Forget();
            check(await StatusAsync(narrow, mixed.Key(narrow)) == 404, "… the link taken back: the key ends");

            /* Blocked after a report. */
            var hers = await AccountAsync("greads");
            await MayAsync(hers.Person, area, "read");
            PageFiles.Forget();
            check(await StatusAsync(paper, null, hers) == 200, "before: the group gets the paper");
            var report = await BlockAsync("part", mine);
            check(await StatusAsync(paper, null, hers) == 451 && await StatusAsync(paper) == 404 && await StatusAsync(paper, null, stranger) == 404, "the part blocked after a report: the group hears that its files are blocked, anybody else nothing");
            await RestoreAsync(report);

            await ScriptAsync([page.Id, alien.Id, ours.Id, from.Id, twice.Id, closed.Id]);

            /* The part removed. */
            check((await PutAsync(page.Path, leader, Whole(area)[^1])).Status == 200, "the parts for the group removed");
            check(await StatusAsync(paper) == (await RemembersAsync() ? 404 : 200) && await StatusAsync(paper, null, hers) == 200 && await StatusAsync(paper, null, leader) == 200, "… their files stay with the group and whoever may change the page, at once");

            /* What it costs. */
            var gallery = await PageAsync("gmany", group, null);
            var pictures = new List<Guid>();
            for (var i = 0; i < 30; i++) pictures.Add(await FileOfAsync(gallery.Id));
            await ShowsAsync(gallery.Id, [.. pictures]);
            PageFiles.Forget();
            using var questions = new Questions();
            var before = questions.Count;
            check((await AskAsync($"/page/{gallery.Path}?keys=1")).Status == 200, "a public page with thirty pictures");
            var forPage = questions.Count - before;
            before = questions.Count;
            check((await Task.WhenAll(pictures.Select((one) => StatusAsync(one)))).All((one) => one == 200), "… all of them come");
            var first = questions.Count - before;
            before = questions.Count;
            await Task.WhenAll(pictures.Select((one) => StatusAsync(one)));
            var again = questions.Count - before;
            Console.WriteLine($"PageFileAccessChecks: a public page with 30 pictures: {forPage} questions for the page, {first} for the pictures, {again} for the pictures once more.");
            /* One for each file, one for what the page shows, one for what only blocked parts show (that one for all pages together). */
            check(first == 32 && again == 30, $"public pictures: one question for each, and once in half a minute one for the page (counted {first} and {again})");
        }

        /// <summary><c>part-files.sql</c> and the service agree about every file of these pages.</summary>
        private async Task ScriptAsync(IReadOnlyCollection<Guid> pages, int atLeastHidden = 4, int atLeastOpen = 3, string when = "")
        {
            static string? Script(string? from)
            {
                for (; from is not null; from = Path.GetDirectoryName(from))
                    if (Path.Combine(from, "backend", "Api", "Sql", "diagnostics", "part-files.sql") is var one && File.Exists(one)) return one;
                return null;
            }
            if ((Script(AppContext.BaseDirectory) ?? Script(Directory.GetCurrentDirectory())) is not { } script)
            {
                Console.WriteLine("PageFileAccessChecks: part-files.sql not found from here — skipped.");
                return;
            }
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            var (gone, stay) = (new HashSet<Guid>(), new HashSet<Guid>());
            await using (var cmd = new SqlCommand(await File.ReadAllTextAsync(script), c))
            {
                await using var reader = await cmd.ExecuteReaderAsync();
                await reader.NextResultAsync();
                while (await reader.ReadAsync()) gone.Add(reader.GetGuid(1));
                await reader.NextResultAsync();
                while (await reader.ReadAsync()) stay.Add(reader.GetGuid(1));
            }
            var files = new List<Guid>();
            var inGroupPart = new HashSet<Guid>();
            await using (var cmd = new SqlCommand($"SELECT id, slug_id FROM app.page_image WHERE slug_id IN ({string.Join(", ", pages.Select((one) => $"'{one}'"))});", c))
            {
                await using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync()) files.Add(reader.GetGuid(0));
            }
            PageFiles.Forget();
            foreach (var one in pages)
            {
                /* A page that is blocked, or in the bin, shows its parts to nobody. */
                if (await OneAsync($"SELECT 1 WHERE {Takedowns.Exists("page", "@id")};", ("@id", one)) is not null) continue;
                foreach (var part in (await PageFiles.FrontAsync(c, one)).Parts.Values.Where((one) => !one.Blocked)) inGroupPart.UnionWith(part.Files);
            }

            /* What only a blocked part shows nobody sees today either. */
            var blocked = await PageFiles.OnlyInBlocked.GetAsync(app!.Services.GetRequiredService<Db>(), CancellationToken.None);
            var (wrong, hidden, open) = (new List<Guid>(), 0, 0);
            foreach (var file in files)
            {
                var everybody = await StatusAsync(file) == 200;
                var home = await PageFiles.FrontAsync(c, await HomeOfAsync(c, file));
                var expected = !everybody && !blocked.Contains(file) && await PageFiles.NarrowAsync(app!.Services.GetRequiredService<Db>(), home, file, CancellationToken.None);
                if (gone.Contains(file) != expected || stay.Contains(file) != (everybody && inGroupPart.Contains(file))) wrong.Add(file);
                if (expected) hidden++;
                if (everybody && inGroupPart.Contains(file)) open++;
            }
            check(wrong.Count == 0, $"part-files.sql: both lists agree with the service{when} (not for {string.Join(", ", wrong)})");
            check(hidden >= atLeastHidden && open >= atLeastOpen, $"part-files.sql: there was something to compare ({files.Count} files, {hidden} no longer for everybody, {open} in a group part and public)");
            Console.WriteLine($"PageFileAccessChecks: part-files.sql against the service{when}: {files.Count} files, {hidden} no longer for all, {open} in a group part and public, {wrong.Count} differ.");
        }

        private static async Task<Guid> HomeOfAsync(SqlConnection c, Guid file)
        {
            await using var cmd = new SqlCommand("SELECT slug_id FROM app.page_image WHERE id = @id;", c);
            cmd.Parameters.AddWithValue("@id", file);
            return (Guid)(await cmd.ExecuteScalarAsync())!;
        }
    }
}
