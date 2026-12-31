using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 2026-12-30 — WHERE A FILE STANDS (<c>PageFiles.Places.cs</c>, migration 0170): sealed pages that tell it and those that do not, the last place
/// of a file; keys that count only with the session, short ones and those for another program; and what many parts cost. Everything runs before
/// 0170, too: then a sealed page is judged as a whole, and a file taken out of its part is given out as any other of its page.
/// </summary>
internal static partial class PageFileAccessChecks
{
    private static void PureKeys(Action<bool, string> check, string folder)
    {
        var config = ConfigOf(Path.Combine(folder, "pure"));
        var now = DateTimeOffset.Parse("2026-12-30T13:10:00Z");
        var (file, place) = (Guid.NewGuid(), PageFiles.Place.Part(Guid.NewGuid()));
        var seat = new PageFiles.Reader(PageFiles.ReaderKind.Seat, Guid.NewGuid());
        PageFiles.Said? Read(string? key, DateTimeOffset at) => PageFiles.Read(config, file, key, at);
        var (usual, brief, outside) = (PageFiles.Sign(config, file, place, seat, now), PageFiles.Sign(config, file, place, seat, now, PageFiles.Short), PageFiles.Sign(config, file, place, seat, now, PageFiles.Outside, free: true));
        check(brief[0] == 's' && outside[0] == 'o' && char.IsAsciiDigit(usual[0]), "key: its first letter says how long a window is");
        check(Read(brief, now.AddMinutes(109)) is { Free: false } && Read(brief, now.AddMinutes(110)) is null, "short key: at least one hour, at most two");
        check(Read(outside, now.AddMinutes(9)) is { Free: true } && Read(outside, now.AddMinutes(10)) is null, "key for another program: five to ten minutes");
        check(Read(brief[1..], now) is null && Read('o' + brief[1..], now) is null && Read('s' + usual, now) is null && Read('s' + outside[1..], now) is null, "key: of one kind it is none of another");
        check(Read(usual, now) is { Free: false }, "key: an ordinary one does not count alone");
    }

    private sealed partial class Scenario
    {
        private static string Envelope(int fill = 0) => $"rcs1.1.{new string('A', 60 + fill)}{Guid.NewGuid():N}";

        private async Task<object?> OneAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return await cmd.ExecuteScalarAsync();
        }

        private async Task<bool> RemembersAsync() => await OneAsync("SELECT OBJECT_ID(N'app.page_file_place', N'U');") is int;

        private Task RespondsAsync(Guid page, Guid office) => ExecAsync("UPDATE app.slug SET controller_area_id = @a WHERE id = @id;", ("@a", office), ("@id", page));

        private async Task<Guid> OfficeAsync(string name)
        {
            var office = await AreaAsync(name);
            await ExecAsync("""
                INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, N'made-up', @since);
                INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
                """, ("@id", Guid.NewGuid()), ("@area", office), ("@since", now.AddMinutes(-5)));
            return office;
        }

        public async Task PlacesAsync()
        {
            var remembers = await RemembersAsync();
            Console.WriteLine($"PageFileAccessChecks: {(remembers ? "with" : "without")} migration 0170.");
            await SealedAsync(remembers);
            await LastPlaceAsync(remembers);
            await MovedAsync(remembers);
            await OutOfSightAsync();
            await KeysOfReadersAsync();
            await CostAsync();
        }

