using System.Security.Cryptography;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;

/// <summary>
/// 2027-01-01 (0170) — INSIDE A DESCRIBED GROUP (Entry.Agree.cs, Entry.Inside.cs): whom a participant sees by name, being asked once about
/// something new, one's own answers, the parts for whoever reads them, what is not needed any more, and an older group that gets its parts.
/// The scenario is the one of <c>GroupEnterChecks.cs</c>.
/// </summary>
internal static partial class GroupEnterChecks
{
    private sealed partial class Scenario
    {
        private async Task InsideAsync()
        {
            await MembersAsync();
            await AskedOnceAsync();
            await PartsReadAsync();
            await OverdueAsync();
            await PartsGivenAsync();
            await RingAsync();
            await PastAsync();
            await KeyAloneAsync();
            await HeldPersonsAsync();
            await LockFirstAsync();
            await TakenOutAsync();
            await NamedOnlyWhenAskedAsync();
            await AnswersAloneAsync();
            await RequestsAsync();
            await OnlyAdministratorsAsync();
            await EnvelopesAsync();
        }

        /// <summary>Tidying up the old envelopes of forms leaves those of the protected parts: more than one role reads there.</summary>
        private async Task EnvelopesAsync()
        {
            var w = await WorldAsync(new Kind("envelopes"));
            var (_, id) = await InAsync(w, await LinkAsync(w, w.Member, asks: true), "envelopes");
            Task<int> Left(string before) => CountAsync($"""
                BEGIN TRAN;
                UPDATE app.registration_value SET office_key_sealed = @b WHERE registration_id = @i;
                {before}
                {SignInOperator.EmptyForms}
                SELECT COUNT(*) FROM app.registration_value WHERE registration_id = @i AND wrapped_key IS NOT NULL;
                ROLLBACK;
                """, ("@b", Blob), ("@i", id), ("@r", w.Leader.Person.Id), ("@now", now));
            check(await Left("INSERT INTO app.intake_holder (area_id, role_id, private_key_sealed, made_at) SELECT area_id, @r, @b, @now FROM app.intake WHERE area_id IN (SELECT f.area_id FROM app.slug_field f JOIN app.registration_value v ON v.field_id = f.id WHERE v.registration_id = @i);") == 3, "envelopes: every reader of a protected part still opens the answers");
            check(await Left("") == 0, "envelopes: … an ordinary form is tidied up as before");
        }

        /// <summary>The others learn a name only from somebody who said yes to their name: not from before, not from a link, not from another yes.</summary>
        private async Task NamedOnlyWhenAskedAsync()
        {
            Task<int> Names(World w, Actor who) => CountAsync("SELECT COUNT(*) FROM app.area_member_name WHERE area_id = @g AND role_id = @r;", ("@g", w.Group), ("@r", who.Person.Id));
            Task<Reply> Name(World w, Actor who, Guid role) =>
                PostAsync($"/workspace/area/{w.Group}/names", who, new { roleId = T(role), nameSealed = Sealed(), epoch = 1, byRoleId = T(who.Person.Id) });

            var w = await WorldAsync(new Kind("names"));
            var link = await LinkAsync(w, w.Member, asks: true);
            foreach (var agreed in new[] { false, true })
            {
                var x = await ActorAsync("name before");
                await ExecAsync("INSERT INTO app.area_member_name (area_id, role_id, name_sealed, epoch, set_by_role_id, updated_at) VALUES (@g, @r, @b, 1, @r, @now);", ("@g", w.Group), ("@r", x.Person.Id), ("@b", Blob), ("@now", now));
                check((await EnterAsync(w, x, link, await ComingAsync(w, x, link, agreed: agreed))).Status == 200 && await Names(w, x) == (agreed ? 1 : 0), $"names: one from before the questions stays only with a yes ({agreed})");
            }

            var labelled = await LinkAsync(w, w.Member, asks: true);
            await ExecAsync("UPDATE app.invitation SET label = N'zz Anna Nowak' WHERE id = @i;", ("@i", labelled.Id));
            var quiet = await ComingAsync(w, null, labelled, agreed: false);
            check((await EnterAsync(w, null, labelled, quiet)).Status == 200, "names: setup: in by a link with a name on it");
            async Task<string?> Via(Guid seat) => (await GetAsync($"/workspace/chat/{w.Chat}", w.Leader)).Json.GetProperty("seats").EnumerateArray().Single(s => s.GetProperty("seatId").GetString() == T(seat)).GetProperty("via").GetString();
            check(await Via(quiet.Seat) is null, "names: the words on the link do not name whoever said no");
            var open = await ComingAsync(w, null, labelled);
            check((await EnterAsync(w, null, labelled, open)).Status == 200 && await Via(open.Seat) == "zz Anna Nowak", "names: … whoever said yes is shown with them as before");

            var other = await WorldAsync(new Kind("names other"), described: false);
            await PublishAsync(other, shown: [other.Food]);
            var way = await LinkAsync(other, other.Member, asks: true);
            var (y, id) = await InAsync(other, way, "name other");
            await RefusedAsync("names: a yes to something else is none to the name", () => Name(other, y, y.Person.Id), "agree");
            await RefusedAsync("names: … nor may the leader write it", () => Name(other, other.Leader, y.Person.Id), "agree");
            check(Texts((await GetAsync($"/workspace/chat/{other.Chat}", y)).Json, "unnamed").Contains(T(y.Person.Id)), "names: … and the conversation says so to their own browser");
            var version = await PublishAsync(other, "so that everybody knows who comes", [other.Food, other.Name]);
            await RefusedAsync("names: a text that shows the name now asks for a new yes", () => Name(other, y, y.Person.Id), "agree");
            var yes = await PostAsync($"/area/{other.Group}/entry/agree", y, new { registrationId = T(id), version, agreed = true });
            check(yes.Status == 200 && (await Name(other, y, y.Person.Id)).Status == 200, $"names: with that yes it is written ({yes})");
        }

