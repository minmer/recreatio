using System.Net.Http.Headers;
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
/// 2026-12-30 — THE BIN FOR PAGES (<see cref="PageBin"/>).
///
/// <para><b>Without a database:</b> which entries of a menu lead to a page, and the menu without them.</para>
///
/// <para>
/// <b>With a database</b> (<see cref="Phase0Db"/>, never the production): the real endpoints over HTTP. Put aside: gone for everybody and in
/// every list; brought back: as before, to the byte; the daily job; and, in a database without step 0169, that nothing has changed. Rows with
/// the prefix <c>zz-bin</c>, files in a folder of their own that goes afterwards.
/// </para>
/// </summary>
internal static class PageBinChecks
{
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, .. Enumerable.Range(0, 120).Select((i) => (byte)i)];
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, "bin: " + what); count++; }

        Pure(check);
        var connection = Phase0Db.Connection("PageBinChecks");
        if (connection is null) { Console.WriteLine($"PageBinChecks: {count} checks passed (no database)."); return; }

        var folder = Path.Combine(Path.GetTempPath(), $"zz-bin-{Guid.NewGuid():N}");
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        try
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", connection);
            PageBin.Forget();
            await using var scenario = new Scenario(connection, folder, check);
            await scenario.RunAsync();
            Console.WriteLine($"PageBinChecks: {count} checks passed (with database{(scenario.Old ? ", without step 0169" : "")}).");
        }
        finally
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            PageFiles.Forget();
            PageBin.Forget();
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }

    private static JsonElement Menu(params object[] items) => JsonSerializer.SerializeToElement(items);

    private static object Entry(string label, string kind, string? target, params object[] children) => new { label, kind, target = target ?? "", children };

    private static void Pure(Action<bool, string> check)
    {
        check(PageBin.TargetOf("abs", "/Parafia/Oaza/", "x") == "parafia/oaza" && PageBin.TargetOf("rel", "oaza", "parafia") == "parafia/oaza"
              && PageBin.TargetOf("rel", "../b", "a/c") == "a/b" && PageBin.TargetOf("rel", "../..", "a") == "" && PageBin.TargetOf("rel", "", "a") == "a"
              && PageBin.TargetOf("url", "https://example.org", "a") is null && PageBin.TargetOf("none", "", "a") is null, "a target is reckoned as the browser reckons it");
        var menu = Menu(
            Entry("One", "abs", "p/one"),
            Entry("Two", "abs", "p/two", Entry("Three", "rel", "three"), Entry("Out", "url", "https://example.org")),
            Entry("Head", "none", null, Entry("One again", "rel", "one")),
            Entry("Empty head", "none", null));
        check(PageBin.TargetsOf(menu, "p").SetEquals(["p/one", "p/two", "p/three"]), "a menu names every page it leads to, at any depth");
        var left = PageBin.Without(menu, "p", new HashSet<string> { "p/one" }).GetRawText();
        check(!left.Contains("One") && !left.Contains("\"Head\"") && left.Contains("Two") && left.Contains("Three") && left.Contains("Empty head"),
            "an entry goes, and a heading that has nothing left below it; one that was empty before stays");
        var headed = PageBin.Without(menu, "p", new HashSet<string> { "p/two" });
        var two = headed.EnumerateArray().First((one) => one.GetProperty("label").GetString() == "Two");
        check(two.GetProperty("kind").GetString() == "none" && two.GetProperty("children").GetArrayLength() == 2, "an entry with others below it stays as a heading");
        check(PageBin.Without(menu, "p", new HashSet<string>()).GetArrayLength() == 4, "with nothing in the bin the menu stays whole");
        var whole = PageBin.Whole(menu, "p");
        check(PageBin.TargetsOf(JsonDocument.Parse(whole).RootElement, "elsewhere").SetEquals(["p/one", "p/two", "p/three"]), "a copy for another page leads to the same pages");
    }

    private sealed record Key(Guid Id, RSA Rsa);

    private sealed record Actor(Guid Account, Key Root, Key Person, string Secret);

    private sealed record Reply(int Status, string Body)
    {
        public JsonElement Json => JsonDocument.Parse(Body).RootElement;
        public string? Code => Json.TryGetProperty("code", out var code) ? code.GetString() : null;
        public List<string?> Paths(string list) => [.. Json.GetProperty(list).EnumerateArray().Select((one) => one.ValueKind == JsonValueKind.String ? one.GetString() : one.GetProperty("path").GetString())];
        public string? FileKey(Guid file) => Json.TryGetProperty("fileKeys", out var keys) && keys.ValueKind == JsonValueKind.Object
            && keys.TryGetProperty(Ids.ToText(file), out var key) ? key.GetString() : null;
    }

    private sealed class Scenario(string connectionString, string folder, Action<bool, string> check) : IAsyncDisposable
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly HttpClient http = new(new SocketsHttpHandler { UseCookies = false });
        private readonly IConfiguration config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Page:ImageDirectory"] = folder, [Changes.Switch] = "false" }).Build();
        private WebApplication? app;

        public bool Old { get; private set; }

        public async ValueTask DisposeAsync()
        {
            http.Dispose();
            if (app is not null) await app.DisposeAsync();
        }

        private async Task StartAsync()
        {
            var builder = WebApplication.CreateSlimBuilder();
            builder.Configuration.AddConfiguration(config);
            builder.Logging.ClearProviders();
            builder.Services.AddSingleton<Db>();
            builder.Services.AddSingleton<Push>();
            app = builder.Build();
            app.Urls.Add("http://127.0.0.1:0");
            Page.Map(app);
            PageBin.Map(app);
            PageImage.Map(app);
            Profiles.Map(app);
            Controllers.Map(app);
            Api.Menu.Map(app);
            Api.Module.Map(app);
            Slug.Map(app);
            Access.Map(app);
            Workspace.Map(app);
            AreaEvent.Map(app);
            Form.Map(app);
            await app.StartAsync();
            http.BaseAddress = new Uri(app.Urls.First());
        }

        /* -- Asking ------------------------------------------------------------------------------------------- */

        private async Task<Reply> AskAsync(string path, Actor? who = null, object? body = null, HttpMethod? method = null)
        {
            using var request = new HttpRequestMessage(method ?? (body is null ? HttpMethod.Get : HttpMethod.Post), path);
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            if (body is byte[] bytes)
            {
                request.Content = new ByteArrayContent(bytes);
                request.Content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
            }
            else if (body is not null) request.Content = new StringContent(JsonSerializer.Serialize(body, Web), Encoding.UTF8, "application/json");
            using var response = await http.SendAsync(request);
            return new Reply((int)response.StatusCode, await response.Content.ReadAsStringAsync());
        }

        private Task<Reply> PageAsync(string path, Actor? who = null) => AskAsync($"/page/{path}", who);

        private async Task<int> FileAsync(Guid id, string? key = null, Actor? who = null) =>
            (await AskAsync($"/page-image/{id}{(key is null ? "" : $"?k={Uri.EscapeDataString(key)}")}", who)).Status;

        private int said;

        /* Signed one second apart: the same act twice in one second is refused as already recorded. */
        private Roles.RoleActProof Signed(string act, Guid role, string subject, Key signer, Key by)
        {
            var record = new RoleActRecord { Act = act, RoleId = role, Subject = subject, At = now.ToUnixTimeSeconds() - 60 + said++, SignerRoleId = signer.Id, ByRoleId = by.Id };
            return new Roles.RoleActProof(act, Ids.ToText(role), subject, record.At, Ids.ToText(signer.Id),
                Base64Url.Encode(record.Sign(signer.Rsa)), Ids.ToText(by.Id), Base64Url.Encode(record.Sign(by.Rsa)));
        }

        private Task<Reply> AsideAsync(string path, Actor who, Key leader) =>
            AskAsync("/workspace/bin", who, new { path, act = Signed("address-bin", leader.Id, Roles.ActSubject.AddressBin(path), leader, who.Root) });

        private Task<Reply> BackAsync(string path, Actor who, Key leader) =>
            AskAsync("/workspace/bin/back", who, new { path, act = Signed("address-bin", leader.Id, Roles.ActSubject.AddressBack(path), leader, who.Root) });

        /* -- Making -------------------------------------------------------------------------------------------- */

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

        private async Task<object?> OneAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return await cmd.ExecuteScalarAsync() is { } found and not DBNull ? found : null;
        }

        private async Task<Key> RoleAsync(string kind)
        {
            var key = new Key(Guid.NewGuid(), RSA.Create(2048));
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @spki, @now, @b, @b, @b);
                """, ("@id", key.Id), ("@kind", kind), ("@b", Blob), ("@spki", key.Rsa.ExportSubjectPublicKeyInfo()), ("@now", now));
            return key;
        }

        private Task HoldsAsync(Key from, Key to) => ExecAsync("""
            INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
            VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
            VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
            """, ("@from", from.Id), ("@to", to.Id), ("@b", Blob), ("@now", now));

        private async Task<Actor> AccountAsync(string name)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-bin-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id), ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root, person);
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-bin {name} {stamp}"), ("@now", now));
            return id;
        }

        private Task MayAsync(Key role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            """, ("@role", role.Id), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private async Task<Guid> NewPageAsync(string path, Key leader, Guid? area = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (@id, @p, @now, @r, @now);
                INSERT INTO app.slug_page (slug_id, title, updated_at) VALUES (@id, @t, @now);
                """, ("@id", id), ("@p", path), ("@t", $"Title of {path}"), ("@now", now), ("@r", leader.Id));
            if (area is { } bound) await ExecAsync("INSERT INTO app.slug_area (slug_id, area_id) VALUES (@id, @a);", ("@id", id), ("@a", bound));
            return id;
        }

        private async Task<Guid> NewFileAsync(Guid page)
        {
            var id = Guid.NewGuid();
            Directory.CreateDirectory(folder);
            await File.WriteAllBytesAsync(Path.Combine(folder, id.ToString("N") + ".img"), Png);
            await ExecAsync("INSERT INTO app.page_image (id, slug_id, content_type, byte_length, name, created_at) VALUES (@id, @s, N'image/png', 128, N'made-up', @now);",
                ("@id", id), ("@s", page), ("@now", now));
            return id;
        }

        private bool OnDisk(Guid file) => File.Exists(Path.Combine(folder, file.ToString("N") + ".img"));

        private Task PartAsync(Guid page, string kind, object? content, Guid? module = null) => ExecAsync("""
            INSERT INTO app.slug_part (id, slug_id, kind, position, layout, config, created_at, module_id) VALUES (NEWID(), @s, @k, 0, N'{}', @c, @now, @m);
            """, ("@s", page), ("@k", kind), ("@now", now), ("@c", content is null ? DBNull.Value : JsonSerializer.Serialize(content)), ("@m", (object?)module ?? DBNull.Value));

        private Task ShowsAsync(Guid page, params Guid[] files) =>
            PartAsync(page, "gallery", new { items = files.Select((one) => new { url = $"page-image:{one}" }) });

        private async Task<Guid> ModuleAsync(string kind, Guid? area, string? content = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, created_at, area_id, config) VALUES (@m, @k, @now, @a, @c);",
                ("@m", id), ("@k", kind), ("@now", now), ("@a", (object?)area ?? DBNull.Value), ("@c", (object?)content ?? DBNull.Value));
            return id;
        }

        private async Task<Guid> AnswerAsync(Guid form, Key by)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.registration (id, part_id, submitted_at, role_id) VALUES (@id, @m, @now, @r);", ("@id", id), ("@m", form), ("@now", now), ("@r", by.Id));
            return id;
        }

        private Task MenuOfAsync(Guid page, JsonElement? menu, Guid? uses = null) => ExecAsync(
            "INSERT INTO app.slug_menu (slug_id, menu, uses_slug_id, updated_at) VALUES (@s, @m, @u, @now);",
            ("@s", page), ("@m", (object?)menu?.GetRawText() ?? DBNull.Value), ("@u", (object?)uses ?? DBNull.Value), ("@now", now));

        private Task AgedAsync(Guid page, double days) =>
            ExecAsync("UPDATE app.slug SET deleted_at = @at WHERE id = @id;", ("@at", DateTimeOffset.UtcNow.AddDays(-days)), ("@id", page));

        private async Task<int> JobAsync()
        {
            await using var c = await OpenAsync();
            return await PageBin.PurgeAsync(c, config, DateTimeOffset.UtcNow, null, CancellationToken.None);
        }

        private async Task<bool> ThereAsync(string table, Guid id) => await OneAsync($"SELECT TOP 1 1 FROM app.{table} WHERE id = @id;", ("@id", id)) is not null;

        /* -- The run --------------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            Old = await OneAsync("SELECT COL_LENGTH('app.slug', 'deleted_at');") is null;
            await StartAsync();

            var leader = await AccountAsync("leader");
            var stranger = await AccountAsync("stranger");
            var member = await AccountAsync("member");
            var group = await RoleAsync("group");
            await HoldsAsync(leader.Person, group);
            var other = await RoleAsync("group");
            await HoldsAsync(stranger.Person, other);
            var office = await AreaAsync("office");
            await MayAsync(group, office, "admin");
            await MayAsync(member.Person, office, "read");

            var top = $"zz-bin-{stamp}";
            var topId = await NewPageAsync(top, group);
            var page = $"{top}/page";
            var pageId = await NewPageAsync(page, group);
            var below = $"{page}/below";
            var belowId = await NewPageAsync(below, group);
            var theirs = $"{page}/theirs";
            await NewPageAsync(theirs, other);
            var closed = $"{top}/closed";
            var closedId = await NewPageAsync(closed, group, office);

            var picture = await NewFileAsync(pageId);
            var shared = await NewFileAsync(pageId);
            await ShowsAsync(pageId, picture, shared);
            await ShowsAsync(topId, shared);
            var inside = await NewFileAsync(closedId);
            await ShowsAsync(closedId, inside);

            var form = await ModuleAsync("form", office);
            var sharedForm = await ModuleAsync("form", office);
            var loose = await ModuleAsync("text", null, "{\"text\":\"made up\"}");
            var kept = await ModuleAsync("text", office, "{\"text\":\"of the group\"}");
            await PartAsync(pageId, "form", null, form);
            await PartAsync(pageId, "form", null, sharedForm);
            await PartAsync(topId, "form", null, sharedForm);
            await PartAsync(pageId, "text", null, loose);
            await PartAsync(pageId, "text", null, kept);
            foreach (var one in new[] { form, sharedForm })
                await ExecAsync("INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id) VALUES (NEWID(), @m, N'line', 0, @b, 1, @now, @a);",
                    ("@m", one), ("@b", Blob), ("@now", now), ("@a", office));
            await ExecAsync("INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at) VALUES (@a, @b, @b, @r, @now);",
                ("@a", office), ("@b", Blob), ("@r", group.Id), ("@now", now));
            var answer = await AnswerAsync(form, member.Person);

            await MenuOfAsync(topId, Menu(Entry("Start", "abs", top), Entry("Page", "rel", "page", Entry("Below", "rel", "page/below")), Entry("Closed", "rel", "closed")));
            await MenuOfAsync(pageId, Menu(Entry("Here", "rel", "below"), Entry("Up", "rel", "..")));
            await MenuOfAsync(belowId, null, pageId);

            var alias = $"zz-bin-{stamp}-short";
            await ExecAsync("INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at, alias_of) VALUES (NEWID(), @p, @now, @r, @now, @to);",
                ("@p", alias), ("@now", now), ("@r", group.Id), ("@to", page));

            var evening = await AreaAsync("evening");
            await MayAsync(group, evening, "admin");
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, slug_id, created_at, updated_at) VALUES (@a, N'event', @s, @now, @now);", ("@a", evening), ("@s", pageId), ("@now", now));
            var outing = await AreaAsync("outing");
            await MayAsync(group, outing, "admin");
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, slug_id, after_slug_id, archived_at, created_at, updated_at) VALUES (@a, N'event', @s, @f, @now, @now, @now);",
                ("@a", outing), ("@s", topId), ("@f", belowId), ("@now", now));
            var stay = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@id, @a, @t, @b, 1, @now, @b); INSERT INTO app.access_slug (access_id, slug_id) VALUES (@id, @s);",
                ("@id", stay), ("@a", office), ("@t", RandomNumberGenerator.GetBytes(32)), ("@b", Blob), ("@now", now), ("@s", pageId));
            await ExecAsync("UPDATE app.slug SET controller_area_id = @a WHERE id = @id;", ("@a", office), ("@id", pageId));

            /* Everything a reader and an editor get of the page, to compare it later. */
            var asReader = await PageAsync(page);
            var asLeader = await PageAsync(page, leader);
            var viaAlias = await PageAsync(alias);
            var belowBefore = await PageAsync(below);
            check(asReader.Status == 200 && asLeader.Status == 200 && viaAlias.Status == 200, "before: the page opens, also under its second address");
            check((await PageAsync(top)).Body.Contains("\"Page\"", StringComparison.Ordinal), "before: the menu above leads to it");
            check(await FileAsync(picture) == 200 && await FileAsync(shared) == 200, "before: its files open");
            check((await AskAsync($"/form/{form}")).Status == 200, "before: its form opens");
            check((await AskAsync($"/events?areas={evening},{outing}&when=all")).Json.GetProperty("events").GetArrayLength() == 2, "before: both cards are in the list");

            if (Old) { await WithoutStepAsync(leader, group, top, page); return; }

            /* 1. The right. */
            check((await AskAsync($"/workspace/bin/look?path={page}")).Status == 401 && (await AskAsync($"/workspace/bin/look?path={page}", stranger)).Status == 403
                  && (await AskAsync($"/workspace/bin/look?path={page}", member)).Status == 403, "a look: only for who leads the address");
            check((await AsideAsync(page, stranger, other)).Status == 403 && (await AsideAsync(page, member, member.Person)).Status == 403, "whoever does not lead it cannot put it aside");
            check((await AskAsync("/workspace/bin", leader, new { path = page })).Status is 400 or 401 or 403, "without the signature of the leading role: refused");
            check((await AskAsync("/workspace/bin", leader, new { path = page, act = Signed("address-bin", group.Id, Roles.ActSubject.AddressBin(below), group, leader.Root) })).Status is 400 or 403,
                "a signature for another page: refused");
            check((await AskAsync("/workspace/bin/back", leader, new { path = page })).Status == 409, "nothing to bring back");
            check((await PageAsync(page)).Body == asReader.Body, "refused: nothing has changed");

            /* 2. The look before. */
            var look = await AskAsync($"/workspace/bin/look?path={page}", leader);
            check(look.Status == 200 && look.Json.GetProperty("refused").ValueKind == JsonValueKind.Null && look.Json.GetProperty("days").GetInt32() == 30, "look: it can be put aside, for 30 days");
            var under = look.Json.GetProperty("below").EnumerateArray().ToDictionary((one) => one.GetProperty("path").GetString()!, (one) => one);
            check(under.Count == 2 && under[below].GetProperty("may").GetBoolean() && !under[theirs].GetProperty("may").GetBoolean()
                  && under[below].GetProperty("title").GetString() == $"Title of {below}", "look: the pages below with their titles; one that somebody else leads is not mine to put aside");
            var then = look.Json.GetProperty("then");
            check(then.GetProperty("addresses").EnumerateArray().Select((one) => one.GetString()).SequenceEqual([alias]), "look: other addresses that lead here");
            check(Names(then, "menus") == $"{top}+0", "look: menus with an entry to it");
            var forms = then.GetProperty("forms").EnumerateArray().ToDictionary((one) => one.GetProperty("id").GetString()!, (one) => one);
            check(forms.Count == 2 && forms[Ids.ToText(form)].GetProperty("answers").GetInt32() == 1 && Names(forms[Ids.ToText(form)], "on") == "+0"
                  && Names(forms[Ids.ToText(sharedForm)], "on") == $"{top}+0" && !forms[Ids.ToText(form)].GetProperty("entrance").GetBoolean(), "look: its forms, their answers, and where each of them stands besides");
            check(then.GetProperty("groups").GetArrayLength() == 1 && then.GetProperty("people").GetInt32() == 1 && Names(then, "files") == "+0", "look: the event whose page it is, and people with a link; a file that another page of the same leader shows is not missing afterwards");
            check(under[theirs].GetProperty("then").ValueKind == JsonValueKind.Null && under[below].GetProperty("then") is var thenBelow && Names(thenBelow, "menus") == $"{top},{page}+0"
                  && thenBelow.GetProperty("groups")[0].GetProperty("after").GetBoolean(), "look: the same for each page below that could go as well, not for one that somebody else leads");
            async Task<string?> WhyNotAsync(string path) => (await AskAsync($"/workspace/bin/look?path={path}", leader)).Json.GetProperty("refused") is { ValueKind: JsonValueKind.Object } no ? no.GetProperty("code").GetString() : null;
            check(await WhyNotAsync(alias) == "alias" && (await AsideAsync(alias, leader, group)) is { Status: 409, Code: "alias" }, "an address that only leads elsewhere: refused with the reason");
            await ExecAsync("UPDATE app.slug SET host = @h WHERE path = @p;", ("@h", $"zz-{stamp}.example.org"), ("@p", alias));
            check(await WhyNotAsync(page) == "domain" && (await AsideAsync(page, leader, group)) is { Status: 409, Code: "domain" }, "a page with a domain, also on its second address: refused");
            await ExecAsync("UPDATE app.slug SET host = NULL WHERE path = @p;", ("@p", alias));

            /* 3. Put aside: gone everywhere. */
            var insideKey = (await AskAsync($"/page/{closed}?keys=1", member)).FileKey(inside);
            var done = await AsideAsync(page, leader, group);
            check(done.Status == 200 && done.Json.GetProperty("until").GetDateTimeOffset() is var until && until > now.AddDays(29.9) && until < now.AddDays(30.1), "put aside, and the day it goes for good is said");
            check((await AsideAsync(page, leader, group)) is { Status: 409, Code: "in-bin" }, "twice: refused");
            var none = await PageAsync($"{top}/never-was");
            foreach (var (name, who) in new (string, Actor?)[] { ("a visitor", null), ("a member", member), ("the leader", leader) })
                check(await PageAsync(page, who) is { Status: 404 } gone && gone.Body == (await PageAsync($"{top}/never-was", who)).Body, $"{name}: like an address without a page");
            check((await PageAsync(alias)).Status == 404 && none.Status == 404, "under its second address: neither");
            check(await PageAsync(below) is { Status: 200 } same && same.Body == belowBefore.Body, "the page below: untouched, with the menu it shows from this one");
            check(await FileAsync(picture) == 404 && await FileAsync(picture, null, leader) == 404 && await FileAsync(shared) == 200, "its files: gone; the one another open page shows stays");
            var menuNow = (await PageAsync(top)).Json.GetProperty("menu").GetProperty("items").EnumerateArray().ToList();
            check(menuNow.Count == 3 && menuNow[1].GetProperty("kind").GetString() == "none" && menuNow[1].GetProperty("children").GetArrayLength() == 1, "the menu above: no entry to it any more, what stands below it stays");
            var forEditor = (await PageAsync(top, leader)).Json;
            check(forEditor.GetProperty("menu").GetProperty("items").EnumerateArray().ToList()[1].GetProperty("kind").GetString() == "rel"
                  && forEditor.GetProperty("menu").GetProperty("gone").EnumerateArray().Any((one) => one.GetString() == page) && forEditor.GetProperty("bin").GetBoolean(),
                "whoever edits the menu gets all of it, and which entry leads nowhere");
            check((await AskAsync($"/form/{form}")).Status == 404 && (await AskAsync($"/form/{form}", stranger)).Status == 404 && (await AskAsync($"/form/{form}/submit", null, new { values = new[] { new { fieldId = Ids.ToText(form), sealedValue = "AAAA", sealedForIntake = "AAAA" } } })).Status == 404,
                "its form: closed to everybody");
            check((await AskAsync($"/form/{form}", leader)).Status == 200 && (await AskAsync($"/form/{sharedForm}")).Status == 200, "… but not to its office, nor the form that also stands on another page");
            check(await AskAsync($"/workspace/part/{form}/registrations", leader) is { Status: 200 } answers && answers.Body.Contains(Ids.ToText(answer), StringComparison.Ordinal), "the answers stay in the office");
            check((await AskAsync($"/events?areas={evening},{outing}&when=all")).Json.GetProperty("events").EnumerateArray().Single().GetProperty("areaId").GetString() == Ids.ToText(outing), "the list of events: without its card");
            var summary = await AskAsync("/workspace", leader);
            check(!summary.Paths("pages").Contains(page) && !summary.Paths("pages").Contains(alias) && summary.Paths("pages").Contains(below), "the list of pages: without it and its second address");
            check(summary.Paths("bin").SequenceEqual([page]) && (await AskAsync("/workspace", stranger)).Paths("bin").Count == 0, "the bin: it lies there, for who leads it");
            var offered = await AskAsync($"/workspace/menu?path={closed}", leader);
            check(!offered.Paths("usable").Contains(page) && offered.Paths("usable").Contains(top), "the menus offered: not the one of a page in the bin");
            await using (var c = await OpenAsync())
            {
                var seen = await AiMcpTools.PagesOfAsync(c, [new AiMcpTools.PageArea(office, "office")], CancellationToken.None);
                check(seen.All((one) => one.Id != pageId) && seen.Any((one) => one.Id == belowId || one.Id == closedId), "the pages for an assistant: without it");
            }
            var profile = await AskAsync($"/area/{evening}/profile");
            check(profile.Status != 200 || !profile.Body.Contains(page, StringComparison.Ordinal), "the card of the group: does not name it");

            /* 4. Nobody changes it meanwhile, and its address is taken. */
            check(await AskAsync($"/workspace/page/{page}", leader, new { title = "x" }, HttpMethod.Put) is { Status: 409, Code: "in-bin" }, "its text cannot be changed");
            check(await AskAsync($"/workspace/page-image/{page}?name=x.png", leader, Png) is { Status: 409 }, "no file is added to it");
            check(await AskAsync("/workspace/menu", leader, new { path = page, items = Array.Empty<object>() }) is { Status: 409 }, "nor is its menu changed");
            async Task<Reply> OpenPageAsync(string path) => await AskAsync("/workspace/subpage", leader,
                new { path, roleId = Ids.ToText(group.Id), act = Signed("address-open", group.Id, Roles.ActSubject.AddressOpen(path, group.Id), group, leader.Root) });
            check(await OpenPageAsync(page) is { Status: 409 } taken && taken.Body.Contains(now.AddDays(30).ToString("yyyy-MM-dd"), StringComparison.Ordinal), "a new page there: refused, and until when it is taken");

            /* 5. Brought back: as before. */
            check((await BackAsync(page, stranger, other)).Status == 403, "a stranger does not bring it back");
            check((await BackAsync(page, leader, group)).Status == 200, "brought back");
            check((await PageAsync(page)).Body == asReader.Body && (await PageAsync(page, leader)).Body == asLeader.Body && (await PageAsync(alias)).Body == viaAlias.Body, "… exactly as it was, for readers and editors");
            check(await FileAsync(picture) == 200 && (await AskAsync($"/form/{form}")).Status == 200 && (await AskAsync($"/events?areas={evening},{outing}&when=all")).Json.GetProperty("events").GetArrayLength() == 2
                  && (await AskAsync("/workspace", leader)).Paths("bin").Count == 0, "… with files, form and card; the bin is empty");

            /* 6. A page only some may open: its key opens nothing while it lies there. */
            check(insideKey is not null && await FileAsync(inside, insideKey) == 200, "a page for members: the file opens with a key");
            check((await AsideAsync(closed, leader, group)).Status == 200, "a page for members: put aside");
            check((await PageAsync(closed, member)).Status == 404 && await FileAsync(inside, insideKey) == 404 && await FileAsync(inside, null, member) == 404, "… neither the page nor its file, not with the key either");
            check((await BackAsync(closed, leader, group)).Status == 200 && await FileAsync(inside, insideKey) == 200, "… and all is back");

            /* 7. The page after an event, together with the page itself. */
            check((await AsideAsync(below, leader, group)).Status == 200 && (await AsideAsync(page, leader, group)).Status == 200, "a page together with the one below it");
            check((await PageAsync(below)).Status == 404 && (await PageAsync(theirs)).Status == 200, "both are gone; what somebody else leads there stays");
            check((await AskAsync($"/events?areas={outing}&when=all")).Json.GetProperty("events")[0].GetProperty("after").ValueKind == JsonValueKind.Null, "a card does not name a page after the event that lies in the bin");
            check((await PageAsync(top)).Json.GetProperty("menu").GetProperty("items").GetArrayLength() == 2, "the menu above: the heading with nothing below it is gone as well");
            check((await BackAsync(below, leader, group)).Status == 200 && (await PageAsync(below)).Status == 200, "the one below comes back alone");

            /* 8. The daily job: only after thirty days, and never what came back. */
            await AgedAsync(pageId, 29.9);
            await JobAsync();
            check(await ThereAsync("slug", pageId), "after 29 days: it still lies there");
            await AgedAsync(pageId, 31);
            check((await BackAsync(page, leader, group)).Status == 200, "brought back at the last moment");
            await using (var c = await OpenAsync())
                check(!await PageBin.PurgeOneAsync(c, config, pageId, DateTimeOffset.UtcNow, CancellationToken.None) && (await PageAsync(page)).Body == asReader.Body, "… the job leaves it alone, even if it had it on its list");

            check((await AsideAsync(page, leader, group)).Status == 200, "put aside once more");
            await AgedAsync(pageId, 31);
            check(await JobAsync() >= 1 && !await ThereAsync("slug", pageId) && await JobAsync() == 0, "after 30 days: gone for good, once");
            check(!await ThereAsync("page_image", picture) && !OnDisk(picture) && await ThereAsync("page_image", shared) && OnDisk(shared) && await FileAsync(shared) == 200,
                "its file is gone from the disk; the one the page above shows belongs to that page now");
            check(await ThereAsync("module", form) && await ThereAsync("registration", answer) && await AskAsync($"/workspace/part/{form}/registrations", leader) is { Status: 200 } still
                  && still.Body.Contains(Ids.ToText(answer), StringComparison.Ordinal), "the form and its answers stay");
            check(await OneAsync("SELECT closed_at FROM app.module WHERE id = @id;", ("@id", form)) is not null && await OneAsync("SELECT closed_at FROM app.module WHERE id = @id;", ("@id", sharedForm)) is null,
                "the form takes no more answers; the one that stands elsewhere does");
            check(await OneAsync("SELECT config FROM app.module WHERE id = @id;", ("@id", loose)) is null && await OneAsync("SELECT config FROM app.module WHERE id = @id;", ("@id", kept)) is not null,
                "a text of its own is empty; the module of the group stays");
            var belowAfter = await PageAsync(below);
            check(belowAfter.Status == 200 && belowAfter.Json.GetProperty("menu").GetProperty("items").EnumerateArray().Select((one) => one.GetProperty("target").GetString()).SequenceEqual([below, top])
                  && belowAfter.Json.GetProperty("menu").GetProperty("from").GetString() == below, "the page below has the menu as its own, leading to the same pages");
            check((string?)await OneAsync("SELECT menu FROM app.slug_menu WHERE slug_id = @id;", ("@id", topId)) is { } topMenu
                  && !PageBin.TargetsOf(JsonDocument.Parse(topMenu).RootElement, top).Contains(page) && topMenu.Contains("Below", StringComparison.Ordinal), "the menu above has no entry to it any more");
            check(await OneAsync("SELECT controller_area_id FROM app.slug WHERE id = @id;", ("@id", belowId)) is Guid answers2 && answers2 == office, "who answers for the pages below: as before");
            check(await OneAsync("SELECT id FROM app.slug WHERE path = @p;", ("@p", alias)) is null && await ThereAsync("access", stay)
                  && await OneAsync("SELECT TOP 1 1 FROM app.area_profile WHERE area_id = @a AND slug_id IS NULL;", ("@a", evening)) is not null, "its second address is gone; the seat and the event stay");
            check((await PageAsync(page)).Status == 404 && await OpenPageAsync(page) is { Status: 200 }, "its address is free again");

            await PortalAsync(leader, stranger, group, other, office);
            await FilesAsync(leader, stranger, group, other, office);
            await SealedMenuAsync(leader, group);
            await KeptAsync(leader, stranger, group);
            await JobRulesAsync(leader, group);
            await SmallThingsAsync(leader, group, office);
        }

        /// <summary>The pages of a list in a look: „a,b+n", n of them led by others.</summary>
        private static string Names(JsonElement of, string list) =>
            string.Join(",", of.GetProperty(list).GetProperty("pages").EnumerateArray().Select((one) => one.GetString()!)) + "+" + of.GetProperty(list).GetProperty("others").GetInt32();

        private async Task<JsonElement> ThenAsync(string path, Actor who) => (await AskAsync($"/workspace/bin/look?path={path}", who)).Json.GetProperty("then");

        /// <summary>Put aside, and thirty days later.</summary>
        private async Task GoneAsync(string path, Guid id, Actor who, Key leader)
        {
            check((await AsideAsync(path, who, leader)).Status == 200, $"{path[(path.LastIndexOf('/') + 1)..]}: put aside");
            await AgedAsync(id, 31);
        }

        /* A form that sends people to a page of its own choice, and that page goes. */
        private async Task PortalAsync(Actor leader, Actor stranger, Key group, Key other, Guid office)
        {
            await ExecAsync("""
                INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, N'made-up', @since);
                INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
                """, ("@id", Guid.NewGuid()), ("@area", office), ("@since", now.AddDays(-1)));

            var root = $"zz-bin-{stamp}-p";
            await NewPageAsync(root, group);
            var (withForm, portal, another) = ($"{root}/sign-up", $"{root}/welcome", $"{root}/another");
            var withFormId = await NewPageAsync(withForm, group);
            var portalId = await NewPageAsync(portal, group);
            await NewPageAsync(another, group);
            var foreign = $"zz-bin-{stamp}-q";
            await NewPageAsync(foreign, other);
            var closed = $"{root}/closed";
            var closedId = await NewPageAsync(closed, group, office);

            async Task<Guid> FormAsync(Guid page, string to)
            {
                var form = await ModuleAsync("form", office, JsonSerializer.Serialize(new { portalUnder = to }));
                await PartAsync(page, "form", null, form);
                await ExecAsync("INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id) VALUES (NEWID(), @m, N'line', 0, @b, 1, @now, @a);",
                    ("@m", form), ("@b", Blob), ("@now", now), ("@a", office));
                return form;
            }
            var form = await FormAsync(withFormId, portal);
            var inner = await FormAsync(closedId, portal);
            var fieldOf = new Dictionary<Guid, Guid>();
            foreach (var one in new[] { form, inner }) fieldOf[one] = (Guid)(await OneAsync("SELECT id FROM app.slug_field WHERE part_id = @m;", ("@m", one)))!;

            /* Signs up with a place of one's own; returns the answer and the page the place opens. */
            async Task<(int Status, string? Opens)> SignUpAsync(Guid to, string? underPath = null)
            {
                var seat = Guid.NewGuid();
                var blob = Base64Url.Encode(Blob);
                var said = await AskAsync($"/form/{to}/submit", null, new
                {
                    values = new[] { new { fieldId = Ids.ToText(fieldOf[to]), @sealed = blob, wrappedKey = blob } },
                    seat = new { seatId = Ids.ToText(seat), tokenSha256 = Base64Url.Encode(RandomNumberGenerator.GetBytes(32)), seatKeySealed = blob, seatKeyForIntake = blob, areaId = Ids.ToText(office), epoch = 1, underPath }
                });
                return (said.Status, (string?)await OneAsync("SELECT s.path FROM app.access_slug a JOIN app.slug s ON s.id = a.slug_id WHERE a.access_id = @id;", ("@id", seat)));
            }

            check(await SignUpAsync(form) == (200, portal) && await SignUpAsync(form, portal) == (200, portal), "a form with a page of its choice: the place opens that page");
            var elsewhere = await SignUpAsync(form, foreign);
            var nowhere = await SignUpAsync(form, $"{withForm}/never-was");
            check(elsewhere.Status == 403 && nowhere.Status == 404, "a page that somebody else leads, or that is not there: refused");
            check((await ThenAsync(portal, leader)).GetProperty("portals").EnumerateArray().Select((one) => Names(one, "on")).Order().SequenceEqual(new[] { $"{withForm}+0", $"{closed}+0" }.Order()),
                "look: the forms that send people there");

            check((await AsideAsync(portal, leader, group)).Status == 200, "the page of the choice: put aside");
            check(await SignUpAsync(form) == (200, withForm) && await SignUpAsync(form, portal) == (200, withForm), "… entries are taken, and the place opens the page with the form");
            check(await SignUpAsync(inner) == (200, null), "… a page with limited access is not opened by it");
            check((await SignUpAsync(form, foreign)).Status == 403 && (await SignUpAsync(form, $"{withForm}/never-was")).Status == 404, "… any other page is judged as before");
            check((await AsideAsync(another, leader, group)).Status == 200 && (await SignUpAsync(form, another)).Status is 403 or 404, "… also another one in the bin");
            check((await BackAsync(another, leader, group)).Status == 200, "… and it is brought back");

            await AgedAsync(portalId, 31);
            await JobAsync();
            check(!await ThereAsync("slug", portalId), "the page of the choice: gone for good");
            check(await SignUpAsync(form) == (200, withForm) && await SignUpAsync(form, portal) == (200, withForm) && await SignUpAsync(inner) == (200, null), "… entries are taken as before");
            check((await SignUpAsync(form, foreign)).Status == 403, "… and any other page is judged as before");

            /* Without a choice the place belongs to the page above the one with the form. */
            var above = $"{root}/above";
            var aboveId = await NewPageAsync(above, group);
            async Task<Guid> PlainAsync(Guid page)
            {
                var made = await ModuleAsync("form", office);
                await PartAsync(page, "form", null, made);
                await ExecAsync("INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id) VALUES (NEWID(), @m, N'line', 0, @b, 1, @now, @a);",
                    ("@m", made), ("@b", Blob), ("@now", now), ("@a", office));
                fieldOf[made] = (Guid)(await OneAsync("SELECT id FROM app.slug_field WHERE part_id = @m;", ("@m", made)))!;
                return made;
            }
            var closedForm = await PlainAsync(await NewPageAsync($"{above}/closed", group, office));
            var openForm = await PlainAsync(await NewPageAsync($"{above}/open", group));
            check(await SignUpAsync(closedForm) == (200, above) && await SignUpAsync(openForm) == (200, above), "a form without a choice: the place opens the page above");
            check((await AsideAsync(above, leader, group)).Status == 200, "the page above: put aside");
            check(await SignUpAsync(closedForm) == (200, null) && await SignUpAsync(openForm) == (200, $"{above}/open"), "… the page with the form instead, one with limited access is not opened by it");
            await AgedAsync(aboveId, 31);
            await JobAsync();
            check(!await ThereAsync("slug", aboveId) && await SignUpAsync(closedForm) == (200, null) && await SignUpAsync(openForm) == (200, $"{above}/open"), "… the same when it is gone for good");
        }

        /* Who has a file when its page is gone. */
        private async Task FilesAsync(Actor leader, Actor stranger, Key group, Key other, Guid office)
        {
            var root = $"zz-bin-{stamp}-f";
            var rootId = await NewPageAsync(root, group);
            var home = $"{root}/home";
            var homeId = await NewPageAsync(home, group);
            var theirs = $"zz-bin-{stamp}-g";
            var theirsId = await NewPageAsync(theirs, other);
            var club = await AreaAsync("club");
            await MayAsync(other, club, "admin");

            var (ours, foreign, inGroup, inClub, alone) = (await NewFileAsync(homeId), await NewFileAsync(homeId), await NewFileAsync(homeId), await NewFileAsync(homeId), await NewFileAsync(homeId));
            await ShowsAsync(homeId, ours, foreign, inGroup, inClub, alone);
            await ShowsAsync(rootId, ours);
            await ShowsAsync(theirsId, ours, foreign);
            static string Shows(Guid file) => JsonSerializer.Serialize(new { items = new[] { new { url = $"page-image:{file}" } } });
            var module = await ModuleAsync("gallery", office, Shows(inGroup));
            await PartAsync(homeId, "gallery", null, module);
            var clubs = await ModuleAsync("gallery", club, Shows(inClub));

            var then = await ThenAsync(home, leader);
            check(Names(then, "files") == "+1" && then.GetProperty("fileGroups").GetInt32() == 1, "look: a file is missing afterwards on one page and in one group that others lead");
            check(await FileAsync(foreign) == 200 && await FileAsync(inGroup) == 200, "before: the files open");

            await GoneAsync(home, homeId, leader, group);
            await JobAsync();
            check(await FileAsync(ours) == 200 && (Guid?)await OneAsync("SELECT slug_id FROM app.page_image WHERE id = @id;", ("@id", ours)) == rootId, "a file on another page of the same leader belongs to that page");
            check(!await ThereAsync("page_image", foreign) && !OnDisk(foreign) && await FileAsync(foreign) == 404, "a page of somebody else inherits nothing");
            check(!await ThereAsync("page_image", inClub) && !OnDisk(inClub) && !OnDisk(alone) && await ThereAsync("module", clubs), "nor does a module of somebody else's group");
            check(await ThereAsync("page_image", inGroup) && OnDisk(inGroup) && await FileAsync(inGroup, null, leader) == 200 && await FileAsync(inGroup) == 404,
                "the picture in a module of the group stays; as long as the module stands nowhere, only for who led the page");
            check((await OneAsync("SELECT config FROM app.module WHERE id = @id;", ("@id", module)))?.ToString()?.Contains(inGroup.ToString(), StringComparison.Ordinal) == true, "… and the module as it was");

            check(await OneAsync("SELECT id FROM app.slug WHERE path = @p;", ("@p", home)) is null, "the address of the page is free");
            var line = (string)(await OneAsync("SELECT path FROM app.slug WHERE id = @id;", ("@id", homeId)))!;
            var summary = await AskAsync("/workspace", leader);
            check(!summary.Paths("bin").Contains(line) && !summary.Paths("pages").Contains(line) && (await PageAsync(line, leader)).Status == 404 && (await BackAsync(line, leader, group)).Status != 200,
                "what holds the picture is in no list, opens for nobody and does not come back");

            await PartAsync(rootId, "gallery", null, module);
            PageFiles.Forget();
            check(await FileAsync(inGroup) == 200, "the module on a public page of the same leader: everybody sees the picture");
            await ExecAsync("DELETE FROM app.slug_part WHERE slug_id = @s AND module_id = @m;", ("@s", rootId), ("@m", module));
            await ShowsAsync(theirsId, inGroup);
            PageFiles.Forget();
            check(await FileAsync(inGroup) == 404, "… named on a page of somebody else: not");
            check(await JobAsync() == 0 && OnDisk(inGroup), "the job leaves it as long as the module shows it");
            await ExecAsync("UPDATE app.module SET config = NULL WHERE id = @m;", ("@m", module));
            await JobAsync();
            check(!OnDisk(inGroup) && !await ThereAsync("page_image", inGroup) && !await ThereAsync("slug", homeId), "nothing shows it any more: it goes, and the line with it");
        }

        /* Files that were kept: who may go on using them, and what they outlive. */
        private async Task KeptAsync(Actor leader, Actor stranger, Key group)
        {
            static string Shows(Guid file) => JsonSerializer.Serialize(new { items = new[] { new { url = $"page-image:{file}" } } });
            var root = $"zz-bin-{stamp}-k";
            var chief = await RoleAsync("group");
            await HoldsAsync(leader.Person, chief);
            var second = await RoleAsync("group");
            await HoldsAsync(leader.Person, second);
            var (crew, band) = (await AreaAsync("crew"), await AreaAsync("band"));
            await MayAsync(chief, crew, "admin");
            await MayAsync(chief, band, "admin");
            await MayAsync(leader.Person, crew, "admin");

            var rootId = await NewPageAsync(root, chief);
            var target = $"{root}/target";
            var targetId = await NewPageAsync(target, chief);
            var hers = $"zz-bin-{stamp}-l";
            await NewPageAsync(hers, second);
            var foreign = $"zz-bin-{stamp}-n";
            await NewPageAsync(foreign, await RoleOfAsync(stranger));

            /* Somebody answers for these pages, otherwise a public one is not saved. */
            await ExecAsync("""
                INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, N'made-up', @since);
                INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
                UPDATE app.slug SET controller_area_id = @area WHERE path IN (@p1, @p2, @p3);
                """, ("@id", Guid.NewGuid()), ("@area", band), ("@since", now.AddDays(-1)), ("@p1", root), ("@p2", hers), ("@p3", foreign));

            /* A page for the crew, with a picture that a module of the band shows as well. */
            async Task<(Guid Home, Guid File, Guid Module)> KeptOneAsync(string name)
            {
                var home = await NewPageAsync($"{root}/{name}", chief, crew);
                var file = await NewFileAsync(home);
                var module = await ModuleAsync("gallery", band, Shows(file));
                await PartAsync(home, "gallery", null, module);
                await GoneAsync($"{root}/{name}", home, leader, chief);
                await JobAsync();
                check(OnDisk(file) && ((string?)await OneAsync("SELECT path FROM app.slug WHERE id = @id;", ("@id", home)))?.StartsWith(PageBin.Kept, StringComparison.Ordinal) == true, $"{name}: the picture is kept");
                return (home, file, module);
            }
            var one = await KeptOneAsync("one");

            /* Through the requests of the editor. */
            Task<Reply> PartsAsync(Actor who, string path, params object[] parts) => AskAsync("/workspace/parts", who, new { path, parts }, HttpMethod.Put);
            object Placed(Guid module) => new { id = Guid.NewGuid(), kind = "gallery", layout = "{}", config = (string?)null, moduleId = module.ToString() };
            check((await PartsAsync(leader, target, Placed(one.Module))).Status == 200, "a module with a kept picture is placed on another page by who led its page");
            PageFiles.Forget();
            check(await FileAsync(one.File) == 200, "… and the page shows it");
            check((await PartsAsync(leader, target)).Status == 200 && (await PartsAsync(leader, hers, Placed(one.Module))).Status == 200, "… taken off, and moved to a page of another role they hold");
            PageFiles.Forget();
            check(await FileAsync(one.File) == 200, "… which shows it, too");
            check((await PartsAsync(stranger, foreign, new { id = Guid.NewGuid(), kind = "gallery", layout = "{}", config = Shows(one.File) })).Status == 403, "somebody else cannot put the picture on a page of theirs");
            var copy = Guid.NewGuid();
            Task<Reply> CopyAsync(Actor who, Guid id, Guid? area) => AskAsync("/workspace/module", who, new { moduleId = id.ToString(), kind = "gallery", name = "made-up", areaId = area?.ToString(), config = Shows(one.File) });
            var copied = await CopyAsync(leader, copy, null);
            check(copied.Status == 200 && (await CopyAsync(stranger, Guid.NewGuid(), null)).Status == 403, "a copy of the module: by who led the page, not by somebody else");
            await ExecAsync("DELETE FROM app.module WHERE id = @id;", ("@id", copy));
            check((await PartsAsync(leader, hers)).Status == 200, "taken off again");

            /* Rights are asked once. */
            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE subject_role_id = @r AND scope_id = @a;", ("@now", now), ("@r", chief.Id), ("@a", band));
            await JobAsync();
            check(OnDisk(one.File), "the group is led by others now: the picture in its module stays");
            await ExecAsync("UPDATE app.certificate SET revoked_at = NULL WHERE subject_role_id = @r AND scope_id = @a;", ("@r", chief.Id), ("@a", band));
            await ExecAsync("UPDATE app.role SET revoked_at = @now WHERE id = @r;", ("@now", now), ("@r", chief.Id));
            await JobAsync();
            check(OnDisk(one.File), "… also when the role that led the page is no more");
            await ExecAsync("UPDATE app.role SET revoked_at = NULL WHERE id = @r;", ("@r", chief.Id));

            /* The group the page was for is deleted, the module belongs to another one. */
            var two = await KeptOneAsync("two");
            await using (var c = await OpenAsync())
            {
                var plan = await AreaDeletion.PreviewOfAsync(c, [leader.Person.Id], crew, CancellationToken.None);
                check(plan is not null && !plan.EmptiedPages.Concat(plan.UnboundPages).Any((path) => path.StartsWith(PageBin.Kept, StringComparison.Ordinal)) && plan.Counts["emptiedPages"] == 0 && plan.Counts["unboundPages"] == 0,
                    "deleting a group: kept pictures are neither counted nor named as pages");
                var done = await AreaDeletion.DeleteOfAsync(c, [leader.Person.Id], crew, $"zz-bin crew {stamp}", false, CancellationToken.None);
                check(done.Code is null && done.Left is { } left && !left.PageImages.Contains(two.File), "the group is deleted, the picture is not");
            }
            await JobAsync();
            check(await ThereAsync("page_image", one.File) && await ThereAsync("page_image", two.File) && OnDisk(two.File) && await OneAsync("SELECT 1 FROM app.slug_area WHERE slug_id = @s;", ("@s", two.Home)) is null,
                "… nor by the daily job, as long as the module shows it");
            check(await FileAsync(two.File) == 404 && await FileAsync(two.File, null, leader) == 200, "… and it is not for everybody because of that");

            /* A handover that does not take place. */
            var given = $"{root}/given";
            var givenId = await NewPageAsync(given, chief);
            var (picture, plain) = (await NewFileAsync(givenId), await NewFileAsync(givenId));
            await GoneAsync(given, givenId, leader, chief);
            var heard = new Heard();
            await using (var c = await OpenAsync())
                check(!await PageBin.PurgeWithAsync(c, config, givenId, new PageFiles.Fate(new Dictionary<Guid, Guid> { [picture] = Guid.NewGuid() }, [], [], []), DateTimeOffset.UtcNow, CancellationToken.None, heard),
                    "the page that should take a file is gone at this moment: nothing is removed");
            check((string?)await OneAsync("SELECT path FROM app.slug WHERE id = @id;", ("@id", givenId)) == given && OnDisk(picture) && OnDisk(plain) && heard.Lines.Any((line) => line.Contains(picture.ToString(), StringComparison.Ordinal)), "… page and files are as before, and it is in the log");
            await JobAsync();
            check(!await ThereAsync("slug", givenId) && !OnDisk(picture) && !OnDisk(plain), "… and it goes with the next round");

            /* More of them than pages in one round: the newest has its turn on the same day. */
            var holder = await ModuleAsync("gallery", band);
            await ExecAsync("""
                DECLARE @n int = 0, @s uniqueidentifier, @f uniqueidentifier, @all nvarchar(max) = N'';
                WHILE @n < 230
                BEGIN
                    SELECT @s = NEWID(), @f = NEWID(), @n = @n + 1;
                    INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at, deleted_at) VALUES (@s, N'removed-files/' + LOWER(REPLACE(CONVERT(nvarchar(36), @s), N'-', N'')), @now, @r, @now, DATEADD(day, -400, @now));
                    INSERT INTO app.page_image (id, slug_id, content_type, byte_length, name, created_at) VALUES (@f, @s, N'image/png', 1, N'made-up', @now);
                    SET @all = @all + N' page-image:' + LOWER(CONVERT(nvarchar(36), @f));
                END;
                UPDATE app.module SET config = @all WHERE id = @m;
                """, ("@now", now), ("@r", chief.Id), ("@m", holder));
            async Task<int> LinesAsync() => (int)(await OneAsync("SELECT COUNT(*) FROM app.slug WHERE claimed_by_role_id = @r AND LEFT(path, 14) = N'removed-files/';", ("@r", chief.Id)))!;
            var many = await LinesAsync();
            await ExecAsync("UPDATE app.module SET config = NULL WHERE id = @m;", ("@m", two.Module));
            check(many == 232 && await JobAsync() == 1 && await LinesAsync() == 231 && !OnDisk(two.File) && OnDisk(one.File), "one of very many is not shown any more: it goes the same day, the others stay");
            foreach (var module in new[] { holder, one.Module }) await ExecAsync("UPDATE app.module SET config = NULL WHERE id = @m;", ("@m", module));
            await JobAsync();
            check(await LinesAsync() == 0 && !OnDisk(one.File), "nothing shows them any more: all are gone");
        }

        /// <summary>The role that <paramref name="who"/> leads pages with.</summary>
        private async Task<Key> RoleOfAsync(Actor who)
        {
            var role = await RoleAsync("group");
            await HoldsAsync(who.Person, role);
            return role;
        }

        /* A menu the service cannot read. */
        private async Task SealedMenuAsync(Actor leader, Key group)
        {
            var root = $"zz-bin-{stamp}-m";
            var rootId = await NewPageAsync(root, group);
            var (away, stays) = ($"{root}/away", $"{root}/stays");
            var awayId = await NewPageAsync(away, group);
            await NewPageAsync(stays, group);
            await ExecAsync("INSERT INTO app.slug_menu (slug_id, menu, updated_at) VALUES (@s, N'\"made.up.envelope\"', @now);", ("@s", rootId), ("@now", now));
            JsonElement MenuIn(Reply said) => said.Json.GetProperty("menu");
            check(MenuIn(await PageAsync(root)).GetProperty("goneMarks").ValueKind == JsonValueKind.Null, "a sealed menu, nothing in the bin: no marks");
            check((await AsideAsync(away, leader, group)).Status == 200, "an entry of a sealed menu: put aside");

            var (one, two) = (await PageAsync(root), await PageAsync(root));
            var marks = MenuIn(one).GetProperty("goneMarks");
            var salt = marks.GetProperty("salt").GetString()!;
            var all = marks.GetProperty("all").EnumerateArray().Select((mark) => mark.GetString()).ToList();
            check(!one.Body.Contains(away, StringComparison.Ordinal) && MenuIn(one).GetProperty("gone").ValueKind == JsonValueKind.Null, "a reader of a sealed menu: no address of a page in the bin is named");
            check(all.Contains(PageBin.Marks.MarkOf(salt, away)) && !all.Contains(PageBin.Marks.MarkOf(salt, stays)), "… but whoever has the entry recognises it by its mark");
            check(MenuIn(two).GetProperty("goneMarks").GetProperty("salt").GetString() is { } next && next != salt && !MenuIn(two).GetProperty("goneMarks").GetProperty("all").EnumerateArray().Any((mark) => all.Contains(mark.GetString())),
                "the marks of two answers have nothing in common");
            var editor = MenuIn(await PageAsync(root, leader));
            check(editor.GetProperty("gone").EnumerateArray().Any((path) => path.GetString() == away) && editor.GetProperty("goneMarks").ValueKind == JsonValueKind.Null, "whoever may change the page gets the addresses");

            /* The menu that was read is replaced, one saved meanwhile is not. */
            await using var c = await OpenAsync();
            var borrows = await NewPageAsync($"{root}/borrows", group);
            await MenuOfAsync(borrows, null, rootId);
            Task<bool> WriteAsync(Guid at, string? was, Guid? uses, string menu) => PageBin.ReplaceMenuAsync(c, null, at, was, uses, menu, now, CancellationToken.None);
            check(!await WriteAsync(rootId, "\"Made.up.envelope\"", null, "[]") && !await WriteAsync(rootId, "[1]", null, "[2]") && (string?)await OneAsync("SELECT menu FROM app.slug_menu WHERE slug_id = @s;", ("@s", rootId)) == "\"made.up.envelope\"",
                "a menu that somebody has saved meanwhile stays, whether it would be changed or removed");
            check(!await WriteAsync(borrows, null, awayId, "[3]") && await WriteAsync(borrows, null, rootId, "[3]") && !await WriteAsync(borrows, null, rootId, "[4]") && await WriteAsync(borrows, "[3]", null, "[]")
                  && await OneAsync("SELECT 1 FROM app.slug_menu WHERE slug_id = @s;", ("@s", borrows)) is null, "a copy is written only where the menu of that page is still shown");
        }

        private sealed class Heard : ILogger
        {
            public List<string> Lines { get; } = [];
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
            public bool IsEnabled(LogLevel logLevel) => true;
            public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) => Lines.Add(formatter(state, exception));
        }

        /* What the daily job leaves alone, and what does not stop it. */
        private async Task JobRulesAsync(Actor leader, Key group)
        {
            var root = $"zz-bin-{stamp}-j";
            await NewPageAsync(root, group);
            async Task<(string Path, Guid Id)> OneMoreAsync(string name) => ($"{root}/{name}", await NewPageAsync($"{root}/{name}", group));
            async Task<Guid> ReportAsync(string kind, Guid item, string state)
            {
                var report = Guid.NewGuid();
                await ExecAsync("""
                    INSERT INTO app.report (id, item_kind, item_id, reason, state, operator_role_id, decision_sha256, receipt_sha256, received_at) VALUES (@r, @k, @i, N'other', @s, NEWID(), @h, @h, @now);
                    """, ("@r", report), ("@k", kind), ("@i", item), ("@s", state), ("@h", RandomNumberGenerator.GetBytes(32)), ("@now", now));
                if (state == "blocked")
                    await ExecAsync("INSERT INTO app.takedown (id, item_kind, item_id, state, report_id, reason_code, since) VALUES (@r, @k, @i, N'blocked', @r, N'other', @now);", ("@r", report), ("@k", kind), ("@i", item), ("@now", now));
                return report;
            }

            var reported = await OneMoreAsync("reported");
            var blocked = await OneMoreAsync("blocked");
            var file = await OneMoreAsync("file");
            var settled = await OneMoreAsync("settled");
            var picture = await NewFileAsync(file.Id);
            var reports = new[] { await ReportAsync("page", reported.Id, "received"), await ReportAsync("page", blocked.Id, "blocked"), await ReportAsync("file", picture, "blocked"), await ReportAsync("page", settled.Id, "rejected") };
            foreach (var (path, id) in new[] { reported, blocked, file, settled }) await GoneAsync(path, id, leader, group);
            await JobAsync();
            check(await ThereAsync("slug", reported.Id) && await ThereAsync("slug", blocked.Id) && await ThereAsync("slug", file.Id) && OnDisk(picture) && !await ThereAsync("slug", settled.Id),
                "reported, blocked, or with a blocked file: it waits in the bin; a report that was rejected holds nothing up");
            check(await ThereAsync("takedown", reports[1]) && await ThereAsync("takedown", reports[2]) && (await AskAsync("/workspace", leader)).Paths("bin").Contains(blocked.Path), "… it is in the list, and what is blocked stays blocked");
            check((await BackAsync(blocked.Path, leader, group)).Status == 200 && (await PageAsync(blocked.Path)).Status != 200 && await ThereAsync("takedown", reports[1]), "… also when it is brought back");
            foreach (var one in reports) await ExecAsync("DELETE FROM app.takedown WHERE id = @r; UPDATE app.report SET state = N'restored' WHERE id = @r;", ("@r", one));
            await JobAsync();
            check(!await ThereAsync("slug", reported.Id) && !await ThereAsync("slug", file.Id) && !OnDisk(picture), "decided: it goes with the next round");
            foreach (var one in reports) await ExecAsync("DELETE FROM app.report WHERE id = @r;", ("@r", one));

            /* The clock of the service is ahead: the database does not agree. */
            var early = await OneMoreAsync("early");
            check((await AsideAsync(early.Path, leader, group)).Status == 200, "early: put aside");
            await using (var c = await OpenAsync()) await PageBin.PurgeAsync(c, config, DateTimeOffset.UtcNow.AddDays(400), null, CancellationToken.None);
            check(await ThereAsync("slug", early.Id), "thirty days have to be over by the clock of the database as well");

            /* One page that cannot go, and one whose file is in use. */
            var (stuck, after) = (await OneMoreAsync("stuck"), await OneMoreAsync("then"));
            var used = await NewFileAsync(after.Id);
            await GoneAsync(stuck.Path, stuck.Id, leader, group);
            await GoneAsync(after.Path, after.Id, leader, group);
            await AgedAsync(stuck.Id, 40);
            var heard = new Heard();
            var constraint = $"fk_zz_bin_{stamp}";
            await ExecAsync($"CREATE TABLE app.{constraint} (slug_id uniqueidentifier NOT NULL CONSTRAINT {constraint}_c REFERENCES app.slug (id)); INSERT INTO app.{constraint} VALUES (@id);", ("@id", stuck.Id));
            try
            {
                await using var c = await OpenAsync();
                await using var open = new FileStream(Path.Combine(folder, used.ToString("N") + ".img"), FileMode.Open, FileAccess.Read, FileShare.None);
                await PageBin.PurgeAsync(c, config, DateTimeOffset.UtcNow, heard, CancellationToken.None);
            }
            finally { await ExecAsync($"DROP TABLE app.{constraint};"); }
            check(await ThereAsync("slug", stuck.Id) && !await ThereAsync("slug", after.Id), "a page that cannot be removed does not stop the next one");
            check(heard.Lines.Any((one) => one.Contains(stuck.Id.ToString(), StringComparison.Ordinal)) && heard.Lines.Any((one) => one.Contains(used.ToString(), StringComparison.Ordinal)) && OnDisk(used),
                "… both are in the log: the page, and a file that is still on the disk");
            await JobAsync();
            check(!await ThereAsync("slug", stuck.Id), "… and it goes with the next round");
        }

        /* Moving, the reason in every refusal, forms that stay open, modules on pages in the bin. */
        private async Task SmallThingsAsync(Actor leader, Key group, Guid office)
        {
            var root = $"zz-bin-{stamp}-s";
            await NewPageAsync(root, group);
            var (branch, leaf, lone) = ($"{root}/branch", $"{root}/branch/leaf", $"{root}/lone");
            await NewPageAsync(branch, group);
            var leafId = await NewPageAsync(leaf, group);
            var loneId = await NewPageAsync(lone, group);
            check((await AsideAsync(leaf, leader, group)).Status == 200 && (await AsideAsync(lone, leader, group)).Status == 200, "two pages: put aside");

            var moved = await AskAsync("/workspace/slug/move", leader, new { path = branch, newPath = $"{root}/moved" });
            check(moved.Status == 200 && moved.Json.GetProperty("binned").GetInt32() == 1 && (string?)await OneAsync("SELECT path FROM app.slug WHERE id = @id;", ("@id", leafId)) == $"{root}/moved/leaf",
                "a page moves: what lies in the bin below it moves along, and the answer says so");
            leaf = $"{root}/moved/leaf";

            check(await AskAsync("/workspace/slug/move", leader, new { path = lone, newPath = $"{root}/x" }) is { Status: 409, Code: "in-bin" }, "moving a page in the bin: refused with the reason");
            check(await AskAsync("/workspace/alias", leader, new { path = $"{root}/y", target = lone, roleId = Ids.ToText(group.Id) }) is { Status: 409, Code: "in-bin" }, "a second address for it: the same");
            check(await AskAsync("/workspace/domain", leader, new { path = lone, host = "zz.example.org" }) is { Status: 409, Code: "in-bin" }, "a domain for it: the same");
            check(await AskAsync("/workspace/slug/controller", leader, new { path = lone, areaId = Ids.ToText(office) }) is { Status: 409, Code: "in-bin" }, "who answers for it: the same");
            check(await AskAsync($"/workspace/area/{office}/profile", leader, new { kind = "group", path = lone }) is { Status: 409, Code: "in-bin" }, "as the main page of a group: the same");

            /* The form for asking to be let in needs no page. */
            var living = $"{root}/living";
            var livingId = await NewPageAsync(living, group);
            var club = await AreaAsync("entrance");
            await MayAsync(group, club, "admin");
            var entrance = await ModuleAsync("form", club);
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, updated_at) VALUES (@a, N'form', @k, @m, @now);", ("@a", club), ("@k", Form.AskKey), ("@m", entrance), ("@now", now));
            var (main, more) = (await ModuleAsync("form", office), await ModuleAsync("form", office));
            await ExecAsync("UPDATE app.module SET extends_id = @p, audience = N'person' WHERE id = @m;", ("@p", main), ("@m", more));
            await PartAsync(livingId, "form", null, entrance);
            await PartAsync(livingId, "form", null, more);
            var rootId = (Guid)(await OneAsync("SELECT id FROM app.slug WHERE path = @p;", ("@p", root)))!;
            await PartAsync(rootId, "form", null, main);
            var forms = (await ThenAsync(living, leader)).GetProperty("forms").EnumerateArray().ToDictionary((one) => one.GetProperty("id").GetString()!, (one) => one);
            check(forms[Ids.ToText(entrance)].GetProperty("entrance").GetBoolean() && !forms[Ids.ToText(more)].GetProperty("entrance").GetBoolean(), "look: the form for asking to be let into a group is told apart, it stays open");
            check(Names(forms[Ids.ToText(more)], "on") == $"{root}+0", "look: a form that adds to another one is also open where that one stands");

            /* A module that stands on a page in the bin. */
            var text = await ModuleAsync("text", office, "{\"text\":\"made up\"}");
            await PartAsync(loneId, "text", null, text);
            var refused = await AskAsync($"/workspace/module/{text}", leader, method: HttpMethod.Delete);
            check(refused is { Status: 409, Code: "module-in-bin" } && refused.Json.GetProperty("binned").GetInt32() == 1 && refused.Json.GetProperty("living").GetInt32() == 0, "a module on a page in the bin: not deleted, and it is said where it stands");
            await PartAsync(livingId, "text", null, text);
            check((await AskAsync($"/workspace/module/{text}", leader, method: HttpMethod.Delete)).Json.GetProperty("living").GetInt32() == 1, "… also when it stands on another page besides");

            /* Reported: whoever decides hears of a living page first; a page in the bin is named to nobody else. */
            var both = await ModuleAsync("form", office);
            await PartAsync(loneId, "form", null, both);
            await using var c = await OpenAsync();
            check((await Reports.ItemAsync(c, null, "form", both, CancellationToken.None, trusted: true))?.Path == lone, "a reported form on a page in the bin: whoever decides knows where");
            var last = $"{root}/zz-last";
            await PartAsync(await NewPageAsync(last, group), "form", null, both);
            check((await Reports.ItemAsync(c, null, "form", both, CancellationToken.None, trusted: true))?.Path == last, "… on another page as well: that one is named");
        }

        /* A database that step 0169 has not reached: everything as before, and nothing of the bin to be seen. */
        private async Task WithoutStepAsync(Actor leader, Key group, string top, string page)
        {
            check((await PageAsync(top, leader)).Json.GetProperty("bin").GetBoolean() == false, "without the step: the editor is told that there is no bin");
            var summary = await AskAsync("/workspace", leader);
            check(summary.Json.GetProperty("bin").ValueKind == JsonValueKind.Null && summary.Paths("pages").Contains(page), "without the step: the list of pages as before");
            check(await AskAsync($"/workspace/bin/look?path={page}", leader) is { Status: 409, Code: "not-ready" } && await AsideAsync(page, leader, group) is { Status: 409, Code: "not-ready" }
                  && await BackAsync(page, leader, group) is { Status: 409, Code: "not-ready" }, "without the step: refused");
            check(await JobAsync() == 0 && (await PageAsync(page)).Status == 200, "without the step: the job does nothing");
            check((await AskAsync($"/workspace/page/{top}/closed", leader, new { title = "Changed" }, HttpMethod.Put)).Status is 200 or 204, "without the step: a page is saved as before");
            var path = $"{top}/new";
            check((await AskAsync("/workspace/subpage", leader, new { path, roleId = Ids.ToText(group.Id), act = Signed("address-open", group.Id, Roles.ActSubject.AddressOpen(path, group.Id), group, leader.Root) })).Status == 200
                  && (await AskAsync("/workspace/subpage", leader, new { path, roleId = Ids.ToText(group.Id), act = Signed("address-open", group.Id, Roles.ActSubject.AddressOpen(path, group.Id), group, leader.Root) })).Status == 409, "without the step: a page is opened, and an address that is taken refused");
        }
    }
}