        private async Task SealedAsync(bool remembers)
        {
            var (leader, member, few) = (await AccountAsync("leads8"), await AccountAsync("reads8"), await AccountAsync("few8"));
            var group = await RoleAsync("group");
            await HoldsAsync(leader.Person, group);
            var (all, some) = (await AreaAsync("sall"), await AreaAsync("ssome"));
            foreach (var one in new[] { leader, member, few }) await MayAsync(one.Person, all, "read");
            foreach (var one in new[] { leader, few }) await MayAsync(one.Person, some, "read");
            var page = await PageAsync("ssealed", group, all);
            var (forAll, forFew, behind, inMenu, loose) = (await FileOfAsync(page.Id), await FileOfAsync(page.Id), await FileOfAsync(page.Id), await FileOfAsync(page.Id), await FileOfAsync(page.Id));
            var files = new[] { forAll, forFew, behind, inMenu, loose };
            var (open, closed) = (await PartAsync(page.Id, forAll), await PartAsync(page.Id, forFew, some));

            /* Sealed the way the browser does it: everything as envelopes, and which file stands where. */
            object Names() => new
            {
                parts = new Dictionary<string, string[]> { [Ids.ToText(open)] = [Ids.ToText(forAll)], [Ids.ToText(closed)] = [Ids.ToText(forFew)] },
                look = new[] { Ids.ToText(behind) }, logic = Array.Empty<string>(), subject = Array.Empty<string>(), menu = new[] { Ids.ToText(inMenu) }
            };
            var version = 0;
            Task<Reply> SealAsync(object? names)
            {
                version++;
                string E() => $"rcs1.{version}.{new string('A', 80)}";
                return SaveAsync(HttpMethod.Put, $"/workspace/page-seal/{page.Path}", leader, new
                {
                    seal = new { v = version, w = new[] { new { a = Ids.ToText(all), e = 1, k = new string('k', 60) } } },
                    title = E(), lead = (string?)null, theme = E(), logic = (string?)null, subject = (string?)null,
                    parts = new[] { open, closed }.Select((one) => new { id = Ids.ToText(one), layout = E(), config = E() }), menu = (string?)null,
                    files = files.Select((one) => new { id = Ids.ToText(one), meta = E() }), names
                });
            }
            async Task<(Reply Page, bool Envelope, bool Key, int ByKey, int BySession)> SeesAsync(Actor who, Guid file)
            {
                var reply = await AskAsync($"/page/{page.Path}?keys=1&short=1", who);
                var envelope = reply.Json.GetProperty("files") is { ValueKind: JsonValueKind.Array } sent && sent.EnumerateArray().Any((one) => one.GetProperty("id").GetString() == Ids.ToText(file));
                return (reply, envelope, reply.Key(file) is not null, await StatusAsync(file, reply.Key(file)), await StatusAsync(file, null, who));
            }
            await ExecAsync("UPDATE app.page_image SET sealed_meta = @m, content_type = N'application/octet-stream', name = NULL WHERE slug_id = @s;", ("@m", $"rcs1.1.{new string('A', 80)}"), ("@s", page.Id));

            foreach (var one in files) File.Copy(Path.Combine(folder, one.ToString("N") + ".img"), PageImage.SealedFileOf(ConfigOf(folder), one));

            var first = await SealAsync(null);
            check(first.Status == 200, $"sealed: an older app seals the page ({first.Status} {first.Body})");
            check(await SeesAsync(member, forFew) is { Envelope: true, Key: true, ByKey: 200, BySession: 200 }, "sealed page that has told nothing: judged as a whole, as before");

            check((await SealAsync(Names())).Status == 200, "sealed anew by the present app, which tells where the files stand");
            var wanted = remembers ? 404 : 200;
            var byMember = await SeesAsync(member, forFew);
            check(byMember.Page.Status == 200 && byMember.Envelope != remembers && byMember.Key != remembers && byMember.ByKey == wanted && byMember.BySession == wanted, "sealed page: who does not belong to the group gets neither the envelope, nor a key, nor the bytes of a file of its part");
            check(await SeesAsync(few, forFew) is { Envelope: true, Key: true, ByKey: 404 or 200, BySession: 200 }, "sealed page: the group gets all three");
            check(await StatusAsync(forFew, (await SeesAsync(few, forFew)).Page.Key(forFew), few) == 200, "… with the key and the session");
            foreach (var one in new[] { forAll, behind, inMenu })
                check(await SeesAsync(member, one) is { Envelope: true, Key: true, ByKey: 200, BySession: 200 }, "sealed page: what stands for everybody goes to whoever opens it");
            var unused = await SeesAsync(member, loose);
            check(unused.Page.Status == 200 && unused.Envelope != remembers && unused.Key != remembers, "sealed page that has told: a file that stands nowhere (not saved yet, or of a draft) is not listed for its readers, neither envelope nor key");
            foreach (var one in new[] { forFew, loose })
                check(await SeesAsync(leader, one) is { Envelope: true, Key: true, BySession: 200 }, "sealed page: whoever may change it sees all of it");
            var seat = await SeatAsync(all);
            var bySeat = await AskAsync($"/page/{page.Path}?keys=1&short=1&seats={seat.Token}");
            check(bySeat.Key(forAll) is not null && (bySeat.Key(forFew) is null) == remembers && (bySeat.Key(loose) is null) == remembers && bySeat.Body.Contains(Ids.ToText(loose), StringComparison.Ordinal) != remembers && bySeat.Body.Contains(Ids.ToText(behind), StringComparison.Ordinal), "sealed page: a seat of the page the same");

            /* Saving the parts: by the present app, from the group to everybody and back; then by an older one, which tells nothing. */
            object[] Parts(Guid? audience) => [Input(open, Envelope(), layout: Envelope()), Input(closed, Envelope(), audience, Envelope())];
            Task<Reply> KeepAsync(Guid? audience, object? names) => SaveAsync(HttpMethod.Put, "/workspace/parts", leader, new { path = page.Path, parts = Parts(audience), names });
            var toAll = await KeepAsync(null, Names());
            check(toAll.Status == 200 && await StatusAsync(forFew, null, member) == 200, $"sealed page: the part is for everybody now, and its file at once ({toAll.Status} {toAll.Body})");
            check((await KeepAsync(some, Names())).Status == 200 && await StatusAsync(forFew, null, member) == wanted, "… and for the group again");
            check((await SaveAsync(HttpMethod.Put, $"/workspace/page-look/{page.Path}", leader, new { mode = "page", theme = Envelope(), names = new { look = new[] { Ids.ToText(forFew) } } })).Status == 200
                  && await StatusAsync(forFew, null, member) == 200, "sealed page: the same file behind the page: everybody it opens for");
            check((await SaveAsync(HttpMethod.Put, $"/workspace/page-look/{page.Path}", leader, new { mode = "page", theme = Envelope(), names = new { look = new[] { Ids.ToText(behind) } } })).Status == 200
                  && await StatusAsync(forFew, null, member) == wanted, "… and gone from there again");
            check((await KeepAsync(some, null)).Status == 200 && await SeesAsync(member, forFew) is { Envelope: true, Key: true, BySession: 200 }, "an older app saves the parts and tells nothing: judged as a whole again");
            check((await KeepAsync(some, Names())).Status == 200 && await StatusAsync(forFew, null, member) == wanted, "… and the present app tells again with one save");

            if (remembers)
            {
                var foreign = await PageAsync("sother", group, all);
                var theirs = await FileOfAsync(foreign.Id);
                check((await KeepAsync(some, new { parts = new Dictionary<string, string[]> { [Ids.ToText(closed)] = [Ids.ToText(forFew), Ids.ToText(theirs), "nonsense"] } })).Status == 200
                      && await StatusAsync(theirs, null, member) == 200, "sealed page: it tells only of its own files");
                check((await KeepAsync(some, Names())).Status == 200, "told as it is");
                check((await SaveAsync(HttpMethod.Put, "/workspace/parts", leader, new { path = page.Path, parts = new[] { Input(open, Envelope(), layout: Envelope()) }, names = new { parts = new Dictionary<string, string[]> { [Ids.ToText(open)] = [Ids.ToText(forAll)] } } })).Status == 200
                      && await StatusAsync(forFew, null, member) == 404 && await StatusAsync(forFew, null, few) == 200, "sealed page: the part removed, its file stays with the group");
            }
        }

