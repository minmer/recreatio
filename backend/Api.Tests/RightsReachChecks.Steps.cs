using System.Security.Cryptography;
using System.Text.Json;
using Api;
using Kernel;

/// <summary>
/// 0172, second part — the ways that need more than one step: other words under an old mark, a move and then another one, switching off, opening a group
/// later, a record whose id can be worked out, two people who mark the same thing at the same moment. Over HTTP, like the first part.
/// </summary>
internal static partial class RightsReachChecks
{
    private sealed partial class Scenario
    {
        private static object OpenBody() => new { level = "read", key = Base64Url.Encode(RandomNumberGenerator.GetBytes(32)) };
        /// <summary>May the group be opened, as far as rights are concerned? After them the service asks who answers for the data, and that is another matter.</summary>
        private async Task<int> InTheWayAsync(Guid area)
        {
            var got = await PostAsync($"/workspace/area/{area}/public", OpenBody(), lead);
            return got.Verdict == "rights" ? got.Json.GetProperty("count").GetInt32() : 0;
        }

        private async Task<Guid> GroupAsync(string name)
        {
            var area = await AreaAsync(name);
            foreach (var (who, how) in new[] { (lead, "admin"), (writer, "write"), (reader, "read") }) await MemberAsync(who.Person, area, how);
            return area;
        }

        private async Task<int> VersionAsync(Guid library, Guid entry) => await CountAsync("SELECT version FROM app.library_entry WHERE id = @e AND library_id = @l;", ("@e", entry), ("@l", library));
        private async Task<Reply> MoveOneAsync(Actor who, Guid from, Guid to, Guid entry, string kind = "sourcepart", bool? again = true, string? words = null) =>
            await PostAsync($"/workspace/library/{from}/entry/{entry}/move", new { toLibrary = to.ToString(), kind, epoch = 1, @sealed = words ?? Sealed(), version = await VersionAsync(from, entry), again }, who);
        private async Task<Reply> MoveSomeAsync(Actor who, Guid from, Guid to, Guid entry) =>
            await PostAsync("/workspace/library/move-together", new { moves = new[] { new { entryId = entry.ToString(), from = from.ToString(), to = to.ToString(), version = await VersionAsync(from, entry) } } }, who);
        private async Task<string> MarkOfAsync(Guid entry) => await ScalarAsync("SELECT CONCAT(COALESCE(CAST(reach AS varchar(3)), '-'), CASE WHEN until_at IS NULL THEN '' ELSE ' until' END) FROM app.library_reach WHERE entry_id = @e OR file_id = @e;", ("@e", entry)) as string ?? "none";

        /* -- the words that stood there before --------------------------------------------------------------------------- */

        private async Task OldWordsAsync()
        {
            var library = await LibraryAsync(group);
            await KeepAsync(lead, library, true);
            var ways = Readers(library).Where(r => r.Level is > 0 and < 9 && !r.Seat).ToList();
            async Task<List<string>> TellAsync(Guid id, string words, int versions)
            {
                var told = new List<string>();
                foreach (var r in ways)
                {
                    var list = await AskAsync(r, $"/entry/{id}/versions");
                    if (list.Status == 200 && list.Json.GetProperty("versions").GetArrayLength() > 0) told.Add($"{r.Name}: the list");
                    for (var v = 1; v <= versions; v++) if ((await AskAsync(r, $"/entry/{id}/version/{v}")).Body.Contains(words)) told.Add($"{r.Name}: version {v}");
                }
                return told;
            }

            foreach (var kind in new[] { "sourcepart", "wording", "lit_text", "figures" })
            {
                /* An ordinary way to work: a protected translation is replaced by a free one, and then somebody says "free". */
                Guid id = Guid.NewGuid();
                string old = Sealed(), free = Sealed();
                await SaveAsync(writer, library, [Entry(id, kind, 0, old)]);
                var said = await SaveAsync(lead, library, [Entry(id, kind, 1, free)], [Mark(id, 4)]);
                var today = 0;
                foreach (var r in ways) if ((await AskAsync(r, $"/entries?ids={id}")).Body.Contains(free)) today++;
                var told = await TellAsync(id, old, 1);
                check(said.Status == 200 && today == ways.Count && told.Count == 0, $"{kind}: free words and the word for everybody; all get the new words, nobody but the writers the old ones ({today} of {ways.Count}) {string.Join(", ", told)}");
                check((await GetAsync($"/workspace/library/{library}/entry/{id}/version/1", writer)).Body.Contains(old), $"{kind}: whoever writes still has the old words");
            }

            Guid turned = Guid.NewGuid(), closed = Guid.NewGuid(), plain = Guid.NewGuid();
            string words = Sealed(), hidden = Sealed();
            await SaveAsync(writer, library, [Entry(turned, "sourcepart", 0, words)]);
            await SaveAsync(lead, library, [Entry(turned, "work", 1)], [Mark(turned, 4)]);
            check((await AskAsync(ways[0], $"/entries?ids={turned}")).Has(turned) && await TellAsync(turned, words, 1) is { Count: 0 }, "a chapter that became a description for everybody: its words of before stay with the writers");
            await SaveAsync(writer, library, [Entry(closed, "work", 0, hidden)], [Mark(closed, 0)]);
            await SaveAsync(lead, library, [Entry(closed, "work", 1)], [Mark(closed, 4)]);
            check((await AskAsync(ways[0], $"/entries?ids={closed}")).Has(closed) && await TellAsync(closed, hidden, 1) is { Count: 0 }, "a description somebody had closed, changed and opened: what stood there while it was closed does not come out");
            await SaveAsync(writer, library, [Entry(plain, "work", 0, words)]);
            await SaveAsync(writer, library, [Entry(plain, "work", 1)]);
            check((await TellAsync(plain, words, 1)).Count == ways.Count * 2, "an ordinary description keeps its history for all its readers");

            /* It was a whole text in the library it came from. */
            var other = await LibraryAsync(group);
            await KeepAsync(lead, other, true);
            Guid came = Guid.NewGuid();
            await SaveAsync(writer, library, [Entry(came, "sourcepart", 0, words)]);
            await MoveOneAsync(lead, library, other, came);
            var changed = await SaveAsync(lead, other, [Entry(came, "sourcepart", 1)], [Mark(came, 4)]);
            var told2 = new List<string>();
            foreach (var r in Readers(other).Concat(Readers(library)).Where(r => r.Level is > 0 and < 9 && !r.Seat))
                foreach (var v in new[] { 1, 2 }) if ((await AskAsync(r, $"/entry/{came}/version/{v}")).Status == 200) told2.Add(r.Name);
            check(changed.Status == 200 && told2.Count == 0, $"moved, changed and opened: no old words, neither where it is nor where it was {string.Join(", ", told2)}");
        }

