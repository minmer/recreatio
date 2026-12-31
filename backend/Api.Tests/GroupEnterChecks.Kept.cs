using System.Security.Cryptography;
using System.Text.Json;
using Api;
using Kernel;

/// <summary>
/// 2027-01-02 (0170) — WHAT WAS SAID STAYS TRUE: nobody reads the conversation of a described group who did not enter, a published question
/// keeps its meaning, whoever answered is told everything that changed, a protected part stays with whom the description names, whoever came
/// by an earlier description goes on taking part, two persons of one account come by one link, and no message carries a name that is not shown.
/// The scenario is the one of <c>GroupEnterChecks.cs</c>.
/// </summary>
internal static partial class GroupEnterChecks
{
    private sealed partial class Scenario
    {
        private async Task KeptAsync()
        {
            await TiedFormsAsync();
            await MeaningAsync();
            await ToldAsync();
            await PartHoldersAsync();
            await EarlierRolesAsync();
            await TwoPersonsAsync();
            await StampedAsync();
            await NameInsideAsync();
            await LeadersNamedAsync();
        }

        /// <summary>The page promises the names of those who lead only when they are there, and asks each of them for their own.</summary>
        private async Task LeadersNamedAsync()
        {
            var w = await WorldAsync(new Kind("leaders named"));
            var (x, _) = await InAsync(w, await LinkAsync(w, w.Member, asks: true), "leaders named", agreed: false);
            async Task<(bool All, string? Me)> Seen(Actor who)
            {
                var json = (await GetAsync($"/area/{w.Group}/entry/members", who)).Json;
                return (json.GetProperty("leadersNamed").GetBoolean(), json.GetProperty("nameFor").GetString());
            }
            Task<string?> Settings() => GetAsync($"/workspace/area/{w.Group}/entry", w.Leader).ContinueWith(r => r.Result.Json.GetProperty("nameFor").GetString());
            check(await Seen(w.Leader) == (false, T(w.Leader.Person.Id)) && await Settings() == T(w.Leader.Person.Id), "leaders: whoever leads and has no name there is asked for it");
            check(await Seen(x) == (false, null), "leaders: nobody else is, and the page does not promise the names");
            await NameAsync(w, w.Leader, w.Leader.Person, w.Leader.Person.Id);
            var others = await Seen(w.Animator);
            if (others.Me is { } still) check((await NameAsync(w, w.Animator, w.Animator.Person, Guid.Parse(still))).Status == 200, "leaders: each of them writes their own");
            check(await Seen(x) == (true, null) && await Settings() is null, $"leaders: with all of them there the names are promised ({others})");
        }

        /// <summary>A question of the description as it is sent; whoever tests changes one of them.</summary>
        private sealed class Asked(Guid id, string label, Guid kept)
        {
            public Guid Id = id;
            public string Label = label, Purpose = "so that we can call";
            public string? Help;
            public bool Required, Shown;
            public object? Until;
            public object Json => new { id = T(Id), label = Label, help = Help, purpose = Purpose, required = Required, kept = T(kept), shown = Shown, until = Until };
        }

        private static List<Asked> AskedOf(World w) =>
            [new(w.Name, "First name and surname", w.Leaders) { Required = true, Shown = true }, new(w.Birth, "Birthday", w.Person) { Required = true }, new(w.Food, "Food", w.Leaders)];

        private async Task<Entry.Published> SayAsync(World w, IEnumerable<Asked> asked, Guid[]? reworded = null, Guid[]? roles = null)
        {
            await using var c = await OpenAsync();
            var from = (await Entry.StateAsync(c, w.Group, default))!.Version;
            var readers = new[] { w.Admins.Id, w.Leader.Person.Id }.Select(T);
            var doc = JsonSerializer.SerializeToElement(new
            {
                v = 1, who = "persons", roles = (roles ?? [w.Member.Id]).Select(T),
                parts = new[] { new { areaId = T(w.Person), part = "person", key = "person", readers }, new { areaId = T(w.Leaders), part = "leaders", key = "leaders", readers } },
                entries = asked.Select(a => a.Json)
            });
            return await Entry.PublishOfAsync(c, w.Leader.Account, w.Group, new Entry.PublishRequest(from, doc, reworded?.Select(T).ToList()), default);
        }

        /* -- The conversation is for whoever entered --------------------------------------------------------------- */