        /// <summary>Somebody who helps to lead by now, or whose role leads elsewhere too: their answers can be deleted, and they stay.</summary>
        private async Task AnswersAloneAsync()
        {
            var w = await WorldAsync(new Kind("answers alone"));
            var (x, id) = await InAsync(w, await LinkAsync(w, w.Member, asks: true), "answers");
            await ExecAsync("UPDATE app.group_person SET shown_sealed = @b, shown_epoch = 1 WHERE registration_id = @i;", ("@b", Blob), ("@i", id));
            await HoldsAsync(x.Person.Id, w.Animators.Id);
            var gone = await PostAsync($"/workspace/registration/{id}/remove", w.Leader, new { });
            check(gone.Status == 200 && gone.Json.GetProperty("stays").GetBoolean() && !gone.Json.GetProperty("removed").GetBoolean() && gone.Json.GetProperty("values").GetInt32() == 3, $"answers alone: deleted, and the person stays ({gone})");
            check(await CountAsync("SELECT COUNT(*) FROM app.registration_value WHERE registration_id = @i;", ("@i", id)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.group_cleared WHERE registration_id = @i;", ("@i", id)) == 3
                && await CountAsync("SELECT COUNT(*) FROM app.group_person WHERE registration_id = @i AND ended_at IS NULL AND shown_sealed IS NULL;", ("@i", id)) == 1
                && await ReadsAsync(x, w.Group), "answers alone: nothing of them is left, they are noted as deleted, the entry goes on");
            var (y, idY) = await InAsync(w, await LinkAsync(w, w.Member, asks: true), "answers y");
            var all = await PostAsync($"/workspace/registration/{idY}/remove", w.Leader, new { });
            check(all.Status == 200 && all.Json.GetProperty("removed").GetBoolean() && !all.Json.GetProperty("stays").GetBoolean() && !await ReadsAsync(y, w.Group), $"answers alone: whoever is in by the questions only goes with them, as before ({all})");
        }

        /// <summary>Requests without an account fill neither the places of those with one, nor all of them from one address.</summary>
        private async Task RequestsAsync()
        {
            var w = await WorldAsync(new Kind("requests", Asking: "ask"));
            await ExecAsync($"""
                DECLARE @i int = 0;
                WHILE @i < {Entry.MaxNamelessWaiting}
                BEGIN
                    DECLARE @s uniqueidentifier = NEWID(), @r uniqueidentifier = NEWID();
                    INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@s, @p, CAST(NEWID() AS binary(16)) + CAST(NEWID() AS binary(16)), @b, 1, @now, @b);
                    INSERT INTO app.registration (id, part_id, submitted_at, access_id) VALUES (@r, @m, @now, @s);
                    INSERT INTO app.group_person (registration_id, area_id, access_id, version, asked_version, created_at) VALUES (@r, @g, @s, 1, 1, @now);
                    SET @i = @i + 1;
                END
                """, ("@p", w.Person), ("@b", Blob), ("@now", now), ("@m", w.Form), ("@g", w.Group));
            await RefusedAsync("requests: too many without an account", () => EnterAsync(w), "full", 429);
            var x = await ActorAsync("requests");
            var asked = await EnterAsync(w, x);
            check(asked.Status == 200, $"requests: whoever has an account still gets through ({asked})");
            check((await EnterAsync(w, null, await LinkAsync(w, w.Member, asks: true))).Status == 200, "requests: … and whoever has a link");

            string one = Guid.NewGuid().ToString("N"), two = Guid.NewGuid().ToString("N");
            for (var i = 1; i < Entry.MaxFromOneAddress; i++) if (Entry.AskedTooMuch(one, now, count: true)) check(false, "requests: too early");
            check(!Entry.AskedTooMuch(one, now) && Entry.AskedTooMuch(one, now, count: true) && Entry.AskedTooMuch(one, now), $"requests: one address asks {Entry.MaxFromOneAddress} times in an hour");
            check(!Entry.AskedTooMuch(two, now) && !Entry.AskedTooMuch(one, now.AddMinutes(61)), "requests: another address is not touched by it, and after an hour it may again");
            var v = await WorldAsync(new Kind("requests address", Asking: "ask"));
            foreach (var home in new[] { "127.0.0.1", "::ffff:127.0.0.1" })
                for (var i = 0; i < Entry.MaxFromOneAddress; i++) Entry.AskedTooMuch($"{v.Group:N}:{home}", now, count: true);
            await RefusedAsync("requests: from this address there were too many", () => EnterAsync(v), "address", 429);
            check((await EnterAsync(v, await ActorAsync("requests v"))).Status == 200, "requests: with an account the address does not matter");
        }

        /// <summary>Without the questions only an administrator lets somebody in: as a certificate, as a holder, by a link or by a form.</summary>
        private async Task OnlyAdministratorsAsync()
        {
            var w = await WorldAsync(new Kind("only administrators"));
            var helper = await ActorAsync("co-leader");
            foreach (var word in new[] { "read", "write", "certify" }) await MemberAsync(helper.Person.Id, w.Group, word);
            var x = await ActorAsync("unasked");
            await RefusedAsync("administrators: somebody who may write and let people in gives the right to write", () => GrantAsync(w, x.Person.Id, "write", by: helper), "adminOnly");
            await RefusedAsync("administrators: … or to read", () => GrantAsync(w, x.Person.Id, by: helper), "needsEntry");
            check((await GrantAsync(w, x.Person.Id, "write")).Status == 200, "administrators: an administrator does");

            await RefusedAsync("administrators: a further holder of a role that helps to lead", () => AddHolderAsync(w.Animator, w.Animator.Second, w.Animators), "adminOnly");
            check((await AddHolderAsync(w.Leader, w.Leader.Second, w.Admins)).Status == 200, "administrators: … an administrator gives it");
            async Task<Reply> Invite(Actor who, Key gives)
            {
                var made = new Link(Guid.NewGuid(), await RoleAsync(), RandomNumberGenerator.GetBytes(32));
                await HoldsAsync(made.Role.Id, gives.Id);
                await HoldsAsync(who.Person.Id, made.Role.Id);
                return await PostAsync("/workspace/invites", who, new
                {
                    invitationId = T(made.Id), roleId = T(made.Role.Id), tokenSha256 = B(SHA256.HashData(made.Proof)), sealedRoleKey = Sealed(), capability = "read",
                    act = Act(who, made.Role, "make-link", made.Role.Id, Roles.ActSubject.Invite(made.Id))
                });
            }
            var link = await Invite(w.Animator, w.Animators);
            check(link.Status == 409 && link.Code == "adminOnly", $"administrators: a link that helps to lead ({link})");
            check((await Invite(w.Leader, w.Animators)).Status == 200, "administrators: … an administrator makes it");
            var form = await OtherFormAsync(w);
            await MemberAsync(w.Animator.Person.Id, w.Group, "write");
            await RefusedAsync("administrators: a form that gives a role that helps to lead", () => PostAsync($"/workspace/part/{form}/members/role", w.Animator, new { roleIds = new[] { T(w.Animators.Id) } }), "adminOnly");
            var plain = await WorldAsync(new Kind("only administrators plain"), described: false);
            check((await AddHolderAsync(plain.Animator, plain.Animator.Second, plain.Animators)).Status == 200, "administrators: in a group that asks nothing it stays as it was");

            /* A link that has ended says so, also when the group takes nobody in at the moment. */
            var ended = await LinkAsync(w, w.Member, asks: true);
            var coming = await ComingAsync(w, null, ended);
            await ExecAsync("UPDATE app.invitation SET revoked_at = @now WHERE id = @i; UPDATE app.module SET closed_at = @now WHERE id = @m;", ("@now", now), ("@i", ended.Id), ("@m", w.Form));
            await RefusedAsync("links: one taken back is said to have ended, not the group to be closed", () => EnterAsync(w, null, ended, coming), null, 410);
        }

        /// <summary>
        /// Whoever holds a person reads what that person reads, and is somebody else: so a person who is in a described group is given to nobody
        /// who was not asked, and a person somebody else holds does not enter for both.
        /// </summary>
        private async Task HeldPersonsAsync()
        {
            var w = await WorldAsync(new Kind("held persons"));
            var link = await LinkAsync(w, w.Member, asks: true);
            var (x, _) = await InAsync(w, link, "held");
            var role = await RoleAsync();
            await HoldsAsync(x.Second.Id, role.Id);
            await RefusedAsync("held person: a role of another person", () => AddHolderAsync(x, role, x.Person), "needsEntry");
            await RefusedAsync("held person: another person", () => AddHolderAsync(x, x.Second, x.Person), "needsEntry");

            /* A link to that person: the new one asks, one that does not is refused at the door. */
            var made = new Link(Guid.NewGuid(), await RoleAsync(), RandomNumberGenerator.GetBytes(32));
            await HoldsAsync(made.Role.Id, x.Person.Id);
            await HoldsAsync(x.Second.Id, made.Role.Id);
            var asks = await PostAsync("/workspace/invites", x, new
            {
                invitationId = T(made.Id), roleId = T(made.Role.Id), tokenSha256 = B(SHA256.HashData(made.Proof)), sealedRoleKey = Sealed(), capability = "read",
                act = Act(x, made.Role, "make-link", made.Role.Id, Roles.ActSubject.Invite(made.Id))
            });
            check(asks.Status == 200 && asks.Json.GetProperty("asks").GetBoolean(), $"held person: a link that gives this person leads to the questions ({asks})");
            var (y, old) = (await ActorAsync("held stranger"), await LinkAsync(w, x.Person, asks: false));
            await RefusedAsync("held person: an older link to them, put into an account", () => RedeemAsync(y, old), "needsEntry");
            await RefusedAsync("held person: an older link to them, to introduce oneself", () => IntroduceAsync(w, old), "needsEntry");
            var own = await LinkAsync(w, w.Member, asks: false);
            await ExecAsync("UPDATE app.invitation SET role_id = @p WHERE id = @i;", ("@p", x.Person.Id), ("@i", own.Id));
            check((await TakingPartAsync(w)).Contains(("link", own.Id)), "held person: a link of the person itself is seen");
            var place = await PlaceAsync(w.Leaders);
            await ExecAsync("INSERT INTO app.access_role (access_id, role_id, granted_at) VALUES (@s, @r, @now);", ("@s", place), ("@r", x.Person.Id), ("@now", now));
            check((await TakingPartAsync(w)).Contains(("place", place)), "held person: a personal link that was given the person is seen");
            var form = await OtherFormAsync(w, null, await PlaceAsync(w.Leaders));
            await ExecAsync("INSERT INTO app.module_role (module_id, role_id, position, created_at) VALUES (@m, @r, 0, @now);", ("@m", form), ("@r", x.Person.Id), ("@now", now));
            await RefusedAsync("held person: a form that gives the person", () => PostAsync($"/workspace/part/{form}/members/enroll", w.Leader, new { }), "needsEntry");

            /* The same person in one more account. The other account is in the group itself, and is refused all the same: it would stay when its own entry ends. */
            var (z, _) = await InAsync(w, link, "held second");
            var (u, _) = await InAsync(w, link, "held owner");
            await HoldsAsync(z.Person.Id, u.Person.Id);
            await RefusedAsync("held person: one more account", () => AddHolderAsync(z, z.Root, u.Person), "needsEntry");
            var free = await ActorAsync("held free");
            await HoldsAsync(z.Person.Id, free.Person.Id);
            var given = await AddHolderAsync(z, z.Root, free.Person);
            check(given.Status == 200, $"held person: a person who is in no such group goes into a second account as before ({given})");

            /* Whoever leads may hand on their own person to a person: they are not asked either. To a role they may not (PartHoldersAsync). */
            var hand = await RoleAsync();
            await HoldsAsync(w.Leader.Second.Id, hand.Id);
            await RefusedAsync("held person: whoever reads the answers does not hand on their person to a role", () => AddHolderAsync(w.Leader, hand, w.Leader.Person), "partStays");
            var led = await AddHolderAsync(w.Leader, w.Leader.Second, w.Leader.Person);
            check(led.Status == 200, $"held person: whoever leads is not in it by questions, and gives as before ({led})");

            /* Held by somebody else already, before entering: not for both. Another person of the same account enters. */
            var (a, b) = (await ActorAsync("held a"), await ActorAsync("held b"));
            await HoldsAsync(b.Person.Id, a.Person.Id);
            var both = await ComingAsync(w, a, link);
            await RefusedAsync("held person: entering for two", () => EnterAsync(w, a, link, both), "shared");
            var c = await ActorAsync("held c");
            var before = await LinkAsync(w, w.Member, asks: false);
            await ExecAsync("UPDATE app.invitation SET role_id = @p WHERE id = @i;", ("@p", c.Person.Id), ("@i", before.Id));
            await RefusedAsync("held person: entering while a link gives the person away", async () => await EnterAsync(w, c, link), "shared");

            /* Whoever is in only through a person goes with them. */
            var (one, first) = await InAsync(w, link, "held one");
            var (two, second) = await InAsync(w, link, "held two");
            await ExecAsync("UPDATE app.role_edge SET revoked_at = @now WHERE from_role_id = @r;", ("@r", two.Person.Id), ("@now", now));
            await HoldsAsync(two.Person.Id, one.Person.Id);
            check((await PostAsync($"/area/{w.Group}/entry/leave", one, new { registrationId = T(first) })).Status == 200
                && await CountAsync("SELECT COUNT(*) FROM app.group_person WHERE registration_id IN (@a, @b) AND ended_at IS NULL;", ("@a", first), ("@b", second)) == 0, "held person: with a person who leaves goes whoever was in only through them");
        }

        /// <summary>
        /// Forms that give a role and entrances, all at the same moment: everybody gets through. Each of them waits for the lock before it has
        /// written anything, so no two of them wait for each other.
        /// </summary>
        private async Task LockFirstAsync()
        {
            const int each = 20;
            var w = await WorldAsync(new Kind("lock first"));
            var (link, role) = (await LinkAsync(w, w.Member, asks: true, max: 500), await RoleAsync());
            var form = await OtherFormAsync(w, role);
            var field = await IdAsync("SELECT id FROM app.slug_field WHERE part_id = @m;", ("@m", form));
            var tokens = new List<(string Token, Guid Seat)>();
            for (var i = 0; i < each; i++)
            {
                var (token, seat) = (B(RandomNumberGenerator.GetBytes(32)), await PlaceAsync(w.Group));
                await ExecAsync("UPDATE app.access SET token_sha256 = @t WHERE id = @s;", ("@t", Token.HashSecret(token)), ("@s", seat));
                tokens.Add((token, seat));
            }
            var coming = new List<Coming>();
            for (var i = 0; i < each; i++) coming.Add(await ComingAsync(w, null, link));

            var watch = System.Diagnostics.Stopwatch.StartNew();
            var sends = tokens.Select(t => PostAsync($"/form/{form}/submit", null, new { seatToken = t.Token, values = new[] { new { fieldId = T(field), @sealed = Sealed(), wrappedKey = Sealed(384) } } }));
            var enters = coming.Select(c => EnterAsync(w, null, link, c));
            var all = await Task.WhenAll(sends.Zip(enters, (s, e) => new[] { s, e }).SelectMany(p => p).ToArray());
            watch.Stop();
            var through = all.Count(r => r.Status == 200);
            check(through == 2 * each, $"at the same moment: {each} forms that give a role and {each} entrances ({through} of {2 * each} through; {all.FirstOrDefault(r => r.Status != 200)})");
            Console.WriteLine($"GroupEnterChecks: {each} forms and {each} entrances at once in {watch.ElapsedMilliseconds} ms.");
            check(await CountAsync("SELECT COUNT(*) FROM app.access_role WHERE role_id = @r;", ("@r", role.Id)) == each, "at the same moment: each of these forms gave its role");
        }

        /// <summary>A role is taken out of the group: whoever was in through it alone is out, their entry ends, and their name goes.</summary>
        private async Task TakenOutAsync()
        {
            var w = await WorldAsync(new Kind("taken out", Parents: true));
            var link = await LinkAsync(w, w.Member, asks: true);
            var ((x, idX), (y, idY)) = (await InAsync(w, link, "taken x"), await InAsync(w, link, "taken y"));
            await HoldsAsync(y.Person.Id, w.Parent.Id);
            var place = await ComingAsync(w, null, link);
            var idP = Guid.Parse((await EnterAsync(w, null, link, place)).Json.GetProperty("registrationId").GetString()!);
            await ExecAsync("INSERT INTO app.area_member_name (area_id, role_id, name_sealed, epoch, set_by_role_id, updated_at) VALUES (@g, @r, @b, 1, @r, @now);", ("@g", w.Group), ("@r", x.Person.Id), ("@b", Blob), ("@now", now));
            var taken = await PostAsync($"/workspace/area/{w.Group}/drop", w.Leader, new { roleId = T(w.Member.Id) });
            check(taken.Status == 200, $"taken out: the role leaves the group ({taken})");
            Task<int> Alive(Guid id) => CountAsync("SELECT COUNT(*) FROM app.group_person WHERE registration_id = @i AND ended_at IS NULL;", ("@i", id));
            check(await Alive(idX) == 0 && await Alive(idP) == 0 && await Alive(idY) == 1, "taken out: who was in through it is out, with an account or a personal link; who has another role stays");
            check(await CountAsync("SELECT COUNT(*) FROM app.area_member_name WHERE area_id = @g AND role_id = @r;", ("@g", w.Group), ("@r", x.Person.Id)) == 0, "taken out: no name stays behind");
        }

        /// <summary>
        /// The key alone, for a class that learns with a world (<c>Area.GuestAsync</c>): a described group and a protected part give it to nobody,
        /// and where it was given before the group asked anything, the overview says so and counts these people apart.
        /// </summary>
        private async Task KeyAloneAsync()
        {
            object Key(World w, Guid role) => new { roleId = T(role), epoch = 1, wrappedKey = Sealed(), issuerRoleId = T(w.Leader.Person.Id) };
            Task<int> Given(Guid area) => CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'shared_view' AND key_ref = @a AND destroyed_at IS NULL;", ("@a", area));
            var pupils = await RoleAsync();
            var pupil = await ActorAsync("key pupil");
            await HoldsAsync(pupil.Person.Id, pupils.Id);

            var asks = await WorldAsync(new Kind("key asks"));
            foreach (var area in new[] { asks.Group, asks.Person, asks.Leaders })
            {
                await RefusedAsync("key alone: a group that asks, and its parts", () => PostAsync($"/workspace/area/{area}/guest", asks.Leader, Key(asks, pupils.Id)), "keepsKey");
                check(await Given(area) == 0, "key alone: nothing was given");
            }

            var older = await WorldAsync(new Kind("key older"), described: false);
            await RefusedAsync("key alone: a part of a group that asks nothing yet", () => PostAsync($"/workspace/area/{older.Person}/guest", older.Leader, Key(older, pupils.Id)), "keepsKey");
            var first = await PostAsync($"/workspace/area/{older.Group}/guest", older.Leader, Key(older, pupils.Id));
            check(first.Status == 200 && await Given(older.Group) == 1, $"key alone: a group that asks nothing gives it as before ({first})");
            check(await PublishAsync(older) > 0, "key alone: setup: the group is described now");

            var place = (await GetAsync($"/area/{older.Group}/entry", older.Leader)).Json.GetProperty("places")[0];
            check(place.GetProperty("classes").GetInt32() == 1 && place.GetProperty("more").GetBoolean() && place.GetProperty("others").GetInt32() == 0, $"key alone: the overview names who learns there, apart from the group ({place})");
            var plain = (await GetAsync($"/area/{asks.Group}/entry", asks.Leader)).Json.GetProperty("places");
            check(plain.EnumerateArray().All(p => p.GetProperty("classes").ValueKind == JsonValueKind.Null), "key alone: without such a class nothing is said");
            foreach (var path in new[] { $"/area/{older.Group}/entry/members", $"/area/{older.Group}/entry/mine", $"/workspace/area/{older.Group}/entry/inside", $"/workspace/area/{older.Group}/members" })
                check((await GetAsync(path, pupil)).Status == 404, $"key alone: whoever only learns there reads nothing of the group ({path.Split('/')[^1]})");
            var members = place.GetProperty("members").GetInt32();
            await MemberAsync(pupil.Person.Id, older.Group, "read");
            place = (await GetAsync($"/area/{older.Group}/entry", older.Leader)).Json.GetProperty("places")[0];
            check(place.GetProperty("classes").GetInt32() == 0 && place.GetProperty("members").GetInt32() == members + 1, $"key alone: whoever belongs to the group as well is counted once ({place})");
        }

        /// <summary>Before describing: what still leads into the group past its questions.</summary>
        private async Task PastAsync()
        {
            var w = await WorldAsync(new Kind("past"), described: false);
            Link old = await LinkAsync(w, w.Member, asks: false), asking = await LinkAsync(w, w.Member, asks: true), elsewhere = await LinkAsync(w, await RoleAsync(), asks: false), leading = await LinkAsync(w, w.Admins, asks: false);
            var other = await RoleAsync();
            await HoldsAsync(w.Leader.Person.Id, other.Id);
            Guid gives = await OtherFormAsync(w, w.Member), harmless = await OtherFormAsync(w, other);
            await ExecAsync("INSERT INTO app.module_role (module_id, role_id, position, created_at) VALUES (@m, @r, 1, @now), (@f, @r, 0, @now);", ("@m", gives), ("@f", w.Form), ("@r", other.Id), ("@now", now));
            var reply = await GetAsync($"/workspace/area/{w.Group}/entry", w.Leader);
            check(reply.Status == 200, $"past: the settings ({reply})");
            var past = reply.Json.GetProperty("past");
            check(List(past, "links").Select(l => l.GetProperty("invitationId").GetString()).SequenceEqual([T(old.Id)]) && !past.ToString().Contains(T(asking.Id)) && !past.ToString().Contains(T(elsewhere.Id)), $"past: only the link that opens this group at once ({past})");
            check(!past.ToString().Contains(T(leading.Id)) && List(past, "links").All(l => l.GetProperty("mayAsk").GetBoolean()), $"past: a link that leads is without questions on purpose and is not in the list ({past})");
            var forms = List(past, "forms").ToDictionary(f => f.GetProperty("formId").GetString()!);
            check(forms.Count == 2 && !forms.ContainsKey(T(harmless)), "past: the form that gives a role of the group, and the one that is to ask the questions");
            check(Texts(forms[T(gives)], "keeps").SequenceEqual([T(other.Id)]) && Texts(forms[T(w.Form)], "keeps").Count == 0 && forms[T(w.Form)].GetProperty("asks").GetBoolean(), "past: the one keeps what leads elsewhere, the other keeps nothing");
            var kept = await PostAsync($"/workspace/part/{gives}/members/role", w.Leader, new { roleIds = Texts(forms[T(gives)], "keeps") });
            var none = await PostAsync($"/workspace/part/{w.Form}/members/role", w.Leader, new { roleIds = Array.Empty<string>() });
            var after = (await GetAsync($"/workspace/area/{w.Group}/entry", w.Leader)).Json.GetProperty("past");
            check(kept.Status == 200 && none.Status == 200 && List(after, "forms").Count == 0, $"past: ended with one press, nothing gives a role of the group any more ({kept}, {none}, {after})");
        }

        private async Task<(Actor Who, Guid Registration)> InAsync(World w, Link link, string name, bool agreed = true, Guid[]? without = null)
        {
            var who = await ActorAsync(name);
            var reply = await EnterAsync(w, who, link, await ComingAsync(w, who, link, agreed: agreed, without: without));
            if (reply.Status != 200) throw new InvalidOperationException($"setup: entering: {reply}");
            return (who, Guid.Parse(reply.Json.GetProperty("registrationId").GetString()!));
        }

        private static List<JsonElement> List(JsonElement of, string name) => [.. of.GetProperty(name).EnumerateArray()];
        private static List<string?> Texts(JsonElement of, string name) => [.. of.GetProperty(name).EnumerateArray().Select(x => x.GetString())];

        /* -- The others -------------------------------------------------------------------------------------------- */

        private async Task MembersAsync()
        {
            var w = await WorldAsync(new Kind("seen", Asking: "ask"));
            var link = await LinkAsync(w, w.Member, asks: true);
            var (yes, idYes) = await InAsync(w, link, "yes");
            var (no, _) = await InAsync(w, link, "no", agreed: false);
            var coming = await ComingAsync(w, null, link);
            var placeId = (await EnterAsync(w, null, link, coming)).Json.GetProperty("registrationId").GetString();
            var quiet = await ComingAsync(w, null, link, agreed: false);
            await EnterAsync(w, null, link, quiet);
            await NameAsync(w, yes, yes.Person, yes.Person.Id);
            await NameAsync(w, w.Leader, w.Leader.Person, w.Leader.Person.Id);
            check((await PostAsync($"/seat/{coming.Token}/entry/{w.Group}/shown", null, new { registrationId = placeId, nameSealed = Sealed(), shownSealed = Sealed(), epoch = 1 })).Status == 200, "others: a place writes name and what is shown");
            check((await PostAsync($"/area/{w.Group}/entry/shown", yes, new { registrationId = T(idYes), shownSealed = Sealed(), epoch = 1 })).Status == 200, "others: an account writes what is shown beside its name");
            var shy = await GetAsync($"/area/{w.Group}/entry/mine", no);
            await RefusedAsync("others: whoever did not agree shows nothing", () => PostAsync($"/area/{w.Group}/entry/shown", no, new { registrationId = shy.Json.GetProperty("entries")[0].GetProperty("registrationId").GetString(), shownSealed = Sealed(), epoch = 1 }), "agree");
            await RefusedAsync("others: nobody writes for somebody else", () => PostAsync($"/area/{w.Group}/entry/shown", no, new { registrationId = T(idYes), shownSealed = Sealed(), epoch = 1 }), null, 404);

            foreach (var (name, reply) in new[]
            {
                ("a participant", await GetAsync($"/area/{w.Group}/entry/members", yes)), ("the leader", await GetAsync($"/area/{w.Group}/entry/members", w.Leader)),
                ("a place", await GetAsync($"/seat/{coming.Token}/entry/{w.Group}/members", null))
            })
            {
                check(reply.Status == 200, $"others: {name} gets the list ({reply})");
                var lines = List(reply.Json, "people");
                check(lines.Count == 3 && lines.Count(l => l.GetProperty("leads").GetBoolean()) == 1 && lines.All(l => l.GetProperty("nameSealed").ValueKind == JsonValueKind.String)
                    && lines.Count(l => l.GetProperty("shownSealed").ValueKind == JsonValueKind.String) == 2, $"others: {name} sees who agreed and who leads, each by name ({reply})");
                check(!reply.Body.Contains(T(no.Person.Id)) && !reply.Body.Contains(T(quiet.Seat)), $"others: {name} is not told who did not agree");
                /* Leader, animator, two accounts, two places. */
                check(reply.Json.GetProperty("total").GetInt32() == 6, $"others: {name} is told how many people there are ({reply.Json.GetProperty("total")})");
            }
            var own = List((await GetAsync($"/area/{w.Group}/entry/members", no)).Json, "people").Single(l => l.GetProperty("me").GetBoolean());
            check(own.GetProperty("roleId").GetString() == T(no.Person.Id) && !own.GetProperty("agreed").GetBoolean() && own.GetProperty("nameSealed").ValueKind == JsonValueKind.Null, "others: whoever did not agree sees themselves, without a name for the others");

            /* Not in: another account, a link that asks, and a place that still waits. */
            var waits = await ComingAsync(w);
            var sent = await EnterAsync(w, null, null, waits);
            check(sent.Status == 200 && !sent.Json.GetProperty("letIn").GetBoolean(), $"others: somebody waits ({sent})");
            check((await GetAsync($"/seat/{waits.Token}/entry/{w.Group}/members", null)).Status == 404, "others: whoever still waits gets no names");
            check((await GetAsync($"/area/{w.Group}/entry/members", await ActorAsync("x"))).Status == 404 && (await GetAsync($"/area/{w.Group}/entry/members", null, link.Header)).Status is 401 or 404, "others: nobody from outside gets any");
            var plain = await WorldAsync(new Kind("plain"), described: false);
            check((await GetAsync($"/area/{plain.Group}/entry/members", plain.Leader)).Status == 404, "others: a group without a description has no such list");

            /* A new description that shows less: gone at once, for everybody. */
            await PublishDocAsync(w, shownName: false);
            var after = List((await GetAsync($"/area/{w.Group}/entry/members", yes)).Json, "people");
            check(after.Where(l => !l.GetProperty("leads").GetBoolean()).All(l => l.GetProperty("nameSealed").ValueKind == JsonValueKind.Null && l.GetProperty("shownSealed").ValueKind == JsonValueKind.Null)
                && after.Any(l => l.GetProperty("leads").GetBoolean() && l.GetProperty("nameSealed").ValueKind == JsonValueKind.String), $"others: what the new description does not show is gone at once; who leads keeps their name ({after.Count})");
        }

        /// <summary>The next description: with another question, one that replaces another, a day, or without showing the name.</summary>
        private async Task<int> PublishDocAsync(World w, Guid? more = null, Guid? replaces = null, bool shownName = true, bool shownFood = false, string? foodUntil = null, bool withFood = true, string purpose = "so that we can call")
        {
            await using var c = await OpenAsync();
            var from = (await Entry.StateAsync(c, w.Group, default))!.Version;
            var readers = new[] { w.Admins.Id, w.Leader.Person.Id }.Select(T);
            var entries = new List<object>
            {
                new { id = T(w.Name), label = "First name and surname", purpose, required = true, kept = T(w.Leaders), shown = shownName },
                new { id = T(w.Birth), label = "Birthday", purpose, required = true, kept = T(w.Person), shown = false }
            };
            if (withFood) entries.Add(new { id = T(w.Food), label = "Food", purpose, required = false, kept = T(w.Leaders), shown = shownFood, until = foodUntil });
            if (more is { } m) entries.Add(new { id = T(m), label = "Telephone", purpose, required = true, kept = T(w.Leaders), shown = false, replaces = replaces is { } r ? T(r) : null });
            var doc = JsonSerializer.SerializeToElement(new
            {
                v = 1, who = "persons", roles = new[] { T(w.Member.Id) },
                parts = new[] { new { areaId = T(w.Person), part = "person", key = "person", readers }, new { areaId = T(w.Leaders), part = "leaders", key = "leaders", readers } }, entries
            });
            var done = await Entry.PublishOfAsync(c, w.Leader.Account, w.Group, new Entry.PublishRequest(from, doc), default);
            if (done.Error is not null) throw new InvalidOperationException($"setup: publishing: {done.Error}");
            return done.Version;
        }

        /* -- Asked once --------------------------------------------------------------------------------------------- */

        private async Task AskedOnceAsync()
        {
            var w = await WorldAsync(new Kind("asked", Asking: "ask"));
            var link = await LinkAsync(w, w.Member, asks: true);
            var (a, id) = await InAsync(w, link, "a");
            var (b, idB) = await InAsync(w, link, "b");
            await NameAsync(w, a, a.Person, a.Person.Id);
            async Task<JsonElement> Mine(Actor who)
            {
                var reply = await GetAsync($"/area/{w.Group}/entry/mine", who);
                return reply.Status == 200 ? reply.Json.GetProperty("entries")[0] : throw new InvalidOperationException($"one's own entry: {reply}");
            }
            var mine = await Mine(a);
            check(List(mine, "values").Count == 3 && List(mine, "values").All(v => v.GetProperty("seatKeySealed").ValueKind == JsonValueKind.String) && mine.GetProperty("seatKeySealed").ValueKind == JsonValueKind.String,
                "oneself: every answer with the envelope for oneself");
            check(Texts(mine.GetProperty("news"), "added").Count == 0 && Texts(mine.GetProperty("news"), "shown").Count == 0, "oneself: whoever has just entered has nothing new");
            check((await GetAsync($"/area/{w.Group}/entry/mine", w.Leader)).Status == 404 && (await GetAsync($"/area/{w.Group}/entry/mine", null)).Status == 401, "oneself: whoever has no entry has none here");

            var phone = await QuestionAsync(w.Form, w.Leaders, "tel", 3, true, "none");
            await PublishDocAsync(w, more: phone, replaces: w.Food, shownFood: true);
            mine = await Mine(a);
            check(Texts(mine.GetProperty("news"), "added").SequenceEqual([T(phone)]) && Texts(mine.GetProperty("news"), "shown").SequenceEqual([T(w.Food)]), $"asked once: the new question and what is newly shown ({mine.GetProperty("news")})");
            check(await ReadsAsync(a, w.Group) && await ReadsAsync(b, w.Group), "asked once: nobody is shut out by a new question");

            var look = await LookAsync(w, a);
            Task<Reply> Say(Actor who, Guid registration, bool? agreed, int? version = null, string? stamped = null, params Guid[] fields) => PostAsync($"/area/{w.Group}/entry/answers", who, new
            {
                registrationId = T(registration), version = version ?? look.Version, stamp = stamped ?? look.Stamp, agreed,
                values = fields.Select(f => new { fieldId = T(f), @sealed = Sealed(), wrappedKey = Sealed(384), seatKeySealed = Sealed() })
            });
            Task<string> Standing(Guid registration) => TextAsync("SELECT CONCAT(asked_version, N'/', COALESCE(CONVERT(nvarchar(9), agreed_version), N'-')) FROM app.group_person WHERE registration_id = @r;", ("@r", registration));
            await RefusedAsync("asked once: answers to a text that is not the newest", () => Say(a, id, true, 1, null, phone), "changed");
            await RefusedAsync("asked once: or to other readers than were shown", () => Say(a, id, true, null, "x", phone), "changed");
            await RefusedAsync("asked once: a question that is not asked", () => Say(a, id, true, null, null, Guid.NewGuid()), null, 400);
            await RefusedAsync("asked once: for somebody else", () => Say(a, idB, true, null, null, phone), null, 404);
            await RefusedAsync("asked once: without the envelope for oneself", () => PostAsync($"/area/{w.Group}/entry/answers", a, new
            {
                registrationId = T(id), version = look.Version, stamp = look.Stamp, values = new[] { new { fieldId = T(phone), @sealed = Sealed(), wrappedKey = Sealed(384) } }
            }), null, 400);
            check(await Standing(id) == "1/1", "asked once: after what was refused everything is as before");

            var said = await Say(a, id, true, null, null, phone);
            check(said.Status == 200 && await Standing(id) == "2/2" && List(await Mine(a), "values").Count == 4, $"asked once: a yes with the answer ({said})");
            check(Texts((await Mine(a)).GetProperty("news"), "added").Count == 0, "asked once: and is not asked again");
            /* "No" to what is new: everything stays as it was, also the name that was there. */
            await NameAsync(w, b, b.Person, b.Person.Id);
            check((await Say(b, idB, null)).Status == 200 && await Standing(idB) == "2/1" && await ReadsAsync(b, w.Group)
                && await CountAsync("SELECT COUNT(*) FROM app.area_member_name WHERE area_id = @g AND role_id = @r;", ("@g", w.Group), ("@r", b.Person.Id)) == 1, $"asked once: whoever says no was asked, and nothing else changes ({await Standing(idB)})");
            check(Texts((await Mine(b)).GetProperty("news"), "added").Count == 0 && Texts(await Mine(b), "mayShow").SequenceEqual([T(w.Name)]), "asked once: not asked twice; the others see what the first yes was for");

            /* Correcting: the new one instead of the old one. */
            check((await Say(a, id, null, null, null, w.Birth)).Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.registration_value WHERE registration_id = @r;", ("@r", id)) == 4, "oneself: a corrected answer takes the place of the old one");
            await ExecAsync("UPDATE app.slug_field SET self_edit = 0 WHERE id = @f;", ("@f", w.Birth));
            await RefusedAsync("oneself: an answer only the office corrects", () => Say(a, id, null, null, null, w.Birth), null, 403);

            /* The same through a personal link, and only its own. */
            var coming = await ComingAsync(w, null, link, extra: phone);
            var place = (await EnterAsync(w, null, link, coming)).Json.GetProperty("registrationId").GetString();
            var seat = await GetAsync($"/seat/{coming.Token}/entry/{w.Group}/mine", null);
            check(seat.Status == 200 && List(seat.Json, "entries").Count == 1, $"oneself: a place reads its own ({seat})");
            check((await PostAsync($"/seat/{coming.Token}/entry/{w.Group}/answers", null, new { registrationId = T(id), version = look.Version, stamp = look.Stamp })).Status == 404
                && (await PostAsync($"/seat/{coming.Token}/entry/{w.Group}/answers", null, new { registrationId = place, version = look.Version, stamp = look.Stamp })).Status == 200, "oneself: and answers for itself only");

            /* A question that is not asked any more is still named, with its answer. */
            await ExecAsync("UPDATE app.slug_field SET removed_at = @now WHERE id = @f;", ("@now", now), ("@f", w.Food));
            await PublishDocAsync(w, more: phone, withFood: false);
            check(List(await Mine(a), "older").Select(o => o.GetProperty("id").GetString()).SequenceEqual([T(w.Food)]), "oneself: an answer to a question that is not asked any more is not hidden");
        }

        private async Task<string> TextAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return Convert.ToString(await cmd.ExecuteScalarAsync()) ?? "";
        }

        /* -- The parts ---------------------------------------------------------------------------------------------- */

        private async Task PartsReadAsync()
        {
            var w = await WorldAsync(new Kind("parts", Asking: "ask"));
            var link = await LinkAsync(w, w.Member, asks: true);
            var (a, id) = await InAsync(w, link, "a");
            var asker = await ActorAsync("asker");
            var asked = Guid.Parse((await EnterAsync(w, asker)).Json.GetProperty("registrationId").GetString()!);
            check((await GrantAsync(w, asker.Person.Id)).Status == 200, "parts: somebody who asked with an account is let in by name");
            var phone = await QuestionAsync(w.Form, w.Leaders, "tel", 3, true, "none");
            await PublishDocAsync(w, more: phone);

            var path = $"/workspace/area/{w.Group}/entry/inside";
            var seen = await GetAsync(path, w.Leader);
            check(seen.Status == 200, $"parts: the leader reads them ({seen})");
            var rows = List(seen.Json, "people");
            var row = rows.Single(r => r.GetProperty("registrationId").GetString() == T(id));
            check(List(seen.Json, "parts").Count == 2 && Texts(row, "missing").SequenceEqual([T(phone)]) && Texts(row, "positions").SequenceEqual([T(w.Member.Id)]), $"parts: the leader sees what is missing and the position ({row})");
            var without = rows.Single(r => r.GetProperty("registrationId").GetString() == T(asked));
            check(without.GetProperty("letIn").GetBoolean() && Texts(without, "positions").Count == 0, "parts: whoever asked with an account and was let in has no position");
            foreach (var (name, who) in new[] { ("a participant", a), ("the animator without a part", w.Animator), ("somebody else", await ActorAsync("x")) })
                check((await GetAsync(path, who)).Status == 404, $"parts: {name} is told nothing");

            /* The animator with the leaders' part: that part, no administrator's question by id where only some need it, and no overdue ones. */
            await MemberAsync(w.Animators.Id, w.Leaders, "write");
            var animator = await GetAsync(path, w.Animator);
            check(animator.Status == 200 && List(animator.Json, "parts").Select(p => p.GetProperty("part").GetString()).SequenceEqual(["leaders"]) && !animator.Body.Contains(T(w.Person)), $"parts: whoever reads one part is told of that one ({animator})");
            var answers = await GetAsync($"/workspace/part/{w.Form}/registrations", w.Animator);
            check(answers.Status == 200 && !answers.Body.Contains(T(w.Birth)), "parts: and reads no answer of the other one");

            /* The notes: an addition for the office in the leaders' part. */
            check(seen.Json.GetProperty("notesId").ValueKind == JsonValueKind.Null, "parts: no notes yet");
            var notes = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, created_at, area_id, extends_id, audience) VALUES (@m, N'form', @now, @l, @f, N'office');", ("@m", notes), ("@now", now), ("@l", w.Leaders), ("@f", w.Form));
            check((await GetAsync(path, w.Animator)).Json.GetProperty("notesId").GetString() == T(notes), "parts: the notes are found by whoever reads the leaders' part");
        }