        /* -- a move, and then another one ------------------------------------------------------------------------------------ */

        private async Task TwoStepsAsync()
        {
            var personal = await AreaAsync("mine too", await RoleAsync("person"));
            await MemberAsync(lead.Person, personal, "admin");
            Guid from = await LibraryAsync(group), mine = await LibraryAsync(personal), open = await LibraryAsync(openGroup), openKeeps = await LibraryAsync(openGroup), closedPlain = await LibraryAsync(group), closedKeeps = await LibraryAsync(group);
            foreach (var one in new[] { from, openKeeps, closedKeeps }) await KeepAsync(lead, one, true);

            foreach (var kind in new[] { "sourcepart", "wording", "lit_text", "figures" })
            {
                var id = await NewAsync(writer, from, kind);
                var direct = await MoveOneAsync(lead, from, open, id, kind);
                var home = await MoveOneAsync(lead, from, mine, id, kind);
                var on = await MoveOneAsync(lead, mine, open, id, kind);
                Reply guarded = await MoveOneAsync(lead, mine, openKeeps, id, kind), class_ = await MoveOneAsync(lead, mine, closedPlain, id, kind);
                check(direct.Verdict == "rights" && home.Status == 200 && await MarkOfAsync(id) == "0" && on.Verdict == "rights" && guarded.Verdict == "rights" && class_.Verdict == "rights" && !(await GetAsync($"/library/{open}/open")).Has(id),
                    $"{kind} nobody said a word about, first to oneself and from there into a public library: refused, like straight away ({direct.Status}, {home.Status}, {on.Status}, {guarded.Status}, {class_.Status})");
            }

            var disguised = await NewAsync(writer, from, "sourcepart");
            check((await MoveOneAsync(lead, from, mine, disguised, "work")).Status == 200 && (await MoveOneAsync(lead, mine, open, disguised, "work")).Verdict == "rights", "a chapter that calls itself a description on the way: the same");

            /* Further ways round. Written again where it is, in another shape, taken back from the trash. */
            var chapter = await NewAsync(writer, from, "sourcepart");
            await MoveOneAsync(lead, from, mine, chapter);
            await SaveAsync(lead, mine, [Entry(chapter, "sourcepart", await VersionAsync(mine, chapter))]);
            check((await MoveOneAsync(lead, mine, open, chapter)).Verdict == "rights", "saved once more in between: the mark still counts");
            await SaveAsync(lead, mine, [Entry(chapter, "work", await VersionAsync(mine, chapter))]);
            check((await MoveOneAsync(lead, mine, open, chapter, "work")).Verdict == "rights", "saved as a description in between: too");
            await SaveAsync(lead, mine, [], null, [new { entryId = chapter.ToString(), version = await VersionAsync(mine, chapter) }]);
            await SaveAsync(lead, mine, [Entry(chapter, "sourcepart", await VersionAsync(mine, chapter))]);
            check((await MoveOneAsync(lead, mine, open, chapter)).Verdict == "rights", "through the trash and back in between: too");
            await MarksAsync(mine, Mark(chapter, null));
            check(await MarkOfAsync(chapter) == "-", "only somebody who leads takes the mark away, in so many words");

            /* A free mark for one text is none for the next words. */
            var swapped = await NewAsync(lead, mine, "sourcepart", 4);
            await SaveAsync(lead, mine, [Entry(swapped, "sourcepart", 1)]);
            check(await MarkOfAsync(swapped) == "-" && (await MoveOneAsync(lead, mine, openKeeps, swapped)).Verdict == "rights", "marked free, other words, moved into a public library that keeps rights: the old yes does not come along");
            var narrow = await NewAsync(lead, mine, "sourcepart", 3);
            await SaveAsync(lead, mine, [Entry(narrow, "sourcepart", 1)]);
            check(await MarkOfAsync(narrow) == "0", "and a narrower word falls to the writers");

            /* A permission that ends counts as none where nobody would see it end. */
            var ends = await NewAsync(lead, from, "sourcepart", 4, DateTimeOffset.UtcNow.AddDays(30));
            check((await MoveOneAsync(lead, from, open, ends)).Verdict == "rights" && (await MoveOneAsync(lead, from, openKeeps, ends)).Status == 200, "a permission that ends goes only to where somebody looks at the day");

            /* For a link, into a library of the same group that asks nobody; and then the group is opened. */
            Guid later = await GroupAsync("two steps"), keeps = await LibraryAsync(later), plain = await LibraryAsync(later);
            await KeepAsync(lead, keeps, true);
            var link = await NewAsync(lead, keeps, "sourcepart", 3);
            check((await MoveOneAsync(lead, keeps, plain, link)).Status == 200 && await InTheWayAsync(later) == 1, "for people with a link, moved into a library that asks nobody: the group is not opened to everybody either");
            await MarksAsync(plain, Mark(link, 4));
            Guid together = await NewAsync(lead, keeps, "sourcepart", 3), picture = Guid.NewGuid(), work = await NewAsync(lead, plain, "work", 0);
            check((await MoveSomeAsync(lead, keeps, plain, together)).Status == 200 && await InTheWayAsync(later) == 2, "many at once: the same; and a description somebody closed counts in a library that asks nobody");
            await MarksAsync(plain, Mark(together, 4), Mark(work, 4));
            await UploadAsync(lead, plain, picture, 1);
            check(await InTheWayAsync(later) == 1, "a file with a mark of its own counts there as well");
            await MarksAsync(plain, FileMark(picture, 4));
            var ending = await NewAsync(lead, plain, "sourcepart", 4, DateTimeOffset.UtcNow.AddDays(30));
            check(await InTheWayAsync(later) == 1, "and a permission that ends");
            await MarksAsync(plain, Mark(ending, 4));
            check(await InTheWayAsync(later) == 0, "all of them for everybody: rights stand in the way no more");

            /* Below another group: who reads a group does not change by where it hangs. */
            var held = await NewAsync(writer, from, "sourcepart");
            await ExecAsync("UPDATE app.area SET parent_area_id = @p WHERE id = @a;", ("@p", openGroup), ("@a", group));
            var below = Readers(from).Where(r => r.Level is > 0 and < 9).ToList();
            var gets = new List<string>();
            foreach (var r in below) if ((await AskAsync(r, $"/entries?ids={held}")).Has(held)) gets.Add(r.Name);
            check(gets.Count == 0 && (await GetAsync($"/library/{from}/open")).Status == 404, $"a group hung under a public one: nobody gets more, and no visitor anything {string.Join(", ", gets)}");
            await ExecAsync("UPDATE app.area SET parent_area_id = NULL WHERE id = @a;", ("@a", group));

            /* Into a public library that asks nobody, by a save instead of a move. */
            Guid arrives = Guid.NewGuid(), there = await NewAsync(writer, open, "sourcepart");
            check((await SaveAsync(lead, open, [Entry(arrives, "sourcepart")], [Mark(arrives, 1)])).Verdict == "rights" && (await UploadAsync(lead, open, Guid.NewGuid(), 1)).Verdict == "rights", "somebody says 'members' and saves into a public library that keeps no rights: refused, instead of putting it before everybody");
            await MarksAsync(open, Mark(there, 0));
            check((await SaveAsync(writer, open, [Entry(there, "sourcepart", 1)])).Status == 200, "what already lies there can still be corrected");
            await SaveAsync(writer, open, [], null, [new { entryId = there.ToString(), version = await VersionAsync(open, there) }]);
            check((await SaveAsync(writer, open, [Entry(there, "sourcepart", await VersionAsync(open, there))])).Verdict == "rights"
                && (await SendAsync(HttpMethod.Put, $"/workspace/library/{open}/entry/{there}", writer, new { kind = "sourcepart", epoch = 1, @sealed = Sealed(), version = await VersionAsync(open, there) })).Verdict == "rights", "taken back from the trash there: only when everybody may have it");
        }

