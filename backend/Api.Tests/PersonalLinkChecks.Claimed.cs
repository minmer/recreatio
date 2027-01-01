using System.Security.Cryptography;
using System.Text.Json;
using Kernel;

/// <summary>
/// 0171, R36 — TWO SAY THAT A PLACE IS THEIRS: an account that was rightly taken away comes back, and the person who has no account loses the only link.
/// Whoever leads can help at such a place, and only there; not whoever is in it themselves. Every answer is counted before and after.
/// </summary>
internal static partial class PersonalLinkChecks
{
    private sealed partial class Scenario
    {
        private async Task<JsonElement> SeatRowAsync(Actor who, Guid area, Guid seat) =>
            (await GetAsync($"/workspace/area/{area}/seats", who)).List("seats").Single(s => Str(s, "seatId") == Ids.ToText(seat));

        private async Task<List<JsonElement>> LeaderLinksAsync(Actor who, Guid seat) =>
            [.. (await GetAsync("/workspace/notifications", who)).Json.GetProperty("duties").GetProperty("leaderLinks").EnumerateArray().Where(d => Str(d, "seatId") == Ids.ToText(seat))];

        private async Task TwoClaimAsync(Actor lead, Guid area, Func<int, Actor?, Task<Place>> connected)
        {
            Actor wrong = await AccountAsync("claim-wrong"), second = await AccountAsync("claim-second"), reads = await AccountAsync("claim-reads"), pupil = await AccountAsync("claim-pupil");
            await MemberAsync(second.Person, area, "admin");
            await MemberAsync(reads.Person, area, "read");

            /* 1. The review's run: a child without an account takes a wrong account away, and it comes back. */
            var place = await connected(5, wrong);
            var refused = await HandAsync(lead, place.Id, Token.NewSecret());
            check(refused.Status == 409 && refused.Text("code") == "link-theirs" && (await SeatRowAsync(lead, area, place.Id)).GetProperty("claimedAt").ValueKind == JsonValueKind.Null, "a place nobody else claims: whoever leads makes no link while an account is connected");
            var child = Token.NewSecret();
            check((await AwayAsync(place.Token, child, [wrong.Person])).Status == 200 && await LearnedAsync(child) == 5 && await HoldersAsync(place.Id) == 0, "a child without an account takes a wrong account away, 5 of 5");
            await Task.Delay(1100);
            string back = Token.NewSecret(), name = Sealed(60);
            check((await BackAsync(wrong, place.Id, back, name)).Status == 200 && await LearnedAsync(child) == -1 && (await AwayAsync(child, Token.NewSecret(), [wrong.Person])).Status == 404, "… it comes back, and the child's link opens nothing");
            var door = await StateAsync(child);
            check(door.Text("state") == "ended" && door.Text("kind") == "back" && door.Yes("held") && door.Yes("claimed"), "… the closed door knows that whoever leads can help here");
            var row = await SeatRowAsync(lead, area, place.Id);
            check(row.GetProperty("claims").GetArrayLength() == 1 && Str(row.GetProperty("claims")[0], "nameSealed") == name && row.GetProperty("claimedAt").ValueKind == JsonValueKind.String && row.GetProperty("claimHand").GetBoolean()
                && (await SeatRowAsync(reads, area, place.Id)).GetProperty("claimedAt").ValueKind == JsonValueKind.Null, "whoever leads sees since when two claim the place, and who is connected; whoever only reads the group does not");

            string handed = Token.NewSecret(), by = Sealed(60), mine = Token.NewSecret();
            check((await PostAsync($"/workspace/seat/{place.Id}/relink", NewLink(Token.NewSecret()), lead)).Status == 400 && (await HandAsync(reads, place.Id, Token.NewSecret())).Status is 403 or 404 && await LearnedAsync(back) == 5, "… a link for it only signed, and only by whoever leads");
            check((await HandAsync(lead, place.Id, handed, by)).Status == 200 && (await TakeAsync(handed, mine)).Status == 200 && await LearnedAsync(mine) == 5 && await LearnedAsync(back) == -1, "whoever leads makes a link, the child opens it: 5 of 5");
            var seen = await GetAsync($"/workspace/seat/{place.Id}/link", wrong);
            var note = seen.List("notes").First(n => Str(n, "kind") == "leader");
            check(await HoldersAsync(place.Id) == 1 && Str(note, "bySealed") == by && Str(note, "byRoleId") == Ids.ToText(lead.Person) && note.GetProperty("signed").GetBoolean() && seen.Json.GetProperty("claimedAt").ValueKind == JsonValueKind.String,
                "… the connected account is not taken away, and reads at the place who made it");
            check((await LeaderLinksAsync(wrong, place.Id)).Count == 1 && (await LeaderLinksAsync(pupil, place.Id)).Count == 0, "… and on its start page");

            /* It can go back and forth, and nobody is ever without a next step. */
            var free = Token.NewSecret();
            check((await AwayAsync(mine, free, [wrong.Person])).Status == 200 && (await SeatRowAsync(lead, area, place.Id)).GetProperty("claims").ValueKind == JsonValueKind.Null && (await StateAsync(free)).Json.GetProperty("claimedAt").ValueKind == JsonValueKind.String,
                "the child takes it away again: with no account left there is nothing to settle, and the mark stays");
            await Task.Delay(1100);
            var again = Token.NewSecret();
            string next = Token.NewSecret(), last = Token.NewSecret();
            check((await BackAsync(wrong, place.Id, again)).Status == 200 && await LearnedAsync(free) == -1 && (await HandAsync(lead, place.Id, next)).Status == 200 && (await TakeAsync(next, last)).Status == 200 && await LearnedAsync(last) == 5,
                "it comes back once more, and whoever leads helps once more: 5 of 5");
            await Task.Delay(1100);
            var own = Token.NewSecret();
            check((await OwnAsync(wrong, place.Id, own)).Status == 200 && (await LeaderLinksAsync(wrong, place.Id)).Count == 0 && (await StateAsync(last)).Yes("claimed") && (await HandAsync(lead, place.Id, Token.NewSecret())).Status == 200,
                "the account makes a new link of its own: its start page is quiet, and whoever leads can help again");

            await WaitsAsync(lead, wrong, connected);
            await InItAsync(lead, second, pupil, area, connected);

            /* 4. Whoever leads, with a link they kept, does it on purpose: the pupil sees it and comes back. */
            var kept = await connected(6, pupil);
            await AwayAsync(kept.Token, Token.NewSecret(), [pupil.Person]);
            await Task.Delay(1100);
            await BackAsync(pupil, kept.Id, Token.NewSecret());
            string enters = Token.NewSecret(), inside = Token.NewSecret(), alone = Token.NewSecret();
            check((await HandAsync(lead, kept.Id, enters, by)).Status == 200 && (await TakeAsync(enters, inside)).Status == 200 && await LearnedAsync(inside) == 6 && (await LeaderLinksAsync(pupil, kept.Id)).Count == 1, "whoever leads gets into a place that is marked; the pupil is told");
            check((await AwayAsync(inside, alone, [pupil.Person])).Status == 200 && (await GoneRowAsync(pupil, kept.Id))?.GetProperty("until").ValueKind == JsonValueKind.String, "… takes the pupil's account away: also then it can come back");
            await Task.Delay(1100);
            var home = Token.NewSecret();
            check((await BackAsync(pupil, kept.Id, home)).Status == 200 && await LearnedAsync(home) == 6 && await LearnedAsync(alone) == -1, "… and does, 6 of 6");
        }