        private async Task LastPlaceAsync(bool remembers)
        {
            var (leader, member, stranger) = (await AccountAsync("leads9"), await AccountAsync("reads9"), await AccountAsync("other9"));
            var (group, theirs) = (await RoleAsync("group"), await RoleAsync("group"));
            await HoldsAsync(leader.Person, group);
            await HoldsAsync(stranger.Person, theirs);
            var area = await AreaAsync("lgroup");
            foreach (var one in new[] { leader, member }) await MayAsync(one.Person, area, "read");
            var office = await OfficeAsync("loffice");
            var (page, second, alien) = (await PageAsync("lpage", group, null), await PageAsync("lsecond", group, null), await PageAsync("lalien", theirs, null));
            foreach (var one in new[] { page, second, alien }) await RespondsAsync(one.Id, office);
            var (photo, common) = (await FileOfAsync(page.Id), await FileOfAsync(page.Id));
            var (part, module) = (Guid.NewGuid(), Guid.NewGuid());
            async Task<(int All, int Group, int Editor)> WhoAsync(Guid file) => (await StatusAsync(file), await StatusAsync(file, null, member), await StatusAsync(file, null, leader));
            var kept = remembers ? (404, 200, 200) : (200, 200, 200);

            check(await WhoAsync(photo) == (200, 200, 200), "uploaded and never placed: as before, whoever knows the address");
            check((await PutAsync(page.Path, leader, Input(part, Shot(photo), area))).Status == 200 && await WhoAsync(photo) == (404, 200, 200), "placed in a part for the group: the group");
            check((await PutAsync(page.Path, leader)).Status == 200 && await WhoAsync(photo) == kept, "the part removed: it stays with the group and whoever may change the page");
            check(await StatusAsync(photo, null, stranger) == kept.Item1, "… nobody else with an account either");
            if (remembers) check((await PutAsync(alien.Path, stranger, Input(Guid.NewGuid(), Shot(photo)))).Status == 403, "… and nobody else can name it on a page of their own");
            check((await PutAsync(page.Path, leader, Input(part, Shot(photo)))).Status == 200 && await WhoAsync(photo) == (200, 200, 200), "placed for everybody: everybody");
            check((await PutAsync(page.Path, leader)).Status == 200 && await WhoAsync(photo) == (200, 200, 200), "removed from there: its last place was for everybody, so as before");

            /* Two places: the one that is left counts. */
            check((await PutAsync(page.Path, leader, Input(part, Shot(photo), area))).Status == 200 && (await PutAsync(second.Path, leader, Input(Guid.NewGuid(), Shot(photo)))).Status == 200
                  && await WhoAsync(photo) == (200, 200, 200), "in the part for the group and on another public page: public");
            check((await PutAsync(page.Path, leader)).Status == 200 && await WhoAsync(photo) == (200, 200, 200), "… the part removed: still public there");
            check((await PutAsync(second.Path, leader)).Status == 200 && await WhoAsync(photo) == (200, 200, 200), "… and then from the public page");

            /* A module that changes or goes, and the page with it. */
            await ExecAsync("INSERT INTO app.module (id, kind, name, area_id, created_at, config) VALUES (@m, N'image', N'made-up', @a, @now, @c);", ("@m", module), ("@a", area), ("@now", now), ("@c", Shot(photo)));
            await MayAsync(leader.Person, area, "admin");
            check((await PutAsync(page.Path, leader, Input(part, Shot(photo), area, module: module), Input(Guid.NewGuid(), Shot(common)))).Status == 200 && await WhoAsync(photo) == (404, 200, 200), "in a module for the group");
            var changed = await SaveAsync(HttpMethod.Post, $"/workspace/module/{module}", leader, new { name = "made-up", config = Shot(common) });
            check(changed.Status == 200 && await WhoAsync(photo) == kept, $"the module shows another picture: the first stays with the group ({changed.Status} {changed.Body})");
            check(await WhoAsync(common) == (200, 200, 200), "… and the one a part for all shows as well stays public");
        }