        /* -- switching off ------------------------------------------------------------------------------------------------------ */

        private async Task SwitchedOffAsync()
        {
            var area = await GroupAsync("off");
            var library = await LibraryAsync(area);
            await KeepAsync(lead, library, true);
            var work = await NewAsync(writer, library, "work", 0);
            var off = await KeepAsync(lead, library, false);
            check(off.Verdict == "widens" && off.Json.GetProperty("count").GetInt32() == 1 && off.Body.Contains("członkowie grupy") && !off.Body.Contains("bez konta") && off.Json.GetProperty("readers").GetProperty("members").GetBoolean() && !off.Json.GetProperty("readers").GetProperty("links").GetBoolean(),
                $"one description closed by hand: switching off asks, and names who will read ({off.Body})");
            check(await InTheWayAsync(area) == 1, "and the group is not opened without a word while it is closed");
            await MarksAsync(library, Mark(work, 4));
            await KeepAsync(lead, library, true);
            Guid old = Guid.NewGuid(), bin = await NewAsync(writer, library, "trash"), timed = await NewAsync(writer, library, "work", 4, DateTimeOffset.UtcNow.AddDays(9));
            string before = Sealed();
            await SaveAsync(writer, library, [Entry(old, "sourcepart", 0, before)]);
            await SaveAsync(lead, library, [Entry(old, "sourcepart", 1)], [Mark(old, 4)]);
            off = await KeepAsync(lead, library, false);
            check(off.Json.GetProperty("count").GetInt32() == 3, $"the trash, the words of before under a free text, and a permission that ends: each of them counts ({off.Body})");
            check(await InTheWayAsync(area) == 0, "none of the three goes to everybody when the group is opened: that is not asked");

            async Task<(int Back, bool Open)> SaidAsync() { var said = (await GetAsync($"/workspace/library/{library}/rights", lead)).Json; return (said.GetProperty("back").GetInt32(), said.GetProperty("open").GetBoolean()); }
            check(await SaidAsync() == (3, false), "the page is told the same number before anybody switches anything");

            await LinkAsync(area);
            check((await KeepAsync(lead, library, false)).Body.Contains("link"), "with an access link the sentence names it");

            await OpenGroupAsync(area);
            var shut = await KeepAsync(lead, library, false, 3);
            check(shut.Verdict == "public" && shut.Json.GetProperty("count").GetInt32() == 3 && (await GetAsync($"/workspace/library/{library}/entry/{old}/version/1", reader)).Status == 404, $"in a public group it is not switched off, whatever number comes along ({shut.Body})");
            check(await SaidAsync() == (3, true), "and that the group is public");
            await CloseGroupAsync(area);

            /* Off in a closed group, and then opened: what nobody said anything about keeps its silence. */
            Guid text = await NewAsync(writer, library, "sourcepart"), file = Guid.NewGuid();
            await UploadAsync(writer, library, file);
            await OffAsync(library);
            check((await GetAsync($"/workspace/library/{library}/entries", reader)).Has(text) && await InTheWayAsync(area) == 3, "switched off, then opened to everybody: the group still asks for the text, the file and the permission that ends");
            check(bin != timed && (await KeepAsync(lead, library, true)).Status == 200 && !(await GetAsync($"/workspace/library/{library}/entries", reader)).Has(text), "and on again: as it was");
            var empty = await LibraryAsync(await OpenAreaAsync());
            await KeepAsync(lead, empty, true);
            await NewAsync(writer, empty, "work");
            check((await KeepAsync(lead, empty, false)).Status == 200, "in a public group with nothing held back it goes off without a question");
        }

        private async Task<Guid> OpenAreaAsync() { var area = await GroupAsync("open too"); await OpenGroupAsync(area); return area; }

        /* -- what is not even named ------------------------------------------------------------------------------------------------ */