        private async Task TiedFormsAsync()
        {
            Task<Reply> Tie(World w, Guid chat, Guid form, bool on = true, Actor? by = null) =>
                PostAsync($"/workspace/audience/chat/{chat}/forms", by ?? w.Leader, new { moduleId = T(form), linked = on });
            Task<int> Ties(Guid chat) => CountAsync("SELECT COUNT(*) FROM app.audience_form WHERE subject_id = @c;", ("@c", chat));
            async Task<(string Token, Guid Seat)> PlaceOf(World w, Guid home, DateTimeOffset? since = null)
            {
                var (token, seat) = (B(RandomNumberGenerator.GetBytes(32)), await PlaceAsync(home));
                await ExecAsync("UPDATE app.access SET token_sha256 = @t, created_at = @at WHERE id = @s;", ("@t", Token.HashSecret(token)), ("@s", seat), ("@at", since ?? DateTimeOffset.UtcNow));
                return (token, seat);
            }
            async Task<bool> Hears(string token, Guid chat) => (await GetAsync($"/seat/{token}/chats", null)).Body.Contains(T(chat)) && (await GetAsync($"/seat/{token}/chat/{chat}/messages", null)).Status == 200;

            /* Tying, in a group that describes how one enters it, and in its parts. */
            var w = await WorldAsync(new Kind("tied"));
            var form = await OtherFormAsync(w);
            await RefusedAsync("tied: a form does not open the conversation of a described group", () => Tie(w, w.Chat, form), "tied");
            await RefusedAsync("tied: … nor the form of its entry, for those who still wait", () => Tie(w, w.Chat, w.Form), "tied");
            var inner = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.chat (id, area_id, kind, created_by_role_id, created_at, posting_policy) VALUES (@c, @l, N'area', @r, @now, N'members');", ("@c", inner), ("@l", w.Leaders), ("@r", w.Leader.Person.Id), ("@now", now));
            await RefusedAsync("tied: … nor the conversation of a protected part", () => Tie(w, inner, form), "tied");
            check(await Ties(w.Chat) == 0 && await Ties(inner) == 0, "tied: nothing is tied");

            /* Whoever filled in another form of the group did not enter it. */
            var (late, lateSeat) = await PlaceOf(w, w.Group);
            await ExecAsync("INSERT INTO app.registration (id, part_id, submitted_at, access_id) VALUES (NEWID(), @m, @now, @s);", ("@m", form), ("@now", now), ("@s", lateSeat));
            check(!await Hears(late, w.Chat), "tied: whoever filled in another form of the group does not read its conversation");
            check(!(await GetAsync($"/workspace/chat/{w.Chat}", w.Leader)).Json.GetProperty("seats").ToString().Contains(T(lateSeat)), "tied: … and nobody hands them its key");
            var link = await LinkAsync(w, w.Member, asks: true);
            var coming = await ComingAsync(w, null, link);
            check((await EnterAsync(w, null, link, coming)).Status == 200 && await Hears(coming.Token, w.Chat), "tied: whoever entered reads it");
            check(!await Hears(coming.Token, inner), "tied: … and not the one of the part in which their answers lie");
            var place = (await GetAsync($"/area/{w.Group}/entry", w.Leader)).Json.GetProperty("places")[0];
            check(place.GetProperty("others").GetInt32() == 0 && !place.GetProperty("more").GetBoolean(), $"tied: so the overview names everybody ({place})");

            /* "Write to us" goes on: one's own conversation, in a described group too. */
            var ask = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'seat-ask', @now, @g);", ("@m", ask), ("@now", now), ("@g", w.Group));
            var own = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.chat (id, area_id, kind, created_by_role_id, created_at, posting_policy, seat_id) VALUES (@c, @g, N'seat', @r, @now, N'members', @s);", ("@c", own), ("@g", w.Group), ("@r", w.Leader.Person.Id), ("@now", now), ("@s", lateSeat));
            check((await GetAsync($"/seat/{late}/chats", null)).Body.Contains(T(own)), "tied: whoever writes to those who lead has their conversation as before");

