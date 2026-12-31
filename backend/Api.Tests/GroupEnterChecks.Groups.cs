using System.Security.Cryptography;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;

/// <summary>
/// 2026-12-31 (0170) — A WHOLE GROUP ENTERS ANOTHER ONE (Entry.Group.cs), on the ground of <see cref="GroupEnterChecks"/>: what the description
/// may ask, who comes in and who does not, what a member sends and who may send it, what each side is told, and every way in which it ends.
/// </summary>
internal static partial class GroupEnterChecks
{
    /// <summary>A large group that takes groups: its two questions about the group.</summary>
    private sealed record Large(World W, Guid GroupName, Guid GroupLead);

    /// <summary>A small group: its world, a second person who leads it, two members with an account, one with a personal link.</summary>
    private sealed record Small(World W, Actor Second, Actor One, Actor Two, Guid Place, string PlaceToken);

    private sealed partial class Scenario
    {
        private async Task GroupsAsync()
        {
            await WhatIsAskedAsync();
            await GroupComesAsync();
            await GroupStoppedAsync();
            await BehindAsync();
            await NoPartAsync();
            await GroupPagesAsync();
            await SentByMembersAsync();
            await GroupOverAsync();
            await HiddenLaterAsync();
            await OlderWaysAsync();
            await GroupsOutAsync();
        }

        /* -- Ground -------------------------------------------------------------------------------------------------- */

        private async Task<Large> LargeAsync(string who = "both", bool members = true, string asking = "ask")
        {
            var w = await WorldAsync(new Kind("retreat " + who, Asking: asking), described: false);
            var name = await QuestionAsync(w.Form, w.Leaders, "line", 3, true, "none");
            var lead = await QuestionAsync(w.Form, w.Leaders, "text", 4, false, "none");
            var large = new Large(w, name, lead);
            var done = await PublishGroupsAsync(large, who, members ? [w.Name, w.Food] : null, only: who == "groups");
            if (done.Error is not null) throw new InvalidOperationException($"setup: publishing for groups: {done.Error}");
            return large;
        }

        /// <summary><paramref name="only"/>: the birthday is not in the form, so that every question about a person can go to the members.</summary>
        private async Task<Entry.Published> PublishGroupsAsync(Large l, string who, Guid[]? members, bool only = false, Func<Dictionary<string, object?>, Dictionary<string, object?>>? change = null,
            bool shown = true)
        {
            var w = l.W;
            if (only) await ExecAsync("UPDATE app.slug_field SET removed_at = @now WHERE id = @b;", ("@now", now), ("@b", w.Birth));
            await using var c = await OpenAsync();
            var from = (await Entry.StateAsync(c, w.Group, default))!.Version;
            var readers = new[] { w.Admins.Id, w.Leader.Person.Id }.Select(T).ToArray();
            object Ask(Guid id, string label, Guid kept, bool required, bool seen, string? about = null) =>
                (change ?? (x => x))(new Dictionary<string, object?> { ["id"] = T(id), ["label"] = label, ["purpose"] = "so that we can plan", ["required"] = required, ["kept"] = T(kept), ["shown"] = seen, ["about"] = about });
            var doc = JsonSerializer.SerializeToElement(new
            {
                v = 1, who, roles = new[] { T(w.Member.Id) },
                parts = new[] { new { areaId = T(w.Person), part = "person", key = "person", readers }, new { areaId = T(w.Leaders), part = "leaders", key = "leaders", readers } },
                entries = new List<object> { Ask(w.Name, "First name", w.Leaders, true, shown && !only), Ask(w.Food, "Food", w.Leaders, false, false) }
                    .Concat(only ? [] : [Ask(w.Birth, "Birthday", w.Person, true, false)])
                    .Concat([Ask(l.GroupName, "Name of the group", w.Leaders, true, true, "name"), Ask(l.GroupLead, "Who leads it", w.Leaders, false, false, "lead")]),
                members = members?.Select(T)
            });
            return await Entry.PublishOfAsync(c, w.Leader.Account, w.Group, new Entry.PublishRequest(from, doc), default);
        }