        private async Task NamesAsync()
        {
            string Since(DateTimeOffset at) => $"since={Uri.EscapeDataString(at.AddSeconds(2).ToString("O"))}";
            foreach (var open in new[] { false, true })
            {
                var area = open ? openGroup : group;
                Guid library = await LibraryAsync(area), next = await LibraryAsync(area), early = await NewAsync(writer, library, "work"), whole = await NewAsync(writer, library, "sourcepart");
                await KeepAsync(lead, library, true);
                await KeepAsync(lead, next, true);
                await Task.Delay(30);
                var at = DateTimeOffset.UtcNow;
                await Task.Delay(30);
                /* In a public group a closed text can only have lain there before; an import record and a closed description may come. */
                Guid closed = await NewAsync(writer, library, "importlog"), shut = await NewAsync(writer, library, "work", 0), members = await NewAsync(writer, library, "work", 1), many = await NewAsync(writer, library, "work", 0);
                foreach (var (id, kind) in new[] { (closed, "importlog"), (shut, "work"), (members, "work"), (early, "work"), (whole, "sourcepart") }) if (!(open && id == whole) && (await MoveOneAsync(lead, library, next, id, kind)).Status != 200) throw new InvalidOperationException("setup: not moved");
                await MoveSomeAsync(lead, library, next, many);
                foreach (var r in Readers(library, open).Where(r => r.Level < 9))
                {
                    var got = await AskAsync(r, $"/{(r.Open ? "open" : "entries")}?{Since(at)}");
                    check(got.Status == 200 && got.Has(closed) == (r.Level == 0) && got.Has(shut) == (r.Level == 0) && got.Has(many) == (r.Level == 0) && got.Has(members) == r.Level <= 1 && got.Has(early) && got.Has(whole) == !open,
                        $"{(open ? "public" : "closed")} group, {r.Name}: what moved away is named only to those who could have had it");
                }
            }

            /* The records of rights, in a library that keeps none and in one that does; with a wide mark, a narrow one and none. */
            foreach (var (open, keeps, kind) in new[] { (false, false, "books"), (false, true, "books"), (true, false, "books"), (true, true, "liturgy"), (false, false, "knowledge"), (true, false, "writing") })
            {
                var library = await LibraryAsync(open ? openGroup : group, kind);
                Guid work = await NewAsync(writer, library, "work"), silent = await NewAsync(writer, library, "rights"), wide = await NewAsync(writer, library, "rights"), narrow = await NewAsync(writer, library, "rights");
                foreach (var id in new[] { silent, wide, narrow }) await SaveAsync(writer, library, [Entry(id, "rights", 1)]);
                await MarksAsync(library, Mark(wide, 4), Mark(narrow, 1));
                if (keeps) await KeepAsync(lead, library, true);
                Guid[] records = [silent, wide, narrow];
                var wrong = new List<string>();
                foreach (var r in Readers(library, open).Where(r => r.Level < 9))
                {
                    var may = r.Level <= 1;
                    var way = r.Open ? "/open" : "/entries";
                    foreach (var q in new[] { "", "?light=1", $"?ids={work},{silent},{wide},{narrow}", "?kinds=rights,work", $"?{Since(now.AddDays(-1))}" })
                    {
                        var got = await AskAsync(r, way + q);
                        if (got.Status != 200 || !got.Has(work) || records.Any(id => got.Has(id) != may)) wrong.Add($"{r.Name} {q}");
                    }
                    if (r.Open) continue;
                    var picked = await PostAsync(r.Base + "/entries/pick", new { ids = records.Append(work).Select(i => i.ToString()) }, r.Who, r.Link);
                    if (picked.Status != 200 || records.Any(id => picked.Has(id) != may)) wrong.Add($"{r.Name} picked");
                    if (r.Seat) continue;
                    foreach (var id in records) if (((await AskAsync(r, $"/entry/{id}/version/1")).Status == 200) != (may && (r.Level == 0 || !keeps || id == silent))) wrong.Add($"{r.Name} version");
                    var where = await GetAsync($"/library/where?ids={work},{silent},{wide},{narrow}", r.Who, r.Link);
                    if (kind != "knowledge" && (!where.Has(work) || records.Any(id => where.Has(id) != may))) wrong.Add($"{r.Name} where");
                }
                foreach (var (name, who) in new[] { ("a visitor", (Actor?)null), ("a stranger", stranger) })
                {
                    var where = await GetAsync($"/library/where?ids={work},{silent},{wide},{narrow}", who);
                    if (where.Has(work) != open || records.Any(where.Has)) wrong.Add($"{name} where");
                }
                check(wrong.Count == 0, $"who gave a permission is told to members and to nobody else, not even that there is a record: {(open ? "public" : "closed")} group, {kind}{(keeps ? ", keeps rights" : "")} {string.Join(", ", wrong)}");
                if (keeps || open) continue;
                foreach (var (name, who, link, entries) in new[] { ("a member", reader, null, 4), ("a pupil", pupil, null, kind == "knowledge" ? 4 : 1), ("a link", (Actor?)null, linkProof, kind == "knowledge" ? 4 : 1) })
                {
                    var mine = (await GetAsync("/workspace/libraries", who, link)).Json.GetProperty("libraries").EnumerateArray().Single(l => Guid.Parse(l.GetProperty("libraryId").GetString()!) == library);
                    check(mine.GetProperty("entries").GetInt32() == entries && mine.GetProperty("updatedAt").GetDateTimeOffset() > now.AddDays(-1), $"{kind}: the number {name} is told fits what they get ({mine.GetProperty("entries").GetInt32()})");
                }
            }
            Guid here = await LibraryAsync(group), there = await LibraryAsync(group), record = await NewAsync(writer, here, "rights"), text = await NewAsync(writer, here, "work");
            check((await MoveOneAsync(lead, here, there, record, "work")).Status == 400 && (await MoveOneAsync(lead, here, there, text, "rights")).Status == 400 && (await MoveOneAsync(lead, here, there, record, "rights")).Status == 200, "a record of a right moves as one, and as nothing else");
            Guid visitorLibrary = await LibraryAsync(openGroup), trash = await NewAsync(writer, visitorLibrary, "trash"), pictures = await NewAsync(writer, visitorLibrary, "figures"), free = await NewAsync(writer, visitorLibrary, "work");
            var asked = await GetAsync($"/library/where?ids={trash},{pictures},{free}");
            check(asked.Has(free) && !asked.Has(trash) && !asked.Has(pictures) && (await GetAsync($"/library/where?ids={trash},{pictures}", reader)).Has(trash), "where: a visitor is told of nothing they never get, in a library of any kind; a member is");
        }