        /// <summary>A link that was handed over and waits does not end because an account comes back; and it goes on asking what it asked.</summary>
        private async Task WaitsAsync(Actor lead, Actor wrong, Func<int, Actor?, Task<Place>> connected)
        {
            async Task<Place> EmptyAsync(int batches)
            {
                var made = await connected(batches, wrong);
                await AwayAsync(made.Token, Token.NewSecret(), [wrong.Person]);
                await Task.Delay(1100);
                return made;
            }
            var place = await EmptyAsync(4);
            string handed = Token.NewSecret(), back = Token.NewSecret(), mine = Token.NewSecret();
            await HandAsync(lead, place.Id, handed);
            check((await BackAsync(wrong, place.Id, back)).Status == 200 && (await StateAsync(handed)).Text("state") == "handed" && (await StateAsync(handed)).Text("seatKeySealed") is not null && await LearnedAsync(back) == 4 && await LearnedAsync(handed) == -1
                && (await StateAsync(back)).Yes("waits"), "an account comes back while a link waits: that one goes on waiting, and the account opens the place");
            check((await TakeAsync(handed, mine)).Status == 200 && await LearnedAsync(mine) == 4 && await LearnedAsync(back) == -1, "… the child opens it: 4 of 4");
            check((await StateAsync(handed)).Text("kind") == "first" && (await StateAsync(back)) is { } beside && beside.Text("state") == "ended" && beside.Text("kind") == "first" && (await TakeAsync(handed, mine)).Status == 200,
                "… both links that ended are told so, and a lost answer is given again");

            /* With questions. */
            var asks = await EmptyAsync(3);
            handed = Token.NewSecret(); back = Token.NewSecret(); mine = Token.NewSecret();
            var proof = RandomNumberGenerator.GetBytes(32);
            await SignedAsync(lead, "link-new", asks.Id, $"/workspace/seat/{asks.Id}/relink", new { tokenSha256 = Print(handed), seatKeySealed = Sealed(), verifySha256 = Base64Url.Encode(SHA256.HashData(proof)), verifyFields = new[] { Guid.NewGuid().ToString() } }, lead.Person);
            check((await BackAsync(wrong, asks.Id, back)).Status == 200 && await LearnedAsync(back) == 3 && (await StateAsync(back)).Json.GetProperty("verify").ValueKind == JsonValueKind.Null, "a link waits that asks first: the account that comes back is asked nothing");
            var waits = await StateAsync(handed);
            check(waits.Json.GetProperty("verify").ValueKind == JsonValueKind.Object && waits.Text("seatKeySealed") is null && (await TakeAsync(handed, mine)).Status != 200 && (await PostAsync($"/seat/{handed}/verify", new { proof = Sealed(32) })).Status == 403
                && (await TakeAsync(handed, mine)).Status != 200 && await LearnedAsync(back) == 3, "… the link still asks, and opens nothing without the right answers");
            check((await PostAsync($"/seat/{handed}/verify", new { proof = Base64Url.Encode(proof) })).Status == 200 && (await TakeAsync(handed, mine)).Status == 200 && await LearnedAsync(mine) == 3, "… with them it does, 3 of 3");

            /* At the same moment, in whatever order. */
            for (var i = 0; i < 4; i++)
            {
                var both = await EmptyAsync(1);
                var link = Token.NewSecret();
                var said = await Task.WhenAll(BackAsync(wrong, both.Id, Token.NewSecret()), HandAsync(lead, both.Id, link));
                if (!said.All(s => s.Status == 200) || await HoldersAsync(both.Id) != 1 || (await StateAsync(link)).Text("state") != "handed" || (await TakeAsync(link, mine = Token.NewSecret())).Status != 200 || await LearnedAsync(mine) != 1)
                { check(false, $"coming back and handing over at once ({string.Join(",", said.Select(s => s.Status))})"); return; }
            }
            check(true, "coming back and handing over at once, four times: both are done, and the link that was handed over opens the place");
            var faults = 0;
            for (var i = 0; i < 10; i++)
            {
                var busy = await EmptyAsync(1);
                var asked = Enumerable.Range(0, 8).Select(_ => PostAsync($"/workspace/seat/{busy.Id}/relink", NewLink(Token.NewSecret()), lead));
                faults += (await Task.WhenAll([BackAsync(wrong, busy.Id, Token.NewSecret()), .. asked])).Count(s => s.Status >= 500);
            }
            check(faults == 0, $"coming back while whoever leads presses eight times, ten times: the service never stops over it ({faults})");

            /* Whoever is in the place ends it with a new link, as before. */
            var ends = await EmptyAsync(1);
            handed = Token.NewSecret();
            await HandAsync(lead, ends.Id, handed);
            await BackAsync(wrong, ends.Id, Token.NewSecret());
            await Task.Delay(1100);
            var own = Token.NewSecret();
            check((await OwnAsync(wrong, ends.Id, own)).Status == 200 && (await StateAsync(handed)) is { } gone && gone.Text("state") == "ended" && gone.Yes("claimed") && await LearnedAsync(own) == 1, "a new link made by the account ends the one that waits; the door says who can help");
        }