            /* A group as every group was: tied as before. Then it wants to describe itself. */
            var older = await WorldAsync(new Kind("tied older"), described: false);
            var open = await OtherFormAsync(older);
            var tied = await Tie(older, older.Chat, open);
            check(tied.Status == 200 && await Ties(older.Chat) == 1, $"tied: in a group that asks nothing it stays as it was ({tied})");
            var (outside, outsideSeat) = await PlaceOf(older, (await WorldAsync(new Kind("tied elsewhere"), described: false)).Group, now.AddDays(-2));
            await ExecAsync("INSERT INTO app.registration (id, part_id, submitted_at, access_id) VALUES (NEWID(), @m, @now, @s);", ("@m", open), ("@now", now), ("@s", outsideSeat));
            var (early, _) = await PlaceOf(older, older.Group, now.AddDays(-2));
            check(await Hears(outside, older.Chat) && await Hears(early, older.Chat), "tied: … whoever filled it in reads along");
            var before = await SayAsync(older, AskedOf(older));
            check(before.Status == 409 && before.Code == "tied", $"tied: the description waits until the form is untied ({before})");
            var listed = List((await GetAsync($"/workspace/area/{older.Group}/entry", older.Leader)).Json.GetProperty("past"), "ties");
            check(listed.Count == 1 && listed[0].GetProperty("chatId").GetString() == T(older.Chat) && listed[0].GetProperty("formId").GetString() == T(open) && listed[0].GetProperty("mayEnd").GetBoolean(), $"tied: the settings name it ({listed.Count})");

            /* One that is there all the same is counted: past the service, both kinds of place. */
            await ExecAsync("UPDATE app.audience_form SET subject_id = @x WHERE subject_id = @c;", ("@x", own), ("@c", older.Chat));
            check((await SayAsync(older, AskedOf(older))).Status == 200, "tied: setup: described");
            await ExecAsync("UPDATE app.audience_form SET subject_id = @c WHERE subject_id = @x;", ("@x", own), ("@c", older.Chat));
            place = (await GetAsync($"/area/{older.Group}/entry", older.Leader)).Json.GetProperty("places")[0];
            check(place.GetProperty("others").GetInt32() == 2 && place.GetProperty("more").GetBoolean(), $"tied: whoever reads only the conversation is counted and said ({place})");
            var ended = await Tie(older, older.Chat, open, on: false);
            check(ended.Status == 200 && await Ties(older.Chat) == 0 && !await Hears(outside, older.Chat) && await Hears(early, older.Chat), $"tied: untied with one press; who was there before the questions stays ({ended})");
            place = (await GetAsync($"/area/{older.Group}/entry", older.Leader)).Json.GetProperty("places")[0];
            check(place.GetProperty("others").GetInt32() == 1, $"tied: … and is still said ({place})");
        }

        /* -- A published question keeps its meaning ---------------------------------------------------------------- */

        private async Task MeaningAsync()
        {
            check(Entry.Correction("Telefon", "Telefn") && Entry.Correction("What dont you eat", "What don't you eat?") && !Entry.Correction("Phone", "Parents' phone") && !Entry.Correction("Food", "Birthday"), "meaning: what is a correction");

            var w = await WorldAsync(new Kind("meaning"));
            var asked = AskedOf(w);
            asked[2].Label = "Illnesses";
            var other = await SayAsync(w, asked, [w.Food]);
            check(other.Status == 409 && other.Code == "meaning", $"meaning: other words are another question, also when somebody calls it spelling ({other})");
            asked[2].Label = "Foods";
            var silent = await SayAsync(w, asked);
            check(silent.Status == 409 && silent.Code == "reworded", $"meaning: a corrected word is confirmed first ({silent})");
            check((await SayAsync(w, asked, [w.Food])).Status == 200, "meaning: … then it goes out");
            asked[2].Label = "Moods";
            check((await SayAsync(w, asked, [w.Food])).Code == null, "meaning: small steps are small");
        }

        /* -- Everything that changed is told ----------------------------------------------------------------------- */