        /// <summary>From one group to another on another page, whichever of the two pages is saved first; and what a new place does to the old one.</summary>
        private async Task MovedAsync(bool remembers)
        {
            var (leader, first, second) = (await AccountAsync("leadsC"), await AccountAsync("firstC"), await AccountAsync("secondC"));
            var group = await RoleAsync("group");
            await HoldsAsync(leader.Person, group);
            var (one, two, readers) = (await AreaAsync("mone"), await AreaAsync("mtwo"), await AreaAsync("mreaders"));
            await MayAsync(first.Person, one, "read");
            await MayAsync(second.Person, two, "read");
            foreach (var area in new[] { one, two, readers }) await MayAsync(leader.Person, area, "admin");
            var office = await OfficeAsync("moffice");
            var (page, other, limited) = (await PageAsync("mpage", group, null), await PageAsync("mother", group, null), await PageAsync("mlimited", group, readers));
            foreach (var at in new[] { page, other, limited }) await RespondsAsync(at.Id, office);
            async Task<(int All, int First, int Second, int Editor)> WhoAsync(Guid file) => (await StatusAsync(file), await StatusAsync(file, null, first), await StatusAsync(file, null, second), await StatusAsync(file, null, leader));
            async Task<int> LeftAsync(Guid file) => remembers ? (int)(await OneAsync("SELECT COUNT(*) FROM app.page_file_place WHERE file_id = @f AND place = N'gone';", ("@f", file)))! : 0;
            async Task<bool> PutsAsync(string path, params object[] parts) => (await PutAsync(path, leader, parts)).Status == 200;

            foreach (var newFirst in new[] { true, false })
            {
                var photo = await FileOfAsync(page.Id);
                check(await PutsAsync(page.Path, Input(Guid.NewGuid(), Shot(photo), one)) && await WhoAsync(photo) == (404, 200, 404, 200), "in a part for the first group");
                object there = Input(Guid.NewGuid(), Shot(photo), two);
                check(newFirst ? await PutsAsync(other.Path, there) && await PutsAsync(page.Path) : await PutsAsync(page.Path) && await PutsAsync(other.Path, there), "moved to the second group on another page");
                check(await WhoAsync(photo) == (404, 404, 200, 200), $"… the first group has it no more ({(newFirst ? "the new place first" : "the old place first")})");
                check(await PutsAsync(other.Path) && await WhoAsync(photo) == (remembers ? (404, 404, 200, 200) : (200, 200, 200, 200)), "… taken out there, too: it stays with the second group only");
            }

            var kept = await FileOfAsync(page.Id);
            check(await PutsAsync(page.Path, Input(Guid.NewGuid(), Shot(kept), one)) && await PutsAsync(page.Path) && await LeftAsync(kept) == (remembers ? 1 : 0), "its last place is noted");
            check(await PutsAsync(limited.Path, Input(Guid.NewGuid(), Shot(kept))) && await LeftAsync(kept) == 0 && await WhoAsync(kept) == (200, 200, 200, 200), "newly placed for the readers of another page: the old place is forgotten, and it goes out as its own page does");
            var stays = await FileOfAsync(page.Id);
            check(await PutsAsync(page.Path, Input(Guid.NewGuid(), Shot(stays), one)) && await PutsAsync(limited.Path, Input(Guid.NewGuid(), Shot(stays))) && await PutsAsync(page.Path)
                  && (await StatusAsync(stays), await StatusAsync(stays, null, first)) == (remembers ? (404, 200) : (200, 200)), "taken out while only a page with limited access still shows it: not for everybody because of that");
        }

