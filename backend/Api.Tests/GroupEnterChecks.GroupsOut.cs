using System.Text.Json;
using Api;
using Microsoft.Data.SqlClient;

/// <summary>
/// 2026-12-31 (0170) — A GROUP IN ANOTHER ONE, AND HOW EVERYBODY GETS OUT AGAIN (Entry.Group.cs): whoever has sent something can always take it
/// back, a group can always leave with all it has there, and nothing of it stays behind that nobody can see.
/// </summary>
internal static partial class GroupEnterChecks
{
    private sealed partial class Scenario
    {
        private async Task GroupsOutAsync()
        {
            await AlwaysBackAsync();
            await WithMoreAsync();
            await NamesGoAsync();
            await WaitingToldAsync();
            await RunsOutAsync();
            await OneWalkAsync();
        }

        private async Task<JsonElement> ToAsync(Small s, Actor who) => (await GoingAsync(s, who)).GetProperty("going").EnumerateArray().FirstOrDefault();

        /// <summary>Whatever the large group asks or describes today: what somebody sent is shown to them, and they can take it back.</summary>
        private async Task AlwaysBackAsync()
        {
            foreach (var (what, change) in new (string, Func<Large, Task>)[]
            {
                ("it asks the members nothing any more", async l => { if ((await PublishGroupsAsync(l, "both", null)).Error is { } no) throw new InvalidOperationException(no); }),
                ("it takes no groups any more", l => ExecAsync("""
                    UPDATE app.group_entry_version SET doc = REPLACE(REPLACE(doc, N'"who":"both"', N'"who":"persons"'), N'"members":[', N'"was":[') WHERE area_id = @g;
                    """, ("@g", l.W.Group))),
                ("it describes nothing any more", l => ExecAsync("UPDATE app.group_entry SET version = 0 WHERE area_id = @g;", ("@g", l.W.Group)))
            })
            {
                var (l, s) = (await LargeAsync(), await SmallAsync());
                var entry = await GoesInAsync(l, s);
                if ((await SendsAsync(l, s, entry, s.One)).Status != 200 || (await PlaceSendsAsync(l, s, entry)).Status != 200) throw new InvalidOperationException("setup: members send");
                await change(l);

                var mine = await ToAsync(s, s.One);
                var said = mine.ValueKind == JsonValueKind.Object && mine.GetProperty("mine").GetArrayLength() == 1 ? mine.GetProperty("mine")[0] : default;
                check(said.ValueKind == JsonValueKind.Object && mine.GetProperty("entries").GetArrayLength() == 0 && said.GetProperty("state").GetString() == "sent"
                    && said.GetProperty("sent").GetProperty("values").EnumerateArray().Select(v => v.GetProperty("label").GetString()!).Order(StringComparer.Ordinal).SequenceEqual(["First name", "Food"]), $"groups: back: {what}: whoever sent something reads what, under the words of then ({mine})");
                check(said.ValueKind == JsonValueKind.Object && said.GetProperty("sent").GetProperty("forPerson").GetString() is not null && said.GetProperty("sent").GetProperty("forLink").ValueKind == JsonValueKind.Null
                    && said.GetProperty("sent").GetProperty("values").EnumerateArray().All(v => v.GetProperty("seatKeySealed").GetString() is not null), $"groups: back: {what}: … with the copy only they can open");
                var place = (await GoingAsync(s, null, s.PlaceToken)).GetProperty("going").EnumerateArray().FirstOrDefault();
                check(place.ValueKind == JsonValueKind.Object && place.GetProperty("mine")[0].GetProperty("sent").GetProperty("forLink").GetString() is not null, $"groups: back: {what}: … a personal link the same");
                var other = await GetAsync($"/area/{s.W.Group}/going", s.Two);
                check(!other.Body.Contains("\"values\"") && !other.Body.Contains("sealed\":\"") && !(await GetAsync($"/workspace/area/{s.W.Group}/going", s.W.Leader)).Body.Contains("\"values\""), $"groups: back: {what}: … and nobody else gets it ({other})");

                var back = await PostAsync($"/area/{s.W.Group}/going/{entry}/nothing", s.One, new { version = 0, roleId = T(s.One.Person.Id) });
                check(back.Status == 200 && await LiveThroughAsync(entry) == 1, $"groups: back: {what}: they take it back ({back})");
                var placeBack = await PostAsync($"/seat/{s.PlaceToken}/going/{s.W.Group}/{entry}/nothing", null, new { version = 0 });
                check(placeBack.Status == 200 && await LiveThroughAsync(entry) == 0, $"groups: back: {what}: … a personal link too ({placeBack})");

                /* Those who look after the data still have it, and can delete it. */
                async Task<List<string>> KeptAsync() => [.. (await GetAsync($"/workspace/area/{l.W.Group}/entry/people", l.W.Leader)).Json.GetProperty("through").GetProperty("back").EnumerateArray().Select(b => b.GetProperty("registrationId").GetString()!)];
                var kept = await KeptAsync();
                check(kept.Count == 2, $"groups: back: {what}: the administrators still see that these answers are here ({kept.Count})");
                foreach (var one in kept) check((await PostAsync($"/workspace/registration/{one}/remove", l.W.Leader, new { })).Status == 200, $"groups: back: {what}: … and delete them");
                check((await KeptAsync()).Count == 0 && await CountAsync("SELECT COUNT(*) FROM app.registration_value v JOIN app.group_person p ON p.registration_id = v.registration_id WHERE p.through_id = @e;", ("@e", entry)) == 0,
                    $"groups: back: {what}: … then nothing is left");
            }

            /* Whoever is no member is told the same about an entry that exists and one that does not. */
            var (big, small) = (await LargeAsync(), await SmallAsync());
            var there = await GoesInAsync(big, small);
            var outsider = await ActorAsync("outsider of it");
            Task<Reply> Try(Guid entry) => PostAsync($"/area/{small.W.Group}/going/{entry}/nothing", outsider, new { version = 1, roleId = T(outsider.Person.Id) });
            var (real, made) = (await Try(there), await Try(Guid.NewGuid()));
            check(real.Status == 404 && real.Body == made.Body, $"groups: back: an outsider cannot tell an entry from none ({real}, {made})");
        }

