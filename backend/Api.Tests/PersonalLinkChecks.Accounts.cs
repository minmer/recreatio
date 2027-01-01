using System.Security.Cryptography;
using System.Text.Json;
using Api;
using Kernel;

/// <summary>
/// 0171, R36 — WHICH ACCOUNTS HOLD A PLACE: seen by the person, noted by name, let go and taken away, never without a way in, and with every answer
/// counted before and after. Also the links that only the person has, when a service from before changed the link in between.
/// </summary>
internal static partial class PersonalLinkChecks
{
    private sealed partial class Scenario
    {
        private static string Print(string token) => Base64Url.Encode(Hash(token));

        private Task<Reply> ConnectAsync(string token, Actor who, string? copy = null, string? name = null, Guid? role = null) =>
            PostAsync($"/seat/{token}/bind", new { roleId = (role ?? who.Person).ToString(), seatKeySealed = Sealed(), linkSealed = copy, nameSealed = name }, who);

        private Task<Reply> LetGoAsync(Actor who, Guid seat, string? shown = null, RSA? key = null) =>
            SignedAsync(who, "link-letgo", seat, $"/workspace/seat/{seat}/let-go", new { roleId = who.Person.ToString(), tokenSha256 = shown is null ? null : Print(shown) }, who.Person, key);

        private Task<Reply> OwnAsync(Actor who, Guid seat, string token, Guid[]? away = null, object[]? copies = null) =>
            SignedAsync(who, "link-own", seat, $"/workspace/seat/{seat}/own-link",
                new { tokenSha256 = Print(token), seatKeySealed = Sealed(), roleId = who.Person.ToString(), linkSealed = Sealed(), away = away?.Select(a => a.ToString()), copies }, who.Person);

        private Task<int> HoldersAsync(Guid seat) => CountAsync("SELECT COUNT(*) FROM app.access_holder WHERE access_id = @i AND until IS NULL AND seat_key_sealed IS NOT NULL;", ("@i", seat));
        private Task<int> NotesAsync(Guid seat, string kind) => CountAsync("SELECT COUNT(*) FROM app.access_link_note WHERE access_id = @i AND kind = @k;", ("@i", seat), ("@k", kind));
        private async Task<List<JsonElement>> SeatsOfAsync(Actor who) => await RowsAsync(GetAsync("/workspace/seats", who), "seats");
        private static string? Str(JsonElement e, string name) => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

        private async Task<Place> LearnedPlaceAsync(Guid area, Guid pupils, Guid library, int batches)
        {
            var place = await PlaceAsync(area, pupils);
            for (var i = 0; i < batches; i++) if ((await AnswerAsync(place.Token, library, area)).Status != 200) throw new InvalidOperationException("setup: no answers");
            return place;
        }