        /// <summary>A file of a public page in a part for a group on another page, and that page, or the part, is out of sight for a while.</summary>
        private async Task OutOfSightAsync()
        {
            var (leader, member, guest, stranger) = (await AccountAsync("leadsD"), await AccountAsync("readsD"), await AccountAsync("guestD"), await AccountAsync("otherD"));
            var (group, theirs) = (await RoleAsync("group"), await RoleAsync("group"));
            await HoldsAsync(leader.Person, group);
            await HoldsAsync(stranger.Person, theirs);
            var (area, readers) = (await AreaAsync("ogroup"), await AreaAsync("oreaders"));
            await MayAsync(member.Person, area, "read");
            await MayAsync(guest.Person, readers, "read");
            var (page, other, limited, alien) = (await PageAsync("opage", group, null), await PageAsync("oother", group, null), await PageAsync("olimited", group, readers), await PageAsync("oalien", theirs, null));
            await RespondsAsync(alien.Id, await OfficeAsync("ooffice"));
            var (photo, both, open) = (await FileOfAsync(page.Id), await FileOfAsync(page.Id), await FileOfAsync(page.Id));
            var part = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.slug_part (id, slug_id, kind, position, layout, config, created_at, audience_area_id) VALUES (@id, @s, N'text', 1, N'{}', @c, @now, @a);",
                ("@id", part), ("@s", other.Id), ("@c", JsonSerializer.Serialize(new { items = new[] { photo, both, open }.Select((one) => new { url = $"page-image:{one}" }) })), ("@now", now), ("@a", area));
            await PartAsync(limited.Id, both);
            await PartAsync(page.Id, open);
            PageFiles.Forget();
            async Task<(int All, int Group, int Editor)> WhoAsync(Guid file) => (await StatusAsync(file), await StatusAsync(file, null, member), await StatusAsync(file, null, leader));
            async Task<bool> NamesAsync() => (await PutAsync(alien.Path, stranger, Input(Guid.NewGuid(), Shot(both)))).Status == 200;
            Guid[] pages = [page.Id, other.Id, limited.Id];
            async Task InSightAsync(string when)
            {
                PageFiles.Forget();
                check(await WhoAsync(photo) == (404, 200, 200) && await WhoAsync(both) == (404, 200, 200) && await StatusAsync(both, null, guest) == 200 && await WhoAsync(open) == (200, 200, 200), $"in a part for a group on another page, {when}: the group");
                await ScriptAsync(pages, 2, 1, $", {when}");
            }
            await InSightAsync("in sight");

