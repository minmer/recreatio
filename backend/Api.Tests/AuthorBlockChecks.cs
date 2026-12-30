using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

/// <summary>
/// 2026-12-30 — THE OPERATOR BLOCKS THE ACCOUNT OF AN AUTHOR (<see cref="Reports"/>, <c>Reports.Author.cs</c>), over HTTP against a LocalDB
/// (<see cref="Phase0Db"/>, never the production), with real signatures: only after the content is blocked, only with the report's secret and
/// the next step of the chain; the sessions end, the right password is told why, a wrong one is not; the way back without the secret; never
/// the operator's own account, never a group's role, never a person in two accounts. The decision about the content goes the same way as
/// before. The steps of this check are taken out of the chain at the end. Rows: prefix <c>zz-aub</c>.
/// </summary>
internal static class AuthorBlockChecks
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

    private sealed record Who(Guid Account, Guid Root, Guid Person, string Session, byte[] PasswordKey, string Login);

    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, "author's account: " + what); count++; }

        var connectionString = Phase0Db.Connection("AuthorBlockChecks");
        if (connectionString is null) return;
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connectionString);

        using var signing = RSA.Create(2048);
        using var other = RSA.Create(2048);
        var operatorRole = Guid.NewGuid();
        var stamp = Guid.NewGuid().ToString("N")[..8];
        var now = DateTimeOffset.UtcNow;

        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["Operator:RoleId"] = operatorRole.ToString() });
        builder.Services.AddSingleton<Db>();
        await using var app = builder.Build();
        app.Urls.Add("http://127.0.0.1:0");
        Reports.Map(app);
        Auth.Map(app);
        using var http = new HttpClient(new SocketsHttpHandler { UseCookies = false });

        async Task<object?> Sql(string sql, params (string Name, object Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return await cmd.ExecuteScalarAsync() is { } found and not DBNull ? found : null;
        }
        async Task<(int Status, JsonElement Json)> Ask(string path, object? body = null, string? session = null)
        {
            using var request = new HttpRequestMessage(body is null ? HttpMethod.Get : HttpMethod.Post, path);
            if (session is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={session}");
            if (body is not null) request.Content = new StringContent(JsonSerializer.Serialize(body, Web), Encoding.UTF8, "application/json");
            using var response = await http.SendAsync(request);
            var text = await response.Content.ReadAsStringAsync();
            return ((int)response.StatusCode, text == "" ? default : JsonDocument.Parse(text).RootElement.Clone());
        }
        Task Role(Guid id, string kind, byte[]? spki = null) => Sql("""
            INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
            VALUES (@id, @kind, @b, @spki, @now, @b, @b, @b);
            """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@spki", spki ?? Blob), ("@now", now));
        Task Holds(Guid from, Guid to) => Sql("""
            INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
            """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));
        async Task<Who> Account(string name)
        {
            var who = new Who(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Token.NewSecret(), RandomNumberGenerator.GetBytes(Password.OutputBytes), $"zz-aub-{stamp}-{name}");
            var salt = Password.NewSalt();
            await Role(who.Root, "account");
            await Role(who.Person, "person");
            await Holds(who.Root, who.Person);
            await Sql("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @salt, @salt, @verifier, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @session, @now, DATEADD(hour, 2, @now));
                """, ("@id", who.Account), ("@login", who.Login), ("@salt", salt), ("@verifier", Password.DeriveLoginVerifier(who.PasswordKey, salt)), ("@b", Blob),
                ("@now", now), ("@root", who.Root), ("@session", Token.HashSecret(who.Session)));
            return who;
        }

        var startedAt = (long)(await Sql("SELECT ISNULL(MAX(sequence), 0) FROM app.takedown_ledger;"))!;
        /* The next step of the chain, signed as the browser of the operator does it. */
        async Task<object> Signed(Guid report, string kind, Guid item, string action, RSA? key = null, long? sequence = null)
        {
            var last = (long)(await Sql("SELECT ISNULL(MAX(sequence), 0) FROM app.takedown_ledger;"))!;
            var hash = await Sql("SELECT TOP 1 entry_hash FROM app.takedown_ledger ORDER BY sequence DESC;") as byte[] ?? TakedownEntryRecord.Genesis;
            var step = new TakedownEntryRecord
            {
                Sequence = sequence ?? last + 1, PreviousHash = hash, EntryId = Guid.NewGuid(), ReportId = report, ItemKind = kind, ItemId = item, Action = action,
                SignerRoleId = operatorRole, SignedUtc = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds())
            };
            return new
            {
                entryId = Ids.ToText(step.EntryId), sequence = step.Sequence, previousHash = Crypto.ToHex(hash), signedAt = step.SignedUtc.ToUnixTimeSeconds(),
                signature = Base64Url.Encode(LedgerEntry.Sign(key ?? signing, step.EntryHash()))
            };
        }

        var reports = new List<Guid>();
        try
        {
            await app.StartAsync();
            http.BaseAddress = new Uri(app.Urls.First());

            await Role(operatorRole, "group", signing.ExportSubjectPublicKeyInfo());
            var chief = await Account("chief");
            await Holds(chief.Person, operatorRole);
            var second = await Account("second");
            await Holds(second.Person, operatorRole);
            var author = await Account("author");
            var neighbour = await Account("neighbour");

            async Task<(Guid Report, Guid Item, string Secret)> Report()
            {
                var (id, item, secret) = (Guid.NewGuid(), Guid.NewGuid(), RandomNumberGenerator.GetBytes(32));
                await Sql("""
                    INSERT INTO app.report (id, item_kind, item_id, reason, state, operator_role_id, decision_sha256, receipt_sha256, received_at)
                    VALUES (@id, N'message', @item, N'other', N'received', @role, @hash, @receipt, @now);
                    """, ("@id", id), ("@item", item), ("@role", operatorRole), ("@hash", SHA256.HashData(secret)), ("@receipt", RandomNumberGenerator.GetBytes(32)), ("@now", now));
                reports.Add(id);
                return (id, item, Base64Url.Encode(secret));
            }
            async Task<string> State(Guid report) => (await Ask($"/workspace/report/{report}/author", null, chief.Session)).Json.GetProperty("state").GetString()!;
            async Task<(int Status, JsonElement Json)> Decide(Guid report, Guid account, string action, string? secret, RSA? key = null, long? sequence = null, string? session = null) =>
                await Ask($"/workspace/report/{report}/author", new { action, accountId = Ids.ToText(account), secret, entry = await Signed(report, "account", account, action, key, sequence) }, session ?? chief.Session);
            async Task<bool> Disabled(Guid account) => await Sql("SELECT disabled_at FROM app.account WHERE id = @id;", ("@id", account)) is not null;
            async Task<int> Login(Who who, bool right = true) => (await Ask("/auth/login", new { loginId = who.Login, passwordKeyBase64Url = Base64Url.Encode(right ? who.PasswordKey : RandomNumberGenerator.GetBytes(who.PasswordKey.Length)) })).Status;

            /* -- The decision about the content, the same as before -- */
            var (one, item, secret) = await Report();
            async Task<int> Content(Guid report, Guid thing, string action, string? s, RSA? key = null) =>
                (await Ask($"/workspace/report/{report}/decide", new { action, secret = s, reasonCode = "illegal", entry = await Signed(report, "message", thing, action, key) }, chief.Session)).Status;
            check(await State(one) == "none", "before the content is blocked there is no account to block");
            check(await Content(one, item, "block", secret, other) == 403 && await Content(one, item, "block", Base64Url.Encode(new byte[32])) == 403, "content: a foreign signature and a wrong secret are refused");
            check(await Content(one, item, "block", secret) == 200, "content: blocked with a signed step");
            check(await State(one) == "none", "content without a known author: nothing to block");

            /* -- The account behind it -- */
            async Task By(Guid report, Guid role) => await Sql("UPDATE app.takedown SET author_role_id = @role WHERE report_id = @id;", ("@role", role), ("@id", report));
            await By(one, author.Person);
            var (status, json) = await Ask($"/workspace/report/{one}/author", null, chief.Session);
            check(json.GetProperty("state").GetString() == "open" && json.GetProperty("accountId").GetString() == Ids.ToText(author.Account), "the account of the person who wrote it");
            check((await Ask($"/workspace/report/{one}/author", null, author.Session)).Status == 403 && (await Ask($"/workspace/report/{one}/author")).Status == 401
                  && (await Decide(one, author.Account, "block", secret, session: neighbour.Session)).Status == 403, "only the operator");
            check((await Decide(one, author.Account, "block", secret, other)).Status == 403 && (await Decide(one, author.Account, "block", Base64Url.Encode(new byte[32]))).Status == 403
                  && (await Decide(one, author.Account, "block", secret, sequence: 1_000_000)).Status == 409 && (await Decide(one, neighbour.Account, "block", secret)).Status == 409
                  && (await Decide(one, author.Account, "delete", secret)).Status == 400 && !await Disabled(author.Account),
                "a foreign signature, a wrong secret, another place in the chain, another account, another action: nothing happens");
            check((await Ask("/session", null, author.Session)).Status == 200 && await Login(author) == 200, "until then they are signed in as always");

            /* What was still to be sent: one message of theirs, one of the neighbour. */
            Guid area = Guid.NewGuid(), chat = Guid.NewGuid(), theirs = Guid.NewGuid(), others = Guid.NewGuid();
            await Sql("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@area, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@area, 1, N'initial', @now);
                INSERT INTO app.chat (id, area_id, kind, created_at, posting_policy, created_by_role_id) VALUES (@chat, @area, N'area', @now, N'members', @a);
                INSERT INTO app.chat_message (id, chat_id, epoch, body_sha256, signature, signed_at, created_at, author_role_id, author_person_id, body_sealed, schedule_state, scheduled_at)
                VALUES (@m1, @chat, 1, @b, @b, @now, @now, @a, @a, @b, N'pending', DATEADD(day, 1, @now)), (@m2, @chat, 1, @b, @b, @now, @now, @n, @n, @b, N'pending', DATEADD(day, 1, @now));
                """, ("@area", area), ("@name", $"zz-aub {stamp}"), ("@now", now), ("@chat", chat), ("@a", author.Person), ("@n", neighbour.Person), ("@m1", theirs), ("@m2", others), ("@b", Blob));

            (status, json) = await Decide(one, author.Account, "block", secret);
            check((string)(await Sql("SELECT schedule_state FROM app.chat_message WHERE id = @id;", ("@id", theirs)))! == "failed"
                  && (string)(await Sql("SELECT schedule_state FROM app.chat_message WHERE id = @id;", ("@id", others)))! == "pending", "what they had planned to send stays unsent, what others planned does not");
            await Sql("DELETE FROM app.chat_message WHERE chat_id = @chat; DELETE FROM app.chat WHERE id = @chat; DELETE FROM app.area_epoch WHERE area_id = @area; DELETE FROM app.area WHERE id = @area;", ("@chat", chat), ("@area", area));
            check(status == 200 && json.GetProperty("state").GetString() == "blocked" && await Disabled(author.Account) && await State(one) == "blocked", "blocked");
            check((await Ask("/session", null, author.Session)).Status == 401
                  && (int)(await Sql("SELECT COUNT(*) FROM app.session WHERE account_id = @id AND revoked_at IS NULL;", ("@id", author.Account)))! == 0, "every session has ended");
            var told = await Ask("/auth/login", new { loginId = author.Login, passwordKeyBase64Url = Base64Url.Encode(author.PasswordKey) });
            check(told.Status == 403 && told.Json.GetProperty("verdict").GetString() == "account-blocked", "the right password hears that the account is blocked");
            check(await Login(author, right: false) == 401, "a wrong password hears nothing about it");
            check((await Ask("/session", null, neighbour.Session)).Status == 200, "nobody else is touched");
            check((await Decide(one, author.Account, "block", secret)).Status == 409, "blocking twice is refused");

            /* -- The way back: after half a year the text of the report and its secret are gone -- */
            (status, json) = await Decide(one, author.Account, "restore", null);
            check(status == 200 && !await Disabled(author.Account) && await State(one) == "open" && await Login(author) == 200, "opened again without the secret, and they sign in as before");
            check((await Ask("/session", null, author.Session)).Status == 401, "the old sessions stay ended");
            check((await Decide(one, author.Account, "restore", null)).Status == 409, "what is not blocked cannot be opened");
            await Sql("UPDATE app.account SET disabled_at = @now WHERE id = @id;", ("@now", now), ("@id", author.Account));
            check(await State(one) == "none" && (await Decide(one, author.Account, "restore", null)).Status == 409, "an account closed by hand is not opened here");
            await Sql("UPDATE app.account SET disabled_at = NULL WHERE id = @id;", ("@id", author.Account));

            /* -- Whom it never meets -- */
            var (two, thing, key2) = await Report();
            await Content(two, thing, "block", key2);
            await By(two, chief.Person);
            check(await State(two) == "none" && (await Decide(two, chief.Account, "block", key2)).Status == 409, "not the operator's own account");
            await By(two, second.Person);
            check(await State(two) == "none" && (await Decide(two, second.Account, "block", key2)).Status == 409, "not another account that holds the operator's role");
            var group = Guid.NewGuid();
            await Role(group, "group");
            await Holds(author.Person, group);
            await By(two, group);
            check(await State(two) == "none", "not what a group wrote");
            await Holds(neighbour.Root, author.Person);
            await By(two, author.Person);
            check(await State(two) == "none", "not a person who stands in two accounts");
            check(!await Disabled(chief.Account) && !await Disabled(second.Account) && !await Disabled(author.Account) && !await Disabled(neighbour.Account), "nobody was blocked by that");

            /* -- The chain holds -- */
            var (_, ledger) = await Ask("/workspace/reports/ledger", null, chief.Session);
            var steps = ledger.GetProperty("entries").EnumerateArray().Where(e => e.GetProperty("sequence").GetInt64() > startedAt).OrderBy(e => e.GetProperty("sequence").GetInt64()).ToList();
            check(steps.Count == 4 && string.Join(",", steps.Select(e => $"{e.GetProperty("itemKind").GetString()}:{e.GetProperty("action").GetString()}")) == "message:block,account:block,account:restore,message:block"
                  && steps.Skip(1).Zip(steps).All(p => p.First.GetProperty("previousHash").GetString() == p.Second.GetProperty("entryHash").GetString()), "four steps, each hangs on the one before; what was refused left none");
            Console.WriteLine($"AuthorBlockChecks: {count} checks passed (with database).");
        }
        finally
        {
            foreach (var id in reports) await Sql("DELETE FROM app.takedown WHERE report_id = @id; DELETE FROM app.report WHERE id = @id;", ("@id", id));
            await Sql("DELETE FROM app.takedown_ledger WHERE sequence > @n;", ("@n", startedAt));
            await Sql("""
                DELETE s FROM app.session s JOIN app.account a ON a.id = s.account_id WHERE a.login_id LIKE @like;
                DELETE FROM app.account WHERE login_id LIKE @like;
                """, ("@like", $"zz-aub-{stamp}-%"));
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
        }
    }
}