        /* -- other words under an old mark ------------------------------------------------------------------------------------- */

        private async Task OtherWordsAsync()
        {
            Guid open = await LibraryAsync(openGroup), closed = await LibraryAsync(group);
            await KeepAsync(lead, open, true);
            await KeepAsync(lead, closed, true);
            Reader visitor = new("a visitor", 4, $"/library/{open}", Open: true);
            foreach (var kind in new[] { "sourcepart", "wording", "lit_text", "figures" })
            {
                var id = await NewAsync(lead, open, kind, 4);
                string other = Sealed(), again = Sealed();
                var many = await SaveAsync(writer, open, [Entry(id, kind, 1, other)]);
                var alone = await SendAsync(HttpMethod.Put, $"/workspace/library/{open}/entry/{id}", writer, new { kind, epoch = 1, @sealed = other, version = 1 });
                check(many.Verdict == "rights" && alone.Verdict == "rights" && many.Json.GetProperty("error").GetString()!.Contains("Zmieniony tekst") && await VersionAsync(open, id) == 1 && !(await AskAsync(visitor, $"/open?ids={id}")).Body.Contains(other),
                    $"{kind} for everybody gets other words from an app that says nothing about them: refused in words one understands, and nothing is changed ({many.Body})");
                var said = await SaveAsync(writer, open, [Entry(id, kind, 1, again)], [Mark(id, 4)]);
                check(said.Status == 200 && (await AskAsync(visitor, $"/open?ids={id}")).Body.Contains(again), $"{kind}: with the word said again in the same save it goes ({said.Status})");

                var inside = await NewAsync(lead, closed, kind, 3);
                await SaveAsync(writer, closed, [Entry(inside, kind, 1, other)]);
                var told = new List<string>();
                foreach (var r in Readers(closed).Where(r => r.Level is > 0 and < 9)) if ((await AskAsync(r, $"/entries?ids={inside}")).Has(inside)) told.Add(r.Name);
                check(told.Count == 0 && (await GetAsync($"/workspace/library/{closed}/entries?ids={inside}", writer)).Body.Contains(other), $"{kind} in a closed group: it is saved, and only the writers read it until somebody says how far it goes {string.Join(", ", told)}");
            }
            var taken = await NewAsync(lead, open, "sourcepart", 4);
            await SaveAsync(writer, open, [], null, [new { entryId = taken.ToString(), version = 1 }]);
            check((await SaveAsync(writer, open, [Entry(taken, "sourcepart", 2)])).Verdict == "rights" && (await SaveAsync(lead, open, [Entry(taken, "sourcepart", 2)], [Mark(taken, 4)])).Status == 200, "taken back from the trash: a text that arrives");
            var assistant = await NewAsync(writer, closed, "sourcepart", 0, null, true);
            await SaveAsync(writer, closed, [Entry(assistant, "sourcepart", 1)]);
            check(await CountAsync("SELECT COUNT(*) FROM app.library_reach WHERE entry_id = @e AND assistant = 1;", ("@e", assistant)) == 0, "the yes for an assistant was for the words of before as well");
            var description = await NewAsync(writer, closed, "sourcepart");
            await SaveAsync(writer, closed, [Entry(description, "work", 1)]);
            check(!(await GetAsync($"/workspace/library/{closed}/entries?ids={description}", reader)).Has(description), "a chapter that is saved as a description stays closed until somebody says otherwise");
        }

        /* -- who opens --------------------------------------------------------------------------------------------------------------- */