        private async Task ToldAsync()
        {
            check(!Entry.Later(null, new("2027-05-01", null)) && Entry.Later(new("2027-05-01", null), null) && Entry.Later(new("2027-05-01", null), new("2027-06-01", null))
                && !Entry.Later(new("2027-05-01", null), new("2027-04-01", null)) && Entry.Later(new("2027-05-01", null), new(null, Guid.NewGuid())), "told: kept longer, or nobody can say");

            var w = await WorldAsync(new Kind("told"));
            var asked = AskedOf(w);
            asked[2].Until = "2027-06-01";
            check((await SayAsync(w, asked)).Status == 200, "told: setup: a day for the food");
            var (a, id) = await InAsync(w, await LinkAsync(w, w.Member, asks: true), "told");
            async Task<JsonElement> Mine() => (await GetAsync($"/area/{w.Group}/entry/mine", a)).Json.GetProperty("entries")[0];
            async Task<JsonElement> News() => (await Mine()).GetProperty("news");
            static bool Quiet(JsonElement news) => news.EnumerateObject().All(p => p.Value.ValueKind == JsonValueKind.Array ? p.Value.GetArrayLength() == 0 : !p.Value.GetBoolean());
            check(Quiet(await News()), $"told: nothing right after entering ({await News()})");

            asked[2].Until = "2027-05-01";
            await SayAsync(w, asked);
            check(Quiet(await News()), $"told: deleted earlier is nothing to ask about ({await News()})");

            asked[0].Label = "First name and Surname";
            asked[1].Help = "for the insurance";
            asked[2].Until = null;
            asked[2].Required = true;
            await ExecAsync("UPDATE app.slug_field SET is_required = 1 WHERE id = @f;", ("@f", w.Food));
            check((await SayAsync(w, asked, [w.Name])).Status == 200, "told: setup: four things at once");
            var news = await News();
            check(List(news, "wording").Select(x => x.GetProperty("id").GetString() + x.GetProperty("before").GetString()).SequenceEqual([T(w.Name) + "First name and surname"]), $"told: the new wording, with the old one ({news})");
            check(Texts(news, "shown").SequenceEqual([T(w.Name)]), "told: and what the others see is asked about again under the new words");
            check(Texts(news, "details").SequenceEqual([T(w.Birth)]), "told: the help");
            check(Texts(news, "until").SequenceEqual([T(w.Food)]) && Texts(news, "required").SequenceEqual([T(w.Food)]), "told: kept without an end, and needed now");
            var mine = await Mine();
            check(List(mine, "allowed").Select(x => x.GetProperty("label").GetString()).SequenceEqual(["First name and surname"]), $"told: what somebody allowed stands under the words of their yes ({mine.GetProperty("allowed")})");

            check(List((await GetAsync($"/area/{w.Group}/entry", a)).Json.GetProperty("mine")[0], "allowed").Select(x => x.GetProperty("label").GetString()).SequenceEqual(["First name and surname"]), "told: … also in the overview, before they answered");

            var look = await LookAsync(w, a);
            Task<Reply> Say(bool? agreed, string? controller = null) => PostAsync($"/area/{w.Group}/entry/answers", a, new { registrationId = T(id), version = look.Version, stamp = look.Stamp, agreed, values = Array.Empty<object>(), controller });
            check((await Say(null)).Status == 200 && Quiet(await News()) && List(await Mine(), "allowed")[0].GetProperty("label").GetString() == "First name and surname", "told: a no is remembered, and the old words stay with the old yes");
            check((await Say(true)).Status == 200 && List(await Mine(), "allowed")[0].GetProperty("label").GetString() == "First name and Surname", "told: a yes is one to the new words");

            /* Who answers for the data. */
            await ExecAsync("""
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) SELECT c.id, 2, N'Verein Neu', @now FROM app.data_controller c WHERE c.home_area_id = @g;
                UPDATE app.data_controller SET current_version = 2 WHERE home_area_id = @g;
                """, ("@g", w.Group), ("@now", now));
            check((await News()).GetProperty("controller").GetBoolean(), "told: somebody else answers for the data");
            look = await LookAsync(w, a);
            check((await Say(null)).Status == 200 && (await News()).GetProperty("controller").GetBoolean(), "told: an app that does not say what it showed: told again");
            check((await Say(null, T(Guid.NewGuid()) + ":1")).Code == "changed", "told: read on an older page");
            var now2 = await TextAsync("SELECT LOWER(CONCAT(id, N':', current_version)) FROM app.data_controller WHERE home_area_id = @g;", ("@g", w.Group));
            check((await Say(null, now2)).Status == 200 && Quiet(await News()), "told: read once is enough");
        }

        /* -- A protected part stays with whom the description names -------------------------------------------------- */

