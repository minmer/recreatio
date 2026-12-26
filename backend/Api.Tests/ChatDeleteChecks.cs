using System.Text.Json;
using System.Text.Json.Nodes;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

/// <summary>
/// 2026-12-23 — Phase 0 (PEOPLE-AND-GROUPS.md §12.2, §14.3): EINE ROZMOWA ZU ZWEIT NUR FÜR MICH LÖSCHEN
/// (<see cref="ChatHidden"/>, <c>Chat.RemoveRowsAsync</c>). Ohne Datenbank: der Schalter, was Löschen bei welcher Art
/// tut, und wann der Dienst ablehnt. Mit Datenbank (nur <c>PHASE0_DB</c>, eine LocalDB): zu zweit mit Schalter — A löscht,
/// B behält alles, B schreibt, A sieht nur das Neue, B löscht, A löscht noch einmal, alles weg; A und B nacheinander ohne
/// Schreiben dazwischen; eine Seite, die mehrere Konten halten; ohne Schalter wie bisher; eine Gruppe bleibt unberührt.
/// </summary>
internal static class ChatDeleteChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        /* -- Ohne Datenbank ----------------------------------------------------------------------------------- */
        check(ChatHidden.ModeOf("direct", true) == ChatHidden.Mine && ChatHidden.ModeOf("direct", false) == ChatHidden.All,
            "chat delete: a direct chat is deleted only for oneself with the switch on, for both with it off");
        check(new[] { "group", "area", "channel", "self", "seat" }.All(kind => ChatHidden.ModeOf(kind, true) == ChatHidden.All),
            "chat delete: group, area, channel, notes and seat chats are deleted for everyone, as before");
        check(ChatHidden.Refused(ChatHidden.Mine, ChatHidden.Mine) is null && ChatHidden.Refused(ChatHidden.All, ChatHidden.All) is null
            && ChatHidden.Refused(ChatHidden.All, null) is null,
            "chat delete: the browser's promise matches — it goes (an old browser deleting for everyone as well)");
        check(ChatHidden.Refused(ChatHidden.Mine, null) == ChatHidden.Mine && ChatHidden.Refused(ChatHidden.Mine, ChatHidden.All) == ChatHidden.Mine
            && ChatHidden.Refused(ChatHidden.All, ChatHidden.Mine) == ChatHidden.All,
            "chat delete: a browser that promised something else (or an old one, for a per-side delete) is refused, never silently");

        IConfiguration Config(string? value) => new ConfigurationBuilder()
            .AddInMemoryCollection(value is null ? new Dictionary<string, string?>() : new Dictionary<string, string?> { [ChatHidden.Switch] = value }).Build();
        check(ChatHidden.PerSide(Config(null)) && ChatHidden.PerSide(Config("true")) && !ChatHidden.PerSide(Config("false")),
            "chat delete: the switch defaults to on and can be turned off");
        var settings = AppSettings();
        check(settings is not null && ChatHidden.PerSide(new ConfigurationBuilder().AddJsonFile(settings).Build())
            && new ConfigurationBuilder().AddJsonFile(settings).Build()[ChatHidden.Switch] is not null,
            "chat delete: appsettings.json names the switch, and it is on");

        var connection = Phase0Db.Connection("ChatDeleteChecks");
        if (connection is null) return;
        await new Scenario(connection, check).RunAsync();
    }

    /// <summary>backend/Api/appsettings.json — gesucht über dem Programm und über dem Arbeitsordner (die Läufe bauen auch nach außerhalb).</summary>
    private static string? AppSettings()
    {
        foreach (var start in new[] { AppContext.BaseDirectory, Directory.GetCurrentDirectory() })
        {
            for (var dir = new DirectoryInfo(start); dir is not null; dir = dir.Parent)
            {
                var file = Path.Combine(dir.FullName, "backend", "Api", "appsettings.json");
                if (File.Exists(file)) return file;
            }
        }
        return null;
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = "p0chatdelete-" + Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> roles = [], accounts = [], areas = [], chats = [];

        private async Task<SqlConnection> OpenAsync()
        {
            var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            return c;
        }

        private async Task ExecAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<int> CountAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return (int)(await cmd.ExecuteScalarAsync())!;
        }

        /* -- Bausteine (wie AreaDeletionChecks) ------------------------------------------------------------ */

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            roles.Add(id);
            return id;
        }

        /// <summary>Ein Konto mit Wurzel (kind account) und einer Person, die sie hält.</summary>
        private async Task<(Guid Account, Guid Person)> AccountAsync(string who)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                """, ("@id", account), ("@login", $"{stamp}-{who}"), ("@b", Blob), ("@now", now), ("@root", root));
            accounts.Add(account);
            await HoldsAsync(root, person);
            return (account, person);
        }

        private async Task HoldsAsync(Guid from, Guid to) =>
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
                """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"{stamp} {name}"), ("@now", now));
            areas.Add(id);
            return id;
        }

        private async Task MemberAsync(Guid role, Guid area, string capability, Guid by, bool revoked = false) =>
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at, revoked_at)
                VALUES (NEWID(), @role, N'area', @area, @cap, @by, @b, @now, DATEADD(day, 700, @now), CASE WHEN @revoked = 1 THEN @now END);
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @by, @now);
                """, ("@role", role), ("@area", area), ("@cap", capability), ("@by", by), ("@b", Blob), ("@now", now), ("@revoked", revoked ? 1 : 0));

        /// <summary>Eine Rozmowa an ihrem eigenen Bereich (zu zweit mit dem Paar, wie <c>Chat.CreateAsync</c>).</summary>
        private async Task<Guid> ChatAsync(Guid area, string kind, Guid by, Guid? with = null)
        {
            var id = Guid.NewGuid();
            var pair = with is null ? null : string.Join("|", new[] { Ids.ToText(by), Ids.ToText(with.Value) }.OrderBy(x => x, StringComparer.Ordinal));
            await ExecAsync("""
                INSERT INTO app.chat (id, area_id, kind, pair_key, created_at, posting_policy, created_by_role_id)
                VALUES (@id, @area, @kind, @pair, @now, N'members', @by);
                """, ("@id", id), ("@area", area), ("@kind", kind), ("@pair", (object?)pair ?? DBNull.Value), ("@now", now), ("@by", by));
            chats.Add(id);
            return id;
        }

        /// <summary>Eine Nachricht (gesendet: mit Fassung und <c>last_message_at</c>, wie <c>Chat.PostAsync</c>; sonst bereitgelegt).</summary>
        private async Task<Guid> MessageAsync(Guid chat, Guid author, DateTimeOffset at, string state = "sent")
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.chat_message (id, chat_id, epoch, body_sha256, signature, signed_at, created_at, author_role_id, author_person_id, body_sealed, schedule_state, scheduled_at)
                VALUES (@id, @chat, 1, @b, @b, @at, @at, @author, @author, @b, @state, CASE WHEN @state = N'pending' THEN DATEADD(day, 1, @at) END);
                INSERT INTO app.chat_message_version (message_id, version, epoch, body_sealed, body_sha256, signature, signed_at, created_at)
                VALUES (@id, 1, 1, @b, @b, @b, @at, @at);
                UPDATE app.chat SET last_message_at = @at WHERE id = @chat AND @state = N'sent';
                """, ("@id", id), ("@chat", chat), ("@b", Blob), ("@at", at), ("@author", author), ("@state", state));
            return id;
        }

        private async Task<List<Guid>> RolesOfAsync(Guid account)
        {
            await using var c = await OpenAsync();
            return (await Workspace.RolesOfAsync(c, account, default)).Select(r => r.Id).ToList();
        }

        /// <summary>Wie der Endpunkt: dieselbe Transaktion (<c>Chat.RemoveRowsAsync</c>), mit der Art, die der Schalter sagt.</summary>
        private async Task<bool> RemoveAsync(Guid chat, Guid area, string kind, Guid account, DateTimeOffset at, bool perSide = true)
        {
            var mine = await RolesOfAsync(account);
            await using var c = await OpenAsync();
            var (gone, _, _) = await Chat.RemoveRowsAsync(c, chat, area, ChatHidden.ModeOf(kind, perSide), account, mine, at, default);
            return gone;
        }

        /* -- Was ein Konto sieht: dieselben Regeln, die Liste, Nachrichten und Glocke brauchen --------------- */

        private Task<int> ShownChatAsync(Guid chat, Guid account) =>
            CountAsync($"SELECT COUNT(*) FROM app.chat c WHERE c.id = @chat AND {ChatHidden.ChatShown("c", "@account")};", ("@chat", chat), ("@account", account));

        private Task<int> ShownMessagesAsync(Guid chat, Guid account) =>
            CountAsync($"SELECT COUNT(*) FROM app.chat_message m WHERE m.chat_id = @chat AND m.schedule_state = N'sent' AND {ChatHidden.MessageShown("m", "@account")};",
                ("@chat", chat), ("@account", account));

        private async Task<List<Guid>> MarkedAsync(Guid account)
        {
            await using var c = await OpenAsync();
            return (await ChatHidden.MarksAsync(c, account, default)).Select(m => m.Chat).ToList();
        }

        /// <summary>Das Ungelesene — dieselbe Rechnung wie die Liste der Rozmowy (<c>Chat.ListAsync</c>).</summary>
        private async Task<int> UnreadAsync(Guid chat, Guid account)
        {
            var mine = await RolesOfAsync(account);
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand($"""
                SELECT (SELECT COUNT(*) FROM app.chat_message m
                         WHERE m.chat_id = c.id AND m.schedule_state = N'sent' AND m.deleted_at IS NULL
                           AND m.created_at > {ChatReaders.AccountReadPoint("r.read_at", "c.id", names)}
                           AND (m.author_role_id IS NULL OR m.author_role_id NOT IN ({names})
                                OR (m.author_person_id IS NOT NULL AND m.author_person_id NOT IN ({names}))))
                FROM app.chat c LEFT JOIN app.chat_read r ON r.chat_id = c.id AND r.account_id = @account
                WHERE c.id = @chat;
                """, c);
            cmd.Parameters.AddWithValue("@chat", chat);
            cmd.Parameters.AddWithValue("@account", account);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
            return (int)(await cmd.ExecuteScalarAsync())!;
        }

        /// <summary>Die Glocke (<c>Notify.BuildAsync</c>): steht die Rozmowa darin?</summary>
        private async Task<bool> InBellAsync(Guid chat, Guid account)
        {
            await using var c = await OpenAsync();
            var bell = JsonNode.Parse(JsonSerializer.Serialize(await Notify.BuildAsync(c, account, null, default)));
            return bell?["chats"]?["list"]?.AsArray().Any(x => x?["chatId"]?.GetValue<string>() == Ids.ToText(chat)) == true;
        }

        private Task<int> RowsAsync(Guid chat) =>
            CountAsync("""
                SELECT (SELECT COUNT(*) FROM app.chat WHERE id = @chat) + (SELECT COUNT(*) FROM app.chat_message WHERE chat_id = @chat)
                     + (SELECT COUNT(*) FROM app.chat_hidden WHERE chat_id = @chat) + (SELECT COUNT(*) FROM app.chat_read WHERE chat_id = @chat);
                """, ("@chat", chat));

        /* -- Der Ablauf ------------------------------------------------------------------------------------ */

        public async Task RunAsync()
        {
            try
            {
                await PerSideAsync();
                await OneAfterTheOtherAsync();
                await SharedSideAsync();
                await SwitchOffAsync();
                await LatestAsync();
            }
            finally
            {
                await CleanupAsync();
            }
        }

        /// <summary>A löscht; B behält alles; B schreibt; A sieht nur das Neue; B löscht — A hat noch etwas; A löscht wieder: weg.</summary>
        private async Task PerSideAsync()
        {
            var a = await AccountAsync("a");
            var b = await AccountAsync("b");
            var area = await AreaAsync("Rozmowa");
            await MemberAsync(a.Person, area, "admin", a.Person);
            await MemberAsync(b.Person, area, "write", a.Person);
            var chat = await ChatAsync(area, "direct", a.Person, b.Person);

            /* Eine Gruppe daneben, mit beiden — sie bleibt, wie sie ist. */
            var groupArea = await AreaAsync("Gruppe");
            await MemberAsync(a.Person, groupArea, "admin", a.Person);
            await MemberAsync(b.Person, groupArea, "write", a.Person);
            var group = await ChatAsync(groupArea, "group", a.Person);

            var t0 = now.AddHours(-1);
            await MessageAsync(chat, a.Person, t0);
            await MessageAsync(chat, b.Person, t0.AddSeconds(1));
            await MessageAsync(group, b.Person, t0.AddSeconds(1));
            var minePending = await MessageAsync(chat, a.Person, t0.AddSeconds(1.5), "pending");
            var theirsPending = await MessageAsync(chat, b.Person, t0.AddSeconds(1.5), "pending");

            check(await UnreadAsync(chat, a.Account) == 1 && await InBellAsync(chat, a.Account),
                "chat delete (setup): B's message is unread for A and in A's bell");

            var gone = await RemoveAsync(chat, area, "direct", a.Account, t0.AddSeconds(2));
            check(!gone && await CountAsync("SELECT COUNT(*) FROM app.chat WHERE id = @c;", ("@c", chat)) == 1,
                "chat delete: A deletes a direct chat — it is not deleted, B still has it");
            check(await ShownChatAsync(chat, a.Account) == 0 && await ShownMessagesAsync(chat, a.Account) == 0 && (await MarkedAsync(a.Account)).Contains(chat),
                "chat delete: A no longer sees the chat nor any of its messages (and A's marks name it)");
            check(await UnreadAsync(chat, a.Account) == 0 && !await InBellAsync(chat, a.Account),
                "chat delete: nothing of it is unread for A, and A's bell does not name it");
            check(await ShownChatAsync(chat, b.Account) == 1 && await ShownMessagesAsync(chat, b.Account) == 2 && (await MarkedAsync(b.Account)).Count == 0,
                "chat delete: B still sees the chat with all messages");
            check(await CountAsync("SELECT COUNT(*) FROM app.chat_message WHERE id = @m AND schedule_state = N'cancelled' AND body_sealed IS NULL;", ("@m", minePending)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.chat_message WHERE id = @m AND schedule_state = N'pending';", ("@m", theirsPending)) == 1,
                "chat delete: A's own waiting message does not go out later; B's waiting message stays");
            check(await ShownChatAsync(group, a.Account) == 1 && await ShownMessagesAsync(group, a.Account) == 1,
                "chat delete: A's group chat is not affected");

            await MessageAsync(chat, b.Person, t0.AddSeconds(3));
            check(await ShownChatAsync(chat, a.Account) == 1 && await ShownMessagesAsync(chat, a.Account) == 1 && await UnreadAsync(chat, a.Account) == 1
                && await InBellAsync(chat, a.Account),
                "chat delete: B writes again — the chat comes back for A with only the new message (unread, in the bell)");
            check(await ShownMessagesAsync(chat, b.Account) == 3, "chat delete: B sees all three messages");

            gone = await RemoveAsync(chat, area, "direct", b.Account, t0.AddSeconds(4));
            check(!gone && await ShownChatAsync(chat, b.Account) == 0 && await ShownChatAsync(chat, a.Account) == 1 && await ShownMessagesAsync(chat, a.Account) == 1,
                "chat delete: B deletes too after writing — B's new message stays with A, so the chat stays (for A only)");
            check(await CountAsync("SELECT COUNT(*) FROM app.chat_message WHERE id = @m AND schedule_state = N'cancelled';", ("@m", theirsPending)) == 1,
                "chat delete: B's own waiting message does not go out after B deleted");

            gone = await RemoveAsync(chat, area, "direct", a.Account, t0.AddSeconds(5));
            check(gone && await RowsAsync(chat) == 0,
                "chat delete: A deletes again — nobody has anything left, every row of the chat is gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.chat WHERE id = @c;", ("@c", group)) == 1 && await ShownMessagesAsync(group, a.Account) == 1,
                "chat delete: the group chat is still there");
        }

        /// <summary>A löscht, dann B — ohne dass jemand dazwischen schreibt: beim Zweiten ist sie für beide weg, wie bisher.</summary>
        private async Task OneAfterTheOtherAsync()
        {
            var a = await AccountAsync("c");
            var b = await AccountAsync("d");
            var area = await AreaAsync("Rozmowa");
            await MemberAsync(a.Person, area, "admin", a.Person);
            await MemberAsync(b.Person, area, "write", a.Person);
            var chat = await ChatAsync(area, "direct", a.Person, b.Person);
            var t0 = now.AddMinutes(-30);
            await MessageAsync(chat, a.Person, t0);
            await MessageAsync(chat, b.Person, t0.AddSeconds(1));

            var first = await RemoveAsync(chat, area, "direct", a.Account, t0.AddSeconds(2));
            check(!first && await ShownMessagesAsync(chat, b.Account) == 2, "chat delete: the first one deletes — the other keeps both messages");
            var second = await RemoveAsync(chat, area, "direct", b.Account, t0.AddSeconds(3));
            check(second && await RowsAsync(chat) == 0, "chat delete: the second one deletes — gone for both, every row");
        }

        /// <summary>Eine Seite ist eine Rolle mit zwei Konten: jedes löscht nur für sich; weg erst, wenn alle gelöscht haben.</summary>
        private async Task SharedSideAsync()
        {
            var a = await AccountAsync("e");
            var b1 = await AccountAsync("f");
            var b2 = await AccountAsync("g");
            var gone = await AccountAsync("h");
            var office = await RoleAsync("role");
            await HoldsAsync(b1.Person, office);
            await HoldsAsync(b2.Person, office);
            var area = await AreaAsync("Rozmowa");
            await MemberAsync(a.Person, area, "admin", a.Person);
            await MemberAsync(office, area, "write", a.Person);
            /* Wer nicht mehr dazugehört, hält niemanden auf. */
            await MemberAsync(gone.Person, area, "write", a.Person, revoked: true);
            var chat = await ChatAsync(area, "direct", a.Person, office);
            var t0 = now.AddMinutes(-20);
            await MessageAsync(chat, office, t0);

            check(!await RemoveAsync(chat, area, "direct", a.Account, t0.AddSeconds(1))
                && await ShownChatAsync(chat, b1.Account) == 1 && await ShownChatAsync(chat, b2.Account) == 1,
                "chat delete: a role held by two accounts — both still see it after the other side deleted");
            check(!await RemoveAsync(chat, area, "direct", b1.Account, t0.AddSeconds(2))
                && await ShownChatAsync(chat, b1.Account) == 0 && await ShownChatAsync(chat, b2.Account) == 1 && await ShownMessagesAsync(chat, b2.Account) == 1,
                "chat delete: one holder of that role deletes only for themselves; the other holder keeps the copy");
            check(await RemoveAsync(chat, area, "direct", b2.Account, t0.AddSeconds(3)) && await RowsAsync(chat) == 0,
                "chat delete: when every account that can read it has deleted it (a revoked one does not count), it is gone");
        }

        /// <summary>Ohne Schalter: einmal löschen nimmt es beiden, wie bisher.</summary>
        private async Task SwitchOffAsync()
        {
            var a = await AccountAsync("i");
            var b = await AccountAsync("j");
            var area = await AreaAsync("Rozmowa");
            await MemberAsync(a.Person, area, "admin", a.Person);
            await MemberAsync(b.Person, area, "write", a.Person);
            var chat = await ChatAsync(area, "direct", a.Person, b.Person);
            var t0 = now.AddMinutes(-10);
            await MessageAsync(chat, b.Person, t0);

            check(await RemoveAsync(chat, area, "direct", a.Account, t0.AddSeconds(1), perSide: false) && await RowsAsync(chat) == 0,
                "chat delete: with the switch off, one delete removes the direct chat for both, as before");
        }

        /// <summary>2026-12-26 — die letzten Nachrichten aller Rozmowy in einer Antwort (<c>Chat.ReadLatestAsync</c>): dieselben Grenzen wie die Liste.</summary>
        private async Task LatestAsync()
        {
            var a = await AccountAsync("k");
            var b = await AccountAsync("l");
            var stranger = await AccountAsync("m");
            var t0 = now.AddMinutes(-5);

            async Task<List<Chat.LatestChat>> ReadAsync(Guid account, int take)
            {
                var mine = await RolesOfAsync(account);
                await using var c = await OpenAsync();
                return await Chat.ReadLatestAsync(c, account, mine, take, default);
            }
            static List<string> Ids_(Chat.LatestChat one) =>
                one.Messages.Select(m => JsonNode.Parse(JsonSerializer.Serialize(m))!["messageId"]!.GetValue<string>()).ToList();

            var groupArea = await AreaAsync("Gruppe");
            await MemberAsync(a.Person, groupArea, "admin", a.Person);
            await MemberAsync(b.Person, groupArea, "read", a.Person);
            var group = await ChatAsync(groupArea, "group", a.Person);
            var sent = new List<Guid>();
            for (var i = 0; i < 7; i++) sent.Add(await MessageAsync(group, a.Person, t0.AddSeconds(i)));
            await MessageAsync(group, a.Person, t0.AddSeconds(8), "pending");

            var directArea = await AreaAsync("Rozmowa");
            await MemberAsync(a.Person, directArea, "admin", a.Person);
            await MemberAsync(b.Person, directArea, "write", a.Person);
            var direct = await ChatAsync(directArea, "direct", a.Person, b.Person);
            await MessageAsync(direct, a.Person, t0.AddSeconds(20));

            var one = await ReadAsync(b.Account, 1);
            check(one.Select(x => x.Chat).SequenceEqual([direct, group]) && one.All(x => x.Messages.Count == 1) && Ids_(one[1])[0] == Ids.ToText(sent[6]),
                "chat latest: every readable chat, the last moved first, each with its newest sent message (a waiting one is not there)");
            var five = await ReadAsync(b.Account, 5);
            check(Ids_(five[1]).SequenceEqual(sent.Skip(2).Select(Ids.ToText)), "chat latest: five of each, the oldest first");
            check((await ReadAsync(b.Account, 999))[1].Messages.Count == 7 && (await ReadAsync(b.Account, -3))[1].Messages.Count == 1,
                "chat latest: the number asked for stays within its limits");
            check((await ReadAsync(stranger.Account, 5)).Count == 0, "chat latest: a stranger gets nothing");

            await RemoveAsync(direct, directArea, "direct", b.Account, t0.AddSeconds(21));
            check((await ReadAsync(b.Account, 5)).Select(x => x.Chat).SequenceEqual([group]) && (await ReadAsync(a.Account, 5)).Count == 2,
                "chat latest: a chat deleted for oneself is not there, for the other it is");
            await MessageAsync(direct, a.Person, t0.AddSeconds(22));
            check((await ReadAsync(b.Account, 5))[0] is var back && back.Chat == direct && back.Messages.Count == 1,
                "chat latest: written again — only what came after deleting");

            await ExecAsync("UPDATE app.chat_message SET body_sealed = CONVERT(varbinary(max), REPLICATE(CONVERT(varchar(max), 'x'), 9000)) WHERE chat_id = @c;", ("@c", group));
            var heavy = (await ReadAsync(b.Account, 5)).Single(x => x.Chat == group);
            check(Ids_(heavy).SequenceEqual([Ids.ToText(sent[6])]), "chat latest: long messages — the newest always, older ones only up to the limit");
        }

        private async Task CleanupAsync()
        {
            static string In(IEnumerable<Guid> ids) => ids.Any() ? string.Join(", ", ids.Select(id => $"'{id}'")) : "NULL";
            try
            {
                await ExecAsync($"""
                    DELETE FROM app.chat_hidden WHERE chat_id IN ({In(chats)}) OR account_id IN ({In(accounts)});
                    DELETE FROM app.chat_read WHERE chat_id IN ({In(chats)}) OR account_id IN ({In(accounts)});
                    DELETE FROM app.chat_message_version WHERE message_id IN (SELECT id FROM app.chat_message WHERE chat_id IN ({In(chats)}));
                    DELETE FROM app.chat_message WHERE chat_id IN ({In(chats)});
                    DELETE FROM app.chat WHERE id IN ({In(chats)});
                    DELETE FROM app.certificate WHERE scope_id IN ({In(areas)});
                    DELETE FROM app.key_grant WHERE role_id IN ({In(roles)});
                    DELETE FROM app.area_epoch WHERE area_id IN ({In(areas)});
                    DELETE FROM app.area WHERE id IN ({In(areas)});
                    DELETE FROM app.role_edge WHERE from_role_id IN ({In(roles)}) OR to_role_id IN ({In(roles)});
                    /* Die Glocke merkt sich, was sie zeigte (Notify.BuildAsync). */
                    DELETE FROM app.notify_seen WHERE account_id IN ({In(accounts)});
                    DELETE FROM app.account_state WHERE account_id IN ({In(accounts)});
                    DELETE FROM app.account WHERE id IN ({In(accounts)});
                    DELETE FROM app.role WHERE id IN ({In(roles)});
                    """);
                check(true, "chat delete: test rows removed");
            }
            catch (SqlException e)
            {
                check(false, $"chat delete: test rows removed — {e.Message}");
            }
        }
    }
}