        private async Task WhoOpensAsync()
        {
            Guid library = await LibraryAsync(group), open = await LibraryAsync(openGroup), plain = await LibraryAsync(group);
            await KeepAsync(lead, library, true);
            Guid text = await NewAsync(writer, library, "sourcepart"), file = Guid.NewGuid(), work = await NewAsync(writer, library, "work"), silent = await NewAsync(writer, library, "sourcepart");
            async Task<string> TryAsync(Actor who, Guid of, object mark, Guid thing)
            {
                var got = await SaveAsync(who, of, [], [mark]);
                return $"{(got.Status == 200 ? got.Json.GetProperty("waits").GetInt32().ToString() : got.Status.ToString())}/{await MarkOfAsync(thing)}";
            }
            var said = new List<string>();
            for (var reach = 0; reach <= 4; reach++) said.Add(await TryAsync(writer, library, Mark(text, reach), text));
            check(said.SequenceEqual(["0/0", "0/1", "1/1", "1/1", "1/1"]), $"whoever writes opens a text to the members and no further; the rest waits ({string.Join(", ", said)})");
            var reads = new List<string>();
            foreach (var r in Readers(library).Where(r => r.Level < 9)) if ((await AskAsync(r, $"/entries?ids={text}")).Has(text)) reads.Add($"{r.Level}");
            check(reads.All(l => int.Parse(l) <= 1), $"no pupil, no class, no link has it ({string.Join(", ", reads)})");
            check(await TryAsync(lead, library, Mark(text, 3), text) == "0/3" && await TryAsync(writer, library, Mark(text, 3), text) == "0/3" && await TryAsync(writer, library, Mark(text, 4), text) == "1/3" && await TryAsync(writer, library, Mark(text, 2), text) == "0/2" && await TryAsync(writer, library, Mark(text, 3), text) == "1/2",
                "whoever leads opens it to a link; whoever writes may say that again and may narrow it, not widen it");
            /* Other words, saved by whoever leads: the app says the record again, and the record may say more than anybody let through. */
            object Again(Guid of, int reach, bool? assistant = null) => new { entryId = of.ToString(), reach, assistant, again = true };
            Guid waiting = await NewAsync(writer, library, "sourcepart"), never = await NewAsync(writer, library, "sourcepart"), told = Guid.NewGuid();
            await SaveAsync(writer, library, [], [Mark(waiting, 4)]);
            await SaveAsync(lead, library, [Entry(told, "sourcepart")], [new { entryId = told.ToString(), reach = 4, assistant = false }]);
            var again = await SaveAsync(lead, library, [Entry(waiting, "sourcepart", 1), Entry(never, "sourcepart", 1), Entry(told, "sourcepart", 1)], [Again(waiting, 4, true), Again(never, 4), Again(told, 4, true)]);
            check(again.Status == 200 && again.Json.GetProperty("waits").GetInt32() == 0 && await MarkOfAsync(waiting) == "1" && await MarkOfAsync(never) == "none" && await MarkOfAsync(told) == "4", $"saving other words opens nothing further, also when whoever leads saves them ({await MarkOfAsync(waiting)}, {await MarkOfAsync(never)}, {await MarkOfAsync(told)})");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_reach WHERE entry_id IN (@a, @b) AND assistant = 1;", ("@a", waiting), ("@b", told)) == 0 && (await SaveAsync(lead, library, [Entry(told, "sourcepart", 2)], [Again(told, 1)])).Status == 200 && await MarkOfAsync(told) == "1", "nor gives it to an assistant; what the record allows less, it closes");
            await MarksAsync(library, Mark(text, 3, DateTimeOffset.UtcNow.AddDays(1)));
            await SaveAsync(writer, library, [], [Mark(text, 3)]);
            check(await MarkOfAsync(text) == "3 until", "nor make a permission longer");
            await TryAsync(writer, library, Mark(work, 0), work);
            check(await TryAsync(writer, library, Mark(work, null), work) == "1/1" && await TryAsync(writer, library, Mark(work, 4), work) == "1/1", "taking away the mark of a closed description would open it too: up to the members");
            Guid upload = Guid.NewGuid(), byLead = Guid.NewGuid();
            await UploadAsync(writer, library, upload, 4);
            await UploadAsync(lead, library, byLead, 4);
            await UploadAsync(writer, library, file);
            check(await MarkOfAsync(upload) == "1" && await MarkOfAsync(byLead) == "4" && await TryAsync(writer, library, FileMark(file, 4), file) == "1/1", "the same for a picture, on its way in and later");
            Guid fresh = Guid.NewGuid();
            var both = await PostAsync("/workspace/library/save-together", new { parts = new object[] { new { library = library.ToString(), entries = new[] { Entry(fresh, "sourcepart") }, reach = new[] { Mark(fresh, 4) } } } }, writer);
            check(both.Status == 200 && await MarkOfAsync(fresh) == "1", "and for several libraries in one save");
            await KeepAsync(lead, open, true);
            Guid outside = Guid.NewGuid();
            var no = await SaveAsync(writer, open, [Entry(outside, "sourcepart")], [Mark(outside, 4)]);
            check(no.Verdict == "rights" && no.Json.GetProperty("error").GetString()!.Contains("prowadzi") && (await UploadAsync(writer, open, Guid.NewGuid(), 4)).Verdict == "rights", "into a public library that keeps rights a new whole text comes only from whoever leads, and the refusal says so");

            /* A yes from another place: somebody marks a text free in a group of their own, where they lead, and brings it along. */
            var own = await OwnAsync();
            var theirs = await LibraryAsync(own);
            async Task<Guid> FreeAsync(int reach) { var id = Guid.NewGuid(); await SaveAsync(writer, theirs, [Entry(id, "sourcepart")], [Mark(id, reach)]); return id; }
            Guid a = await FreeAsync(4), b = await FreeAsync(4), c = await FreeAsync(3);
            check(await MarkOfAsync(a) == "4" && (await MoveOneAsync(writer, theirs, open, a)).Verdict == "rights" && (await MoveOneAsync(writer, theirs, library, b)).Status == 200 && await MarkOfAsync(b) == "1" && (await MoveOneAsync(writer, theirs, plain, c)).Status == 200 && await MarkOfAsync(c) == "1",
                $"said in a group of one's own it opens nothing in a group somebody else leads ({await MarkOfAsync(a)}, {await MarkOfAsync(b)}, {await MarkOfAsync(c)})");
            check(await MarkOfAsync(silent) == "none", "a text nobody touched has no mark");
        }

        /* -- out through a library of one's own, and back or on ------------------------------------------------------------------------ */

        private Guid writersOwn;
        private async Task<Guid> OwnAsync()
        {
            if (writersOwn != Guid.Empty) return writersOwn;
            writersOwn = await AreaAsync("the writer's own", writer.Person);
            await MemberAsync(writer.Person, writersOwn, "admin");
            return writersOwn;
        }

        private async Task WayRoundAsync()
        {
            var own = await OwnAsync();
            Guid theirs = await LibraryAsync(own), library = await LibraryAsync(group), shown = await LibraryAsync(openGroup), plain = await LibraryAsync(openGroup);
            foreach (var one in new[] { library, shown }) await KeepAsync(lead, one, true);
            async Task<List<string>> GetsAsync(Guid where, Guid id) { var got = new List<string>(); foreach (var r in Readers(where, where != library).Where(r => r.Level is > 1 and < 9)) if ((await AskAsync(r, $"/{(r.Open ? "open" : "entries")}?ids={id}")).Has(id)) got.Add(r.Name); return got; }
            /* Somebody who only writes takes home what whoever leads closed, and says there what they like. */
            async Task<Guid> HomeAsync(string kind, int? said)
            {
                var id = await NewAsync(lead, library, kind, 0);
                var went = await MoveOneAsync(writer, library, theirs, id, kind);
                var told = await SaveAsync(writer, theirs, [], [Mark(id, said)]);
                if (went.Status != 200 || told.Status != 200) throw new InvalidOperationException($"setup: not taken home: {went.Body} {told.Body}");
                return id;
            }
            foreach (var kind in new[] { "work", "sourcepart" })
                foreach (var said in new int?[] { 4, 3, null })
                {
                    Guid back = await HomeAsync(kind, said), on = await HomeAsync(kind, said), away = await HomeAsync(kind, said);
                    Reply b = await MoveOneAsync(writer, theirs, library, back, kind), o = await MoveOneAsync(writer, theirs, shown, on, kind), p = await MoveOneAsync(writer, theirs, plain, away, kind);
                    List<string> atHome = await GetsAsync(library, back), others = o.Status == 200 ? await GetsAsync(shown, on) : [];
                    var expect = kind == "sourcepart" && said is null ? "0" : "1";
                    check(b.Status == 200 && await MarkOfAsync(back) == expect && atHome.Count == 0, $"{kind} closed by whoever leads, taken home by a writer, '{said?.ToString() ?? "nothing said"}', and back: the members at most ({b.Status}, {await MarkOfAsync(back)}) {string.Join(", ", atHome)}");
                    check((kind == "work" ? o.Status == 200 : o.Verdict == "rights") && others.Count == 0, $"{kind}, '{said?.ToString() ?? "nothing said"}', on into a public library that keeps rights: no visitor, no pupil, no link reads it ({o.Status}) {string.Join(", ", others)}");
                    check(p.Verdict == "rights" && !(await GetAsync($"/library/{plain}/open")).Has(away), $"{kind}, '{said?.ToString() ?? "nothing said"}', on into a public library that keeps none: refused ({p.Status})");
                }

            /* As on every other day: one's own things go where one writes; what those who lead opened stays open; whoever leads may bring it. */
            var mine = new List<string>();
            foreach (var said in new int?[] { 4, null })
            {
                var id = Guid.NewGuid();
                await SaveAsync(writer, theirs, [Entry(id, "sourcepart")], said is null ? null : [Mark(id, said)]);
                if ((await MoveOneAsync(writer, theirs, plain, id)).Status != 200 || !(await GetAsync($"/library/{plain}/open")).Has(id)) mine.Add(said?.ToString() ?? "nothing said");
            }
            check(mine.Count == 0, $"whoever writes still publishes what is their own where nobody keeps rights {string.Join(", ", mine)}");
            Guid free = await NewAsync(lead, library, "sourcepart", 4), brought = await HomeAsync("work", 4);
            check((await MoveOneAsync(writer, library, plain, free)).Status == 200, "a text that whoever leads gave to everybody may be carried on by whoever writes");
            await MemberAsync(lead.Person, own, "admin");
            check((await MoveOneAsync(lead, theirs, plain, brought, "work")).Status == 200, "and whoever leads there brings along what they say");
        }

