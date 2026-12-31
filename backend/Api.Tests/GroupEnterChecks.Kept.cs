using System.Security.Cryptography;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;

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
            await OlderScriptAsync();
            await LessonsAsync();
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
            foreach (var (was, now, small) in new[]
            {
                ("Hat dein Kind eine Alergie?", "Hat dein Kind eine Allergie?", true), ("Czy masz jakieś alergje", "Czy masz jakieś alergie?", true), ("Adress of the parents", "Address of the parents", true), ("Vorname, Nachname", "Vorname und Nachname", false),
                ("Mein Kind darf alleine nach Hause gehen", "Mein Kind darf nicht alleine nach Hause gehen", false), ("Hat dein Kind keine Allergie?", "Hat dein Kind eine Allergie?", false), ("Hat dein Kind eine Allergie?", "Hat dein Kind keine Allergie?", false),
                ("Mein Kind darf nicht schwimmen", "Mein Kind darf schwimmen", false), ("Mein Kind darf nicht schwimmen", "Mein Kind darf nichts schwimmen", false), ("Moje dziecko nie może pływać", "Moje dziecko może pływać", false),
                ("Bez orzechów", "Brak orzechów", false), ("Tylko dla dorosłych", "Tyle dla dorosłych", false), ("My child may never swim", "My child may ever swim", false), ("I agree without photos", "I agree with photos", false),
                ("Only with my parents", "Holy with my parents", false), ("Older than 16", "Older than 18", false), ("Klasse 3a", "Klasse 3b", false), ("My child is healthy", "My child is unhealthy", false), ("Ich bin gesund", "Ich bin ungesund", false),
                ("Ich darf das", "Ich darf was", false), ("Name des Vaters", "Name der Mutter", false), ("Telefon", "Telefonnummer", false), ("Wohnort", "Wohnung", false), ("Reise2026", "Reise2027", false), ("Telefon", "Telefon der Eltern", false),
                ("Telephone of the mohter", "Telephone of the mother", true), ("Telephone of the mother", "Telephone of the father", false), ("Treffen am Montag", "Treffen am Sonntag", false), ("Fahrt im Juni", "Fahrt im Juli", false), ("Trip in June", "Trip in July", false), ("Seit zwei Jahren", "Seit drei Jahren", false), ("Is it legal", "Is it illegal", false), ("Maximum height", "Minimum height", false), ("Das darf es immer", "Das darf es nimmer", false), ("Adresse der\u202fEltren", "Adresse der Eltern", true)
            })
                check(Entry.Correction(was, now) == small, $"meaning: \"{was}\" → \"{now}\" is {(small ? "" : "no ")}correction of the spelling");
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

        /* -- The live lessons of a group ---------------------------------------------------------------------------- */

        /// <summary>
        /// A live lesson is for whoever belongs to the group, also for somebody who entered without an account; not for whoever only filled in one of
        /// its forms. And the overview names everybody who can come in by it.
        /// </summary>
        private async Task LessonsAsync()
        {
            async Task<Guid> LessonAsync(World w)
            {
                var id = Guid.NewGuid();
                await ExecAsync("""
                    INSERT INTO app.cogita_session (id, area_id, kind, state, epoch, host_role_id, created_at, updated_at) VALUES (@id, @g, N'live', N'running', 1, @host, @now, @now);
                    """, ("@id", id), ("@g", w.Group), ("@host", w.Admins.Id), ("@now", now));
                return id;
            }
            async Task<(string Token, Guid Seat)> PlaceOf(Guid home, DateTimeOffset since)
            {
                var (token, seat) = (B(RandomNumberGenerator.GetBytes(32)), await PlaceAsync(home));
                await ExecAsync("UPDATE app.access SET token_sha256 = @t, created_at = @at WHERE id = @s;", ("@t", Token.HashSecret(token)), ("@s", seat), ("@at", since));
                return (token, seat);
            }
            Task ItselfAsync(Guid seat) => ExecAsync("""
                IF NOT EXISTS (SELECT 1 FROM app.seat_identity WHERE access_id = @s) INSERT INTO app.seat_identity (access_id, wrap_public_key, sign_public_key, private_sealed, created_at) VALUES (@s, @b, @b, @b, @now);
                """, ("@s", seat), ("@b", Blob), ("@now", now));
            async Task<int> JoinsAsync(Guid lesson, string token)
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, $"/cogita/session/{lesson}");
                request.Headers.Add(Cogita.SeatHeader, token);
                using var response = await http.SendAsync(request);
                return (int)response.StatusCode;
            }
            async Task<bool> ListedAsync(Guid lesson, Guid seat, World w) => (await GetAsync($"/workspace/cogita/session/{lesson}/seats", w.Leader)).Body.Contains(T(seat));
            async Task<int> GivesAsync(Guid lesson, Guid seat, World w) => (await PostAsync($"/workspace/cogita/session/{lesson}/keys", w.Leader, new { byRoleId = T(w.Admins.Id), keys = new[] { new { seatId = T(seat), epoch = 1, keySealed = Sealed() } } })).Json.GetProperty("granted").GetInt32();
            async Task<JsonElement> PlaceNowAsync(World w) => (await GetAsync($"/area/{w.Group}/entry", w.Leader)).Json.GetProperty("places")[0];

            var older = await WorldAsync(new Kind("lessons"), described: false);
            await ExecAsync("DELETE FROM app.chat WHERE id = @c;", ("@c", older.Chat));
            var early = await PlaceOf(older.Group, now.AddDays(-2));
            await PublishAsync(older);
            var late = await PlaceOf(older.Group, DateTimeOffset.UtcNow);
            var link = await LinkAsync(older, older.Member, asks: true);
            var coming = await ComingAsync(older, null, link);
            if ((await EnterAsync(older, null, link, coming)).Status != 200) throw new InvalidOperationException("setup: somebody enters without an account");
            var lesson = await LessonAsync(older);
            foreach (var seat in new[] { early.Seat, late.Seat, coming.Seat }) await ItselfAsync(seat);

            check(await ListedAsync(lesson, coming.Seat, older) && await GivesAsync(lesson, coming.Seat, older) == 1, "lessons: whoever entered without an account gets the key of a live lesson");
            check(await ListedAsync(lesson, early.Seat, older) && await GivesAsync(lesson, early.Seat, older) == 1, "lessons: … and whoever was there before the group asked anything");
            check(!await ListedAsync(lesson, late.Seat, older) && await GivesAsync(lesson, late.Seat, older) == 0, "lessons: … not whoever only filled in a form of the group");
            var (one, two, three) = (await JoinsAsync(lesson, coming.Token), await JoinsAsync(lesson, early.Token), await JoinsAsync(lesson, late.Token));
            check((one, two, three) == (200, 200, 404), $"lessons: the same people join, nobody else ({one}, {two}, {three})");

            /* Whoever leaves the group leaves the lesson that runs, also with its key. */
            var entry = await IdAsync("SELECT registration_id FROM app.group_person WHERE access_id = @s AND ended_at IS NULL;", ("@s", coming.Seat));
            var gone = await PostAsync($"/seat/{coming.Token}/entry/{older.Group}/leave", null, new { registrationId = T(entry) });
            var listed = (await GetAsync($"/seat/{coming.Token}/cogita/sessions", null)).Body;
            var (after, still) = (await JoinsAsync(lesson, coming.Token), await JoinsAsync(lesson, early.Token));
            check(gone.Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.cogita_session_key WHERE access_id = @s;", ("@s", coming.Seat)) == 1 && (after, still) == (404, 200) && !listed.Contains(T(lesson)),
                $"lessons: whoever left does not go on in the lesson, also with its key ({gone.Status}, {after}, {still})");

            /* Nobody talks in this group, and the one from before is counted all the same. */
            var place = await PlaceNowAsync(older);
            check(place.GetProperty("others").GetInt32() == 1 && place.GetProperty("more").GetBoolean(), $"lessons: whoever was there before is counted, also in a group without a conversation ({place})");

            /* A code or a link lets anybody join: said as long as it works, and never longer. */
            async Task SetAsync(string set) => await ExecAsync($"UPDATE app.cogita_session SET {set} WHERE id = @id;", ("@id", lesson));
            async Task<bool> SaidAsync() => (await PlaceNowAsync(older)).GetProperty("live").GetBoolean();
            var stampBefore = (await GetAsync($"/area/{older.Group}/entry", older.Leader)).Json.GetProperty("stamp").GetString();
            check(!await SaidAsync(), "lessons: without a code nothing is said");
            await SetAsync($"join_code = N'{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}', join_until = DATEADD(hour, 1, SYSDATETIMEOFFSET())");
            check(await SaidAsync(), "lessons: with an open code the overview says that anybody who has it joins");
            check((await GetAsync($"/area/{older.Group}/entry", older.Leader)).Json.GetProperty("stamp").GetString() == stampBefore, "lessons: … which sends nobody back who is just answering the questions");
            check((await PlaceNowAsync(older)).GetProperty("others").GetInt32() == 1, "lessons: … and counts nobody");
            await SetAsync("join_until = DATEADD(minute, -1, SYSDATETIMEOFFSET())");
            check(!await SaidAsync(), "lessons: … not once the code is over");
            await SetAsync("join_until = NULL, join_code = NULL, join_sha256 = 0x01");
            check(await SaidAsync(), "lessons: … also for a link");
            await SetAsync("state = N'closed'");
            check(!await SaidAsync(), "lessons: … not when the lesson is closed");
        }

        /* -- An earlier state of the script ------------------------------------------------------------------------- */

        /// <summary>
        /// Where an earlier state of 0170 was applied, the columns that came last are missing: entering is switched off then and nothing fails, and the
        /// script run once more adds them.
        /// </summary>
        private async Task OlderScriptAsync()
        {
            await using var c = await OpenAsync();
            await using var tx = (SqlTransaction)await c.BeginTransactionAsync();
            async Task RunAsync(string sql) { await using var cmd = new SqlCommand(sql, c, tx) { CommandTimeout = 60 }; await cmd.ExecuteNonQueryAsync(); }
            async Task<bool> OnAsync() { Schema.ForgetEntries(); return await Schema.EntriesAsync(c, default, tx); }
            try
            {
                var file = typeof(Entry).Assembly.GetManifestResourceNames().Single(n => n.EndsWith("0170_rules_agreements_entry.sql", StringComparison.Ordinal));
                using var reader = new StreamReader(typeof(Entry).Assembly.GetManifestResourceStream(file)!);
                var script = await reader.ReadToEndAsync();
                var block = script[script.IndexOf("IF OBJECT_ID('app.group_entry'", StringComparison.Ordinal)..script.IndexOf("END OF BLOCK \"GROUP RULES\"", StringComparison.Ordinal)];
                var steps = System.Text.RegularExpressions.Regex.Split(block, @"^\s*GO\s*$", System.Text.RegularExpressions.RegexOptions.Multiline)[..^1];
                check(await OnAsync(), "older script: here everything is there");
                foreach (var table in new[] { "group_person", "group_through" })
                {
                    await RunAsync($"ALTER TABLE app.{table} DROP COLUMN told_controller;");
                    check(!await OnAsync(), $"older script: without the last column of {table} it is switched off");
                    foreach (var step in steps) await RunAsync(step);
                    check(await OnAsync(), $"older script: the script once more adds it to {table}");
                }
            }
            finally
            {
                await tx.RollbackAsync();
                Schema.ForgetEntries();
                await Schema.EntriesAsync(c, default);
            }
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