        private async Task<Small> SmallAsync(bool described = false)
        {
            var w = await WorldAsync(new Kind("small"), described);
            var (second, one, two) = (await ActorAsync("second"), await ActorAsync("one"), await ActorAsync("two"));
            await HoldsAsync(second.Person.Id, w.Admins.Id);
            if (described)
            {
                foreach (var who in new[] { one, two })
                    if ((await EnterAsync(w, who, await LinkAsync(w, w.Member, asks: true))) is { Status: not 200 } no) throw new InvalidOperationException($"setup: a member of the small group: {no}");
                var coming = await ComingAsync(w, null, await LinkAsync(w, w.Member, asks: true));
                if ((await PostAsync($"/area/{w.Group}/entry", null, coming.Body)) is { Status: not 200 } wrong) throw new InvalidOperationException($"setup: a place of the small group: {wrong}");
                return new Small(w, second, one, two, coming.Seat, coming.Token);
            }
            foreach (var who in new[] { one, two }) await HoldsAsync(who.Person.Id, w.Member.Id);
            var (seat, token) = (Guid.NewGuid(), B(RandomNumberGenerator.GetBytes(32)));
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, seat_key_for_intake, epoch, origin, created_at) VALUES (@s, @g, @t, @b, @b, 1, N'self', @now);
                INSERT INTO app.access_role (access_id, role_id, module_id, key_sealed, granted_at, sealed_at, sealed_by_role_id) VALUES (@s, @m, NULL, @b, @now, @now, @m);
                """, ("@s", seat), ("@g", w.Group), ("@t", Token.HashSecret(token)), ("@b", Blob), ("@now", now), ("@m", w.Member.Id));
            return new Small(w, second, one, two, seat, token);
        }

        /// <summary>What the browser of a leader sends when their group enters.</summary>
        private async Task<object> GroupBodyAsync(Large l, Guid small, Key role, Actor who, Link? link = null, Guid[]? answers = null, bool agreed = false, RSA? signer = null, int? version = null)
        {
            var look = await LookAsync(l.W, who, link);
            return new
            {
                version = version ?? look.Version, stamp = look.Stamp, agreed, groupId = T(small),
                values = (answers ?? [l.GroupName, l.GroupLead]).Select(f => new { fieldId = T(f), @sealed = Sealed(), wrappedKey = Sealed(384), seatKeySealed = Sealed() }),
                seat = new { seatId = T(Guid.NewGuid()), tokenSha256 = B(RandomNumberGenerator.GetBytes(32)), seatKeySealed = Sealed(), seatKeyForIntake = Sealed(384) },
                holder = new { roleId = T(role.Id), seatKeySealed = Sealed() },
                link = link is null ? null : new { proof = B(link.Proof), edge = Edge(role, link.Role.Id, signer), grantSealedBlob = Sealed(200) }
            };
        }

        private async Task<Reply> GroupEntersAsync(Large l, Small s, Link? link = null, Actor? who = null, bool agreed = false) =>
            await PostAsync($"/area/{l.W.Group}/entry", who ?? s.W.Leader, await GroupBodyAsync(l, s.W.Group, s.W.Admins, who ?? s.W.Leader, link, agreed: agreed));

        /// <summary>In, by a link: the number of the entry.</summary>
        private async Task<Guid> GoesInAsync(Large l, Small s)
        {
            var reply = await GroupEntersAsync(l, s, await LinkAsync(l.W, l.W.Member, asks: true));
            if (reply.Status != 200) throw new InvalidOperationException($"setup: a group enters: {reply}");
            return Guid.Parse(reply.Json.GetProperty("registrationId").GetString()!);
        }

        private async Task<JsonElement> GoingAsync(Small s, Actor? who, string? token = null)
        {
            var reply = await GetAsync(token is null ? $"/area/{s.W.Group}/going" : $"/seat/{token}/going/{s.W.Group}", who);
            if (reply.Status != 200) throw new InvalidOperationException($"setup: where the group goes: {reply}");
            return reply.Json;
        }

        /// <summary>What the browser of a member sends.</summary>
        private object MemberBody(JsonElement going, Guid[] answers, Guid? person, string? stamped = null) => new
        {
            version = going.GetProperty("version").GetInt32(), stamp = stamped ?? going.GetProperty("stamp").GetString(),
            values = answers.Select(f => new { fieldId = T(f), @sealed = Sealed(), wrappedKey = Sealed(384), seatKeySealed = Sealed() }),
            seat = new { seatId = T(Guid.NewGuid()), tokenSha256 = B(RandomNumberGenerator.GetBytes(32)), seatKeySealed = Sealed(), seatKeyForIntake = Sealed(384) },
            holder = person is { } p ? new { roleId = T(p), seatKeySealed = Sealed() } : null
        };

        private async Task<Reply> SendsAsync(Large l, Small s, Guid entry, Actor who, Guid? person = null, Guid[]? answers = null, string? stamped = null) =>
            await PostAsync($"/area/{s.W.Group}/going/{entry}", who, MemberBody((await GoingAsync(s, s.One)).GetProperty("going")[0], answers ?? [l.W.Name, l.W.Food], person ?? who.Person.Id, stamped));

        private async Task<Reply> PlaceSendsAsync(Large l, Small s, Guid entry) =>
            await PostAsync($"/seat/{s.PlaceToken}/going/{s.W.Group}/{entry}", null, MemberBody((await GoingAsync(s, null, s.PlaceToken)).GetProperty("going")[0], [l.W.Name], null));

        private Task<int> LiveThroughAsync(Guid entry) => CountAsync("SELECT COUNT(*) FROM app.group_person WHERE through_id = @e AND ended_at IS NULL;", ("@e", entry));
        private Task<bool> LiveAsync(Guid entry) => CountAsync("SELECT COUNT(*) FROM app.group_person WHERE registration_id = @e AND ended_at IS NULL;", ("@e", entry)).ContinueWith(t => t.Result == 1);

        /* -- 1. The description ----------------------------------------------------------------------------------------- */

        private async Task WhatIsAskedAsync()
        {
            var w = await WorldAsync(new Kind("asks"), described: false);
            var l = new Large(w, await QuestionAsync(w.Form, w.Leaders, "line", 3, true, "none"), await QuestionAsync(w.Form, w.Leaders, "text", 4, false, "none"));
            static Dictionary<string, object?> Without(Dictionary<string, object?> x, string about) { if (x["about"] as string == about) x["about"] = null; return x; }
            foreach (var (what, step) in new (string, Func<Task<Entry.Published>>)[]
            {
                ("a question about a group where only persons enter", () => PublishGroupsAsync(l, "persons", null)),
                ("nothing about the name of the group", () => PublishGroupsAsync(l, "both", null, change: x => Without(x, "name"))),
                ("the name of the group twice", () => PublishGroupsAsync(l, "both", null, change: x => { if (x["about"] as string == "lead") x["about"] = "name"; return x; })),
                ("members asked a question about the group", () => PublishGroupsAsync(l, "both", [l.GroupLead])),
                ("only groups, and a question about a person that nobody is asked", () => PublishGroupsAsync(l, "groups", [w.Name]))
            })
            {
                var no = await step();
                check(no.Code == "about" && no.Status == 409, $"groups: publishing: {what}: refused ({no.Code} {no.Error})");
            }
            check((await PublishGroupsAsync(l, "both", [w.Name])).Error is null, "groups: publishing: persons and groups, the members are asked for their name");
            var again = await PublishGroupsAsync(l, "both", [w.Name]);
            check(again is { Error: null, Changed: false }, "groups: publishing: the same words are no new version");
            check((await PublishGroupsAsync(l, "both", [])) is { Error: null, Changed: true }, "groups: publishing: then the members are asked nothing");
            check((await PublishGroupsAsync(l, "both", null)) is { Error: null, Changed: false }, "groups: publishing: no member questions and an empty list are the same");
            var only = await PublishGroupsAsync(l, "groups", [w.Name, w.Food], only: true, change: x => { if ((string)x["id"]! == T(w.Name)) x["shown"] = true; return x; });
            check(only.Code == "about", $"groups: publishing: only groups enter, and their members would be shown to the others: refused ({only.Code})");
        }

        /* -- 2. Who comes in -------------------------------------------------------------------------------------------- */

        private async Task GroupComesAsync()
        {
            foreach (var described in new[] { false, true })
            {
                var (l, s) = (await LargeAsync(), await SmallAsync(described));
                var kind = described ? "a described small group" : "a small group without a description";
                var link = await LinkAsync(l.W, l.W.Member, asks: true);
                var reply = await GroupEntersAsync(l, s, link);
                check(reply.Status == 200 && reply.Json.GetProperty("letIn").GetBoolean(), $"groups: {kind} enters by a link ({reply})");
                check(await ReadsAsync(s.W.Leader, l.W.Group) && await ReadsAsync(s.Second, l.W.Group), $"groups: {kind}: everybody who leads it is in");
                check(!await ReadsAsync(s.One, l.W.Group) && !await ReadsAsync(s.Two, l.W.Group) && !await ReadsAsync(s.W.Animator, l.W.Group) && await PlaceReadsAsync(s.Place, l.W.Group) == 0,
                    $"groups: {kind}: its members are not, and neither is who only lets people in there");
                check(!await ReadsAsync(s.W.Leader, l.W.Person) && !await ReadsAsync(s.W.Leader, l.W.Leaders), $"groups: {kind}: the protected parts stay closed for those who lead it");
                check((await GetAsync($"/area/{l.W.Group}/entry", s.W.Leader)).Json.GetProperty("mine")[0].GetProperty("group").GetBoolean(), $"groups: {kind}: whoever leads it reads that they came with their group");
                check((await TakingPartAsync(l.W)).Count == 0, $"groups: {kind}: nobody takes part without an entry");
                check(await CountAsync("""
                    SELECT COUNT(*) FROM app.group_person p JOIN app.registration r ON r.id = p.registration_id AND r.role_id = @l
                     WHERE p.area_id = @g AND p.group_id = @s AND p.role_id = @l AND p.agreed_version IS NULL AND p.let_in_at IS NOT NULL;
                    """, ("@g", l.W.Group), ("@s", s.W.Group), ("@l", s.W.Admins.Id)) == 1, $"groups: {kind}: one entry, of the role of those who lead it");

                /* What the large group is told: a group came. Not which one on this service, not who is in it, not how many. */
                var list = await GetAsync($"/workspace/area/{l.W.Group}/entry/people", l.W.Leader);
                var one = list.Json.GetProperty("people").EnumerateArray().Single();
                check(one.GetProperty("group").GetBoolean(), $"groups: {kind}: whoever lets people in sees that it is a group");
                var overview = await GetAsync($"/area/{l.W.Group}/entry", l.W.Leader);
                foreach (var secret in new[] { T(s.W.Group), T(s.One.Person.Id), T(s.Two.Person.Id), T(s.Place), T(s.W.Member.Id), $"{stamp} small" })
                    check(!list.Body.Contains(secret) && !overview.Body.Contains(secret), $"groups: {kind}: the large group does not learn {secret}");
                var members = await GetAsync($"/workspace/area/{l.W.Group}/members", s.W.Leader);
                check(members.Status == 200 && !members.Body.Contains(T(s.One.Person.Id)), $"groups: {kind}: nor does its list of people");
                await RefusedAsync($"groups: {kind}: a second time", () => GroupEntersAsync(l, s, link), "already");
                await RefusedAsync($"groups: {kind}: a second time, by the other one who leads it", () => GroupEntersAsync(l, s, link, s.Second), "already");
            }

            /* By asking: it waits, and whoever lets people in opens it for the role. */
            var (big, small) = (await LargeAsync(), await SmallAsync());
            var asked = await GroupEntersAsync(big, small);
            check(asked.Status == 200 && !asked.Json.GetProperty("letIn").GetBoolean() && !await ReadsAsync(small.W.Leader, big.W.Group), $"groups: asking: it waits ({asked})");
            await RefusedAsync("groups: asking twice", () => GroupEntersAsync(big, small), "waiting");
            var waits = await GetAsync($"/area/{small.W.Group}/going", small.One);
            check(waits.Json.GetProperty("going").GetArrayLength() == 0, "groups: asking: the members are told nothing before it is let in");
            var ours = (await GetAsync($"/workspace/area/{small.W.Group}/going", small.W.Leader)).Json.GetProperty("going")[0];
            check(!ours.GetProperty("letIn").GetBoolean(), "groups: asking: whoever leads the small group sees that it waits");
            var early = await LinkAsync(small.W, small.W.Admins, asks: false);
            check(!(await SeenAsync(early, small.One)).Json.GetProperty("along").GetBoolean(), "groups: asking: a link for the leaders does not say the group is in another one while it waits");
            await EndLinkAsync(early);
            var let = await GrantAsync(big.W, small.W.Admins.Id, by: big.W.Animator, issuer: big.W.Animators);
            check(let.Status == 200 && await ReadsAsync(small.Second, big.W.Group) && !await ReadsAsync(small.One, big.W.Group), $"groups: asking: let in, the role of the leaders and nobody else ({let})");
            check((await GoingAsync(small, small.One)).GetProperty("going").GetArrayLength() == 1, "groups: asking: from then on the members are told");

            /* The co-leader never said their name there: a number until they do it themselves. The name of the group only with a yes. */
            await using (var c = await OpenAsync())
            {
                var quiet = await Entry.UnnamedAsync(c, big.W.Group, default);
                check(quiet.Contains(small.Second.Person.Id) && quiet.Contains(small.W.Admins.Id), "groups: names: who came along with their group is a number, and the group too without a yes");
                check(!quiet.Contains(big.W.Leader.Person.Id), "groups: names: whoever leads the large group is no such person");
            }
            Task<Reply> Name(Actor who, Key by, Guid role) => PostAsync($"/workspace/area/{big.W.Group}/names", who, new { roleId = T(role), nameSealed = Sealed(), epoch = 1, byRoleId = T(by.Id) });
            var path = await Name(small.W.Leader, small.W.Admins, small.W.Admins.Id);
            if (path.Status == 404 && path.Code is null) { check(false, $"groups: names: the address for names was not found ({path})"); return; }
            check(path.Code == "agree", $"groups: names: the name of the group is not written down before somebody who leads it agreed ({path})");
            var entry = asked.Json.GetProperty("registrationId").GetString();
            check((await PostAsync($"/area/{big.W.Group}/entry/agree", small.One, new { registrationId = entry, version = 1, agreed = true })).Status == 404, "groups: names: a member does not agree for the group");
            check((await PostAsync($"/area/{big.W.Group}/entry/agree", small.Second, new { registrationId = entry, version = 1, agreed = true })).Status == 200
                && (await Name(small.Second, small.W.Admins, small.W.Admins.Id)).Status == 200, "groups: names: whoever leads the group agrees, and its name can stand there");
        }

        private async Task GroupStoppedAsync()
        {
            var (l, s, foreign) = (await LargeAsync(), await SmallAsync(), await SmallAsync());
            var link = await LinkAsync(l.W, l.W.Member, asks: true);
            var address = $"/area/{l.W.Group}/entry";
            var leader = s.W.Leader;
            await RefusedAsync("groups: a member brings the group in", async () => await PostAsync(address, s.One, await GroupBodyAsync(l, s.W.Group, s.W.Admins, s.One, link)), "leads", 403);
            await RefusedAsync("groups: with the role of the members", async () => await PostAsync(address, leader, await GroupBodyAsync(l, s.W.Group, s.W.Member, leader, link)), "leads", 403);
            await RefusedAsync("groups: a person in the name of a group", async () => await PostAsync(address, leader, await GroupBodyAsync(l, s.W.Group, leader.Person, leader, link)), "leads", 403);
            await RefusedAsync("groups: a group one does not lead", async () => await PostAsync(address, leader, await GroupBodyAsync(l, foreign.W.Group, s.W.Admins, leader, link)), "leads", 403);
            await RefusedAsync("groups: a group into itself", async () => await PostAsync(address, l.W.Leader, await GroupBodyAsync(l, l.W.Group, l.W.Admins, l.W.Leader, link)), "itself");
            await RefusedAsync("groups: a protected part", async () => await PostAsync(address, leader, await GroupBodyAsync(l, s.W.Leaders, s.W.Admins, leader, link)), "class");
            await RefusedAsync("groups: somebody else's signature", async () => await PostAsync(address, leader, await GroupBodyAsync(l, s.W.Group, s.W.Admins, leader, link, signer: s.W.Member.Rsa == s.W.Admins.Rsa ? s.W.Parent.Rsa : s.W.Member.Rsa)), null, 400);
            await RefusedAsync("groups: without its name", async () => await PostAsync(address, leader, await GroupBodyAsync(l, s.W.Group, s.W.Admins, leader, link, answers: [l.GroupLead])), "missing", 400);
            await RefusedAsync("groups: with an answer about a person", async () => await PostAsync(address, leader, await GroupBodyAsync(l, s.W.Group, s.W.Admins, leader, link, answers: [l.GroupName, l.W.Name])), null, 400);
            await RefusedAsync("groups: after an older description", async () => await PostAsync(address, leader, await GroupBodyAsync(l, s.W.Group, s.W.Admins, leader, link, version: 7)), "changed");

            /* The role of a link leads the group too: whoever gets the link would come along unseen. */
            var door = await LinkAsync(s.W, s.W.Admins, asks: false);
            await MemberAsync(door.Role.Id, s.W.Group, "admin");
            await RefusedAsync("groups: through the role of a link", async () => await PostAsync(address, leader, await GroupBodyAsync(l, s.W.Group, door.Role, leader, link)), "leads", 403);
            await ExecAsync("UPDATE app.invitation SET revoked_at = @now WHERE id = @id;", ("@now", now), ("@id", door.Id));

            var school = await SmallAsync();
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, created_at, updated_at) VALUES (@a, N'class', @now, @now);", ("@a", school.W.Group), ("@now", now));
            await RefusedAsync("groups: a class", () => GroupEntersAsync(l, school, link), "class");

            /* Who enters is what the description says, whatever the way in. */
            var persons = await WorldAsync(new Kind("persons", Asking: "ask"));
            await RefusedAsync("groups: into a group for single persons", async () => await PostAsync($"/area/{persons.Group}/entry", leader,
                await GroupBodyAsync(new Large(persons, persons.Name, persons.Food), s.W.Group, s.W.Admins, leader)), "who");
            var only = await LargeAsync("groups");
            var x = await ActorAsync("x");
            var way = await LinkAsync(only.W, only.W.Member, asks: true);
            await RefusedAsync("groups: a person into a group for groups", async () => await EnterAsync(only.W, x, way, await ComingAsync(only.W, x, way, without: [only.W.Birth])), "who");
            var hand = await ComingAsync(only.W, office: new { byRoleId = T(only.W.Leader.Person.Id), roleId = T(only.W.Member.Id), roleKeySealed = Sealed() }, without: [only.W.Birth]);
            await RefusedAsync("groups: … also by hand", () => EnterAsync(only.W, only.W.Leader, null, hand), "who");
            check((await GroupEntersAsync(only, s, way)).Status == 200, "groups: a group into a group for groups");
            var twin = await SmallAsync();
            await MemberAsync(s.W.Admins.Id, twin.W.Group, "admin");
            await RefusedAsync("groups: a second group with a role that has brought one already", async () => await PostAsync($"/area/{only.W.Group}/entry", leader, await GroupBodyAsync(only, twin.W.Group, s.W.Admins, leader, way)), "brought");

            /* A link that leads into a second described group as well: nobody gets in there past its description. */
            var other = await LargeAsync();
            var both = await LinkAsync(l.W, l.W.Member, asks: true);
            await HoldsAsync(both.Role.Id, other.W.Member.Id);
            await RefusedAsync("groups: by a link that opens another described group too", () => GroupEntersAsync(l, s, both), "other");

            /* The gate: with an entry only those who lead the small group come along. */
            await GoesInAsync(l, s);
            var third = await ActorAsync("third");
            check((await AddHolderAsync(leader, leader.Person, s.W.Admins)).Status != 500, "groups: (the role of the leaders is given on by its holders)");
            await HoldsAsync(third.Person.Id, s.W.Admins.Id);
            check((await TakingPartAsync(l.W)).Count == 0, "groups: the gate: a new leader of the small group comes along");
            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE scope_id = @a AND subject_role_id = @r;", ("@now", now), ("@a", s.W.Group), ("@r", s.W.Admins.Id));
            check((await TakingPartAsync(l.W)).Any(p => p.Id == third.Person.Id), "groups: the gate: when the role leads the small group no longer, its holders are people without an entry");
        }

        /// <summary>
        /// Whoever leads the small group is in with it, today or later. Nobody else gets there behind its role: not the members, not another
        /// role, not a link, not a personal link; and a group whose role is open like that does not come in with it.
        /// </summary>
        private async Task BehindAsync()
        {
            var (l, s) = (await LargeAsync(), await SmallAsync());
            var admins = s.W.Admins;
            await GoesInAsync(l, s);
            async Task<int> PeopleAsync(Small of) => (await GetAsync($"/workspace/area/{of.W.Group}/going", of.W.Leader)).Json.GetProperty("roles").EnumerateArray().Single(r => r.GetProperty("roleId").GetString() == T(of.W.Admins.Id)).GetProperty("people").GetInt32();
            check(await PeopleAsync(s) == 2, "groups: behind: two people lead the small group");

            /* A link that makes somebody lead the small group: only for an account, and whoever takes it is in the large one as well. */
            var (link, invited) = await LinkedAsync(s);
            check(invited.Status == 200 && invited.Json.GetProperty("account").GetBoolean() && !invited.Json.GetProperty("asks").GetBoolean() && (await TakingPartAsync(l.W)).Count == 0, $"groups: behind: a new link that makes people leaders of the small group is only for an account ({invited})");
            var keys = await PostAsync("/links/keys", null, new { proofs = new[] { link.Header } });
            check(keys.Status == 200 && keys.Json.GetProperty("links").GetArrayLength() == 0 && keys.Json.GetProperty("asking").GetArrayLength() == 0, "groups: behind: … it hands out no key");
            check(!(await GetAsync($"/area/{l.W.Group}/entry", null, link.Header)).Body.Contains("administrators"), "groups: behind: … and tells no more about the large group than anybody may read");
            var guest = await ActorAsync("guest");
            await RefusedAsync("groups: behind: … it is no way into the large group either", async () => await EnterAsync(l.W, guest, link), null, 404);
            await RefusedAsync("groups: behind: … nobody introduces themselves with it", () => IntroduceAsync(s.W, link), null, 404);
            var shown = await GetAsync($"/invite/{B(SHA256.HashData(link.Proof))}", null);
            check(shown.Json.GetProperty("account").GetBoolean() && shown.Json.GetProperty("entry").ValueKind == JsonValueKind.Null, "groups: behind: … and it says so");
            check(shown.Body.Contains(T(s.W.Group)) && shown.Json.GetProperty("areas").EnumerateArray().All(a => a.GetProperty("name").GetString()!.Contains(" small")), $"groups: behind: … it names the small group and not where that goes ({shown.Body})");
            /* Before it is taken: with an account one reads that the group is in another one, never in which. Without one, nothing of it. */
            var later = await ActorAsync("later");
            var read = await SeenAsync(link, later);
            check(read.Json.GetProperty("along").GetBoolean() && !read.Body.Contains(T(l.W.Group)) && !read.Body.Contains("retreat"), $"groups: behind: … whoever is signed in reads before taking it that the group is in another one, and not in which ({read.Body})");
            check(!shown.Json.GetProperty("along").GetBoolean(), "groups: behind: … whoever only has the link is not told");
            check(!(await SeenAsync(await LinkAsync(s.W, s.W.Member, asks: false), later)).Json.GetProperty("along").GetBoolean(), "groups: behind: … a link for the members says nothing of the kind: they do not come along");
            var before = await LinkAsync(s.W, admins, asks: false);
            check((await SeenAsync(before, later)).Json.GetProperty("along").GetBoolean(), "groups: behind: … an older link for the leaders says it as well");
            await EndLinkAsync(before);
            var alone = await SmallAsync();
            check(!(await SeenAsync(await LinkAsync(alone.W, alone.W.Admins, asks: false), later)).Json.GetProperty("along").GetBoolean(), "groups: behind: … and nothing where the group is in no other one");
            check((await GetAsync("/workspace/invites", s.W.Leader)).Json.GetProperty("invites").EnumerateArray().Single(i => i.GetProperty("invitationId").GetString() == T(link.Id)).GetProperty("account").GetBoolean(), "groups: behind: … also in the list of links");
            var given = await RedeemAsync(later, link);
            check(given.Status == 200 && await ReadsAsync(later, l.W.Group) && (await TakingPartAsync(l.W)).Count == 0 && await PeopleAsync(s) == 3, $"groups: behind: whoever leads the group later is in as well ({given})");
            var row = (await GetAsync($"/workspace/area/{l.W.Group}/entry/people", l.W.Leader)).Json.GetProperty("people").EnumerateArray().Single(p => p.GetProperty("group").GetBoolean());
            check(row.GetProperty("leading").GetInt32() == 3, "groups: behind: … and the large group reads that three lead it now");
            check((await GetAsync($"/workspace/area/{s.W.Group}/going", s.W.Leader)).Json.GetProperty("going")[0].GetProperty("people").GetInt32() == 3, "groups: behind: … and so does whoever leads the small one");

            /* They are in with their group. A way of their own is something else: it would be there still when the group has gone. */
            await RefusedAsync("groups: behind: who leads the small group gets a certificate of their own", () => GrantAsync(l.W, later.Person.Id), "needsEntry");
            await RefusedAsync("groups: behind: the role of the members gets the role of the leaders", () => AddHolderAsync(s.W.Leader, s.W.Member, admins), "behindGroup");
            check(!await ReadsAsync(s.One, l.W.Group), "groups: behind: no member is there");

            /* In two moves: first a role with nobody behind it, then somebody for that role. */
            var between = await RoleAsync();
            await HoldsAsync(s.W.Leader.Person.Id, between.Id);
            check((await AddHolderAsync(s.W.Leader, between, admins)).Status == 200, "groups: behind: a role nobody else has may get it");
            await RefusedAsync("groups: behind: then the members for that role", () => AddHolderAsync(s.W.Leader, s.W.Member, between), "behindGroup");

            var old = await LinkAsync(s.W, between, asks: false);
            var x = await ActorAsync("x");
            await RefusedAsync("groups: behind: then a link for that role, put into an account", () => RedeemAsync(x, old), "behindGroup");
            await ExecAsync("UPDATE app.invitation SET revoked_at = @now WHERE id = @id;", ("@now", now), ("@id", old.Id));
            check((await LinkedAsync(s, between)).Reply is { Status: 409, Code: "behindGroup" }, "groups: behind: then a new link for that role");
            var y = await ActorAsync("y");
            await HoldsAsync(y.Person.Id, between.Id);
            check((await TakingPartAsync(l.W)).Any(p => p.Id == y.Person.Id), "groups: behind: a person who has that role is somebody without an entry, not one of those who lead");
            await ExecAsync("UPDATE app.role_edge SET revoked_at = @now WHERE from_role_id = @y AND to_role_id = @r;", ("@now", now), ("@y", y.Person.Id), ("@r", between.Id));

            /* The person of a leader is one person, not a door. */
            var hers = await RoleAsync();
            await HoldsAsync(s.Second.Person.Id, hers.Id);
            check((await AddHolderAsync(s.Second, hers, s.Second.Person)).Status is 200 or 409, "groups: behind: (a leader gives their own person to a role of theirs)");
            await HoldsAsync(hers.Id, s.Second.Person.Id);
            await HoldsAsync(x.Person.Id, hers.Id);
            check((await TakingPartAsync(l.W)).Any(p => p.Id == x.Person.Id), "groups: behind: somebody else with the person of a leader is somebody without an entry");

            async Task<(Link Link, Reply Reply)> LinkedAsync(Small of, Key? to = null)
            {
                var role = await RoleAsync();
                await HoldsAsync(role.Id, (to ?? of.W.Admins).Id);
                await HoldsAsync(of.W.Leader.Person.Id, role.Id);
                var (id, proof) = (Guid.NewGuid(), RandomNumberGenerator.GetBytes(32));
                return (new Link(id, role, proof), await PostAsync("/workspace/invites", of.W.Leader, new
                {
                    invitationId = T(id), roleId = T(role.Id), tokenSha256 = B(SHA256.HashData(proof)), sealedRoleKey = Sealed(), capability = "read",
                    act = Act(of.W.Leader, role, "make-link", role.Id, Roles.ActSubject.Invite(id))
                }));
            }

            /* Who had taken such a link into their account before leads the group like the others; the link itself keeps the role out. */
            var (l2, s2) = (await LargeAsync(), await SmallAsync());
            var open = await LinkAsync(s2.W, s2.W.Admins, asks: false);
            var joined = await ActorAsync("joined");
            check((await RedeemAsync(joined, open)).Status == 200, "groups: behind: (somebody leads the group by a link)");
            var way = await LinkAsync(l2.W, l2.W.Member, asks: true);
            await RefusedAsync("groups: behind: the group enters while a link leads to its role", () => GroupEntersAsync(l2, s2, way), "behindGroup");
            var told = (await GetAsync($"/workspace/area/{s2.W.Group}/going", s2.W.Leader)).Json.GetProperty("roles").EnumerateArray().Single(r => r.GetProperty("roleId").GetString() == T(s2.W.Admins.Id));
            check(told.GetProperty("open").GetBoolean(), "groups: behind: … and whoever leads it is told so before");
            await ExecAsync("UPDATE app.invitation SET revoked_at = @now WHERE id = @id;", ("@now", now), ("@id", open.Id));
            check((await GroupEntersAsync(l2, s2, way)).Status == 200 && await ReadsAsync(joined, l2.W.Group) && (await TakingPartAsync(l2.W)).Count == 0 && await PeopleAsync(s2) == 3, "groups: behind: the link taken back, all three who lead the group come in");
            await ExecAsync("UPDATE app.invitation SET revoked_at = NULL WHERE id = @id;", ("@id", open.Id));
            check((await TakingPartAsync(l2.W)).Any(p => p.Kind == "link"), "groups: behind: a link that is there again is somebody without an entry");

            /* Another role that holds it: refused before anybody has that role, not only when somebody gets it. */
            var (l4, s4) = (await LargeAsync(), await SmallAsync());
            var above = await RoleAsync();
            await HoldsAsync(s4.W.Leader.Person.Id, above.Id);
            await HoldsAsync(above.Id, s4.W.Admins.Id);
            var way4 = await LinkAsync(l4.W, l4.W.Member, asks: true);
            await RefusedAsync("groups: behind: the group enters while another role holds its role", () => GroupEntersAsync(l4, s4, way4), "behindGroup");

            /* A personal link with the role of the leaders, before and after. */
            var (l3, s3) = (await LargeAsync(), await SmallAsync());
            await ExecAsync("INSERT INTO app.access_role (access_id, role_id, module_id, key_sealed, granted_at, sealed_at, sealed_by_role_id) VALUES (@s, @m, NULL, @b, @now, @now, @m);", ("@s", s3.Place), ("@m", s3.W.Admins.Id), ("@b", Blob), ("@now", now));
            var way3 = await LinkAsync(l3.W, l3.W.Member, asks: true);
            await RefusedAsync("groups: behind: the group enters while a personal link has its role", () => GroupEntersAsync(l3, s3, way3), "behindGroup");
        }

        /// <summary>The pages for whoever is in (Entry.Agree.cs, Entry.Inside.cs), for a whole group: its own answers, what is new to it, and what is missing.</summary>
        private async Task GroupPagesAsync()
        {
            /* A yes to who leads the group is no yes to its name. */
            var (l0, s0) = (await LargeAsync(), await SmallAsync());
            var quiet = await PublishGroupsAsync(l0, "both", null, change: x => { if (x["id"] as string == T(l0.GroupName)) x["shown"] = false; if (x["id"] as string == T(l0.GroupLead)) x["shown"] = true; return x; });
            check(quiet.Error is null && (await GroupEntersAsync(l0, s0, await LinkAsync(l0.W, l0.W.Member, asks: true), agreed: true)).Status == 200, $"groups: pages: (a group says yes to showing who leads it: {quiet.Error})");
            await RefusedAsync("groups: pages: the name of a group that said yes to something else", () => PostAsync($"/workspace/area/{l0.W.Group}/names", s0.W.Leader, new { roleId = T(s0.W.Admins.Id), nameSealed = Sealed(), epoch = 1, byRoleId = T(s0.W.Admins.Id) }), "agree");

            var (l, s) = (await LargeAsync(), await SmallAsync());
            async Task<int> TotalAsync() => (await GetAsync($"/area/{l.W.Group}/entry/members", l.W.Leader)).Json.GetProperty("total").GetInt32();
            var before = await TotalAsync();
            var reply = await GroupEntersAsync(l, s, await LinkAsync(l.W, l.W.Member, asks: true), agreed: true);
            var entry = Guid.Parse(reply.Json.GetProperty("registrationId").GetString()!);
            check((await SendsAsync(l, s, entry, s.One)).Status == 200, "groups: pages: (a member sends something)");
            async Task<JsonElement> MineAsync(Actor who) => List((await GetAsync($"/area/{l.W.Group}/entry/mine", who)).Json, "entries").Single();
            var mine = await MineAsync(s.Second);
            check(mine.GetProperty("group").GetBoolean() && Texts(mine, "mayShow").SequenceEqual([T(l.GroupName)]) && List(mine, "values").Count == 2, $"groups: pages: whoever leads the group reads its answers, and only its name may be shown ({mine})");
            check(Texts(mine.GetProperty("news"), "added").Count == 0 && Texts(mine.GetProperty("news"), "shown").Count == 0, "groups: pages: what a person is asked is not new to a group");
            check((await GetAsync($"/area/{l.W.Group}/entry/mine", s.One)).Status == 404, "groups: pages: a member of it has nothing of their own there, also after sending");

            /* From now on the others see what a person eats: that is a question to persons, not to groups. */
            var next = await PublishGroupsAsync(l, "both", [l.W.Name, l.W.Food], change: x => { if (x["id"] as string == T(l.W.Food)) x["shown"] = true; if (x["id"] as string == T(l.GroupLead)) x["shown"] = true; return x; });
            check(next.Error is null, $"groups: pages: (a new version: {next.Error})");
            mine = await MineAsync(s.Second);
            check(Texts(mine.GetProperty("news"), "shown").SequenceEqual([T(l.GroupLead)]), $"groups: pages: a group is asked only about what concerns a group ({mine.GetProperty("news")})");

            var look = await LookAsync(l.W, s.Second);
            Task<Reply> Say(Actor who, Guid field) => PostAsync($"/area/{l.W.Group}/entry/answers", who, new
            {
                registrationId = T(entry), version = look.Version, stamp = look.Stamp,
                values = new[] { new { fieldId = T(field), @sealed = Sealed(), wrappedKey = Sealed(384), seatKeySealed = Sealed() } }
            });
            await RefusedAsync("groups: pages: a member corrects the answers of the group", () => Say(s.One, l.GroupName), null, 404);
            await RefusedAsync("groups: pages: a group answers what a person is asked", () => Say(s.Second, l.W.Name), null, 400);
            check((await Say(s.Second, l.GroupName)).Status == 200, "groups: pages: whoever leads it corrects them");

            var people = List((await GetAsync($"/workspace/area/{l.W.Group}/entry/inside", l.W.Leader)).Json, "people");
            var row = people.Single();
            check(row.GetProperty("group").GetBoolean() && Texts(row, "missing").Count == 0 && Texts(row, "maybe").Count == 0, $"groups: pages: in the protected part a group owes nothing that is asked of persons, and its members are not listed as participants ({row})");
            var members = await GetAsync($"/area/{l.W.Group}/entry/members", s.Second);
            check(List(members.Json, "people").Single(p => p.GetProperty("group").GetBoolean()).GetProperty("people").GetInt32() == 2, "groups: pages: the name of a group says for how many of them it stands");
            check(List(members.Json, "people").Count(p => p.GetProperty("group").GetBoolean()) == 1 && await TotalAsync() == before + 2, $"groups: pages: the others see a group, and its two leaders are in the number, not its members ({before}, {members})");
        }

        /* -- 3. The members ---------------------------------------------------------------------------------------------- */

        private async Task SentByMembersAsync()
        {
            var (l, s) = (await LargeAsync(), await SmallAsync());
            var entry = await GoesInAsync(l, s);
            var (outsider, stranger) = (await ActorAsync("outsider"), await SmallAsync());

            /* Who is told what. */
            foreach (var (name, who, token) in new (string, Actor?, string?)[] { ("an account", s.One, null), ("a personal link", null, s.PlaceToken), ("who leads it", s.W.Leader, null) })
            {
                var told = await GoingAsync(s, who, token);
                var to = told.GetProperty("going").EnumerateArray().Single();
                check(to.GetProperty("name").GetString()!.Contains("retreat") && to.GetProperty("entries").GetArrayLength() == 2 && to.GetProperty("mine").GetArrayLength() == 0 && told.GetProperty("members").GetArrayLength() >= 1,
                    $"groups: members: {name} reads where the group goes and what is asked ({to})");
                check(to.GetProperty("places").EnumerateArray().All(p => !p.TryGetProperty("administrators", out _)), $"groups: members: {name} is told who sees it, without numbers");
            }
            var linked = await LinkAsync(s.W, s.W.Member, asks: false);
            var byLink = await GetAsync($"/area/{s.W.Group}/going", null, linked.Header);
            check(byLink.Status == 200 && byLink.Json.GetProperty("members").GetArrayLength() == 0 && byLink.Json.GetProperty("going").GetArrayLength() == 1, $"groups: members: the link of the group is told where it goes, and is nobody ({byLink.Status})");
            check((await PostAsync($"/area/{s.W.Group}/going/{entry}/nothing", null, new { version = 1 }, linked.Header)).Status == 401, "groups: members: … and answers for nobody");
            check((await GetAsync($"/area/{s.W.Group}/going", outsider)).Status == 404 && (await GetAsync($"/area/{s.W.Group}/going", l.W.Leader)).Status == 404, "groups: members: nobody else is told, not even whoever leads the large group");
            check((await GetAsync($"/workspace/area/{s.W.Group}/going", s.One)).Status == 404 && (await GetAsync($"/workspace/area/{s.W.Group}/going", l.W.Leader)).Status == 404, "groups: members: who has answered is for whoever leads the small group");

            /* Nobody answers for somebody else. */
            await RefusedAsync("groups: members: whoever leads the group sends for a member", () => SendsAsync(l, s, entry, s.W.Leader, s.One.Person.Id), null, 403);
            await RefusedAsync("groups: members: … or says no for them", () => PostAsync($"/area/{s.W.Group}/going/{entry}/nothing", s.W.Leader, new { version = 1, roleId = T(s.One.Person.Id) }), null, 403);
            await RefusedAsync("groups: members: … or in the name of the role of the members", () => SendsAsync(l, s, entry, s.W.Leader, s.W.Member.Id), null, 403);
            await RefusedAsync("groups: members: an outsider", () => SendsAsync(l, s, entry, outsider), null, 404);
            await RefusedAsync("groups: members: whoever leads the large group", () => SendsAsync(l, s, entry, l.W.Leader), null, 404);
            await RefusedAsync("groups: members: the place of another group", async () => await PostAsync($"/seat/{stranger.PlaceToken}/going/{s.W.Group}/{entry}/nothing", null, new { version = 1 }), null, 404);
            await RefusedAsync("groups: members: through the entry of another group", async () => { var o = await SmallAsync(); var e = await GoesInAsync(l, o); beforeRows = await RowsAsync(); return await SendsAsync(l, s, e, s.One); }, "ended", 404, own: true);

            /* What is wrong with it. */
            await RefusedAsync("groups: members: without what is needed", () => SendsAsync(l, s, entry, s.One, answers: [l.W.Food]), "missing", 400);
            await RefusedAsync("groups: members: with what members are not asked", () => SendsAsync(l, s, entry, s.One, answers: [l.W.Name, l.W.Birth]), null, 400);
            await RefusedAsync("groups: members: with an answer about the group", () => SendsAsync(l, s, entry, s.One, answers: [l.W.Name, l.GroupName]), null, 400);
            await RefusedAsync("groups: members: after reading something else", () => SendsAsync(l, s, entry, s.One, stamped: "x"), "changed");

            /* Sending. */
            async Task<List<string>> Answered() => (await GetAsync($"/workspace/area/{s.W.Group}/going", s.W.Leader)).Json.GetProperty("going")[0].GetProperty("answered").EnumerateArray().Select(a => a.GetString()!).ToList();
            check((await Answered()).Count == 0, "groups: members: nobody has answered yet");
            var sent = await SendsAsync(l, s, entry, s.One);
            check(sent.Status == 200 && await LiveThroughAsync(entry) == 1, $"groups: members: somebody sends their data ({sent})");
            check(!await ReadsAsync(s.One, l.W.Group) && !await ReadsAsync(s.One, l.W.Person) && (await TakingPartAsync(l.W)).Count == 0 && (await GetAsync($"/area/{l.W.Group}/entry", s.One)).Json.GetProperty("mine").GetArrayLength() == 0,
                "groups: members: … and does not reach the large group by it");
            var placed = await PlaceSendsAsync(l, s, entry);
            check(placed.Status == 200 && await PlaceReadsAsync(Guid.Parse(placed.Json.GetProperty("seatId").GetString()!), l.W.Group) == 0, $"groups: members: a personal link sends too, and opens nothing there ({placed})");
            check(await CountAsync("""
                SELECT COUNT(*) FROM app.group_person p JOIN app.group_agreement a ON a.registration_id = p.registration_id AND a.agreed = 1
                 WHERE p.through_id = @e AND p.agreed_version IS NULL AND p.let_in_at IS NULL AND p.name_sealed IS NULL AND p.group_id IS NULL;
                """, ("@e", entry)) == 2, "groups: members: each yes is in the log, and nobody is shown to the others");
            check((await NothingAsync(l, s, entry, s.Two, "")).Status == 200 && !(await Answered()).Contains(T(s.Two.Person.Id)), "groups: members: a no that does not say who answers for the data on the page: told again");
            var says = await NothingAsync(l, s, entry, s.Two);
            var answered = await Answered();
            check(says.Status == 200 && answered.ToHashSet().SetEquals([T(s.One.Person.Id), T(s.Two.Person.Id), T(s.Place)]), $"groups: members: whoever leads the group sees that all three answered ({string.Join(", ", answered)})");
            var view = await GetAsync($"/workspace/area/{s.W.Group}/going", s.W.Leader);
            foreach (var word in new[] { "nothing", "\"sent", "sends", "registration" }) check(!view.Body.Contains(word), $"groups: members: … and not what ({word})");
            check(view.Json.GetProperty("people").EnumerateArray().Count(p => p.GetProperty("place").GetBoolean()) == 1
                && new[] { s.One, s.Two, s.Second, s.W.Leader }.All(a => view.Body.Contains(T(a.Person.Id))), "groups: members: everybody of the small group is in the list of whoever leads it");
            check((await GoingAsync(s, s.Two)).GetProperty("going")[0].GetProperty("mine")[0].GetProperty("state").GetString() == "nothing"
                && (await GoingAsync(s, s.One)).GetProperty("going")[0].GetProperty("mine")[0].GetProperty("state").GetString() == "sent", "groups: members: each reads what they said themselves");

            /* The large group sees what was sent, not who said nothing, nor how many there are. */
            var list = await GetAsync($"/workspace/area/{l.W.Group}/entry/people", l.W.Leader);
            check(list.Json.GetProperty("people").GetArrayLength() >= 1 && list.Json.GetProperty("through").GetProperty("entries").GetArrayLength() == 2 && !list.Body.Contains(T(s.Two.Person.Id)) && !list.Body.Contains(T(s.Place)) && !list.Body.Contains(T(s.One.Person.Id)),
                $"groups: members: the large group has two entries of members and nobody's silence ({list.Status})");

            /* A place with an account opens its own answers, and answers no more than a member is asked. */
            var registration = await CountAsync("SELECT COUNT(*) FROM app.access_holder h JOIN app.group_person p ON p.access_id = h.access_id WHERE p.through_id = @e AND h.role_id = @r AND h.seat_key_sealed IS NOT NULL;", ("@e", entry), ("@r", s.One.Person.Id));
            check(registration == 1, "groups: members: what one sent stays readable for oneself");
            await using (var c = await OpenAsync())
            {
                Guid through;
                await using (var cmd = new SqlCommand("SELECT registration_id FROM app.group_person WHERE through_id = @e AND role_id = @r;", c))
                {
                    cmd.Parameters.AddWithValue("@e", entry);
                    cmd.Parameters.AddWithValue("@r", s.One.Person.Id);
                    through = (Guid)(await cmd.ExecuteScalarAsync())!;
                }
                check((await Seat.AskedOfAsync(c, through, default))!.SetEquals([l.W.Name, l.W.Food]), "groups: members: correcting later is about the questions for members only");
                check((await Seat.AskedOfAsync(c, entry, default))!.SetEquals([l.GroupName, l.GroupLead]), "groups: and for a group about the ones for the group");
            }

            /* The matrix: a member who has sent something, and their place, at every address with every id of the large group. */
            var things = new[] { l.W.Group, l.W.Person, l.W.Leaders, l.W.Chat, l.W.Calendar, l.W.Form, entry, l.W.Member.Id };
            var told2 = new List<string>();
            await Parallel.ForEachAsync(Addresses().Where(a => !Open.Contains(a)), new ParallelOptions { MaxDegreeOfParallelism = 8 }, async (address, _) =>
            {
                var unknown = Same(await GetAsync(string.Format(address, Guid.NewGuid()), s.One), null);
                foreach (var thing in things)
                {
                    var reply = await GetAsync(string.Format(address, thing), s.One);
                    lock (told2) { cells++; if (reply.Body.Contains($"zz-enter {stamp} retreat") || (!Known.Contains(address) && Same(reply, thing) != unknown)) told2.Add($"{address}: {reply}"); }
                }
            });
            check(told2.Count == 0, $"groups: members: a member who sent something learns nothing else about the large group: {string.Join("\n    ", told2)}");

            /* Once more, and taking it back. */
            check((await SendsAsync(l, s, entry, s.One, answers: [l.W.Name])).Status == 200 && await LiveThroughAsync(entry) == 2, "groups: members: sent again it takes the place of the first");
            check((await PostAsync($"/area/{s.W.Group}/going/{entry}/nothing", s.One, new { version = 1, roleId = T(s.One.Person.Id) })).Status == 200 && await LiveThroughAsync(entry) == 1,
                "groups: members: taken back it is over there");
            check(await CountAsync("SELECT COUNT(*) FROM app.group_person p JOIN app.registration r ON r.id = p.registration_id AND r.withdrawn_at IS NULL WHERE p.through_id = @e AND p.role_id = @r;", ("@e", entry), ("@r", s.One.Person.Id)) == 0,
                "groups: members: … and marked as withdrawn for the administrators");

            /* The large group asks something new: whoever has not been asked that is asked again; fewer questions ask nobody. */
            var more = await PublishGroupsAsync(l, "both", [l.W.Name, l.W.Food, l.W.Birth]);
            check(more is { Error: null, Changed: true } && (await Answered()).Count == 0 && (await GoingAsync(s, s.Two)).GetProperty("going")[0].GetProperty("mine")[0].GetProperty("again").GetBoolean(),
                $"groups: members: a new question for members is put to everybody once more ({more.Error})");
            check((await PublishGroupsAsync(l, "both", [l.W.Name])).Error is null && (await Answered()).Count == 3, "groups: members: fewer questions are put to nobody again");
            await NewsAsync(l, s, entry, Answered);
            check((await PublishGroupsAsync(l, "both", null)).Error is null, "groups: members: (now nothing is asked about members)");
            var none = (await GoingAsync(s, s.One)).GetProperty("going")[0];
            check(none.GetProperty("entries").GetArrayLength() == 0 && none.GetProperty("name").GetString()!.Contains("retreat"), "groups: members: asked nothing, they are told where the group goes and that nothing is asked");
            await RefusedAsync("groups: members: sending something nobody asks for", () => SendsAsync(l, s, entry, s.One), "nothing");
        }

        private int? beforeRows;

        /// <summary>As the other one, where preparing the step writes rows itself: it says when the counting starts.</summary>
        private async Task RefusedAsync(string what, Func<Task<Reply>> step, string? code, int status, bool own)
        {
            beforeRows = own ? null : await RowsAsync();
            var reply = await step();
            check(reply.Status == status && (code is null || reply.Code == code) && await RowsAsync() == beforeRows, $"{what}: refused, nothing written ({reply})");
        }

        /* -- 4. How it ends ------------------------------------------------------------------------------------------------ */

        private async Task GroupOverAsync()
        {
            /* Each way of ending, on a group with two members who sent something: the leaders are out, what the members sent is over, both sides read it. */
            var ways = new (string Name, Func<Large, Small, Guid, Task<Reply>> End, bool Told)[]
            {
                ("whoever leads it takes it out", (l, s, e) => PostAsync($"/area/{l.W.Group}/entry/leave", s.Second, new { registrationId = T(e) }), true),
                ("the large group puts it aside", (l, _, e) => PostAsync($"/workspace/registration/{e}/hide", l.W.Leader, new { hidden = true }), true),
                ("the large group takes the role out", (l, s, _) => SendAsync(HttpMethod.Delete, $"/workspace/roles/{l.W.Member.Id}", l.W.Leader, act: Act(l.W.Leader, l.W.Member, "revoke", l.W.Member.Id, Roles.ActSubject.Revoke)), true),
                ("the role leads the small group no longer", (_, s, _) => PostAsync($"/workspace/area/{s.W.Group}/level", s.W.Leader, Grant(s.W.Group, s.W.Leader.Person, s.W.Admins.Id, "read", key: false)), true),
                ("the role of the leaders is taken away", (_, s, _) => SendAsync(HttpMethod.Delete, $"/workspace/roles/{s.W.Admins.Id}", s.W.Leader, act: Act(s.W.Leader, s.W.Admins, "revoke", s.W.Admins.Id, Roles.ActSubject.Revoke)), true),
                ("the small group is deleted", async (_, s, _) => { await PurgeAsync(s.W.Group, s.W.Person, s.W.Leaders); return new Reply(200, ""); }, false)
            };
            foreach (var (name, end, told) in ways)
            {
                var (l, s) = (await LargeAsync(), await SmallAsync());
                var entry = await GoesInAsync(l, s);
                var (one, place) = (await SendsAsync(l, s, entry, s.One), await PlaceSendsAsync(l, s, entry));
                check(one.Status == 200 && place.Status == 200 && await LiveThroughAsync(entry) == 2, $"groups: over: {name}: (two members have sent something)");
                var reply = await end(l, s, entry);
                check(reply.Status == 200 && !await LiveAsync(entry) && await LiveThroughAsync(entry) == 0, $"groups: over: {name}: the entry of the group is over, and those of its members with it ({reply})");
                check(!await ReadsAsync(s.W.Leader, l.W.Group) && !await ReadsAsync(s.Second, l.W.Group) && (await TakingPartAsync(l.W)).Count == 0, $"groups: over: {name}: nobody of it reads the large group any more");
                check(await CountAsync("SELECT COUNT(*) FROM app.registration r JOIN app.group_person p ON p.registration_id = r.id WHERE (p.registration_id = @e OR p.through_id = @e) AND r.withdrawn_at IS NULL;", ("@e", entry)) == 0
                    && await CountAsync("SELECT COUNT(*) FROM app.group_agreement a JOIN app.group_person p ON p.registration_id = a.registration_id AND p.through_id = @e WHERE a.agreed = 0;", ("@e", entry)) == 2,
                    $"groups: over: {name}: the answers are marked as withdrawn, the log says when");
                var list = await GetAsync($"/workspace/area/{l.W.Group}/entry/people", l.W.Leader);
                check(list.Json.GetProperty("through").GetProperty("left").EnumerateArray().Any(x => x.GetProperty("registrationId").GetString() == T(entry)), $"groups: over: {name}: the large group reads that a group has gone");
                if (!told) continue;
                var going = await GoingAsync(s, s.One);
                check(going.GetProperty("going").GetArrayLength() == 0 && going.GetProperty("ended")[0].GetProperty("sent").GetBoolean() && !(await GoingAsync(s, s.Two)).GetProperty("ended")[0].GetProperty("sent").GetBoolean(),
                    $"groups: over: {name}: the members read it, and who sent something reads that too");
                await RefusedAsync($"groups: over: {name}: sending afterwards", async () => await PostAsync($"/area/{s.W.Group}/going/{entry}/nothing", s.One, new { version = 1, roleId = T(s.One.Person.Id) }), "ended", 404);
            }

            /* It goes out and comes back: what is over is not told beside it. */
            var (big, small) = (await LargeAsync(), await SmallAsync());
            var first = await GoesInAsync(big, small);
            check((await PostAsync($"/area/{big.W.Group}/entry/leave", small.One, new { registrationId = T(first) })).Status == 404, "groups: over: a member does not take the group out");
            check((await PostAsync($"/area/{big.W.Group}/entry/leave", small.W.Leader, new { registrationId = T(first) })).Status == 200, "groups: over: (out)");
            var second = await GoesInAsync(big, small);
            var now2 = await GoingAsync(small, small.One);
            check(now2.GetProperty("going").GetArrayLength() == 1 && now2.GetProperty("ended").GetArrayLength() == 0, "groups: over: and in again, with a new entry");

            /* One member: out of the small group, or put aside by the large one. What somebody has in the large group themselves is not touched. */
            var x = small.One;
            var own = await PostAsync($"/area/{big.W.Group}/entry", x, (await ComingAsync(big.W, x, await LinkAsync(big.W, big.W.Member, asks: true))).Body);
            check(own.Status == 200 && await ReadsAsync(x, big.W.Group), $"groups: one member: enters the large group themselves too ({own})");
            await ExecAsync("INSERT INTO app.area_member_name (area_id, role_id, name_sealed, epoch, set_by_role_id, updated_at) VALUES (@g, @r, @b, 1, @r, @now);", ("@g", big.W.Group), ("@r", x.Person.Id), ("@b", Blob), ("@now", now));
            var sent = await SendsAsync(big, small, second, x);
            check(sent.Status == 200, $"groups: one member: and sends what the group is asked for ({sent})");
            check(await CountAsync("SELECT COUNT(*) FROM app.area_member_name WHERE area_id = @g AND role_id = @r;", ("@g", big.W.Group), ("@r", x.Person.Id)) == 1, "groups: one member: … which says nothing about the name they have there themselves");
            var through = await RegistrationAsync(second, x.Person.Id);
            check((await PostAsync($"/area/{big.W.Group}/entry/leave", x, new { registrationId = T(through) })).Status == 404, "groups: one member: what was sent is no entry one leaves the large group with");
            check((await PostAsync($"/workspace/registration/{through}/hide", big.W.Leader, new { hidden = true })).Status == 200 && await ReadsAsync(x, big.W.Group) && await LiveThroughAsync(second) == 0,
                "groups: one member: what they sent is put aside, their own place in the large group stays");
            check((await GoingAsync(small, x)).GetProperty("going")[0].GetProperty("mine")[0].GetProperty("state").GetString() == "gone", "groups: one member: … and they read that it is not there any more");
            check((await SendsAsync(big, small, second, x)).Status == 200 && (await SendsAsync(big, small, second, small.Two)).Status == 200, "groups: one member: (sent again)");
            await PlaceSendsAsync(big, small, second);
            var out1 = await SendAsync(HttpMethod.Delete, $"/workspace/roles/{small.W.Member.Id}/holders/{small.Two.Person.Id}", small.W.Leader,
                act: Act(small.W.Leader, small.W.Member, "drop-holder", small.W.Member.Id, Roles.ActSubject.Drop(small.Two.Person.Id, null)));
            check(out1.Status == 200 && await LiveThroughAsync(second) == 2 && await CountAsync("SELECT COUNT(*) FROM app.group_through WHERE member_id = @m;", ("@m", small.Two.Person.Id)) == 0,
                $"groups: one member: whoever is taken out of the small group has nothing in the large one ({out1})");
            var out2 = await PostAsync($"/workspace/seat/{small.Place}/revoke", small.W.Leader, new { });
            check(out2.Status == 200 && await LiveThroughAsync(second) == 1, $"groups: one member: the same for a personal link that is taken back ({out2})");
            check(await LiveAsync(second) && await ReadsAsync(small.W.Leader, big.W.Group), "groups: one member: the group itself is in as before");

            /* A described small group: whoever leaves it through its own entrance. */
            var (l2, s2) = (await LargeAsync(), await SmallAsync(described: true));
            var e2 = await GoesInAsync(l2, s2);
            check((await SendsAsync(l2, s2, e2, s2.One)).Status == 200 && (await PlaceSendsAsync(l2, s2, e2)).Status == 200, "groups: a described small group: its members send too");
            var extra = await RoleAsync();
            await HoldsAsync(s2.W.Leader.Person.Id, extra.Id);
            await HoldsAsync(s2.One.Person.Id, extra.Id);
            var lost = await SendAsync(HttpMethod.Delete, $"/workspace/roles/{extra.Id}/holders/{s2.One.Person.Id}", s2.W.Leader,
                act: Act(s2.W.Leader, extra, "drop-holder", extra.Id, Roles.ActSubject.Drop(s2.One.Person.Id, null)));
            check(lost.Status == 200 && await LiveThroughAsync(e2) == 2, $"groups: a described small group: a member who loses some other role keeps what they sent ({lost})");
            var mine = (await GetAsync($"/area/{s2.W.Group}/entry", s2.One)).Json.GetProperty("mine")[0].GetProperty("registrationId").GetString();
            check((await PostAsync($"/area/{s2.W.Group}/entry/leave", s2.One, new { registrationId = mine })).Status == 200 && await LiveThroughAsync(e2) == 1, "groups: a described small group: whoever leaves it is out of the large one as well");
            var portal = (await GetAsync($"/seat/{s2.PlaceToken}/entry/{s2.W.Group}", null)).Json.GetProperty("mine")[0].GetProperty("registrationId").GetString();
            check((await PostAsync($"/seat/{s2.PlaceToken}/entry/{s2.W.Group}/leave", null, new { registrationId = portal })).Status == 200 && await LiveThroughAsync(e2) == 0, "groups: a described small group: a personal link too");
        }

        /// <summary>A question that reads differently is news for the members as well. Each answers it alone: sends again, takes back, or leaves it as it is.</summary>
        private async Task NewsAsync(Large l, Small s, Guid entry, Func<Task<List<string>>> answered)
        {
            string Day(int days) => DateTime.UtcNow.AddDays(days).ToString("yyyy-MM-dd");
            Dictionary<string, object?> With(Dictionary<string, object?> e, string key, object? value) { if ((string?)e["id"] == T(l.W.Name)) e[key] = value; return e; }
            async Task<JsonElement> SaidAsync(Actor who) => (await GoingAsync(s, who)).GetProperty("going")[0].GetProperty("mine")[0];
            async Task KeepAsync(Actor who, string? stamp = null, int status = 200)
            {
                var going = (await GoingAsync(s, who)).GetProperty("going")[0];
                var reply = await PostAsync($"/area/{s.W.Group}/going/{entry}/keep", who, new { version = going.GetProperty("version").GetInt32(), stamp = stamp ?? going.GetProperty("stamp").GetString(), roleId = T(who.Person.Id) });
                if (reply.Status != status) throw new InvalidOperationException($"keeping: {reply}");
            }
            if ((await SendsAsync(l, s, entry, s.One, answers: [l.W.Name])).Status != 200) throw new InvalidOperationException("setup: a member sends once more");
            var before = await SaidAsync(s.One);

            foreach (var (what, change) in new (string, Func<Dictionary<string, object?>, Dictionary<string, object?>>)[]
                { ("another purpose", e => With(With(e, "purpose", "for something else"), "until", Day(10))), ("a sooner day", e => With(With(e, "purpose", "for something else"), "until", Day(5))),
                  ("a later day", e => With(With(e, "purpose", "for something else"), "until", Day(20))) })
            {
                if ((await PublishGroupsAsync(l, "both", [l.W.Name], change: change)).Error is { } wrong) throw new InvalidOperationException($"{what}: {wrong}");
                var (one, two) = (await SaidAsync(s.One), await SaidAsync(s.Two));
                var news = what != "a sooner day";
                check(one.GetProperty("again").GetBoolean() == news && (!news || two.GetProperty("again").GetBoolean()) && NewsIn(one).SequenceEqual(what == "another purpose" ? ["purpose"] : news ? ["until"] : [])
                    && (!news || Texts(one.GetProperty("news"), what == "another purpose" ? "purpose" : "until").SequenceEqual([T(l.W.Name)])), $"groups: members: {what}: {(news ? "news for whoever sent something and whoever did not" : "nobody is asked again")} ({one})");
                if (!news) continue;
                check((await answered()).Count == 0, $"groups: members: {what}: whoever leads their group cannot tell the two apart");
                await RefusedAsync($"groups: members: {what}: keeping without having read it", async () => await PostAsync($"/area/{s.W.Group}/going/{entry}/keep", s.One, new { version = 1, stamp = "x", roleId = T(s.One.Person.Id) }), "changed");
                await RefusedAsync($"groups: members: {what}: whoever leads the group keeps it for a member", () => PostAsync($"/area/{s.W.Group}/going/{entry}/keep", s.W.Leader, new { version = 1, stamp = "x", roleId = T(s.One.Person.Id) }), null, 403);
                await RefusedAsync($"groups: members: {what}: keeping what was never sent", () => PostAsync($"/area/{s.W.Group}/going/{entry}/keep", s.Two, new { version = 1, stamp = "x", roleId = T(s.Two.Person.Id) }), "gone");
                await KeepAsync(s.One);
                var after = await SaidAsync(s.One);
                check(!after.GetProperty("again").GetBoolean() && after.GetProperty("at").GetString() == before.GetProperty("at").GetString() && after.GetProperty("seatId").GetString() == before.GetProperty("seatId").GetString()
                    && (await answered()).SequenceEqual([T(s.One.Person.Id)]), $"groups: members: {what}: read and left as it is: what was sent is the same, and one is asked no more ({after})");
            }

            /* Who answers for the data over there, without a new description. The same for both: somebody sent something, somebody else did not. */
            check((await NothingAsync(l, s, entry, s.Two)).Status == 200 && (await answered()).Count == 2, "groups: members: (both have answered)");
            var old = await MarkAsync(l.W.Group);
            await ExecAsync("""
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) SELECT c.id, 2, N'Verein Neu', @now FROM app.data_controller c WHERE c.home_area_id = @g;
                UPDATE app.data_controller SET current_version = 2 WHERE home_area_id = @g;
                """, ("@g", l.W.Group), ("@now", now));
            foreach (var (name, who) in new[] { ("whoever sent something", s.One), ("whoever did not", s.Two) })
                check(await SaidAsync(who) is var told && told.GetProperty("again").GetBoolean() && NewsIn(told).SequenceEqual(["controller"]), $"groups: members: somebody else answers for the data: news for {name} ({told})");
            check((await answered()).Count == 0, "groups: members: … and whoever leads their group cannot tell the two apart");
            check((await NothingAsync(l, s, entry, s.Two, old)).Status == 200 && (await SaidAsync(s.Two)).GetProperty("again").GetBoolean(), "groups: members: … a no from an older page: told again");
            check((await NothingAsync(l, s, entry, s.Two)).Status == 200 && !(await SaidAsync(s.Two)).GetProperty("again").GetBoolean(), "groups: members: … a no after reading it: told once");
            await KeepAsync(s.One);
            check(!(await SaidAsync(s.One)).GetProperty("again").GetBoolean() && (await answered()).Count == 2, "groups: members: … keeping what was sent after reading it: told once");
        }

        /// <summary>The first page of a link, as this account or nobody reads it.</summary>
        private Task<Reply> SeenAsync(Link of, Actor? who) => GetAsync($"/invite/{B(SHA256.HashData(of.Proof))}", who);

        private Task EndLinkAsync(Link link) => ExecAsync("""
            UPDATE app.role SET revoked_at = @now WHERE id = (SELECT role_id FROM app.invitation WHERE id = @id);
            UPDATE app.invitation SET revoked_at = @now WHERE id = @id;
            """, ("@now", now), ("@id", link.Id));

        /// <summary>What of the news says something.</summary>
        private static List<string> NewsIn(JsonElement said) =>
            [.. said.GetProperty("news").EnumerateObject().Where(p => p.Value.ValueKind == JsonValueKind.Array ? p.Value.GetArrayLength() > 0 : p.Value.GetBoolean()).Select(p => p.Name)];

        /// <summary>Who answers for the data of a group, as a page sends it back that has shown it.</summary>
        private Task<string> MarkAsync(Guid group) => TextAsync("SELECT LOWER(CONCAT(id, N':', current_version)) FROM app.data_controller WHERE home_area_id = @g;", ("@g", group));

        private async Task<Reply> NothingAsync(Large l, Small s, Guid entry, Actor who, string? controller = null) =>
            await PostAsync($"/area/{s.W.Group}/going/{entry}/nothing", who, new { version = (await GoingAsync(s, who)).GetProperty("going")[0].GetProperty("version").GetInt32(), roleId = T(who.Person.Id), controller = controller ?? await MarkAsync(l.W.Group) });

        /// <summary>The role a group is here with reads no protected part, in one move or in two; a person who leads that group may.</summary>
        private async Task NoPartAsync()
        {
            var (l, s) = (await LargeAsync(), await SmallAsync());
            await GoesInAsync(l, s);
            var helpers = await RoleAsync();
            await RefusedAsync("groups: parts: a role the description does not name as a reader", () => PostAsync($"/workspace/area/{l.W.Person}/grant", l.W.Leader, Grant(l.W.Person, l.W.Leader.Person, s.W.Admins.Id, "read")), "reader");
            /* Even if the description names them. */
            await ExecAsync("UPDATE app.group_entry_version SET doc = REPLACE(doc, @from, @to) WHERE area_id = @g;", ("@g", l.W.Group), ("@from", $"\"{T(l.W.Leader.Person.Id)}\""),
                ("@to", string.Join(",", new[] { l.W.Leader.Person.Id, s.W.Admins.Id, helpers.Id, s.Second.Person.Id }.Select(r => $"\"{T(r)}\""))));
            foreach (var (name, part) in new[] { ("person", l.W.Person), ("leaders", l.W.Leaders) })
                await RefusedAsync($"groups: parts: the role a group is here with gets the part {name}", () => PostAsync($"/workspace/area/{part}/grant", l.W.Leader, Grant(part, l.W.Leader.Person, s.W.Admins.Id, "read")), "partStays");
            await HoldsAsync(l.W.Leader.Person.Id, helpers.Id);
            await HoldsAsync(s.W.Admins.Id, helpers.Id);
            await RefusedAsync("groups: parts: … or a role it holds gets it", () => PostAsync($"/workspace/area/{l.W.Person}/grant", l.W.Leader, Grant(l.W.Person, l.W.Leader.Person, helpers.Id, "read")), "partStays");
            var readers = await RoleAsync();
            await HoldsAsync(s.W.Leader.Person.Id, readers.Id);
            await MemberAsync(readers.Id, l.W.Person, "read");
            await RefusedAsync("groups: parts: … or it gets a role that reads one", () => AddHolderAsync(s.W.Leader, s.W.Admins, readers), "partStays");
            check((await PostAsync($"/workspace/area/{l.W.Person}/grant", l.W.Leader, Grant(l.W.Person, l.W.Leader.Person, s.Second.Person.Id, "read"))).Status == 200, "groups: parts: a person who leads that group may get it, for themselves");

            var (l2, s2) = (await LargeAsync(), await SmallAsync());
            await MemberAsync(s2.W.Admins.Id, l2.W.Leaders, "read");
            var way = await LinkAsync(l2.W, l2.W.Member, asks: true);
            await RefusedAsync("groups: parts: a role that reads one already brings no group in", () => GroupEntersAsync(l2, s2, way), "partStays");
        }

        private async Task<Guid> RegistrationAsync(Guid entry, Guid person)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SELECT registration_id FROM app.group_person WHERE through_id = @e AND role_id = @r AND ended_at IS NULL;", c);
            cmd.Parameters.AddWithValue("@e", entry);
            cmd.Parameters.AddWithValue("@r", person);
            return (Guid)(await cmd.ExecuteScalarAsync())!;
        }

        private async Task PurgeAsync(params Guid[] areas)
        {
            await using var c = await OpenAsync();
            await using var tx = (SqlTransaction)await c.BeginTransactionAsync();
            await AreaPurge.PrepareAsync(c, tx, default);
            foreach (var area in areas)
            {
                await using var cmd = new SqlCommand("INSERT INTO #dead (id) VALUES (@a);", c, tx);
                cmd.Parameters.AddWithValue("@a", area);
                await cmd.ExecuteNonQueryAsync();
            }
            await AreaPurge.AreasAsync(c, tx, DateTimeOffset.UtcNow, new AreaPurge.Leftovers(), default);
            await tx.CommitAsync();
        }

        /// <summary>A newer description shows less: the name of a person and the name of a group are two things, and a member who sends has given none here.</summary>
        private async Task HiddenLaterAsync()
        {
            var (l, s) = (await LargeAsync(), await SmallAsync());
            var link = await LinkAsync(l.W, l.W.Member, asks: true);
            var single = await ActorAsync("single");
            if ((await EnterAsync(l.W, single, link)) is { Status: not 200 } no) throw new InvalidOperationException($"setup: a person in the large group: {no}");
            var entry = await GoesInAsync(l, s);
            if ((await SendsAsync(l, s, entry, s.One)).Status != 200) throw new InvalidOperationException("setup: a member sends");
            async Task NamesAsync()
            {
                foreach (var role in new[] { single.Person.Id, s.W.Admins.Id, s.One.Person.Id })
                    await ExecAsync("DELETE FROM app.area_member_name WHERE area_id = @g AND role_id = @r; INSERT INTO app.area_member_name (area_id, role_id, name_sealed, epoch, set_by_role_id, updated_at) VALUES (@g, @r, @b, 1, @r, @now);",
                        ("@g", l.W.Group), ("@r", role), ("@b", Blob), ("@now", now));
            }
            async Task<string> LeftAsync()
            {
                var left = "";
                foreach (var (word, role) in new[] { ("person ", single.Person.Id), ("group ", s.W.Admins.Id), ("member ", s.One.Person.Id) })
                    if (await CountAsync("SELECT COUNT(*) FROM app.area_member_name WHERE area_id = @g AND role_id = @r;", ("@g", l.W.Group), ("@r", role)) == 1) left += word;
                return left;
            }
            Dictionary<string, object?> Hidden(Dictionary<string, object?> e, Guid id) { if ((string?)e["id"] == T(id)) e["shown"] = false; return e; }

            await NamesAsync();
            var one = await PublishGroupsAsync(l, "both", [l.W.Name, l.W.Food], change: e => Hidden(e, l.W.Name));
            var left = await LeftAsync();
            check(one.Error is null && left == "group member ", $"groups: hidden later: the name of a person goes, the name of the group and of a member who only sent stay ({one.Error}, {left})");
            if ((await PublishGroupsAsync(l, "both", [l.W.Name, l.W.Food])).Error is { } wrong) throw new InvalidOperationException(wrong);
            await NamesAsync();
            var two = await PublishGroupsAsync(l, "both", [l.W.Name, l.W.Food], change: e => Hidden(e, l.GroupName));
            left = await LeftAsync();
            check(two.Error is null && left == "person member ", $"groups: hidden later: the name of the group goes, that of a person stays ({two.Error}, {left})");
        }

        /* -- 5. What was there before ----------------------------------------------------------------------------------------- */

        /// <summary>Communities and organisations: the role of one group stands in another group, without any entry. That goes on as it was.</summary>
        private async Task OlderWaysAsync()
        {
            var (parish, choir) = (await WorldAsync(new Kind("parish of old"), described: false), await SmallAsync());
            check((await GrantAsync(parish, choir.W.Member.Id)).Status == 200 && await ReadsAsync(choir.One, parish.Group), "groups: as before: a role of one group gets another group that describes nothing, with everybody in it");
            check((await GrantAsync(parish, choir.W.Admins.Id, "admin")).Status == 200 && await ReadsAsync(choir.Second, parish.Group), "groups: as before: also the role of its leaders, with the right to lead");
            await PublishAsync(parish);
            check(await ReadsAsync(choir.One, parish.Group) && await ReadsAsync(choir.Second, parish.Group), "groups: as before: a description published later takes nobody out");
            check((await GoingAsync(choir, choir.One)).GetProperty("going").GetArrayLength() == 0, "groups: as before: and nobody is told that their group \"goes\" there");
            check((await PostAsync($"/workspace/area/{choir.W.Group}/level", choir.W.Leader, Grant(choir.W.Group, choir.W.Leader.Person, choir.W.Admins.Id, "write", key: false))).Status == 200 && await ReadsAsync(choir.Second, parish.Group),
                "groups: as before: changing a right in the one takes nothing away in the other");
            var (described, other) = (await LargeAsync(), await SmallAsync());
            await RefusedAsync("groups: past the description: the role of a group as a member", () => GrantAsync(described.W, choir.W.Member.Id), "needsEntry");
            await RefusedAsync("groups: past the description: the role of its leaders", () => GrantAsync(described.W, other.W.Admins.Id), "needsEntry");
        }
    }
}