        /* -- other words that come with a move ------------------------------------------------------------------------------------------- */

        private async Task WordsOnTheWayAsync()
        {
            Guid a = await LibraryAsync(openGroup), b = await LibraryAsync(openGroup), c = await LibraryAsync(group), d = await LibraryAsync(group);
            foreach (var one in new[] { a, b, c, d }) await KeepAsync(lead, one, true);
            foreach (var kind in new[] { "sourcepart", "wording", "lit_text", "figures" })
            {
                string stood = Sealed(), other = Sealed();
                Guid id = Guid.NewGuid(), closed = await NewAsync(lead, c, kind, 3);
                await SaveAsync(lead, a, [Entry(id, kind, 0, stood)], [Mark(id, 4)]);
                var without = await MoveOneAsync(writer, a, b, id, kind, null, other);
                check(without.Verdict == "rights" && await VersionAsync(a, id) == 1 && !(await GetAsync($"/library/{b}/open")).Body.Contains(other), $"{kind} for everybody, moved with other words by somebody who does not say so: refused like such a save ({without.Status} {without.Body})");
                check((await MoveOneAsync(writer, a, b, id, kind, null, stood)).Status == 200 && await MarkOfAsync(id) == "4", $"{kind}: the very same words need no word more");
                check((await MoveOneAsync(writer, c, d, closed, kind, null)).Status == 200 && await MarkOfAsync(closed) == "0", $"{kind} for a link, other words, in a closed group: it goes, and only the writers read it ({await MarkOfAsync(closed)})");
            }
            var turned = await NewAsync(lead, c, "work", 4);
            check((await MoveOneAsync(writer, c, d, turned, "sourcepart", null)).Status == 200 && await MarkOfAsync(turned) == "0", "a description for everybody that becomes a chapter on the way: closed");
            Guid e = await LibraryAsync(group), f = await LibraryAsync(openGroup), ordinary = await NewAsync(lead, e, "sourcepart", 4);
            check((await MoveOneAsync(lead, e, f, ordinary, "sourcepart", null)).Status == 200 && await MarkOfAsync(ordinary) == "-", "where nobody keeps rights an older app moves as ever");
        }

        /* -- a file on its way while the group is opened --------------------------------------------------------------------------------- */

        private Task ControllerAsync(Guid area) => ExecAsync("""
            INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
            INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, N'zz-rights', @since);
            INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
            """, ("@id", Guid.NewGuid()), ("@area", area), ("@since", now.AddDays(-10)));

