using System.Text.Json;
using Kernel;

/// <summary>
/// 0171, R36 — "THAT WAS NOT ME" AT THE CLOSED DOOR: somebody made a new link with the link of a pupil and connected their own account. The pupil has no
/// account, and nobody came back. With the link that ended they mark the place, so whoever leads can help. It opens nothing, tells nothing, and every link
/// that cannot say it gets one and the same answer.
/// </summary>
internal static partial class PersonalLinkChecks
{
    private sealed partial class Scenario
    {
        private Task<Reply> NotMeAsync(string token, Actor? who = null) => PostAsync($"/seat/{token}/claim", new { }, who);

        private async Task<List<JsonElement>> ClaimsToldAsync(Actor who, Guid seat) =>
            [.. (await GetAsync("/workspace/notifications", who)).Json.GetProperty("duties").GetProperty("claims").EnumerateArray().Where(d => Str(d, "seatId") == Ids.ToText(seat))];

        private async Task NotMeChecksAsync(Actor lead, Guid area, Func<int, Task<Place>> learned)
        {
            ForgetCounts();
            Actor wrong = await AccountAsync("notme-wrong"), other = await AccountAsync("notme-other"), pupil = await AccountAsync("notme-pupil");
            /* Somebody has the link of the pupil, makes a new one and connects their account. */
            async Task<(Place Place, string Theirs)> LostAsync(int batches, Actor who)
            {
                var made = await learned(batches);
                var theirs = Token.NewSecret();
                if ((await TakeAsync(made.Token, theirs)).Status != 200 || (await ConnectAsync(theirs, who, Sealed(), Sealed(60))).Status != 200) throw new InvalidOperationException("setup: not lost");
                return (made, theirs);
            }

            var (place, theirs) = await LostAsync(5, wrong);
            var door = await StateAsync(place.Token);
            check(door.Text("state") == "ended" && door.Yes("held") && !door.Yes("claimed") && door.Yes("maySay") && (await HandAsync(lead, place.Id, Token.NewSecret())).Text("code") == "link-theirs" && (await ClaimsToldAsync(wrong, place.Id)).Count == 0,
                "a pupil without an account has lost the link to somebody who connected theirs: whoever leads is refused, the door offers \"that was not me\"");
            var said = await NotMeAsync(place.Token);
            check(said.Status == 200 && said.Body == """{"said":true}""", "they say so: the answer names no place, no person and no content");
            check(await LearnedAsync(place.Token) == -1 && (await OpenAsync(place.Token)).Status == 404 && (await TakeAsync(place.Token, Token.NewSecret())).Status == 404 && await LearnedAsync(theirs) == 5 && await HoldersAsync(place.Id) == 1,
                "… it opens nothing, and the connected account keeps the place: 5 of 5");
            var after = await StateAsync(place.Token);
            var row = await SeatRowAsync(lead, area, place.Id);
            check(after.Yes("claimed") && !after.Yes("maySay") && row.GetProperty("claimedAt").ValueKind == JsonValueKind.String && row.GetProperty("claims").GetArrayLength() == 1 && row.GetProperty("claimHand").GetBoolean(), "… the door says whom to ask, and whoever leads sees the place as claimed, with the step they have");
            var seen = (await GetAsync($"/workspace/seat/{place.Id}/link", wrong)).List("notes").First(n => Str(n, "kind") == "claim");
            check((await ClaimsToldAsync(wrong, place.Id)).Count == 1 && (await ClaimsToldAsync(other, place.Id)).Count == 0 && !seen.GetProperty("signed").GetBoolean() && Str(seen, "byRoleId") is null, "… the connected account reads it on the start page and at the place");
            var since = Str(row, "claimedAt");
            check((await NotMeAsync(place.Token)).Body == said.Body && await NotesAsync(place.Id, "claim") == 1 && Str(await SeatRowAsync(lead, area, place.Id), "claimedAt") == since, "… said again: the same answer, and nothing more happens");

            string handed = Token.NewSecret(), mine = Token.NewSecret();
            check((await HandAsync(lead, place.Id, handed)).Status == 200 && (await TakeAsync(handed, mine)).Status == 200 && await LearnedAsync(mine) == 5 && await LearnedAsync(theirs) == -1, "whoever leads makes a link, the pupil is in again: 5 of 5");
            await Task.Delay(1100);
            var own = Token.NewSecret();
            check((await OwnAsync(wrong, place.Id, own)).Status == 200 && (await SeatRowAsync(lead, area, place.Id)).GetProperty("claimedAt").ValueKind == JsonValueKind.String && (await HandAsync(lead, place.Id, Token.NewSecret())).Status == 200,
                "the connected account cannot take the mark away: after its new link whoever leads can still help");

            /* A link that was handed over, and somebody else opened it first and connected. */
            var first = await learned(2);
            string message = Token.NewSecret(), quick = Token.NewSecret();
            await HandAsync(lead, first.Id, message);
            await TakeAsync(message, quick);
            check((await StateAsync(message)).Yes("maySay") is false && (await NotMeAsync(message)).Status == 404, "no account holds the place: whoever leads makes a link anyway, there is nothing to say");
            await ConnectAsync(quick, wrong, Sealed(), Sealed(60));
            check((await NotMeAsync(message, pupil)).Status == 200 && (await GetAsync($"/workspace/seat/{first.Id}/link", wrong)).List("notes").Any(n => Str(n, "kind") == "claim" && Str(n, "byRoleId") == Ids.ToText(pupil.Person)),
                "the link of a message that somebody else opened first says it too; whoever is signed in is noted");

            /* Whoever leads gave the new link to the wrong person. The pupil has only the link before it, and whoever leads may have kept nothing. */
            var astray = await learned(5);
            string sentWrong = Token.NewSecret(), strangers = Token.NewSecret();
            await HandAsync(lead, astray.Id, sentWrong);
            check((await NotMeAsync(astray.Token)).Status == 404, "whoever leads made a new link, and nobody is connected yet: they can make another one, there is nothing to say");
            await TakeAsync(sentWrong, strangers);
            await ConnectAsync(strangers, other, Sealed(), Sealed(60));
            check((await StateAsync(astray.Token)) is { } shut && shut.Text("kind") == "leader" && shut.Yes("maySay") && (await HandAsync(lead, astray.Id, Token.NewSecret())).Text("code") == "link-theirs",
                "the new link went to the wrong person, who connected: whoever leads is refused, the pupil's door offers \"that was not me\"");
            check((await NotMeAsync(astray.Token)).Status == 200 && await LearnedAsync(astray.Token) == -1 && await LearnedAsync(strangers) == 5 && (await ClaimsToldAsync(other, astray.Id)).Count == 1, "… they say so: it opens nothing, the connected account keeps the place and is told");
            check((await GetAsync($"/seat/{strangers}")).Json.GetProperty("claimed").GetBoolean() && !(await GetAsync($"/seat/{(await LostAsync(1, other)).Theirs}")).Json.GetProperty("claimed").GetBoolean(), "… and reads it on the page of the place without opening anything; at another place nothing is said");
            string right = Token.NewSecret(), again = Token.NewSecret();
            check((await HandAsync(lead, astray.Id, right)).Status == 200 && (await TakeAsync(right, again)).Status == 200 && await LearnedAsync(again) == 5, "… whoever leads makes another link, the pupil is in again: 5 of 5");
            await Task.Delay(1100);
            check((await LetGoAsync(other, astray.Id, again)).Status == 200 && !(await GetAsync($"/seat/{again}")).Json.GetProperty("claimed").GetBoolean(), "… no account is connected any more: the page says nothing about two");

            /* Nothing can be tried out. */
            var (gone, _) = await LostAsync(1, wrong);
            await PostAsync($"/workspace/seat/{gone.Id}/revoke", new { }, lead);
            var (live, inForce) = await LostAsync(1, wrong);
            var replaced = await learned(1);
            string next = Token.NewSecret(), taken = Token.NewSecret();
            await HandAsync(lead, replaced.Id, next);
            await TakeAsync(next, taken);
            await ConnectAsync(taken, wrong, Sealed(), Sealed(60));
            /* The link before one that whoever leads made says it (above), because the new one may have gone to the wrong person. Not if an account was there
               already when it ended: that one did not come in by the new link. So this account is set back to before it. */
            await ExecAsync("UPDATE app.access_holder SET since = DATEADD(minute, -5, (SELECT MIN(made_at) FROM app.access_link_note WHERE access_id = @i)) WHERE access_id = @i;", ("@i", replaced.Id));
            var refused = await Task.WhenAll(NotMeAsync(Token.NewSecret()), NotMeAsync(gone.Token), NotMeAsync(inForce), NotMeAsync(replaced.Token), NotMeAsync("x"));
            check(refused.All(r => r.Status == 404 && r.Body == refused[0].Body), $"invented, withdrawn, in force, replaced by whoever leads while the account was there already: one and the same answer ({string.Join(",", refused.Select(r => r.Status))})");
            check(await CountAsync("SELECT COUNT(*) FROM app.access WHERE id IN (@a, @b, @c) AND claimed_at IS NOT NULL;", ("@a", gone.Id), ("@b", live.Id), ("@c", replaced.Id)) == 0 && !(await StateAsync(replaced.Token)).Yes("maySay"), "… and no place is marked by it");

            /* At the same moment as a return, and as a link that whoever leads makes. */
            for (var i = 0; i < 3; i++)
            {
                var (both, had) = await LostAsync(1, wrong);
                string free = Token.NewSecret(), back = Token.NewSecret();
                await AwayAsync(had, free, [wrong.Person]);
                await ConnectAsync(free, other, Sealed(), Sealed(60));
                await Task.Delay(1100);
                var race = await Task.WhenAll(NotMeAsync(both.Token), BackAsync(wrong, both.Id, back));
                if (!race.All(r => r.Status == 200) || await HoldersAsync(both.Id) != 2 || await LearnedAsync(back) != 1 || await CountAsync("SELECT COUNT(*) FROM app.access WHERE id = @i AND claimed_at IS NOT NULL;", ("@i", both.Id)) != 1)
                { check(false, $"saying it and coming back at once ({string.Join(",", race.Select(r => r.Status))})"); return; }

                var (hand, _) = await LostAsync(1, wrong);
                string link = Token.NewSecret(), got = Token.NewSecret();
                race = await Task.WhenAll(NotMeAsync(hand.Token), HandAsync(lead, hand.Id, link));
                if (race[1].Status == 409) { await Task.Delay(1100); race[1] = await HandAsync(lead, hand.Id, link = Token.NewSecret()); }
                if (!race.All(r => r.Status == 200) || (await TakeAsync(link, got)).Status != 200 || await LearnedAsync(got) != 1)
                { check(false, $"saying it and handing over at once ({string.Join(",", race.Select(r => r.Status))})"); return; }
            }
            check(true, "at once with a return and with a new link of whoever leads, three times: both are done, in whatever order, and nothing is lost");

            /* The account lets go at the same moment: then there is nobody to mark the place against. */
            var (quiet, last) = await LostAsync(1, wrong);
            var apart = await Task.WhenAll(NotMeAsync(quiet.Token), LetGoAsync(wrong, quiet.Id, last));
            check(apart[1].Status == 200 && apart[0].Status is 200 or 404 && (await HandAsync(lead, quiet.Id, Token.NewSecret())).Status == 200, "the account lets go at the same moment: whoever leads can help either way");

            var asked = 0;
            while (asked < 60 && (await NotMeAsync(Token.NewSecret())).Status == 404) asked++;
            var (late, _) = await LostAsync(1, wrong);
            check(asked < 40 && (await NotMeAsync(late.Token)).Status == 429 && (await NotMeAsync(Token.NewSecret())).Status == 429, $"asked again and again from one address: it stops, for every link alike ({asked})");
            ForgetCounts();
        }
    }
}