        /* -- Not needed any more ------------------------------------------------------------------------------------- */

        private async Task OverdueAsync()
        {
            var w = await WorldAsync(new Kind("until", Asking: "ask"));
            var link = await LinkAsync(w, w.Member, asks: true);
            var (a, id) = await InAsync(w, link, "a");
            var (_, gone) = await InAsync(w, link, "gone");
            await ExecAsync("UPDATE app.group_person SET ended_at = @now, agreed_version = NULL WHERE registration_id = @r;", ("@now", now), ("@r", gone));
            Task<Reply> Clear(Actor who, Guid field) => PostAsync($"/workspace/area/{w.Group}/entry/clear", who, new { fieldId = T(field) });
            async Task<List<JsonElement>> Over(Actor who) => List((await GetAsync($"/workspace/area/{w.Group}/entry/inside", who)).Json, "overdue");

            await PublishDocAsync(w, shownFood: true, foodUntil: DateTime.UtcNow.AddDays(5).ToString("yyyy-MM-dd"));
            check((await Over(w.Leader)).Count == 0, "until: before the day nothing is said");
            await RefusedAsync("until: before the day nothing is deleted", () => Clear(w.Leader, w.Food), "needed");
            await RefusedAsync("until: a question without a day is not deleted here", () => Clear(w.Leader, w.Birth), "needed");
            /* Publishing takes no day that is over; so the day passes in the stored text. */
            await ExecAsync("UPDATE app.group_entry_version SET doc = REPLACE(doc, @from, @to) WHERE area_id = @g;",
                ("@from", DateTime.UtcNow.AddDays(5).ToString("yyyy-MM-dd")), ("@to", DateTime.UtcNow.AddDays(-3).ToString("yyyy-MM-dd")), ("@g", w.Group));
            var over = await Over(w.Leader);
            check(over.Count == 1 && over[0].GetProperty("fieldId").GetString() == T(w.Food) && over[0].GetProperty("count").GetInt32() == 2, "until: afterwards the administrator is reminded, also of who has left");
            check(await CountAsync("SELECT COUNT(*) FROM app.registration_value WHERE field_id = @f;", ("@f", w.Food)) == 2, "until: nothing goes by itself");
            await MemberAsync(w.Animators.Id, w.Leaders, "write");
            check((await Over(w.Animator)).Count == 0, "until: whoever only reads the part is not asked to delete");
            await RefusedAsync("until: and cannot", () => Clear(w.Animator, w.Food), null, 404);
            await RefusedAsync("until: nor a participant", () => Clear(a, w.Food), null, 404);
            await ExecAsync("INSERT INTO app.value_check (id, registration_id, field_id, token_sha256, sent_at, expires_at) VALUES (NEWID(), @r, @f, @t, @now, @now);", ("@r", id), ("@f", w.Food), ("@now", now), ("@t", RandomNumberGenerator.GetBytes(32)));
            await PostAsync($"/area/{w.Group}/entry/shown", a, new { registrationId = T(id), shownSealed = Sealed(), epoch = 1 });
            var done = await Clear(w.Leader, w.Food);
            check(done.Status == 200 && done.Json.GetProperty("deleted").GetInt32() == 2 && (await Over(w.Leader)).Count == 0
                && await CountAsync("SELECT COUNT(*) FROM app.registration_value WHERE field_id = @f;", ("@f", w.Food)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.registration_value WHERE registration_id = @r;", ("@r", id)) == 2, $"until: the administrator deletes this answer of everybody, and only this one ({done})");
            check(await CountAsync("SELECT COUNT(*) FROM app.value_check WHERE field_id = @f;", ("@f", w.Food)) == 0, "until: also what was noted about checking it");
            check(await CountAsync("SELECT COUNT(*) FROM app.group_person WHERE registration_id = @r AND shown_sealed IS NULL AND agreed_version IS NOT NULL;", ("@r", id)) == 1, "until: what the others saw of it is gone too");
            var mine = (await GetAsync($"/area/{w.Group}/entry/mine", a)).Json.GetProperty("entries")[0];
            check(Texts(mine, "cleared").SequenceEqual([T(w.Food)]) && !Texts(mine.GetProperty("news"), "added").Contains(T(w.Food)), "until: nobody is asked for it once more");
        }

        /* -- An older group -------------------------------------------------------------------------------------------- */

        private Groups.PartItem PartOf(Guid group, Actor by, string part, Guid area, params (Guid Role, string Word)[] readers)
        {
            var (at, moment) = Second();
            Area.Proof Proof(Guid subject, Capability capability)
            {
                var made = new CertificateRecord
                {
                    Id = Ids.NewId(), SubjectRoleId = subject, ScopeKind = ScopeKind.Area, ScopeId = area, Capability = capability,
                    IssuedByRoleId = by.Person.Id, IssuedUtc = moment, ExpiresUtc = moment.AddDays(300)
                };
                return new Area.Proof(T(made.Id), Capabilities.ToText(capability), at, made.ExpiresUtc.ToUnixTimeSeconds(), B(made.Sign(by.Person.Rsa)));
            }
            Capability Word(string word) { Capabilities.TryParse(word, out var c); return c; }
            return new Groups.PartItem(part, new Area.CreateRequest(T(area), $"zz-enter {stamp} new {part}", T(by.Person.Id), Sealed(384), [Proof(by.Person.Id, Capability.Admin)], T(group)),
                [.. readers.Select(r => new Area.GrantRequest(T(r.Role), 1, Sealed(384), T(by.Person.Id), Proof(r.Role, Word(r.Word))))],
                new Groups.PartIntake(B(by.Person.Rsa.ExportSubjectPublicKeyInfo()), Sealed(600), T(by.Person.Id), [.. readers.Select(r => new Groups.PartHolder(T(r.Role), Sealed(600)))]),
                new Area.SetupRequest(1, Sealed(80), 0, null));
        }

        private async Task PartsGivenAsync()
        {
            var leader = await ActorAsync("older");
            Key admins = await RoleAsync(), helpers = await RoleAsync(), members = await RoleAsync();
            foreach (var role in new[] { admins, helpers, members }) await HoldsAsync(leader.Person.Id, role.Id);
            var g = await AreaAsync("older", null, (leader.Person.Id, "admin"), (admins.Id, "admin"), (helpers.Id, "write"), (members.Id, "read"));
            var member = await ActorAsync("member");
            await HoldsAsync(member.Person.Id, members.Id);
            Task<Reply> Give(Actor who, params Groups.PartItem[] parts) => PostAsync($"/workspace/area/{g}/entry/parts", who, new Entry.PartsRequest(parts));
            Groups.PartItem Person(params (Guid, string)[] readers) => PartOf(g, leader, "person", Ids.NewId(), readers.Length == 0 ? [(admins.Id, "admin")] : readers);
            Groups.PartItem Leaders(params (Guid, string)[] readers) => PartOf(g, leader, "leaders", Ids.NewId(), readers.Length == 0 ? [(admins.Id, "admin"), (helpers.Id, "write")] : readers);
            Task<int> Areas() => CountAsync("SELECT COUNT(*) FROM app.area WHERE parent_area_id = @g;", ("@g", g));

            await RefusedAsync("older group: one part alone", () => Give(leader, Person()), null, 400);
            await RefusedAsync("older group: personal data for whoever only helps", () => Give(leader, Person((helpers.Id, "write")), Leaders()), null, 400);
            await RefusedAsync("older group: the leaders' part for whoever only takes part", () => Give(leader, Person(), Leaders((members.Id, "read"))), null, 400);
            await RefusedAsync("older group: by a member", () => Give(member, Person(), Leaders()), null, 404);
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, created_at, updated_at) VALUES (@g, N'class', @now, @now);", ("@g", g), ("@now", now));
            await RefusedAsync("older group: a class goes on as before", () => Give(leader, Person(), Leaders()), "class");
            await ExecAsync("DELETE FROM app.area_profile WHERE area_id = @g;", ("@g", g));
            check(await Areas() == 0, "older group: after all of that there is no part");

            var rights = await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id = @g AND revoked_at IS NULL;", ("@g", g));
            var twice = await Task.WhenAll(Give(leader, Person(), Leaders()), Give(leader, Person(), Leaders()));
            check(twice.Count(r => r.Status == 200) == 1 && twice.Count(r => r.Code == "parts") == 1 && await Areas() == 2, $"older group: two presses at the same moment make the parts once ({twice[0]}, {twice[1]})");
            check(await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id = @g AND revoked_at IS NULL;", ("@g", g)) == rights && await ReadsAsync(member, g), "older group: nobody gets or loses a right in it");
            var settings = await GetAsync($"/workspace/area/{g}/entry", leader);
            check(settings.Status == 200 && !settings.Json.GetProperty("described").GetBoolean() && List(settings.Json, "parts").Count == 2, $"older group: it may now describe itself, and does not yet ({settings})");
        }

        /* -- A ring of roles ------------------------------------------------------------------------------------------- */

        /// <summary>
        /// "A holds B" and "B holds A" at the same moment, while no group describes its entry: then nothing else would make the two wait for each
        /// other. One goes through and the other one finds the ring.
        /// </summary>
        private async Task RingAsync()
        {
            var who = await ActorAsync("ring");
            await ExecAsync("UPDATE app.group_entry SET version = -version WHERE version > 0;");
            var (both, none) = (0, 0);
            try
            {
                for (var i = 0; i < 16; i++)
                {
                    Key a = await RoleAsync(), b = await RoleAsync();
                    await HoldsAsync(who.Person.Id, a.Id);
                    await HoldsAsync(who.Person.Id, b.Id);
                    var replies = await Task.WhenAll(AddHolderAsync(who, a, b), AddHolderAsync(who, b, a));
                    var through = replies.Count(r => r.Status == 200);
                    if (through == 2) both++;
                    if (through == 0) none++;
                }
            }
            finally
            {
                await ExecAsync("UPDATE app.group_entry SET version = -version WHERE version < 0;");
            }
            check(both == 0 && none == 0, $"ring: of two roles that would hold each other exactly one act goes through ({both} times both, {none} times none)");
        }
    }
}