        /// <summary>The role of a group got more in the large one, afterwards. The group leaves all the same, and that ends with it.</summary>
        private async Task WithMoreAsync()
        {
            foreach (var (what, give) in new (string, Func<Large, Small, Task>)[]
            {
                ("the right to change something", async (l, s) => { if ((await GrantAsync(l.W, s.W.Admins.Id, "write")).Status != 200) throw new InvalidOperationException("setup: a right"); }),
                ("the right to lead", async (l, s) => { if ((await GrantAsync(l.W, s.W.Admins.Id, "admin")).Status != 200) throw new InvalidOperationException("setup: a right"); }),
                ("a role that helps to lead and others have", async (l, s) =>
                {
                    var helpers = await RoleAsync();
                    await MemberAsync(helpers.Id, l.W.Group, "write");
                    await HoldsAsync(l.W.Leader.Person.Id, helpers.Id);
                    await HoldsAsync(s.W.Admins.Id, helpers.Id);
                }),
                ("a role that nobody else has", async (l, s) =>
                {
                    var alone = await RoleAsync();
                    await MemberAsync(alone.Id, l.W.Group, "write");
                    await HoldsAsync(s.W.Admins.Id, alone.Id);
                }),
                ("a role that opens another group as well", async (l, s) =>
                {
                    var (wide, elsewhere) = (await RoleAsync(), await WorldAsync(new Kind("elsewhere"), described: false));
                    await MemberAsync(wide.Id, l.W.Group, "read");
                    await MemberAsync(wide.Id, elsewhere.Group, "read");
                    await HoldsAsync(l.W.Leader.Person.Id, wide.Id);
                    await HoldsAsync(s.W.Admins.Id, wide.Id);
                })
            })
            foreach (var (way, end) in new (string, Func<Large, Small, Guid, Task<Reply>>)[]
            {
                ("it leaves", (l, s, e) => PostAsync($"/area/{l.W.Group}/entry/leave", s.W.Leader, new { registrationId = T(e) })),
                ("it is put aside", (l, _, e) => PostAsync($"/workspace/registration/{e}/hide", l.W.Leader, new { hidden = true })),
                ("its answers are deleted", (l, _, e) => PostAsync($"/workspace/registration/{e}/remove", l.W.Leader, new { }))
            })
            {
                var (l, s) = (await LargeAsync(), await SmallAsync());
                var entry = await GoesInAsync(l, s);
                async Task<JsonElement> OursAsync() => (await GetAsync($"/workspace/area/{s.W.Group}/going", s.W.Leader)).Json.GetProperty("going")[0];
                if (way == "it leaves") check(!(await OursAsync()).GetProperty("more").GetBoolean(), "groups: more: a group that only takes part has nothing more there");
                await give(l, s);
                if ((await SendsAsync(l, s, entry, s.One)).Status != 200) throw new InvalidOperationException("setup: a member sends");
                if (way == "it leaves") check((await OursAsync()).GetProperty("more").GetBoolean(), $"groups: more: {what}: whoever leads the group reads before it leaves that this ends too");
                if (way == "it leaves" && what != "a role that opens another group as well")
                    check((await GetAsync($"/workspace/area/{l.W.Group}/entry/people", l.W.Leader)).Json.GetProperty("people")[0].GetProperty("more").GetBoolean(), $"groups: more: {what}: … and so does whoever would take it out");
                /* One of them leads the large group for themselves: that is theirs. */
                await MemberAsync(s.Second.Person.Id, l.W.Group, "write");
                var reply = await end(l, s, entry);
                check(reply.Status == 200 && !await LiveAsync(entry) && await LiveThroughAsync(entry) == 0 && !await ReadsAsync(s.W.Leader, l.W.Group), $"groups: more: {what}: {way}, and all of it is over ({reply})");
                check(await ReadsAsync(s.Second, l.W.Group) && await ReadsAsync(l.W.Leader, l.W.Group) && await ReadsAsync(s.W.Leader, s.W.Group), $"groups: more: {what}: {way}: whoever has a right there alone keeps it, and so does everybody else");
            }

            /* Nobody else would lead the large group: then it stays, and says why. */
            var (big, small) = (await LargeAsync(), await SmallAsync());
            var there = await GoesInAsync(big, small);
            if ((await GrantAsync(big.W, small.W.Admins.Id, "admin")).Status != 200) throw new InvalidOperationException("setup: it leads");
            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE scope_id = @g AND capability = N'admin' AND subject_role_id <> @r AND revoked_at IS NULL;", ("@now", now), ("@g", big.W.Group), ("@r", small.W.Admins.Id));
            await RefusedAsync("groups: more: the only ones who lead the large group", () => PostAsync($"/area/{big.W.Group}/entry/leave", small.W.Leader, new { registrationId = T(there) }), "last");

            /* A role that leads both before: it does not come in, by a link or by asking. */
            foreach (var right in new[] { "write", "admin" })
            {
                var (l, s) = (await LargeAsync(), await SmallAsync());
                if ((await GrantAsync(l.W, s.W.Admins.Id, right)).Status != 200) throw new InvalidOperationException("setup: a role in both");
                var link = await LinkAsync(l.W, l.W.Member, asks: true);
                await RefusedAsync($"groups: more: a role that has the right {right} there already brings no group in", () => GroupEntersAsync(l, s, link), "leadsBoth");
                await RefusedAsync($"groups: more: … nor by asking ({right})", () => GroupEntersAsync(l, s), "leadsBoth");
            }
        }