        private async Task HoldersOfAPlaceAsync(Actor lead, Actor stranger, Guid area, Guid pupils, Guid library)
        {
            Actor pupil = await AccountAsync("holds"), parent = await AccountAsync("holds-parent"), second = await AccountAsync("lead2");
            await MemberAsync(second.Person, area, "admin");

            /* 1. Connecting is seen: by name, with the day, and once. */
            var place = await LearnedPlaceAsync(area, pupils, library, 4);
            var (name, copy) = (Sealed(60), Sealed());
            check((await ConnectAsync(place.Token, pupil, copy, name)).Status == 200 && (await ConnectAsync(place.Token, pupil, copy, name)).Status == 200, "connected, and once more");
            var state = await StateAsync(place.Token);
            var one = state.List("holders").Single();
            check(Str(one, "roleId") == Ids.ToText(pupil.Person) && Str(one, "nameSealed") == name && !one.GetProperty("leads").GetBoolean() && one.GetProperty("since").GetDateTimeOffset() > now.AddMinutes(-5)
                && Str(one, "wrapPublicKey") is { Length: > 100 }, "the person sees the account that holds the place: its name, since when, and that it does not lead");
            check(await NotesAsync(place.Id, "connect") == 1 && state.List("notes").Single(n => Str(n, "kind") == "connect") is var noted && Str(noted, "bySealed") == name && Str(noted, "byRoleId") == Ids.ToText(pupil.Person),
                "connecting writes one note, with who it was");
            var page = (await GetAsync($"/seat/{place.Token}")).Json;
            check(page.GetProperty("accounts").GetInt32() == 1 && !page.GetProperty("leaderHolds").GetBoolean(), "… and the page of the place says it without being asked");
            var mine = await GetAsync($"/workspace/seat/{place.Id}/link", pupil);
            check(mine.Status == 200 && mine.List("holders").Count == 1 && mine.Text("me") == Ids.ToText(pupil.Person) && mine.List("notes").Count == state.List("notes").Count, "the account reads the same without the link");
            check((await GetAsync($"/workspace/seat/{place.Id}/link", lead)).Status == 404 && (await GetAsync($"/workspace/seat/{place.Id}/link", stranger)).Status == 404 && (await GetAsync($"/workspace/seat/{place.Id}/link")).Status == 401,
                "… and nobody else does, whoever leads neither");

            /* 2. Letting go: never as the last way in, unless the link in force is in one's hands. */
            var tries = new[]
            {
                await LetGoAsync(pupil, place.Id), await LetGoAsync(pupil, place.Id, Token.NewSecret()), await LetGoAsync(stranger, place.Id, place.Token), await LetGoAsync(lead, place.Id, place.Token),
                await LetGoAsync(pupil, place.Id, place.Token, lead.Rsa), await PostAsync($"/workspace/seat/{place.Id}/let-go", new { roleId = pupil.Person.ToString(), tokenSha256 = Print(place.Token) }, pupil)
            };
            check(tries.Select(t => t.Status).SequenceEqual([409, 409, 404, 404, 400, 400]) && tries[0].Text("code") == "last-way" && await HoldersAsync(place.Id) == 1 && await LearnedAsync(place.Token) == 4,
                $"letting go: not as the last way in, not by somebody else, not unsigned ({string.Join(",", tries.Select(t => t.Status))}); 4 of 4");
            check((await LetGoAsync(pupil, place.Id, place.Token)).Status == 200 && await HoldersAsync(place.Id) == 0 && (await SeatsOfAsync(pupil)).Count == 0 && await LearnedAsync(place.Token) == 4,
                "whoever has the link in force lets go: the account holds nothing, the link reads 4 of 4");
            check(!(await StateAsync(place.Token)).Yes("held") && await NotesAsync(place.Id, "letgo") == 1 && await CountAsync("SELECT COUNT(*) FROM app.change WHERE thing_id = @i AND act = N'link-letgo';", ("@i", place.Id)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.access_holder WHERE access_id = @i AND (seat_key_sealed IS NOT NULL OR link_sealed IS NOT NULL OR name_sealed IS NOT NULL);", ("@i", place.Id)) == 0,
                "… noted, signed, and nothing of the key, the link or the name stays with the row");
            check((await LetGoAsync(pupil, place.Id, place.Token)).Status == 404 && (await OwnAsync(pupil, place.Id, Token.NewSecret())).Status == 404 && (await GetAsync($"/workspace/seat/{place.Id}/link", pupil)).Status == 404,
                "whoever let go can do nothing there any more");
            string helped = Token.NewSecret(), theirs = Token.NewSecret();
            check((await HandAsync(lead, place.Id, helped)).Status == 200 && (await TakeAsync(helped, theirs)).Status == 200 && await LearnedAsync(theirs) == 4, "… and whoever leads can help again: a new link, 4 of 4");

            /* 3. Two hold it: the first goes without a question, the last one does not; also both at once. */
            await ConnectAsync(theirs, pupil, Sealed(), Sealed(60));
            await ConnectAsync(theirs, parent, Sealed(), Sealed(60));
            check((await StateAsync(theirs)).List("holders").Count == 2 && (await LetGoAsync(parent, place.Id)).Status == 200 && (await LetGoAsync(pupil, place.Id)).Status == 409 && await HoldersAsync(place.Id) == 1,
                "two accounts: one goes, the other one is the last way in and stays");
            for (var round = 0; round < 4; round++)
            {
                /* The same step signed twice in one second is one step (app.change). */
                await Task.Delay(1100);
                await ConnectAsync(theirs, parent, Sealed(), Sealed(60));
                await ConnectAsync(theirs, pupil, Sealed(), Sealed(60));
                var both = await Task.WhenAll(LetGoAsync(parent, place.Id), LetGoAsync(pupil, place.Id));
                if (both.Count(b => b.Status == 200) != 1 || await HoldersAsync(place.Id) != 1) { check(false, $"two that let go at once: {string.Join(",", both.Select(b => b.Status))}, {await HoldersAsync(place.Id)} left"); break; }
                if (round == 3) check(true, "two that let go at once, four times: one is left each time");
            }
            check(await LearnedAsync(theirs) == 4, "… 4 of 4");

            /* 4. Somebody else made a link of their own: it is a way in that this account does not know. */
            var children = await LearnedPlaceAsync(area, pupils, library, 2);
            await ConnectAsync(children.Token, parent, Sealed(), Sealed(60));
            var childs = Token.NewSecret();
            check((await TakeAsync(children.Token, childs)).Status == 200 && (await LetGoAsync(parent, children.Id)).Status == 200 && await LearnedAsync(childs) == 2, "a child made a link of its own: the parent goes, the child stays, 2 of 2");

            /* 5. An account is taken away with a new link; the other one stays and gets the link at once. */
            var shared = await LearnedPlaceAsync(area, pupils, library, 3);
            string strangers = Sealed(60), pupils2 = Sealed(60), given = Sealed();
            await ConnectAsync(shared.Token, stranger, Sealed(), strangers);
            await ConnectAsync(shared.Token, pupil, Sealed(), pupils2);
            var next = Token.NewSecret();
            var taken = await SendAsync(HttpMethod.Post, $"/seat/{shared.Token}/take", null, JsonSerializer.Serialize(new
            {
                tokenSha256 = Print(next), seatKeySealed = Sealed(), away = new[] { stranger.Person.ToString() }, copies = new[] { new { roleId = pupil.Person.ToString(), linkSealed = given } }
            }, Camel));
            check(taken.Status == 200 && (await StateAsync(next)).List("holders").Select(h => Str(h, "roleId")).SequenceEqual([Ids.ToText(pupil.Person)]) && await LearnedAsync(next) == 3 && await LearnedAsync(shared.Token) == -1,
                "a new link with the link: one account is taken away, the other stays, 3 of 3");
            check((await SeatsOfAsync(stranger)).Count == 0 && (await OwnAsync(stranger, shared.Id, Token.NewSecret())).Status == 404 && (await PostAsync($"/seat/{shared.Token}/bind", new { roleId = stranger.Person.ToString(), seatKeySealed = Sealed() }, stranger)).Status == 404,
                "whoever was taken away is out: no new link with the account, nothing with the old link");
            check(Str((await SeatsOfAsync(pupil)).Single(s => Str(s, "seatId") == Ids.ToText(shared.Id)), "linkSealed") == given, "the account that stays has the new link at once, sealed for it alone");
            var gone = (await GetAsync("/workspace/seats", stranger)).List("gone");
            check(gone.Count == 1 && Str(gone[0], "seatId") == Ids.ToText(shared.Id) && Str(gone[0], "areaName")!.Contains("class") && (await GetAsync("/workspace/seats", pupil)).List("gone").Count == 0, "… and is told in its own list that it was taken away");
            var away = (await StateAsync(next)).List("notes").Single(n => Str(n, "kind") == "away");
            check(Str(away, "aboutSealed") == strangers && Str(away, "aboutRoleId") == Ids.ToText(stranger.Person) && Str(away, "byRoleId") is null, "the note says who was taken away; by the link alone nobody knows by whom");

            /* 6. The same with an account that holds it; nobody takes themselves away in that step, and nobody else can do it. */
            await ConnectAsync(next, parent, Sealed(), Sealed(60));
            var last = Token.NewSecret();
            check((await OwnAsync(stranger, shared.Id, Token.NewSecret(), [pupil.Person])).Status == 404 && (await OwnAsync(lead, shared.Id, Token.NewSecret(), [pupil.Person])).Status == 404
                && (await PostAsync($"/seat/{shared.Token}/take", new { tokenSha256 = Print(Token.NewSecret()), seatKeySealed = Sealed(), away = new[] { pupil.Person.ToString() } }, stranger)).Status == 404 && await HoldersAsync(shared.Id) == 2,
                "taking an account away: not by somebody who has neither the link in force nor an account there");
            check((await OwnAsync(pupil, shared.Id, last, [parent.Person, pupil.Person])).Status == 200 && (await StateAsync(last)).List("holders").Select(h => Str(h, "roleId")).SequenceEqual([Ids.ToText(pupil.Person)]) && await LearnedAsync(last) == 3
                && (await StateAsync(last)).List("notes").First(n => Str(n, "kind") == "account") is var by && Str(by, "byRoleId") == Ids.ToText(pupil.Person) && Str(by, "bySealed") == pupils2,
                "with an account: the other one goes, one's own stays, 3 of 3; the note names whose account it was");

            /* 7. Somebody who leads kept a link from before and connects the place (the review's second finding). */
            var kept = await LearnedPlaceAsync(area, pupils, library, 4);
            var leaders = Sealed(60);
            check((await ConnectAsync(kept.Token, lead, Sealed(), leaders)).Status == 200 && (await StateAsync(kept.Token)).List("holders").Single() is var leading && leading.GetProperty("leads").GetBoolean() && Str(leading, "nameSealed") == leaders
                && await NotesAsync(kept.Id, "connect") == 1, "somebody who leads connects the place: it is not refused, and the person sees who it is and that they lead");
            check((await GetAsync($"/seat/{kept.Token}")).Json.GetProperty("leaderHolds").GetBoolean(), "… and the page of the place says so without being asked");
            check(await HeldByLeadersAsync() is 1, "… and the numbers for the owner count it as held by somebody who leads");
            var free = Token.NewSecret();
            check((await PostAsync($"/seat/{kept.Token}/take", new { tokenSha256 = Print(free), seatKeySealed = Sealed(), away = new[] { lead.Person.ToString() } })).Status == 200 && await LearnedAsync(free) == 4
                && (await OwnAsync(lead, kept.Id, Token.NewSecret())).Status == 404 && await LearnedAsync(kept.Token) == -1 && !(await StateAsync(free)).Yes("held") && (await HandAsync(second, kept.Id, Token.NewSecret())).Status == 200,
                "… the person takes them away with a new link: 4 of 4 for the person, nothing for them, and another leader can still help");

            /* 8. The closed door knows who can help. */
            var door = await LearnedPlaceAsync(area, pupils, library, 1);
            var behind = Token.NewSecret();
            await TakeAsync(door.Token, behind);
            check((await StateAsync(door.Token)) is var shut && shut.Text("state") == "ended" && !shut.Yes("held") && !(await OpenAsync(door.Token)).Yes("held"), "an ended link of a place without an account: whoever leads can help");
            await ConnectAsync(behind, pupil);
            shut = await StateAsync(door.Token);
            check(shut.Yes("held") && (await OpenAsync(door.Token)).Yes("held") && !shut.Body.Contains("holders") && shut.Text("seatId") is null, "… of a place with one: it says so, and not whose it is");

            /* 9. Something unreadable changes nothing. */
            check((await PostAsync($"/seat/{behind}/take", new { tokenSha256 = Print(Token.NewSecret()), seatKeySealed = Sealed(), away = new[] { "nobody" } })).Status == 400
                && (await PostAsync($"/seat/{behind}/bind", new { roleId = parent.Person.ToString(), seatKeySealed = Sealed(), nameSealed = Sealed(1100) }, parent)).Status == 400 && await LearnedAsync(behind) == 1 && await HoldersAsync(door.Id) == 1,
                "an unreadable list of accounts, a name that is too long: refused, nothing changed");
            check((await HandAsync(second, kept.Id, Token.NewSecret(), Sealed(1100))).Status == 400, "… also the name of whoever leads");

            /* 10. Whose name it is comes from the signature. */
            var made = await PlaceAsync(area, pupils);
            var waits = Token.NewSecret();
            await HandAsync(second, made.Id, waits, leaders);
            check(Str((await StateAsync(waits)).List("notes")[0], "byRoleId") == Ids.ToText(second.Person), "a handed link names the role that signed it, whatever the sealed name says");
        }

        /// <summary>
        /// Back to the service of before and forward again without the down step: it changes a link and knows nothing of these columns. What they say is
        /// then about a link that ended, and nobody may believe it.
        /// </summary>
        private async Task OutOfDateAsync(Actor lead, Guid area, Guid pupils, Guid library)
        {
            var pupil = await AccountAsync("stale");
            var place = await LearnedPlaceAsync(area, pupils, library, 2);
            var own = Token.NewSecret();
            await TakeAsync(place.Token, own);
            await ConnectAsync(own, pupil, Sealed());
            check((await StateAsync(own)).Text("state") == "own" && Str((await SeatsOfAsync(pupil)).Single(), "linkSealed") is not null, "a link of one's own, kept with the account");
            var old = Token.NewSecret();
            await ExecAsync("UPDATE app.access SET token_sha256 = @t WHERE id = @i;", ("@t", Hash(old)), ("@i", place.Id));
            check((await StateAsync(old)).Text("state") == "known" && Str((await SeatsOfAsync(pupil)).Single(), "linkSealed") is null && !(await OpenAsync(old)).Yes("linkOwn"), "a service from before changed the link: nobody says that only the person has it, and the account is given no ended one");
            var again = Sealed();
            check((await PostAsync($"/seat/{old}/holder-link", new { roleId = pupil.Person.ToString(), linkSealed = again }, pupil)).Yes("kept") && Str((await SeatsOfAsync(pupil)).Single(), "linkSealed") == again && (await StateAsync(old)).Text("state") == "known",
                "… the account keeps the link in force again, and that does not make it one that only the person has");

            var other = await LearnedPlaceAsync(area, pupils, library, 2);
            var handed = Token.NewSecret();
            await HandAsync(lead, other.Id, handed);
            await ExecAsync("UPDATE app.access SET token_sha256 = @t WHERE id = @i;", ("@t", Hash(other.Token)), ("@i", other.Id));
            check((await StateAsync(handed)).Text("state") != "handed" && (await TakeAsync(handed, Token.NewSecret())).Status == 404 && await LearnedAsync(other.Token) == 2
                && (await GetAsync($"/workspace/area/{area}/seats", lead)).List("seats").Single(s => Str(s, "seatId") == Ids.ToText(other.Id)).GetProperty("handedAt").ValueKind == JsonValueKind.Null,
                "a link that waited before that does not take the place over afterwards, 2 of 2");
            var fresh = Token.NewSecret();
            check((await TakeAsync(other.Token, fresh)).Status == 200 && (await StateAsync(other.Token)).Text("state") == "ended" && await LearnedAsync(fresh) == 2, "… and the link in force ends as it should, 2 of 2");
        }

        /// <summary>The numbers for the owner (Sql/diagnostics/personal-links.sql, part 5): places held by somebody who leads, in the groups of this run.</summary>
        private async Task<int> HeldByLeadersAsync()
        {
            await using var cmd = await CommandAsync(Source("Sql/diagnostics/personal-links.sql"), []);
            await using var c = cmd.Connection;
            await using var reader = await cmd.ExecuteReaderAsync();
            var places = 0;
            do
                while (await reader.ReadAsync())
                    if (reader.GetString(0).StartsWith("5.", StringComparison.Ordinal) && reader.GetString(1).EndsWith(stamp, StringComparison.Ordinal)) places += reader.GetInt32(3);
            while (await reader.NextResultAsync());
            return places;
        }

        /// <summary>Who has the link after a form: whoever filled it in themselves, or also the office that did it for them.</summary>
        private async Task FilledInAsync(Actor lead, Actor stranger)
        {
            var (area, form) = (await AreaAsync("office"), Guid.NewGuid());
            await MemberAsync(lead.Person, area, "admin");
            await ExecAsync("""
                INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@m, @a, 1, @now);
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@m, 1, N'made-up', @now);
                INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @a, @m, N'live', DATEADD(day, -1, @now));
                INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at) VALUES (@a, @b, @b, @r, @now);
                INSERT INTO app.module (id, kind, created_at, area_id, config) VALUES (@m, N'form', @now, @a, N'{}');
                INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (@m, @path, @now, @r, @now);
                INSERT INTO app.slug_page (slug_id, title, updated_at) VALUES (@m, N'made-up', @now);
                INSERT INTO app.slug_part (id, slug_id, kind, position, layout, created_at, module_id) VALUES (@m, @m, N'form', 0, N'{}', @now, @m);
                INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id) VALUES (@f, @m, N'line', 0, @b, 1, @now, @a);
                """, ("@a", area), ("@b", Blob), ("@r", lead.Person), ("@now", now), ("@m", form), ("@f", form), ("@path", $"zz-link-{stamp}"));
            async Task<string> SubmitAsync(Actor? who)
            {
                string token = Token.NewSecret(), blob = Base64Url.Encode(Blob);
                var got = await PostAsync($"/form/{form}/submit", new
                {
                    values = new[] { new { fieldId = form.ToString(), @sealed = blob, wrappedKey = blob } },
                    seat = new { seatId = Guid.NewGuid().ToString(), tokenSha256 = Print(token), seatKeySealed = blob, seatKeyForIntake = blob, areaId = area.ToString(), epoch = 1 }
                }, who);
                return got.Status == 200 ? (await StateAsync(token)).Text("state") ?? "none" : $"{got.Status} {got.Body}";
            }
            string alone = await SubmitAsync(null), other = await SubmitAsync(stranger), office = await SubmitAsync(lead);
            check(alone == "own" && other == "own" && office == "known", $"a form: whoever fills it in themselves has the link alone; if the office did it, nothing says so ({alone}, {other}, {office})");

            /* Entered by hand and never had a link: only those are offered to be given one, many at once. */
            async Task<Place> EnteredAsync(bool office)
            {
                var place = await PlaceAsync(area);
                await ExecAsync("INSERT INTO app.registration (id, part_id, submitted_at, access_id, by_office) VALUES (NEWID(), @m, @now, @s, @o);", ("@m", form), ("@now", now), ("@s", place.Id), ("@o", office));
                return place;
            }
            Place byHand = await EnteredAsync(true), themselves = await EnteredAsync(false), opened = await EnteredAsync(true), waits = await EnteredAsync(true), withAccount = await EnteredAsync(true), noForm = await PlaceAsync(area);
            /* The office wrote one down as well, but the person has sent a form themselves: they have a link. */
            var both = await EnteredAsync(true);
            await ExecAsync("INSERT INTO app.registration (id, part_id, submitted_at, access_id, by_office) VALUES (NEWID(), @m, @now, @s, 0);", ("@m", form), ("@now", now), ("@s", both.Id));
            await OpenAsync(opened.Token);
            await ConnectAsync(withAccount.Token, stranger, Sealed(), Sealed(60));
            await ExecAsync("UPDATE app.access SET view_count = 0 WHERE id = @s;", ("@s", withAccount.Id));
            var before = await NeverAsync();
            await HandAsync(lead, waits.Id, Token.NewSecret());
            var after = await NeverAsync();
            check(before.SetEquals([byHand.Id, waits.Id]) && after.SetEquals([byHand.Id]), $"entered by hand and never opened: one more link is offered to these only, and to nobody twice ({before.Count}, {after.Count})");
            async Task<HashSet<Guid>> NeverAsync() => [.. (await GetAsync($"/workspace/area/{area}/seats", lead)).List("seats").Where(s => s.GetProperty("neverLinked").GetBoolean()).Select(s => Guid.TryParse(Str(s, "seatId"), out var id) ? id : new Guid(Base64Url.Decode(Str(s, "seatId")!)))];
        }
    }
}