            if (await OneAsync("SELECT COL_LENGTH(N'app.slug', N'deleted_at');") is not (null or DBNull))
            {
                await ExecAsync("UPDATE app.slug SET deleted_at = @now WHERE id = @id;", ("@now", now), ("@id", other.Id));
                PageFiles.Forget();
                check(await WhoAsync(photo) == (404, 404, 200) && await WhoAsync(both) == (404, 404, 200) && await StatusAsync(both, null, guest) == 200 && await StatusAsync(open) == 200, "… that page in the bin: not for everybody because of that");
                check(!await NamesAsync(), "… and nobody else can name it now");
                await ScriptAsync(pages, 2, 0, ", its page in the bin");
                await ExecAsync("UPDATE app.slug SET deleted_at = NULL WHERE id = @id;", ("@id", other.Id));
                await InSightAsync("back from the bin");
            }
            else Console.WriteLine("PageFileAccessChecks: without 0169 no page lies in the bin — skipped.");

            var report = await BlockAsync("page", other.Id);
            check(await WhoAsync(photo) == (404, 404, 200) && await WhoAsync(both) == (404, 404, 200) && await StatusAsync(both, null, guest) == 200, "… that page blocked after a report: not for everybody because of that");
            check(!await NamesAsync(), "… and nobody else can name it now");
            await ScriptAsync(pages, 2, 0, ", its page blocked");
            await RestoreAsync(report);
            await InSightAsync("no longer blocked");

