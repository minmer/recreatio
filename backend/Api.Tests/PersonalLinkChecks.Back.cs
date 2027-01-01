using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.RegularExpressions;
using Api;
using Kernel;
using Microsoft.AspNetCore.Routing;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 0171, R36 — "I DID NOT DO THIS": an account that somebody else took away comes back for 30 days, with a new link of its own. Whoever merely has the
/// link shuts nobody out for good. Until then the account is out: it reads and writes nothing. Every answer is counted before and after.
/// </summary>
internal static partial class PersonalLinkChecks
{
    private sealed partial class Scenario
    {
        private Task<Reply> AwayAsync(string token, string next, Guid[] away, Actor? who = null, object? more = null)
        {
            var body = new Dictionary<string, object?> { ["tokenSha256"] = Print(next), ["seatKeySealed"] = Sealed(), ["away"] = away.Select(a => a.ToString()) };
            if (more is not null) foreach (var one in JsonSerializer.SerializeToElement(more, Camel).EnumerateObject()) body[one.Name] = one.Value;
            return PostAsync($"/seat/{token}/take", body, who);
        }

        private Task<Reply> BackAsync(Actor who, Guid seat, string token, string? name = null, Guid? role = null, System.Security.Cryptography.RSA? key = null) =>
            SignedAsync(who, "link-back", seat, $"/workspace/seat/{seat}/back",
                new { tokenSha256 = Print(token), seatKeySealed = Sealed(), roleId = (role ?? who.Person).ToString(), linkSealed = Sealed(), nameSealed = name }, role ?? who.Person, key);

        private Task<Reply> WayAsync(Actor who, Guid seat) => GetAsync($"/workspace/seat/{seat}/back", who);

        private async Task<string?> KeyOfAsync(Guid seat, Guid role, string column) =>
            await ScalarAsync($"SELECT {column} FROM app.access_holder WHERE access_id = @s AND role_id = @r;", ("@s", seat), ("@r", role)) is byte[] key ? Base64Url.Encode(key) : null;

        private async Task<JsonElement?> GoneRowAsync(Actor who, Guid seat)
        {
            var row = (await GetAsync("/workspace/seats", who)).List("gone").Where(g => Str(g, "seatId") == Ids.ToText(seat)).ToList();
            return row.Count == 0 ? null : row[0];
        }