        private async Task OnItsWayAsync()
        {
            /* The first bytes of a recording in pieces, as the app writes them (RCP2, the length of the head). */
            static byte[] Piece(bool first) { var bytes = RandomNumberGenerator.GetBytes(512); if (first) new byte[] { 0x52, 0x43, 0x50, 0x32, 0, 0, 0, 64 }.CopyTo(bytes, 0); return bytes; }
            foreach (var (pieces, keeps, mark) in new[] { (false, false, (int?)1), (true, false, 1), (false, true, null), (true, true, null) })
            {
                var area = await GroupAsync("on its way");
                var library = await LibraryAsync(area);
                if (keeps) await KeepAsync(lead, library, true);
                if ((await UploadAsync(lead, library, Guid.NewGuid(), 4)).Status != 200) throw new InvalidOperationException("setup: no first file");
                var file = Guid.NewGuid();
                var tail = mark is null ? "" : $"&reach={mark}";
                if (pieces) for (var n = 0; n < 2; n++) if ((await SendAsync(HttpMethod.Put, $"/workspace/library/{library}/media/{file}/part/{n}{(mark is null ? "" : $"?reach={mark}")}", writer, bytes: Piece(n == 0))).Status != 200) throw new InvalidOperationException("setup: no piece");
                Task<Reply> SendFileAsync() => pieces ? PostAsync($"/workspace/library/{library}/media/{file}/finish?epoch=1&parts=2{tail}", new { }, writer) : UploadAsync(writer, library, file, mark);

                await using var c = new Microsoft.Data.SqlClient.SqlConnection(connectionString);
                await c.OpenAsync();
                async Task<Microsoft.Data.SqlClient.SqlTransaction> HoldAsync(string sql, Guid id)
                {
                    var held = (Microsoft.Data.SqlClient.SqlTransaction)await c.BeginTransactionAsync();
                    await using var cmd = new Microsoft.Data.SqlClient.SqlCommand(sql, c, held);
                    cmd.Parameters.AddWithValue("@id", id);
                    await cmd.ExecuteNonQueryAsync();
                    return held;
                }
                Microsoft.Data.SqlClient.SqlTransaction? heldNow = null;
                /* Until somebody waits for what this connection holds. */
                async Task WaitedForAsync()
                {
                    var spid = await new Microsoft.Data.SqlClient.SqlCommand("SELECT @@SPID;", c, heldNow).ExecuteScalarAsync();
                    for (var i = 0; i < 100; i++) { if (await CountAsync("SELECT COUNT(*) FROM sys.dm_exec_requests WHERE blocking_session_id = @s;", ("@s", spid)) > 0) return; await Task.Delay(50); }
                    throw new InvalidOperationException("setup: nobody waited");
                }

                /* The file was asked about already and waits for the room in the library; the group is opened meanwhile. */
                heldNow = await HoldAsync("UPDATE app.library_file SET size = size WHERE library_id = @id;", library);
                var coming = SendFileAsync();
                await WaitedForAsync();
                await OpenGroupAsync(area);
                await heldNow.RollbackAsync();
                var came = await coming;
                check(came.Verdict == "rights" && await CountAsync("SELECT COUNT(*) FROM app.library_file WHERE id = @f;", ("@f", file)) == 0 && Directory.EnumerateFiles(folder, "*", SearchOption.AllDirectories).All(p => pieces && p.Contains(".part-") || !Path.GetFileName(p).Contains(file.ToString("N"), StringComparison.OrdinalIgnoreCase)),
                    $"a file{(pieces ? " in pieces" : "")} {(keeps ? "nobody said a word about" : "for members")} on its way while the group is opened: refused, and nothing of it stays ({came.Status} {came.Body})");
                await CloseGroupAsync(area);

                /* The other way round: whoever opens the group has counted already and is asked who answers for the data; the file is faster. */
                await ControllerAsync(area);
                heldNow = await HoldAsync("UPDATE app.controller_attachment SET state = state WHERE area_id = @id;", area);
                var opening = PostAsync($"/workspace/area/{area}/public", OpenBody(), lead);
                await WaitedForAsync();
                var faster = await SendFileAsync();
                await heldNow.RollbackAsync();
                var opened = await opening;
                check(faster.Status == 200 && opened.Verdict == "rights" && opened.Json.GetProperty("count").GetInt32() == 1 && await ScalarAsync("SELECT public_level FROM app.area WHERE id = @a;", ("@a", area)) is "none",
                    $"and a file that arrives after the count: the group is not opened ({faster.Status}, {opened.Status} {opened.Body})");
            }
        }

        /* -- shown live ------------------------------------------------------------------------------------------------------------------ */

        private async Task LiveAsync()
        {
            Guid library = await LibraryAsync(group, "liturgy"), edition = await NewAsync(writer, library, "lit_edition"), second = await NewAsync(writer, library, "lit_edition");
            Task<Reply> LiveOfAsync(Actor who, Guid of, int? devices) => SendAsync(HttpMethod.Put, $"/workspace/library/{library}/entry/{of}/live", who, new { devices });
            check((await LiveOfAsync(writer, edition, 10)).Status == 200, "without the guard whoever writes allows an edition to be shown live, as ever");
            await KeepAsync(lead, library, true);
            check((await LiveOfAsync(writer, second, 10)).Status == 403 && (await LiveOfAsync(lead, second, 10)).Status == 200 && (await LiveOfAsync(writer, second, null)).Status == 200, "with it whoever leads allows it: people with a link get the words; taking it back may whoever writes");
            await using var c = new Microsoft.Data.SqlClient.SqlConnection(connectionString);
            await c.OpenAsync();
            var caller = new Caller(lead.Account, [new Workspace.RoleRow(lead.Person, "person", true, 0)]);
            async Task<int> AskAsync_(params Guid[] ids) => (await Cogita.TogetherGateAsync(c, caller, ids.Select(i => i.ToString()).ToList(), false, CancellationToken.None)).Status;
            check(await AskAsync_(edition) == 200 && await AskAsync_(second) == 403, "the yes of before still holds, and without one nothing is shown");
            Guid chapter = await NewAsync(writer, library, "sourcepart", 2), forLink = await NewAsync(writer, library, "sourcepart", 3), song = await NewAsync(writer, library, "song");
            check(await AskAsync_(chapter) == 403 && await AskAsync_(forLink) == 200 && await AskAsync_(song) == 200 && await AskAsync_(song, chapter) == 403, "a whole text goes live only when people with a link may have it; what somebody wrote themselves as ever");
        }

        /* -- at the same moment ------------------------------------------------------------------------------------------------------------ */

        private async Task AtOnceAsync()
        {
            var library = await LibraryAsync(group);
            await KeepAsync(lead, library, true);
            var said = new List<string>();
            /* Only who writes: that somebody reading the whole list may meet a save in the database (1205, "busy") is so in every library, with marks or without. */
            for (var round = 0; round < 60; round++)
            {
                Guid a = await NewAsync(writer, library, "sourcepart"), b = await NewAsync(writer, library, "work"), file = Guid.NewGuid();
                await UploadAsync(writer, library, file);
                var all = await Task.WhenAll(
                    SaveAsync(lead, library, [], [Mark(a, 4), Mark(b, 1), FileMark(file, 4)]), SaveAsync(lead, library, [], [FileMark(file, 1), Mark(b, 2), Mark(a, 1)]), SaveAsync(writer, library, [Entry(a, "sourcepart", 1)]),
                    SaveAsync(writer, library, [Entry(b, "work", 1)], [Mark(b, 0), Mark(a, 0)]));
                said.AddRange(all.Where(r => r.Status is not 200).Select(r => $"{r.Status} {r.Body}"));
                foreach (var id in new[] { a, b, file }) if (await CountAsync("SELECT COUNT(*) FROM app.library_reach WHERE entry_id = @e OR file_id = @e;", ("@e", id)) != 1) said.Add("not one mark");
            }
            check(said.Count == 0, $"marks and saves at the same moment, 60 times: every one is answered, and there is one mark each {string.Join(" | ", said.Take(4))} ({said.Count})");
            Guid many = await LibraryAsync(group);
            var switched = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => KeepAsync(lead, many, true)));
            check(switched.All(r => r.Status == 200), $"switched on six times at once ({string.Join(", ", switched.Select(r => r.Status))})");
        }
    }
}