        private async Task PartHoldersAsync()
        {
            var w = await WorldAsync(new Kind("part holders"));
            await RefusedAsync("part: the role that helps does not hold the one that reads the answers", () => AddHolderAsync(w.Leader, w.Animators, w.Admins), "partStays");
            await RefusedAsync("part: … nor does any other role", () => AddHolderAsync(w.Leader, w.Parent, w.Admins), "partStays");
            var given = await AddHolderAsync(w.Leader, w.Leader.Second, w.Admins);
            check(given.Status == 200, $"part: a person does ({given})");
            check((await AddHolderAsync(w.Leader, w.Parent, w.Animators)).Status == 200, "part: a role that opens no part is held by another one as before");
            var plain = await WorldAsync(new Kind("part holders plain"), described: false);
            check((await AddHolderAsync(plain.Leader, plain.Animators, plain.Admins)).Status == 200, "part: in a group that asks nothing it stays as it was");
        }

        /* -- Whoever came by an earlier description ------------------------------------------------------------------ */

        private async Task EarlierRolesAsync()
        {
            var w = await WorldAsync(new Kind("earlier roles", Gets: "write"));
            var old = await LinkAsync(w, w.Member, asks: false);
            var link = await LinkAsync(w, w.Member, asks: true);
            var (a, id) = await InAsync(w, link, "earlier");
            await MemberAsync(w.Parent.Id, w.Group, "read");
            check((await SayAsync(w, AskedOf(w), roles: [w.Parent.Id])).Status == 200, "earlier: setup: the next description gives another role");
            var place = (await GetAsync($"/area/{w.Group}/entry", w.Leader)).Json.GetProperty("places")[0];
            check(place.GetProperty("members").GetInt32() == 2 && place.GetProperty("leaders").GetInt32() == 0, $"earlier: whoever came by the one before takes part and does not lead ({place})");
            var stranger = await ActorAsync("earlier stranger");
            await RefusedAsync("earlier: an old link to that role leads to the questions first", () => RedeemAsync(stranger, old), "needsEntry");
            var gone = await PostAsync($"/area/{w.Group}/entry/leave", a, new { registrationId = T(id) });
            check(gone.Status == 200 && !await ReadsAsync(a, w.Group), $"earlier: and leaves by themselves ({gone})");
        }

        /* -- Two persons of one account by one link ------------------------------------------------------------------ */

        private async Task TwoPersonsAsync()
        {
            var w = await WorldAsync(new Kind("two persons"));
            var link = await LinkAsync(w, w.Member, asks: true);
            var parent = await ActorAsync("two persons");
            check((await EnterAsync(w, parent, link)).Status == 200, "two persons: the first child");
            var second = await EnterAsync(w, parent, link, await ComingAsync(w, parent, link, person: parent.Second));
            check(second.Status == 200, $"two persons: the second one by the same link ({second})");
            await RefusedAsync("two persons: the same one twice", () => EnterAsync(w, parent, link), "already");
            await RefusedAsync("two persons: put into an account without questions, a link is taken once for the account, as before", () => RedeemAsync(parent, link), null);
        }

        /* -- What makes somebody read the page again, and reasons ------------------------------------------------------ */

        private async Task StampedAsync()
        {
            var w = await WorldAsync(new Kind("stamped", Asking: "ask"));
            /* Nobody takes part yet, also none of those who help: the first one who does is the one that must not matter. */
            await ExecAsync("UPDATE app.role_edge SET revoked_at = @now WHERE to_role_id = @r;", ("@r", w.Animators.Id), ("@now", DateTimeOffset.UtcNow));
            /* With a link one is told the numbers: only there it could be seen. */
            var link = await LinkAsync(w, w.Member, asks: true);
            var x = await ActorAsync("stamped");
            var first = (await LookAsync(w, x, link)).Stamp;
            var coming = await ComingAsync(w, x, link);
            await InAsync(w, link, "stamped first");
            check((await LookAsync(w, x, link)).Stamp == first && (await EnterAsync(w, x, link, coming)).Status == 200, "stamp: that somebody entered meanwhile is no reason to read everything again");
            await MemberAsync(w.Member.Id, w.Leaders, "read");
            check((await LookAsync(w, x, link)).Stamp != first, "stamp: that they read a protected part is");
        }

        /* -- The name inside a message --------------------------------------------------------------------------------- */