        /// <summary>A right to lead from this moment on; back: its id.</summary>
        private async Task<Guid> LeadFromAsync(Guid role, Guid area, DateTimeOffset at)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                VALUES (@id, @role, N'area', @area, N'admin', @role, @b, @at, DATEADD(day, 700, @at));
                """, ("@id", id), ("@role", role), ("@area", area), ("@b", Blob), ("@at", at));
            return id;
        }

        private Task StopLeadingAsync(Guid certificate) => ExecAsync("UPDATE app.certificate SET revoked_at = @t WHERE id = @i;", ("@t", DateTimeOffset.UtcNow), ("@i", certificate));

        private async Task ComingBackAsync(Actor lead, Guid area, Guid pupils, Guid library)
        {
            Actor pupil = await AccountAsync("back"), other = await AccountAsync("back-other"), leads = await AccountAsync("back-leads"), nobody = await AccountAsync("back-nobody"), reads = await AccountAsync("back-reads");
            await MemberAsync(leads.Person, area, "admin");
            await MemberAsync(reads.Person, area, "read");
            async Task<Place> ConnectedAsync(int batches, Actor? who = null)
            {
                var place = await LearnedPlaceAsync(area, pupils, library, batches);
                if ((await ConnectAsync(place.Token, who ?? pupil, Sealed(), Sealed(60))).Status != 200) throw new InvalidOperationException("setup: not connected");
                return place;
            }

            /* 1. Somebody has the old link and takes the pupil's account away: one request, not signed in. */
            var place = await ConnectedAsync(6);
            var key = await KeyOfAsync(place.Id, pupil.Person, "seat_key_sealed");
            var since = await ScalarAsync("SELECT since FROM app.access_holder WHERE access_id = @s;", ("@s", place.Id));
            var theirs = Token.NewSecret();
            check((await AwayAsync(place.Token, theirs, [pupil.Person])).Status == 200 && await LearnedAsync(theirs) == 6 && await HoldersAsync(place.Id) == 0, "somebody with the link takes the pupil's account away, not signed in");
            var gone = await GoneRowAsync(pupil, place.Id);
            check(gone is { } g && g.GetProperty("until").GetDateTimeOffset() is var until && until > DateTimeOffset.UtcNow.AddDays(29.9) && until < DateTimeOffset.UtcNow.AddDays(30.1) && !g.GetProperty("leads").GetBoolean(),
                "… the account sees it in its places, with the day until which it can come back");
            var duties = (await GetAsync("/workspace/notifications", pupil)).Json.GetProperty("duties").GetProperty("takenAway").EnumerateArray().ToList();
            check(duties.Count == 1 && Str(duties[0], "seatId") == Ids.ToText(place.Id) && Str(duties[0], "until") is not null && (await GetAsync("/workspace/notifications", other)).Json.GetProperty("duties").GetProperty("takenAway").GetArrayLength() == 0,
                "… and on the start page; nobody else does");

            /* 2. Until it comes back it is out: no list, no key in use, no address that answers it differently from somebody who has nothing here. */
            check(await KeyOfAsync(place.Id, pupil.Person, "seat_key_sealed") is null && await KeyOfAsync(place.Id, pupil.Person, "link_sealed") is null && await KeyOfAsync(place.Id, pupil.Person, "name_sealed") is null
                && await KeyOfAsync(place.Id, pupil.Person, "away_key_sealed") == key && (await SeatsOfAsync(pupil)).Count == 0, "while it is out: no key, no link, no name in use; the key waits apart");
            check((await OwnAsync(pupil, place.Id, Token.NewSecret())).Status == 404 && (await GetAsync($"/workspace/seat/{place.Id}/link", pupil)).Status == 404 && (await LetGoAsync(pupil, place.Id)).Status == 404
                && !(await PostAsync($"/seat/{theirs}/holder-link", new { roleId = pupil.Person.ToString(), linkSealed = Sealed() }, pupil)).Yes("kept") && await KeyOfAsync(place.Id, pupil.Person, "link_sealed") is null,
                "… no new link, no look at the place, no link kept");
            await OutReadsNothingAsync(pupil, nobody, area, library, place.Id);
            await HolderWritesAsync(pupil, nobody, area, library, Guid.NewGuid(), Guid.NewGuid(), place, [Guid.NewGuid()]);

            /* 3. The other one makes themselves at home, and whoever leads cannot help. That was the end of it before. */
            check((await ConnectAsync(theirs, other, Sealed(), Sealed(60))).Status == 200 && (await HandAsync(lead, place.Id, Token.NewSecret())).Status == 409 && (await HandAsync(leads, place.Id, Token.NewSecret())).Status == 409,
                "the other one connects their own account; whoever leads can make no link");
            var refused = new[]
            {
                await PostAsync($"/workspace/seat/{place.Id}/back", new { tokenSha256 = Print(Token.NewSecret()), seatKeySealed = Sealed(), roleId = pupil.Person.ToString() }, pupil),
                await BackAsync(pupil, place.Id, Token.NewSecret(), key: lead.Rsa), await BackAsync(nobody, place.Id, Token.NewSecret()), await BackAsync(lead, place.Id, Token.NewSecret()),
                await BackAsync(nobody, place.Id, Token.NewSecret(), role: pupil.Person), await WayAsync(nobody, place.Id), await WayAsync(lead, place.Id), await GetAsync($"/workspace/seat/{place.Id}/back")
            };
            check(refused.Select(r => r.Status).SequenceEqual([400, 400, 404, 404, 404, 404, 404, 401]) && await HoldersAsync(place.Id) == 1 && await LearnedAsync(theirs) == 6,
                $"coming back: only that account, only signed by it ({string.Join(",", refused.Select(r => r.Status))})");
            var way = await WayAsync(pupil, place.Id);
            check(way.Status == 200 && way.Text("seatKeySealed") == key && way.Text("roleId") == Ids.ToText(pupil.Person) && !way.Body.Contains("holders") && !way.Body.Contains("notes"), "what it needs for that is its own sealed key, and nothing about the place comes with it");

            var (mine, name) = (Token.NewSecret(), Sealed(60));
            var back = await BackAsync(pupil, place.Id, mine, name);
            check(back.Status == 200 && await LearnedAsync(mine) == 6 && await LearnedAsync(theirs) == -1 && await LearnedAsync(place.Token) == -1, $"\"I did not do this\": back, with a new link, 6 of 6; the link in force until then is dead ({back.Status} {(back.Status == 200 ? "" : back.Body)})");
            var state = await StateAsync(mine);
            check(state.Text("state") == "own" && state.List("holders").Select(h => Str(h, "roleId")).Order().SequenceEqual(new[] { Ids.ToText(pupil.Person), Ids.ToText(other.Person) }.Order())
                && Str(state.List("holders").Single(h => Str(h, "roleId") == Ids.ToText(pupil.Person)), "nameSealed") == name && Equals(await ScalarAsync("SELECT since FROM app.access_holder WHERE access_id = @s AND role_id = @r;", ("@s", place.Id), ("@r", pupil.Person)), since),
                "… nobody is taken away: both hold the place and see each other, by name and since when");
            check((await GetAsync($"/workspace/seat/{place.Id}/link", other)).List("holders").Count == 2 && (await GoneRowAsync(pupil, place.Id)) is null && await KeyOfAsync(place.Id, pupil.Person, "seat_key_sealed") == key
                && await KeyOfAsync(place.Id, pupil.Person, "away_key_sealed") is null, "… the key is the one it had, and nothing waits any more");
            var noted = state.List("notes").First();
            check(Str(noted, "kind") == "back" && Str(noted, "byRoleId") == Ids.ToText(pupil.Person) && Str(noted, "bySealed") == name && noted.GetProperty("signed").GetBoolean()
                && await CountAsync("SELECT COUNT(*) FROM app.change WHERE thing_id = @i AND act = N'link-back';", ("@i", place.Id)) == 1, "… noted with who it was, and signed");
            var door = await StateAsync(theirs);
            check(door.Text("state") == "ended" && door.Text("kind") == "back" && door.Yes("held"), "… whoever had the link in force is told that it ended");

            /* 4. The other account gets the new link from the one that came back; nobody replaces what somebody has. */
            var given = Sealed();
            check(await KeyOfAsync(place.Id, other.Person, "link_sealed") is null
                && (await PostAsync($"/seat/{mine}/holder-link", new { roleId = pupil.Person.ToString(), linkSealed = Sealed(), copies = new[] { new { roleId = other.Person.ToString(), linkSealed = given } } }, pupil)).Yes("kept")
                && await KeyOfAsync(place.Id, other.Person, "link_sealed") == given
                && (await PostAsync($"/seat/{mine}/holder-link", new { roleId = pupil.Person.ToString(), linkSealed = Sealed(), copies = new[] { new { roleId = other.Person.ToString(), linkSealed = Sealed() } } }, pupil)).Yes("kept")
                && await KeyOfAsync(place.Id, other.Person, "link_sealed") == given, "the other account that stays gets the new link, once");

            /* 5. Whoever leads sees that two claim the place, by name, and can do no more than before. */
            JsonElement Row(Reply list, Guid id) => list.List("seats").Single(s => Str(s, "seatId") == Ids.ToText(id));
            var claims = Row(await GetAsync($"/workspace/area/{area}/seats", lead), place.Id).GetProperty("claims");
            check(claims.ValueKind == JsonValueKind.Array && claims.GetArrayLength() == 2 && claims.EnumerateArray().Any(c => Str(c, "nameSealed") == name)
                && Row(await GetAsync($"/workspace/area/{area}/seats", reads), place.Id).GetProperty("claims").ValueKind == JsonValueKind.Null, "whoever leads reads who claims the place; whoever only reads the group does not");
            check((await OwnAsync(lead, place.Id, Token.NewSecret())).Status == 404 && await LearnedAsync(mine) == 6, "… and gets nothing of the place by that");

            /* 6. Each can take the other one away again, under the same rule, as often as they like. */
            var again = Token.NewSecret();
            check((await OwnAsync(other, place.Id, again, [pupil.Person])).Status == 200 && await HoldersAsync(place.Id) == 1 && (await GoneRowAsync(pupil, place.Id))?.GetProperty("until").ValueKind == JsonValueKind.String,
                "taken away again, this time by an account: it can come back again");
            await Task.Delay(1100);
            var second = Token.NewSecret();
            check((await BackAsync(pupil, place.Id, second, Sealed(60))).Status == 200 && await LearnedAsync(second) == 6 && await LearnedAsync(again) == -1 && await HoldersAsync(place.Id) == 2, "… and does, 6 of 6");
            var third = Token.NewSecret();
            check((await OwnAsync(pupil, place.Id, third, [other.Person])).Status == 200 && (await GoneRowAsync(other, place.Id))?.GetProperty("until").ValueKind == JsonValueKind.String, "the other one could come back as well: a wrong account has the same way");
            check(Row(await GetAsync($"/workspace/area/{area}/seats", lead), place.Id).GetProperty("claims").GetArrayLength() == 1, "… with one account left the place stays marked: somebody without one may miss their link");

            /* 7. From two devices at once, and once more: one link is made, and both are told that it is done. */
            var twice = await ConnectedAsync(3);
            await AwayAsync(twice.Token, Token.NewSecret(), [pupil.Person]);
            await Task.Delay(1100);
            string one = Token.NewSecret(), two = Token.NewSecret();
            var both = await Task.WhenAll(BackAsync(pupil, twice.Id, one), BackAsync(pupil, twice.Id, two));
            var later = await BackAsync(pupil, twice.Id, Token.NewSecret());
            check(both.All(b => b.Status == 200) && both.Count(b => b.Yes("already")) == 1 && later is { Status: 200 } && later.Yes("already") && (await WayAsync(pupil, twice.Id)).Yes("already") && await NotesAsync(twice.Id, "back") == 1
                && new[] { await LearnedAsync(one), await LearnedAsync(two) }.Order().SequenceEqual([-1, 3]), $"two devices at once: one link, both are told that it is done ({string.Join(",", both.Select(b => b.Status))}), 3 of 3");

            /* 8. The account did it itself: no way back. */
            var left = await ConnectedAsync(1);
            check((await LetGoAsync(pupil, left.Id, left.Token)).Status == 200 && (await WayAsync(pupil, left.Id)).Status == 404 && (await BackAsync(pupil, left.Id, Token.NewSecret())).Status == 404 && await GoneRowAsync(pupil, left.Id) is null
                && await KeyOfAsync(left.Id, pupil.Person, "away_key_sealed") is null && await LearnedAsync(left.Token) == 1, "an account that let the place go itself: nothing waits, no way back");

            await LeadersAsync(lead, leads, pupil, other, area, ConnectedAsync);
            await WhoDidItAsync(lead, leads, pupil, other, ConnectedAsync);
            await MeanwhileAsync(lead, other, pupil, area, ConnectedAsync);
            await TwoClaimAsync(lead, area, ConnectedAsync);
            await NotMeChecksAsync(lead, area, batches => LearnedPlaceAsync(area, pupils, library, batches));
        }

        /// <summary>Whoever leads the group has no way back into the place of somebody else, and cannot take away the way back of somebody else by making them lead.</summary>
        private async Task LeadersAsync(Actor lead, Actor leads, Actor pupil, Actor other, Guid area, Func<int, Actor?, Task<Place>> connected)
        {
            /* The review's third run: an account that leads, connected before, ends the pupil's link and account. */
            var place = await connected(5, leads);
            await ConnectAsync(place.Token, pupil, Sealed(), Sealed(60));
            var theirs = Token.NewSecret();
            check((await OwnAsync(leads, place.Id, theirs, [pupil.Person])).Status == 200 && await LearnedAsync(place.Token) == -1 && (await OwnAsync(pupil, place.Id, Token.NewSecret())).Status == 404, "an account that leads takes the pupil's link and account away");
            await Task.Delay(1100);
            var mine = Token.NewSecret();
            check((await BackAsync(pupil, place.Id, mine)).Status == 200 && await LearnedAsync(mine) == 5 && await LearnedAsync(theirs) == -1 && await HoldersAsync(place.Id) == 2, "… the pupil comes back, 5 of 5, and sees who else is there");
            await Task.Delay(1100);
            var free = Token.NewSecret();
            check((await OwnAsync(pupil, place.Id, free, [leads.Person])).Status == 200 && (await WayAsync(leads, place.Id)).Status == 404 && (await BackAsync(leads, place.Id, Token.NewSecret())).Status == 404
                && await KeyOfAsync(place.Id, leads.Person, "away_key_sealed") is null && (await GoneRowAsync(leads, place.Id)) is { } ofLeads && ofLeads.GetProperty("until").ValueKind == JsonValueKind.Null && ofLeads.GetProperty("leads").GetBoolean() && await LearnedAsync(free) == 5,
                "whoever leads is taken away by the pupil for good: nothing waits, and their list says no day, but why");

            /* A right to lead that came after connecting takes nobody's way back. */
            var made = await connected(2, pupil);
            await LeadFromAsync(pupil.Person, area, DateTimeOffset.UtcNow);
            var next = Token.NewSecret();
            check((await StateAsync(made.Token)).List("holders").Single().GetProperty("leads").GetBoolean() && (await AwayAsync(made.Token, next, [pupil.Person])).Status == 200 && (await GoneRowAsync(pupil, made.Id))?.GetProperty("until").ValueKind == JsonValueKind.String,
                "somebody makes the pupil lead the group and takes the account away then: the way back stays");
            var back = Token.NewSecret();
            check((await BackAsync(pupil, made.Id, back)).Status == 200 && await LearnedAsync(back) == 2, "… also while the pupil still leads, 2 of 2");
            await ExecAsync("UPDATE app.certificate SET revoked_at = @t WHERE subject_role_id = @r AND scope_id = @a AND revoked_at IS NULL;", ("@t", DateTimeOffset.UtcNow), ("@r", pupil.Person), ("@a", area));

            /* Both moments count: led when the place was connected, stopped, taken away, leads again. */
            var helper = await AccountAsync("back-helper");
            var right = await LeadFromAsync(helper.Person, area, now);
            var kept = await connected(1, helper);
            await StopLeadingAsync(right);
            await AwayAsync(kept.Token, Token.NewSecret(), [helper.Person]);
            check((await WayAsync(helper, kept.Id)).Status == 200 && (await GoneRowAsync(helper, kept.Id))?.GetProperty("leads").GetBoolean() == false, "somebody who no longer leads when they are taken away can come back");
            right = await LeadFromAsync(helper.Person, area, DateTimeOffset.UtcNow);
            var no = await BackAsync(helper, kept.Id, Token.NewSecret());
            check(no.Status == 403 && no.Text("code") == "back-leads" && (await WayAsync(helper, kept.Id)).Status == 403 && (await GoneRowAsync(helper, kept.Id)) is { } row && row.GetProperty("leads").GetBoolean() && row.GetProperty("until").ValueKind == JsonValueKind.Null
                && (await GetAsync("/workspace/notifications", helper)).Json.GetProperty("duties").GetProperty("takenAway").GetArrayLength() == 0 && await HoldersAsync(kept.Id) == 0, "… not once they lead again: it says why, and offers nothing");
            await StopLeadingAsync(right);
            check((await BackAsync(helper, kept.Id, Token.NewSecret())).Status == 200, "… and then again, without the right to lead");
        }

        /// <summary>The note says who took an account away, as far as it is known.</summary>
        private async Task WhoDidItAsync(Actor lead, Actor leads, Actor pupil, Actor other, Func<int, Actor?, Task<Place>> connected)
        {
            async Task<JsonElement> AwayNoteAsync(string token) => (await StateAsync(token)).List("notes").First(n => Str(n, "kind") == "away");
            var place = await connected(4, pupil);
            /* The review's second run: whoever leads, with a link they kept. */
            string next = Token.NewSecret(), name = Sealed(60);
            await AwayAsync(place.Token, next, [pupil.Person], lead, new { roleId = lead.Person.ToString(), bySealed = name });
            var note = await AwayNoteAsync(next);
            check(Str(note, "byRoleId") == Ids.ToText(lead.Person) && Str(note, "bySealed") == name && Str(note, "aboutRoleId") == Ids.ToText(pupil.Person), "taken away with the link by somebody who is signed in: the note names them, though their account does not hold the place");
            await Task.Delay(1100);
            var back = Token.NewSecret();
            check((await BackAsync(pupil, place.Id, back)).Status == 200 && await LearnedAsync(back) == 4, "… the pupil comes back, 4 of 4");
            next = Token.NewSecret();
            await AwayAsync(back, next, [pupil.Person], other, new { roleId = lead.Person.ToString(), bySealed = name });
            note = await AwayNoteAsync(next);
            check(Str(note, "byRoleId") == Ids.ToText(other.Person) && Str(note, "bySealed") is null, "nobody puts it on somebody else: a role that is not theirs is not taken, and their own is named");
            await Task.Delay(1100);
            back = Token.NewSecret();
            await BackAsync(pupil, place.Id, back);
            next = Token.NewSecret();
            await AwayAsync(back, next, [pupil.Person]);
            note = await AwayNoteAsync(next);
            check(Str(note, "byRoleId") is null && Str(note, "bySealed") is null, "not signed in: nobody is named, and the note says that it was so");

            /* … and then whoever leads hands a link over and opens it: the pupil still comes back. */
            string handed = Token.NewSecret(), opened = Token.NewSecret();
            check((await HandAsync(lead, place.Id, handed)).Status == 200 && (await TakeAsync(handed, opened)).Status == 200 && await LearnedAsync(opened) == 4, "whoever leads makes a link for the empty place and opens it");
            await Task.Delay(1100);
            back = Token.NewSecret();
            check((await BackAsync(pupil, place.Id, back)).Status == 200 && await LearnedAsync(back) == 4 && await LearnedAsync(opened) == -1, "… the pupil comes back, 4 of 4, and that link is dead");
            /* Without anybody taken away nothing is claimed about whoever is signed in. */
            var quiet = Token.NewSecret();
            await PostAsync($"/seat/{back}/take", NewLink(quiet), other);
            check(Str((await StateAsync(quiet)).List("notes").First(), "byRoleId") is null, "a new link with nobody taken away names nobody whose account does not hold the place");
        }

        /// <summary>What can happen in the 30 days.</summary>
        private async Task MeanwhileAsync(Actor lead, Actor other, Actor pupil, Guid area, Func<int, Actor?, Task<Place>> connected)
        {
            /* A link that waits for its first opening, with questions, and links made again and again: what the key lies under changes, not the key. */
            var place = await connected(2, pupil);
            var key = await KeyOfAsync(place.Id, pupil.Person, "seat_key_sealed");
            var link = Token.NewSecret();
            await AwayAsync(place.Token, link, [pupil.Person]);
            for (var i = 0; i < 3; i++) { var next = Token.NewSecret(); await TakeAsync(link, next); link = next; }
            await Task.Delay(1100);
            await SignedAsync(lead, "link-new", place.Id, $"/workspace/seat/{place.Id}/relink", new { tokenSha256 = Print(Token.NewSecret()), seatKeySealed = Sealed(), verifySha256 = Print("answer"), verifyFields = new[] { Guid.NewGuid().ToString() } }, lead.Person);
            var back = Token.NewSecret();
            check((await WayAsync(pupil, place.Id)).Text("seatKeySealed") == key && (await BackAsync(pupil, place.Id, back)).Status == 200 && await LearnedAsync(back) == 2 && (await StateAsync(back)).Text("state") == "own",
                "links made anew, one that waits with questions: the key that waited is the same, and the place opens, 2 of 2");

            /* Connected with the link in the meantime: nothing waits, and no second way. */
            var soon = await connected(1, pupil);
            link = Token.NewSecret();
            await AwayAsync(soon.Token, link, [pupil.Person]);
            await ConnectAsync(link, pupil, Sealed(), Sealed(60));
            check(await KeyOfAsync(soon.Id, pupil.Person, "away_key_sealed") is null && (await BackAsync(pupil, soon.Id, Token.NewSecret())).Yes("already") && await LearnedAsync(link) == 1, "connected again with the link: nothing waits any more, and that link stays");

            /* The days are over: at once by the day, and the key goes with the next sweep. */
            var late = await connected(1, pupil);
            link = Token.NewSecret();
            await AwayAsync(late.Token, link, [pupil.Person]);
            await ExecAsync("UPDATE app.access_holder SET back_until = DATEADD(minute, -1, SYSDATETIMEOFFSET()) WHERE access_id = @s AND role_id = @r;", ("@s", late.Id), ("@r", pupil.Person));
            var over = await BackAsync(pupil, late.Id, Token.NewSecret());
            check(over.Status == 404 && over.Text("code") == "back-over" && (await WayAsync(pupil, late.Id)).Status == 404 && (await GoneRowAsync(pupil, late.Id))?.GetProperty("until").ValueKind == JsonValueKind.Null && await LearnedAsync(link) == 1,
                "after 30 days there is no way back, and it says so; what was learned stays");
            await using (var c = new SqlConnection(connectionString)) { await c.OpenAsync(); await Seat.BackOverAsync(c, default); }
            check(await KeyOfAsync(late.Id, pupil.Person, "away_key_sealed") is null && await CountAsync("SELECT COUNT(*) FROM app.access_holder WHERE back_until IS NOT NULL AND back_until <= SYSDATETIMEOFFSET();") == 0, "… and the key is emptied");
            await TakeAsync(link, Token.NewSecret());

            /* The place is withdrawn, or gone with its group. */
            var ended = await connected(1, pupil);
            await AwayAsync(ended.Token, Token.NewSecret(), [pupil.Person]);
            await PostAsync($"/workspace/seat/{ended.Id}/revoke", new { }, lead);
            check((await BackAsync(pupil, ended.Id, Token.NewSecret())).Status == 404 && await GoneRowAsync(pupil, ended.Id) is null && await HoldersAsync(ended.Id) == 0, "a place that was withdrawn meanwhile: no way back, and it is not offered");
            var alone = await AreaAsync("back-gone");
            await MemberAsync(lead.Person, alone, "admin");
            var lost = await PlaceAsync(alone);
            await ConnectAsync(lost.Token, pupil, Sealed(), Sealed(60));
            await AwayAsync(lost.Token, Token.NewSecret(), [pupil.Person]);
            await ExecAsync("DELETE FROM app.access_holder WHERE access_id = @s; DELETE FROM app.access_grant WHERE access_id = @s; DELETE FROM app.access WHERE id = @s;", ("@s", lost.Id));
            check((await BackAsync(pupil, lost.Id, Token.NewSecret())).Status == 404 && (await WayAsync(pupil, lost.Id)).Status == 404, "a place that was deleted with its group: no way back");

            /* 0171 is not taken back while somebody could still come back. */
            var pending = await connected(1, pupil);
            await AwayAsync(pending.Token, Token.NewSecret(), [pupil.Person]);
            var stopped = false;
            try { await ExecAsync(Source("Sql/down/0171_personal_links_and_learning_places_down.sql")); } catch (SqlException e) { stopped = e.Message.Contains("come back", StringComparison.Ordinal); }
            check(stopped && await KeyOfAsync(pending.Id, pupil.Person, "away_key_sealed") is not null, "0171 is not taken back while an account can still come back");

            /* The account is deleted meanwhile: its key and its name go, the place stays with its answers. */
            var going = await AccountAsync("back-going");
            var stays = await connected(3, going);
            link = Token.NewSecret();
            await AwayAsync(stays.Token, link, [going.Person]);
            await using (var c = await app!.Services.GetRequiredService<Db>().OpenAsync()) await AccountDeletion.PurgeAsync(c, going.Account, new AreaPurge.Leftovers(), default);
            check(await CountAsync("SELECT COUNT(*) FROM app.access_holder WHERE access_id = @s AND (away_key_sealed IS NOT NULL OR back_until IS NOT NULL OR name_sealed IS NOT NULL);", ("@s", stays.Id)) == 0
                && (await BackAsync(going, stays.Id, Token.NewSecret())).Status == 401 && await LearnedAsync(link) == 3 && (await StateAsync(link)).List("notes").All(n => Str(n, "aboutSealed") is null),
                "the account is deleted meanwhile: nothing of it waits, no name is left, 3 of 3 with the link");
        }

        /// <summary>Every reading address with an id: an account that is out is answered as one that never was there.</summary>
        private async Task OutReadsNothingAsync(Actor @out, Actor nobody, Guid area, Guid library, Guid seat)
        {
            var addresses = app!.Services.GetServices<EndpointDataSource>().Concat(((IEndpointRouteBuilder)app).DataSources).SelectMany(d => d.Endpoints).OfType<RouteEndpoint>()
                .Where(e => (e.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods ?? []).Contains("GET")).Select(e => "/" + e.RoutePattern.RawText!.TrimStart('/'))
                .Where(r => r.StartsWith("/workspace/", StringComparison.Ordinal) && r.Contains(":guid}") && r != "/workspace/seat/{id:guid}/back").Distinct().ToList();
            var told = new ConcurrentBag<string>();
            var cells = 0;
            await Parallel.ForEachAsync(addresses, new ParallelOptions { MaxDegreeOfParallelism = 8 }, async (route, _) =>
            {
                foreach (var thing in new[] { seat, area, library })
                {
                    var path = Regex.Replace(Regex.Replace(route, @"\{[^}]*:int\}", "0"), @"\{[^}]*\}", thing.ToString());
                    Reply his = await GetAsync(path, @out), none = await GetAsync(path, nobody);
                    Interlocked.Increment(ref cells);
                    if (Sameness(his) != Sameness(none)) told.Add($"{route}: {his.Status} — {none.Status}");
                }
            });
            check(cells > 150 && told.IsEmpty, $"while it is out it reads nothing of the place, the group or its collections ({cells} questions): {string.Join("; ", told.Distinct().Order().Take(12))}");
        }
    }
}