        /// <summary>Whoever is in the place themselves does not count as whoever leads it.</summary>
        private async Task InItAsync(Actor lead, Actor second, Actor pupil, Guid area, Func<int, Actor?, Task<Place>> connected)
        {
            var later = await AccountAsync("claim-later");
            var place = await connected(3, later);
            await ConnectAsync(place.Token, pupil, Sealed(), Sealed(60));
            var right = await LeadFromAsync(later.Person, area, DateTimeOffset.UtcNow);
            var mine = Token.NewSecret();
            check((await OwnAsync(pupil, place.Id, mine, [later.Person])).Status == 200 && (await HandAsync(later, place.Id, Token.NewSecret())).Text("code") == "link-theirs", "the pupil takes away an account that leads only since a while: no link by it");
            await Task.Delay(1100);
            var back = Token.NewSecret();
            check((await BackAsync(later, place.Id, back)).Status == 200 && await LearnedAsync(mine) == -1, "… it comes back, and the pupil's link ends");
            var no = await HandAsync(later, place.Id, Token.NewSecret());
            check(no.Status == 409 && no.Text("code") == "link-yours" && !(await SeatRowAsync(later, area, place.Id)).GetProperty("claimHand").GetBoolean() && (await SeatRowAsync(lead, area, place.Id)).GetProperty("claimHand").GetBoolean() && await LearnedAsync(back) == 3,
                "… here it does not count as whoever leads: it makes no link to hand over");
            var free = Token.NewSecret();
            await Task.Delay(1100);
            check((await OwnAsync(pupil, place.Id, free, [later.Person])).Status == 200 && (await HandAsync(later, place.Id, Token.NewSecret())).Text("code") == "link-yours" && await LearnedAsync(free) == 3, "… also not after it was taken away again");
            string handed = Token.NewSecret(), opened = Token.NewSecret();
            check((await HandAsync(second, place.Id, handed)).Status == 200 && (await TakeAsync(handed, opened)).Status == 200 && await LearnedAsync(opened) == 3, "somebody else who leads can: 3 of 3");
            await ConnectAsync(opened, second, Sealed(), Sealed(60));
            check((await HandAsync(second, place.Id, Token.NewSecret())).Text("code") == "link-yours", "… not once they are connected to the place themselves");
            check((await HandAsync(lead, place.Id, Token.NewSecret())).Status == 200, "… then another one");
            await StopLeadingAsync(right);

            /* The only one who leads is in the place themselves: a link of their own, the account lets go, and they can hand one over (`seats.back.leadIn`). */
            var alone = await connected(4, later);
            var stays = Token.NewSecret();
            await AwayAsync(alone.Token, stays, [later.Person]);
            await Task.Delay(1100);
            await BackAsync(later, alone.Id, stays = Token.NewSecret());
            right = await LeadFromAsync(later.Person, area, DateTimeOffset.UtcNow);
            var before = (await HandAsync(later, alone.Id, Token.NewSecret())).Text("code");
            await LetGoAsync(later, alone.Id, stays);
            string child = Token.NewSecret(), childs = Token.NewSecret();
            check(before == "link-yours" && (await HandAsync(later, alone.Id, child)).Status == 200 && (await TakeAsync(child, childs)).Status == 200 && await LearnedAsync(childs) == 4, "whoever leads alone and is in the place: lets their account go, and then hands over a link: 4 of 4");
            await StopLeadingAsync(right);

            /* Everybody has let go: a place like every other one. */
            var empty = await connected(1, later);
            var link = Token.NewSecret();
            await AwayAsync(empty.Token, link, [later.Person]);
            await Task.Delay(1100);
            await BackAsync(later, empty.Id, back = Token.NewSecret());
            right = await LeadFromAsync(later.Person, area, DateTimeOffset.UtcNow);
            check((await LetGoAsync(later, empty.Id, back)).Status == 200 && (await HandAsync(later, empty.Id, Token.NewSecret())).Status == 200, "no account is connected any more: whoever leads makes a link as at every other place");
            await StopLeadingAsync(right);
        }
    }
}