        private async Task NameInsideAsync()
        {
            var w = await WorldAsync(new Kind("name inside"));
            var link = await LinkAsync(w, w.Member, asks: true);
            var (no, _) = await InAsync(w, link, "name inside no", agreed: false);
            var (yes, _) = await InAsync(w, link, "name inside yes");

            (Guid Id, byte[] Body, long At, MessageVersionRecord Record) Letter(Guid author, Guid? person, Guid? id = null, int version = 1)
            {
                var (at, moment) = Second();
                var message = id ?? Guid.NewGuid();
                var body = RandomNumberGenerator.GetBytes(64);
                return (message, body, at, new MessageVersionRecord
                {
                    Id = message, MessageId = message, Version = version, AuthorRoleId = author, BodyHash = SHA256.HashData(body), CreatedUtc = moment, RecordVersion = person is null ? 1 : 2, AuthorPersonId = person
                });
            }
            async Task<(Reply Reply, Guid Id)> Write(Actor who, bool? unnamed)
            {
                var m = Letter(who.Person.Id, who.Person.Id);
                object body = unnamed is { } sign
                    ? new { messageId = T(m.Id), authorRoleId = T(who.Person.Id), epoch = 1, bodySealed = B(m.Body), signature = B(m.Record.Sign(who.Person.Rsa)), signedAt = m.At, recordV = 2, unnamed = sign }
                    : new { messageId = T(m.Id), authorRoleId = T(who.Person.Id), epoch = 1, bodySealed = B(m.Body), signature = B(m.Record.Sign(who.Person.Rsa)), signedAt = m.At, recordV = 2 };
                return (await PostAsync($"/workspace/chat/{w.Chat}/messages", who, body), m.Id);
            }
            Task<Reply> Edit(Actor who, Guid id, bool unnamed)
            {
                var m = Letter(who.Person.Id, who.Person.Id, id, 2);
                return PostAsync($"/workspace/chat/message/{id}/edit", who, new { version = 2, epoch = 1, bodySealed = B(m.Body), signature = B(m.Record.Sign(who.Person.Rsa)), signedAt = m.At, recordV = 2, unnamed });
            }
            Task<int> Written() => CountAsync("SELECT COUNT(*) FROM app.chat_message WHERE chat_id = @c;", ("@c", w.Chat));

            var old = await Write(no, null);
            check(old.Reply.Status == 409 && old.Reply.Code == "nameInside" && old.Reply.Body.Contains("update") && await Written() == 0, $"name inside: an app from before is asked to update, nothing goes out ({old.Reply})");
            var quiet = await Write(no, true);
            check(quiet.Reply.Status == 200 && (await Write(yes, null)).Reply.Status == 200 && (await Write(w.Leader, null)).Reply.Status == 200, $"name inside: without the name it goes out; whoever shows it writes as before ({quiet.Reply})");
            check((await Edit(no, quiet.Id, false)).Code == "nameInside" && (await Edit(no, quiet.Id, true)).Status == 200, "name inside: the same for a corrected message");

            /* The same from a personal link. */
            var place = await ComingAsync(w, null, link, agreed: false);
            check((await EnterAsync(w, null, link, place)).Status == 200, "name inside: setup: a place");
            using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
            await ExecAsync("INSERT INTO app.seat_identity (access_id, wrap_public_key, sign_public_key, private_sealed, created_at) VALUES (@s, @k, @k, @b, @now);", ("@s", place.Seat), ("@k", key.ExportSubjectPublicKeyInfo()), ("@b", Blob), ("@now", now));
            async Task<(Reply Reply, Guid Id)> Seat(bool unnamed, Guid? id = null)
            {
                var m = Letter(place.Seat, null, id, id is null ? 1 : 2);
                var signature = B(key.SignHash(m.Record.Hash()));
                return (id is null
                    ? await PostAsync($"/seat/{place.Token}/chat/{w.Chat}/messages", null, new { messageId = T(m.Id), epoch = 1, bodySealed = B(m.Body), signature, signedAt = m.At, unnamed })
                    : await PostAsync($"/seat/{place.Token}/chat/message/{id}/edit", null, new { version = 2, epoch = 1, bodySealed = B(m.Body), signature, signedAt = m.At, unnamed }), m.Id);
            }
            check((await Seat(false)).Reply.Code == "nameInside", "name inside: a personal link is asked as well");
            var sent = await Seat(true);
            check(sent.Reply.Status == 200 && (await Seat(false, sent.Id)).Reply.Code == "nameInside" && (await Seat(true, sent.Id)).Reply.Status == 200, $"name inside: … writes and corrects without it ({sent.Reply})");
        }
    }
}