        /// <summary>The name a leader put down in the large group goes when they do not reach it any more; the names of others stay.</summary>
        private async Task NamesGoAsync()
        {
            foreach (var alone in new[] { false, true })
            {
                var (l, s) = (await LargeAsync(), await SmallAsync());
                var single = await ActorAsync("single of it");
                if ((await EnterAsync(l.W, single, await LinkAsync(l.W, l.W.Member, asks: true))).Status != 200) throw new InvalidOperationException("setup: a person enters");
                var entry = await GoesInAsync(l, s);
                foreach (var who in new[] { s.W.Leader.Person.Id, s.Second.Person.Id, single.Person.Id, l.W.Leader.Person.Id })
                    await ExecAsync("INSERT INTO app.area_member_name (area_id, role_id, name_sealed, epoch, set_by_role_id, updated_at) VALUES (@g, @r, @b, 1, @r, @now);", ("@g", l.W.Group), ("@r", who), ("@b", Blob), ("@now", now));
                async Task<string> NamesAsync()
                {
                    var left = "";
                    foreach (var (word, id) in new[] { ("leader ", s.W.Leader.Person.Id), ("second ", s.Second.Person.Id), ("single ", single.Person.Id), ("theirs ", l.W.Leader.Person.Id) })
                        if (await CountAsync("SELECT COUNT(*) FROM app.area_member_name WHERE area_id = @g AND role_id = @r;", ("@g", l.W.Group), ("@r", id)) == 1) left += word;
                    return left;
                }
                var reply = alone
                    ? await SendAsync(HttpMethod.Delete, $"/workspace/roles/{s.W.Admins.Id}/holders/{s.Second.Person.Id}", s.W.Leader, act: Act(s.W.Leader, s.W.Admins, "drop-holder", s.W.Admins.Id, Roles.ActSubject.Drop(s.Second.Person.Id, null)))
                    : await PostAsync($"/area/{l.W.Group}/entry/leave", s.W.Leader, new { registrationId = T(entry) });
                var names = await NamesAsync();
                check(reply.Status == 200 && names == (alone ? "leader single theirs " : "single theirs "),
                    $"groups: names: {(alone ? "somebody leads the small group no longer: their name in the large one goes, no other" : "the group leaves: the names of all who led it go, no others")} ({reply}, {names})");
            }
        }