            report = await BlockAsync("part", part);
            check((await StatusAsync(photo), await StatusAsync(photo, null, member)) is ( >= 400, >= 400), "… only the part blocked, and nothing else shows it: nobody");
            check(await WhoAsync(both) == (404, 404, 200) && await StatusAsync(both, null, guest) == 200 && await StatusAsync(open) == 200, "… what a page with limited access shows as well: its readers, not everybody");
            check(!await NamesAsync(), "… and nobody else can name it now");
            await ScriptAsync(pages, 1, 0, ", the part blocked");
            await RestoreAsync(report);
            await InSightAsync("the part back");
        }

        private sealed class MovedClock(DateTimeOffset at) : TimeProvider
        {
            public override DateTimeOffset GetUtcNow() => at;
        }

        private async Task KeysOfReadersAsync()
        {
            var (leader, member, other) = (await AccountAsync("leadsA"), await AccountAsync("readsA"), await AccountAsync("otherA"));
            var group = await RoleAsync("group");
            await HoldsAsync(leader.Person, group);
            var area = await AreaAsync("kgroup");
            foreach (var one in new[] { leader, member }) await MayAsync(one.Person, area, "read");
            var page = await PageAsync("kpage", group, null);
            var (photo, paper, free) = (await FileOfAsync(page.Id), await FileOfAsync(page.Id, "application/pdf", "%PDF-1.7 made up"u8.ToArray()), await FileOfAsync(page.Id));
            await PartAsync(page.Id, photo, area);
            await PartAsync(page.Id, paper, area);
            await PartAsync(page.Id, free);
            var seat = await SeatAsync(area);
            PageFiles.Forget();
            string Asks(string more) => $"/page/{page.Path}?keys=1{more}";

            /* An account: the address opens with its session only. */
            var mine = await AskAsync(Asks("&short=1"), member);
            foreach (var one in new[] { photo, paper })
                check(mine.Key(one) is { } key && await StatusAsync(one, key, member) == 200 && await StatusAsync(one, key) == 404 && await StatusAsync(one, key, other) == 404, "a member's address, passed on: opens nothing without their session");
            check(await StatusAsync(photo, (await AskAsync($"/workspace/page-images/{page.Path}", leader)).Key(photo)) == 404, "… nor one from the editor's list of files");

            /* A seat: short, and it goes on counting by itself. */
            var bySeat = await AskAsync(Asks($"&short=1&seats={seat.Token}"));
            check(bySeat.Key(photo) is ['s', ..] && await StatusAsync(photo, bySeat.Key(photo)) == 200, "a seat: a key of an hour or two");
            check((await AskAsync(Asks($"&seats={seat.Token}"))).Key(photo) is [>= '0' and <= '9', ..], "… an older app, which asks for no new ones in time: as long as before");
            var limited = await PageAsync("klimited", group, area);
            var wide = await FileOfAsync(limited.Id);
            await PartAsync(limited.Id, wide);
            PageFiles.Forget();
            var forMember = await AskAsync($"/page/{limited.Path}?keys=1&short=1", member);
            check(forMember.Key(wide) is [>= '0' and <= '9', ..] && await StatusAsync(wide, forMember.Key(wide)) == 200, "a page with limited access, a file for whoever opens it: as before");

            /* A document in another program. */
            async Task<string?> OutsideAsync(Guid file, Actor? who) => await AskAsync($"/page-image/{file}/outside", who) is { Status: 200 } reply ? reply.Json.GetProperty("key").GetString() : null;
            check(await OutsideAsync(paper, member) is ['o', ..] shortly && await StatusAsync(paper, shortly) == 200 && await StatusAsync(photo, shortly) == 404, "the app asks at the tap: a key for this document that needs no session");
            check(await OutsideAsync(paper, null) is null && await OutsideAsync(paper, other) is null && await OutsideAsync(Guid.NewGuid(), member) is null, "… not for who may not have the file");
            var held = await OutsideAsync(paper, member);
            var older = await AskAsync(Asks(""), member);
            check(await StatusAsync(paper, older.Key(paper)) == 200 && await StatusAsync(photo, older.Key(photo)) == 404, "an older app opens a document with the address it has; a picture it asks for with its session");
            /* The day from which on an older app gets the keys of a present one. */
            try
            {
                foreach (var (at, ends) in new[] { (PageFiles.OlderUntil.AddMinutes(-1), false), (PageFiles.OlderUntil, true) })
                {
                    PageFiles.Clock = new MovedClock(at);
                    var (laterSeat, laterMember) = ((await AskAsync(Asks($"&seats={seat.Token}"))).Key(photo), (await AskAsync(Asks(""), member)).Key(paper));
                    check(laterSeat is ['s', ..] == ends && await StatusAsync(photo, laterSeat) == 200, $"an older app, {(ends ? "from April 2027 on: the short key" : "a minute before: the long one")}");
                    check(await StatusAsync(paper, laterMember) == (ends ? 404 : 200) && await StatusAsync(paper, laterMember, member) == 200, $"… and its address of a document {(ends ? "needs the session, too" : "counts alone")}");
                }
            }
            finally { PageFiles.Clock = TimeProvider.System; }

            await RemovedAsync(member.Person, area);
            PageFiles.Forget();
            check(await StatusAsync(paper, held) == 404 && await StatusAsync(paper, older.Key(paper)) == 404 && await StatusAsync(photo, mine.Key(photo), member) == 404, "former member: none of these addresses opens any more");

            /* A seat that was given only the second address of a page. */
            var bound = await PageAsync("kbound", group, await AreaAsync("kothers"));
            var inPart = await FileOfAsync(bound.Id);
            await PartAsync(bound.Id, inPart, area);
            var alias = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at, alias_of) VALUES (@id, @p, @now, @r, @now, @to); INSERT INTO app.access_slug (access_id, slug_id) VALUES (@seat, @id);",
                ("@id", alias), ("@p", $"zz-pfa-kalias-{stamp}"), ("@now", now), ("@r", group), ("@to", bound.Path), ("@seat", seat.Id));
            PageFiles.Forget();
            var byAlias = await AskAsync($"/page/zz-pfa-kalias-{stamp}?keys=1&short=1&seats={seat.Token}");
            check(byAlias.Status == 200 && byAlias.Body.Contains(Ids.ToText(inPart), StringComparison.Ordinal) && await StatusAsync(inPart, byAlias.Key(inPart)) == 200, $"a seat given only the second address of a page sees the part and gets its file ({byAlias.Status})");
            PageFiles.Forget();
            check(await StatusAsync(inPart, byAlias.Key(inPart)) == 200, "… also when nothing is remembered");

            /* Taking away: no word about a file one may not change. */
            var there = await AskAsync($"/workspace/page-image-file/{photo}", other, HttpMethod.Delete);
            var not = await AskAsync($"/workspace/page-image-file/{Guid.NewGuid()}", other, HttpMethod.Delete);
            check(there.Status == 404 && not.Status == 404 && there.Body == not.Body && (await AskAsync($"/workspace/page-image-file/{photo}", null, HttpMethod.Delete)).Status == 404, "delete without the right: the same words as for a file that does not exist");
        }

        /// <summary>A page with a hundred parts for groups, and a file that stands in two hundred: a few questions, not some for each part.</summary>
        private async Task CostAsync()
        {
            var (leader, member, stranger) = (await AccountAsync("leadsB"), await AccountAsync("readsB"), await AccountAsync("otherB"));
            var group = await RoleAsync("group");
            await HoldsAsync(leader.Person, group);
            var areas = new List<Guid>();
            for (var i = 0; i < 100; i++) { areas.Add(await AreaAsync($"m{i}")); await MayAsync(member.Person, areas[^1], "read"); }

            using var questions = new Questions();
            async Task<(int Count, long Ms, Reply Reply)> CountAsync(string path, Actor who, bool looked = false)
            {
                PageFiles.Forget();
                /* The look over all pages is one for everybody and half a minute, and as long as what else lies in this database. */
                if (looked) await PageFiles.Elsewhere.GetAsync(app!.Services.GetRequiredService<Db>(), CancellationToken.None);
                var (before, watch) = (questions.Count, System.Diagnostics.Stopwatch.StartNew());
                var reply = await AskAsync(path, who);
                return (questions.Count - before, watch.ElapsedMilliseconds, reply);
            }

            var (bare, full) = (await PageAsync("mbare", group, null), await PageAsync("mfull", group, null));
            var files = new List<Guid>();
            foreach (var area in areas)
            {
                files.Add(await FileOfAsync(full.Id));
                await PartAsync(full.Id, files[^1], area);
                await ExecAsync("INSERT INTO app.slug_part (id, slug_id, kind, position, layout, config, created_at, audience_area_id) VALUES (NEWID(), @s, N'text', 1, N'{}', N'{}', @now, @a);", ("@s", bare.Id), ("@now", now), ("@a", area));
            }
            /* The base: the same page whose parts name no file. */
            var without = await CountAsync($"/page/{bare.Path}?keys=1&short=1", member);
            var with = await CountAsync($"/page/{full.Path}?keys=1&short=1", member);
            var editor = await CountAsync($"/page/{full.Path}?keys=1&short=1", leader);
            check(files.All((one) => with.Reply.Key(one) is not null) && files.All((one) => editor.Reply.Key(one) is not null), "a page with a hundred parts for groups: all keys");
            check(with.Count - without.Count <= 20, $"… for at most twenty questions more than without files (counted {without.Count} and {with.Count})");
            var before = questions.Count;
            check((await Task.WhenAll(files.Select((one) => StatusAsync(one, with.Reply.Key(one), member)))).All((one) => one == 200), "… all pictures come");
            var pictures = questions.Count - before;

            var shared = await FileOfAsync(full.Id);
            for (var i = 0; i < 10; i++)
            {
                var place = await PageAsync($"mshared{i}", group, null);
                foreach (var area in areas.Skip(i * 5).Take(20)) await PartAsync(place.Id, shared, area);
            }
            /* The base: a file in one such part. What is left over in this database costs the look over all pages the same in both. */
            var single = await FileOfAsync(full.Id);
            await PartAsync((await PageAsync("msingle", group, null)).Id, single, areas[0]);
            var bySingle = await CountAsync($"/page-image/{single}", stranger);
            var (byStranger, byMember) = (await CountAsync($"/page-image/{shared}", stranger), await CountAsync($"/page-image/{shared}", member));
            check(byStranger.Reply.Status == 404 && byMember.Reply.Status == 200, "a file in two hundred parts for groups on ten pages: a stranger nothing, a member the file");
            check(byStranger.Count - bySingle.Count <= 5 && byMember.Count - bySingle.Count <= 5, $"… for hardly more questions than a file in one part (counted {bySingle.Count}, {byStranger.Count} and {byMember.Count})");
            var (strangers, members) = (await CountAsync($"/page-image/{shared}", stranger, looked: true), await CountAsync($"/page-image/{shared}", member, looked: true));
            check(strangers.Count < 30 && members.Count < 30, $"… and besides the look over all pages for less than thirty (counted {strangers.Count} and {members.Count})");
            Console.WriteLine($"PageFileAccessChecks: 100 parts for groups: {without.Count} questions without files, {with.Count} with ({with.Ms} ms), {editor.Count} for the editor, {pictures} for the 100 pictures. One file in 1 part: {bySingle.Count} for a stranger; in 200: {byStranger.Count} for a stranger ({byStranger.Ms} ms), {byMember.Count} for a member ({byMember.Ms} ms); besides the look over all pages {strangers.Count} and {members.Count}.");
        }
    }
}