        /// <summary>Asking tells nothing about the large group; and a link for the leaders that was made while the group was there is described as it works.</summary>
        private async Task WaitingToldAsync()
        {
            var (l, s) = (await LargeAsync(), await SmallAsync());
            if ((await GroupEntersAsync(l, s)).Status != 200) throw new InvalidOperationException("setup: a group asks");
            var ours = await GetAsync($"/workspace/area/{s.W.Group}/going", s.W.Leader);
            check(!ours.Json.GetProperty("going")[0].GetProperty("letIn").GetBoolean() && ours.Json.GetProperty("going")[0].GetProperty("name").ValueKind == JsonValueKind.Null && !ours.Body.Contains("retreat"),
                $"groups: waiting: whoever asks does not read the name of the large group there ({ours.Body})");
            await GoesInAsync(l, s);
            check((await GetAsync($"/workspace/area/{s.W.Group}/going", s.W.Leader)).Json.GetProperty("going")[0].GetProperty("name").GetString()!.Contains("retreat"), "groups: waiting: … once it is in, they do");

            var link = await LinkAsync(s.W, s.W.Admins, asks: true);
            if ((await PostAsync($"/area/{l.W.Group}/entry/leave", s.W.Leader, new { registrationId = await TextAsync("SELECT TOP 1 LOWER(CAST(registration_id AS nvarchar(40))) FROM app.group_person WHERE area_id = @g AND ended_at IS NULL;", ("@g", l.W.Group)) })).Status != 200)
                throw new InvalidOperationException("setup: it leaves");
            var row = (await GetAsync("/workspace/invites", s.W.Leader)).Json.GetProperty("invites").EnumerateArray().Single(i => i.GetProperty("invitationId").GetString() == T(link.Id));
            check((await SeenAsync(link, null)).Json.GetProperty("account").GetBoolean() && row.GetProperty("account").GetBoolean() && row.GetProperty("asks").ValueKind == JsonValueKind.Null,
                $"groups: waiting: a link for the leaders from the time in the large group: the list says like the link itself that it takes an account ({row})");
        }

        /// <summary>The right to lead the small group runs out, and nobody presses anything: the hourly round ends the entry.</summary>
        private async Task RunsOutAsync()
        {
            var (l, s, still) = (await LargeAsync(), await SmallAsync(), await SmallAsync());
            var (entry, stays) = (await GoesInAsync(l, s), await GoesInAsync(l, still));
            if ((await SendsAsync(l, s, entry, s.One)).Status != 200) throw new InvalidOperationException("setup: a member sends");
            await ExecAsync("UPDATE app.certificate SET expires_at = DATEADD(minute, -1, SYSDATETIMEOFFSET()) WHERE scope_id = @g AND subject_role_id = @r;", ("@g", s.W.Group), ("@r", s.W.Admins.Id));
            await using (var c = await OpenAsync()) await Entry.RunOutAsync(c, default);
            check(!await LiveAsync(entry) && await LiveThroughAsync(entry) == 0 && !await ReadsAsync(s.Second, l.W.Group), "groups: run out: whoever led the small group until yesterday is out of the large one, and what its members sent is over");
            check(await LiveAsync(stays) && await ReadsAsync(still.Second, l.W.Group), "groups: run out: … a group whose leaders lead it goes on");
        }

        /// <summary>Whom the others see without a name is worked out in one go, however many groups are there.</summary>
        private async Task OneWalkAsync()
        {
            var l = await LargeAsync();
            async Task<(long Trips, HashSet<Guid> Who)> AskAsync()
            {
                await using var c = await OpenAsync();
                await Entry.UnnamedAsync(c, l.W.Group, default);
                c.StatisticsEnabled = true;
                c.ResetStatistics();
                var who = await Entry.UnnamedAsync(c, l.W.Group, default);
                return ((long)c.RetrieveStatistics()["ServerRoundtrips"]!, who);
            }
            var first = await SmallAsync();
            await GoesInAsync(l, first);
            var (one, _) = await AskAsync();
            var groups = new List<Small> { first };
            for (var i = 0; i < 3; i++) { var s = await SmallAsync(); await GoesInAsync(l, s); groups.Add(s); }
            var (four, who) = await AskAsync();
            check(one == four, $"groups: one walk: as many questions to the database for four groups as for one ({one}, {four})");
            check(groups.All(g => who.Contains(g.W.Leader.Person.Id) && who.Contains(g.Second.Person.Id)) && !who.Contains(l.W.Leader.Person.Id), "groups: one walk: … and all who lead one of them are among those without a name");
            /* Somebody who leads the large group as well came another way. */
            await MemberAsync(first.Second.Person.Id, l.W.Group, "write");
            check(!(await AskAsync()).Who.Contains(first.Second.Person.Id), "groups: one walk: … but not whoever helps to lead the large group");
        }
    }
}
