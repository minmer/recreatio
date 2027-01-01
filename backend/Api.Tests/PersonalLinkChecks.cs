using System.Net.Http.Json;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Api;
using Kernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

/// <summary>
/// 2026-12-31 (0171, documentation/recreatio/DECISIONS.md R30 and following) — THE PERSONAL LINK BELONGS TO THE PERSON, AND A CLASS PLACE ONLY FOR LEARNING.
/// Real routes over HTTP on a LocalDB (<see cref="Phase0Db"/>, never the production). Rows with the prefix <c>zz-link</c>.
/// <list type="number">
/// <item>before the migration everything is as it was; after it every link and every code that was there still does what it did;</item>
/// <item>whoever leads reads no link, and makes a new one only signed; what they hand over opens nothing but the taking over;</item>
/// <item>the first who opens it has it, the second is told; a lost answer, two at once and an app from before lose nothing;</item>
/// <item>a place that is connected with an account: only that person makes a new link;</item>
/// <item>what was learned is counted before and after each of these ways;</item>
/// <item>a place that is only for learning learns, and everything else is refused to it, by every address.</item>
/// </list>
/// </summary>
internal static partial class PersonalLinkChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        foreach (var path in new[] { "Sql/0171_personal_links_and_learning_places.sql", "Sql/down/0171_personal_links_and_learning_places_down.sql", "Sql/diagnostics/personal-links.sql" })
        {
            var sql = Regex.Replace(Source(path), @"/\*.*?\*/", "", RegexOptions.Singleline).ToUpperInvariant();
            var found = TooNew.Where(sql.Contains).ToList();
            check(found.Count == 0 && !Regex.IsMatch(sql, @"DROP\s+(CONSTRAINT|TABLE|INDEX|COLUMN)\s+IF\s+EXISTS"), $"{path}: nothing newer than SQL Server 2012 {string.Join(", ", found)}");
        }
        var diagnosis = Regex.Replace(Source("Sql/diagnostics/personal-links.sql"), @"/\*.*?\*/", "", RegexOptions.Singleline);
        check(!Regex.IsMatch(diagnosis, @"\b(UPDATE|DELETE|MERGE|ALTER|TRUNCATE|EXEC)\b|\bDROP\s+(?!TABLE\s+#)", RegexOptions.IgnoreCase) && !Regex.IsMatch(diagnosis, @"INSERT\s+INTO\s+(?!#|@)", RegexOptions.IgnoreCase),
            "diagnosis: it only reads");
        check(!Regex.IsMatch(diagnosis, @"name_sealed|token_sha256|(seat_key_\w+|link_sealed)\s*(,|AS\b)|recipient|login_id", RegexOptions.IgnoreCase), "diagnosis: no names of persons, no links, no keys");

        var connection = Phase0Db.Connection("PersonalLinkChecks");
        if (connection is null) { Console.WriteLine($"PersonalLinkChecks: {count} checks passed (no database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var folder = Path.Combine(Path.GetTempPath(), $"zz-link-{Guid.NewGuid():N}");
        await using var scenario = new Scenario(connection, folder, check);
        try { await scenario.RunAsync(); }
        finally
        {
            await scenario.CleanAsync();
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        Console.WriteLine($"PersonalLinkChecks: {count} checks passed (with database).");
    }

    private static readonly string[] TooNew =
    [
        "STRING_AGG", "STRING_SPLIT", "OPENJSON", "JSON_VALUE", "JSON_QUERY", "JSON_MODIFY", "FOR JSON", "ISJSON", "TRIM(", "TRANSLATE(", "CONCAT_WS", "CREATE OR ALTER",
        "SESSION_CONTEXT", "DATEDIFF_BIG", "AT TIME ZONE", "COMPRESS(", "GREATEST(", "LEAST(", "GENERATE_SERIES", "APPROX_COUNT"
    ];

    private static string Source(string path, [CallerFilePath] string here = "") => File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "Api", path));

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret, RSA Rsa);
    private sealed record Place(Guid Id, string Token);

    private sealed record Reply(int Status, string Body)
    {
        public JsonElement Json => JsonDocument.Parse(Body).RootElement;
        public string? Text(string name) => Json.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        public bool Yes(string name) => Json.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;
        public List<JsonElement> List(string name) => [.. Json.GetProperty(name).EnumerateArray()];
        public bool NoPlace => Status == 404;
    }

    private sealed partial class Scenario(string connectionString, string folder, Action<bool, string> check) : IAsyncDisposable
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private static readonly JsonSerializerOptions Camel = new(JsonSerializerDefaults.Web);
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> areas = [];
        private readonly List<RSA> keys = [];
        private readonly List<Guid> codes = [];
        private WebApplication? app;
        private HttpClient? http;

        /* -- ground --------------------------------------------------------------------------------------------------- */

        private async Task<SqlCommand> CommandAsync(string sql, (string Name, object? Value)[] args)
        {
            var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c) { CommandTimeout = 120 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            return cmd;
        }

        private async Task ExecAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var cmd = await CommandAsync(sql, args);
            await using var c = cmd.Connection;
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<object?> ScalarAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var cmd = await CommandAsync(sql, args);
            await using var c = cmd.Connection;
            return await cmd.ExecuteScalarAsync();
        }

        private async Task<int> CountAsync(string sql, params (string Name, object? Value)[] args) => Convert.ToInt32(await ScalarAsync(sql, args));

        private static string Sealed(int size = 96) => Base64Url.Encode(RandomNumberGenerator.GetBytes(size));
        private static byte[] Hash(string token) => SHA256.HashData(Encoding.UTF8.GetBytes(token));

        private async Task<(Guid Id, RSA Rsa)> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            var rsa = RSA.Create(2048);
            keys.Add(rsa);
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @spki, @spki, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@spki", rsa.ExportSubjectPublicKeyInfo()), ("@b", Blob), ("@now", now));
            return (id, rsa);
        }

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
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at) VALUES (NEWID(), @root, N'role', @person, @b, @root, @now);
                """, ("@id", account), ("@login", $"zz-link-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id), ("@person", person.Id), ("@hash", Token.HashSecret(secret)));
            return new Actor(account, root.Id, person.Id, secret, root.Rsa);
        }

        private async Task<Guid> AreaAsync(string name, Guid? personal = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, personal_role_id) VALUES (@id, @name, 1, @now, @personal);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-link {name} {stamp}"), ("@now", now), ("@personal", personal ?? (object)System.Data.SqlTypes.SqlGuid.Null));
            areas.Add(id);
            return id;
        }

        private Task MemberAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
            VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @role, @now);
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        /// <summary>A place as it stands in the database since long: with the copy of its link for the office.</summary>
        private async Task<Place> PlaceAsync(Guid area, Guid? role = null)
        {
            var place = new Place(Guid.NewGuid(), Token.NewSecret());
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, link_sealed, origin, status)
                VALUES (@id, @area, @tok, @b, 1, @now, @b, @copy, N'link', N'active');
                INSERT INTO app.access_grant (access_id, area_id, sealed_blob, epoch, created_at) VALUES (@id, @area, @b, 1, @now);
                IF @role IS NOT NULL INSERT INTO app.access_role (access_id, role_id, key_sealed, granted_at) VALUES (@id, @role, @b, @now);
                """, ("@id", place.Id), ("@area", area), ("@tok", Hash(place.Token)), ("@b", Blob), ("@copy", RandomNumberGenerator.GetBytes(120)), ("@now", now),
                ("@role", role ?? (object)System.Data.SqlTypes.SqlGuid.Null));
            return place;
        }

        private async Task StartAsync()
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
            if (Environment.GetEnvironmentVariable("CHECKS_LOG") != "1") builder.Logging.ClearProviders();
            builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
            builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Chat:AttachmentDirectory"] = folder, ["Cogita:FileDirectory"] = folder, [Changes.Switch] = "false", ["Operator:RoleId"] = Guid.NewGuid().ToString()
            });
            builder.Services.AddSignalR();
            builder.Services.AddSingleton<Db>();
            builder.Services.AddSingleton<Push>();
            builder.Services.AddSingleton<ChatDelivery>();
            builder.Services.AddSingleton<RecordWatch>();
            app = builder.Build();
            app.UseMiddleware<ApiErrorMiddleware>();
            Changes.UseBuffering(app);
            /* All of them, as Program.cs does it, but the one address of the MCP server (it knows only its own keys): the writing addresses are asked one by one (PersonalLinkChecks.Learning.cs). */
            Auth.Map(app); HeldGrants.Map(app); SignInOperator.Map(app); AccountDeletion.Map(app); Agreement.Map(app); AreaDeletion.Map(app); Keeping.Map(app); Workspace.Map(app); Slug.Map(app); Roles.Map(app); Page.Map(app); PageBin.Map(app); Changes.Map(app); Where.Map(app);
            PageImage.Map(app); Access.Map(app); Mass.Map(app); Area.Map(app); Groups.Map(app); Entry.Map(app); Calendar.Map(app); Seat.Map(app); Person.Map(app); Intake.Map(app); Controllers.Map(app); Form.Map(app); Bookings.Map(app); Chat.Map(app);
            Audience.Map(app); Agenda.Map(app); Tasks.Map(app); State.Map(app); Menu.Map(app); Api.Module.Map(app); Library.Map(app); LibraryCatalog.Map(app); AiAccess.Map(app); AiMcpConnections.Map(app); Cogita.Map(app); MapTelemetry.Map(app); Notify.Map(app);
            Reports.Map(app); RecordWatch.Map(app); AreaEvent.Map(app); Profiles.Map(app); Phone.Map(app); Postal.Map(app); Transfer.Map(app); FetchSources.Map(app);
            await app.StartAsync();
            http = new HttpClient(new HttpClientHandler { UseCookies = false }) { BaseAddress = new Uri(app.Urls.Single()), Timeout = TimeSpan.FromSeconds(120) };
        }

        public async ValueTask DisposeAsync()
        {
            http?.Dispose();
            if (app is not null) await app.DisposeAsync();
            foreach (var key in keys) key.Dispose();
        }

        private async Task<Reply> SendAsync(HttpMethod method, string path, Actor? who, string? body = null, string? link = null, Changes.Proof? proof = null)
        {
            using var request = new HttpRequestMessage(method, path) { Content = body is null ? null : new StringContent(body, Encoding.UTF8, "application/json") };
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            if (link is not null) request.Headers.Add(Callers.Header, link);
            if (proof is not null) request.Headers.Add(Changes.Header, Base64Url.Encode(JsonSerializer.SerializeToUtf8Bytes(proof, Camel)));
            using var response = await http!.SendAsync(request);
            return new Reply((int)response.StatusCode, await response.Content.ReadAsStringAsync());
        }

        private Task<Reply> GetAsync(string path, Actor? who = null, string? link = null) => SendAsync(HttpMethod.Get, path, who, link: link);
        private Task<Reply> PostAsync(string path, object body, Actor? who = null, string? link = null) => SendAsync(HttpMethod.Post, path, who, JsonSerializer.Serialize(body, Camel), link);

        /// <summary>As the browser signs a step (<c>changeCall</c>). <paramref name="key"/>: with another key than the own root.</summary>
        private Task<Reply> SignedAsync(Actor who, string act, Guid seat, string path, object body, Guid role, RSA? key = null)
        {
            var text = JsonSerializer.Serialize(body, Camel);
            var record = new ChangeRecord
            {
                Act = act, Thing = $"seat:{Ids.ToText(seat)}", RoleId = role, ByRoleId = who.Root, PersonId = who.Person,
                Body = ChangeRecord.BodyOf(Encoding.UTF8.GetBytes(text)), At = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            };
            var proof = new Changes.Proof(act, record.Thing, Ids.ToText(role), Ids.ToText(who.Person), record.Body, record.At, Ids.ToText(who.Root), Base64Url.Encode(record.Sign(key ?? who.Rsa)));
            return SendAsync(HttpMethod.Post, path, who, text, proof: proof);
        }

        private static object NewLink(string token, string? by = null) => new { tokenSha256 = Base64Url.Encode(Hash(token)), seatKeySealed = Sealed(), bySealed = by };

        private Task<Reply> HandAsync(Actor who, Guid seat, string token, string? by = null) =>
            SignedAsync(who, "link-new", seat, $"/workspace/seat/{seat}/relink", NewLink(token, by), who.Person);

        private Task<Reply> TakeAsync(string old, string token) => PostAsync($"/seat/{old}/take", NewLink(token));
        private Task<Reply> StateAsync(string token) => GetAsync($"/seat/{token}/link");
        private Task<Reply> OpenAsync(string token) => GetAsync($"/seat/{token}");

        private static async Task<List<JsonElement>> RowsAsync(Task<Reply> asked, string name) { var got = await asked; return got.Status == 200 ? got.List(name) : []; }

        /// <summary>How many batches of answers whoever comes with this link is given; -1: none, refused.</summary>
        private async Task<int> LearnedAsync(string token) { var got = await GetAsync($"/seat/{token}/learn/batches"); return got.Status == 200 ? got.List("batches").Count : -1; }

        private async Task<Reply> AnswerAsync(string token, Guid library, Guid area) => await PostAsync($"/seat/{token}/learn/batches", new
        {
            batches = new[] { new { batchId = Guid.NewGuid().ToString(), libraryId = library.ToString(), areaId = area.ToString(), kind = "answers", @sealed = Sealed(), keyForHolder = Sealed(), keyForArea = Sealed() } }
        });

        private async Task<Guid> LibraryAsync(Guid area, string kind = "knowledge")
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.library (id, area_id, kind, name_sealed, epoch, created_at, updated_at) VALUES (@id, @area, @kind, @b, 1, @now, @now);",
                ("@id", id), ("@area", area), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        public async Task CleanAsync()
        {
            foreach (var code in codes) await ExecAsync("DELETE FROM app.invitation WHERE role_id = @r AND id NOT IN (SELECT invitation_id FROM app.access WHERE invitation_id IS NOT NULL); UPDATE app.invitation SET learn_only = 0 WHERE role_id = @r;", ("@r", code));
            foreach (var area in areas)
                await ExecAsync("""
                    SELECT id INTO #s FROM app.access WHERE area_id = @area;
                    SELECT id INTO #l FROM app.library WHERE area_id = @area;
                    DELETE FROM app.learn_batch WHERE library_id IN (SELECT id FROM #l) OR area_id = @area OR holder_access_id IN (SELECT id FROM #s);
                    DELETE FROM app.learn_due WHERE library_id IN (SELECT id FROM #l) OR holder_access_id IN (SELECT id FROM #s);
                    DELETE FROM app.library_entry WHERE library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library WHERE area_id = @area;
                    DELETE FROM app.access_holder WHERE access_id IN (SELECT id FROM #s);
                    DELETE FROM app.access_role WHERE access_id IN (SELECT id FROM #s);
                    DELETE FROM app.access_grant WHERE access_id IN (SELECT id FROM #s);
                    DELETE FROM app.registration_value WHERE registration_id IN (SELECT id FROM app.registration WHERE access_id IN (SELECT id FROM #s));
                    DELETE FROM app.registration WHERE access_id IN (SELECT id FROM #s);
                    DELETE FROM app.access_slug WHERE access_id IN (SELECT id FROM #s);
                    SELECT id INTO #c FROM app.chat WHERE area_id = @area;
                    DELETE FROM app.chat_presence WHERE chat_id IN (SELECT id FROM #c);
                    DELETE FROM app.chat_message WHERE chat_id IN (SELECT id FROM #c);
                    DELETE FROM app.topic WHERE created_by_access_id IN (SELECT id FROM #s);
                    DELETE FROM app.access WHERE area_id = @area;
                    DELETE FROM app.chat WHERE area_id = @area;
                    """, ("@area", area));
        }

        /* -- the checks -------------------------------------------------------------------------------------------------- */

        private const string PlaceState = """
            SELECT CHECKSUM_AGG(CHECKSUM(id, CONVERT(varbinary(32), token_sha256), CONVERT(varbinary(200), seat_key_sealed), CONVERT(varbinary(200), link_sealed), status, view_count, CONVERT(nvarchar(40), created_at, 127)))
              FROM app.access WHERE area_id = @a;
            """;

        public async Task RunAsync()
        {
            await StartAsync();
            var lead = await AccountAsync("lead");
            var reader = await AccountAsync("reader");
            var stranger = await AccountAsync("stranger");
            var area = await AreaAsync("class");
            await MemberAsync(lead.Person, area, "admin");
            await MemberAsync(reader.Person, area, "read");
            var pupils = await RoleAsync("group");
            await MemberAsync(pupils.Id, area, "read");
            var library = await LibraryAsync(area);

            await MigrationAsync(lead, area, pupils.Id, library);
            await HandOverAsync(lead, reader, stranger, area, pupils.Id, library);
            await QuestionsAsync(lead, area);
            await AccountsAsync(lead, stranger, area, pupils.Id, library);
            await HoldersOfAPlaceAsync(lead, stranger, area, pupils.Id, library);
            await ComingBackAsync(lead, area, pupils.Id, library);
            await OutOfDateAsync(lead, area, pupils.Id, library);
            await FilledInAsync(lead, stranger);
            await OlderAppAsync(area, pupils.Id, library);
            await LearningAsync(lead, area, pupils.Id, library);
            await OldCodesAsync(lead, reader, stranger, pupils.Id, library);
        }

        /// <summary>2027-01-01 — which codes of a class still let people in, whoever made them.</summary>
        private async Task OldCodesAsync(Actor lead, Actor reader, Actor stranger, Guid pupils, Guid library)
        {
            Guid area = await AreaAsync("codes"), elsewhere = await AreaAsync("other class");
            await MemberAsync(lead.Person, area, "admin");
            await MemberAsync(reader.Person, area, "read");
            async Task<Guid> Made(bool learn, Guid by, string aim, string change = "")
            {
                var (proof, role) = await CodeAsync(pupils, learn);
                await ExecAsync($"UPDATE app.invitation SET created_by_role_id = @by, aim = @aim{change} WHERE role_id = @role;", ("@by", by), ("@aim", aim), ("@role", role), ("@now", now));
                return (Guid)(await ScalarAsync("SELECT id FROM app.invitation WHERE role_id = @role;", ("@role", role)))!;
            }
            var here = $"workspace/klasa/{Ids.ToText(area)}/{Ids.ToText(library)}";
            Guid mine = await Made(false, lead.Person, here), theirs = await Made(false, stranger.Person, here), fresh = await Made(true, lead.Person, here), named = await Made(false, lead.Person, "parish/class");
            await Made(false, lead.Person, here, ", revoked_at = @now");
            await Made(false, lead.Person, here, ", expires_at = DATEADD(day, -1, @now)");
            await Made(false, lead.Person, here, ", max_uses = 1, used_count = 1");
            await Made(false, lead.Person, $"workspace/klasa/{Ids.ToText(elsewhere)}/{Ids.ToText(library)}");
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, updated_at) VALUES (@a, N'link', N'class-join', @i, @now);", ("@a", area), ("@i", named), ("@now", now));

            var path = $"/workspace/area/{area}/class-codes";
            check((await GetAsync(path)).Status == 401 && (await GetAsync(path, reader)).Status == 403 && (await GetAsync(path, stranger)).Status == 403, "codes of a class: only for whoever leads it");
            var got = await GetAsync(path, lead);
            var codes = got.List("codes").ToDictionary(c => Guid.Parse(c.GetProperty("invitationId").GetString()!), c => (Learn: c.GetProperty("learnOnly").GetBoolean(), May: c.GetProperty("mayEnd").GetBoolean()));
            check(got.Yes("learnOnly") && codes.Count == 4 && codes.Keys.ToHashSet().SetEquals([mine, theirs, fresh, named]), $"codes of a class: every one that works, also of somebody else, and the one the class names; none that ended, none of another class ({codes.Count})");
            check(codes[mine] == (false, true) && codes[theirs] == (false, false) && codes[fresh] == (true, true), "… old and new are told apart, and whether whoever asks may end it");
            check(!got.Body.Contains("ealed") && !got.Body.Contains("sha256", StringComparison.OrdinalIgnoreCase) && !got.Body.Contains(Ids.ToText(stranger.Person), StringComparison.OrdinalIgnoreCase), "… no secret, no name of whoever made it");
            check(await CountAsync("SELECT COUNT(*) FROM app.invitation WHERE id IN (@a, @b, @c, @d) AND revoked_at IS NULL;", ("@a", mine), ("@b", theirs), ("@c", fresh), ("@d", named)) == 4, "… and looking ended none");
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a;", ("@a", area));
        }

        /// <summary>The service is there, 0171 is not: with the scripts themselves. And what was there before is as it was.</summary>
        private async Task MigrationAsync(Actor lead, Guid area, Guid pupils, Guid library)
        {
            async Task UpAsync() { foreach (var batch in Regex.Split(Source("Sql/0171_personal_links_and_learning_places.sql"), @"^GO\s*$", RegexOptions.Multiline)) if (batch.Trim().Length > 0) await ExecAsync(batch); }
            if (await CountAsync("SELECT (SELECT COUNT(*) FROM app.access WHERE handed_token_sha256 IS NOT NULL OR learn_only = 1) + (SELECT COUNT(*) FROM app.invitation WHERE learn_only = 1);") > 0)
            {
                Console.WriteLine("PersonalLinkChecks: this database holds links of 0171 — the checks before the migration are left out.");
                return;
            }
            var place = await PlaceAsync(area, pupils);
            string second = Token.NewSecret();
            object? state;
            var row = await ScalarAsync("SELECT checksum FROM app.schema_version WHERE name = N'0171_personal_links_and_learning_places.sql';");
            try
            {
                await ExecAsync(Source("Sql/down/0171_personal_links_and_learning_places_down.sql"));
                Seat_Forget();
                check(await CountAsync("SELECT COUNT(*) FROM app.schema_version WHERE name LIKE N'0171%';") == 0, "0171 taken back: migrate knows that it has to run again");
                var said = await StateAsync(place.Token);
                check(said.Status == 200 && !said.Yes("ready"), "before 0171: nothing is said about whose link it is");
                check((await TakeAsync(place.Token, Token.NewSecret())).Status == 409 && (await OpenAsync(place.Token)).Status == 200, "before 0171: taking over is refused with words, and the link goes on");
                var seats = await GetAsync($"/workspace/area/{area}/seats", lead);
                check(seats.Status == 200 && !seats.Yes("links") && seats.List("seats").Single(s => s.GetProperty("seatId").GetString() == Ids.ToText(place.Id)).GetProperty("linkSealed").ValueKind == JsonValueKind.String,
                    "before 0171: whoever leads reads the link as ever");
                for (var i = 0; i < 2; i++) await AnswerAsync(place.Token, library, area);
                check(await LearnedAsync(place.Token) == 2, "before 0171: a class place learns");
                var renewed = await PostAsync($"/workspace/seat/{place.Id}/relink", new { tokenSha256 = Base64Url.Encode(Hash(second)), seatKeySealed = Sealed(), linkSealed = Sealed() }, lead);
                check(renewed.Status == 200 && (await OpenAsync(second)).Status == 200 && (await OpenAsync(place.Token)).NoPlace && await LearnedAsync(second) == 2, "before 0171: a new link by whoever leads works at once, with 2 of 2 batches");
                check(!(await GetAsync("/workspace/invites", lead)).Yes("learnOnly") && !(await GetAsync("/workspace/seats", lead)).Yes("links"), "before 0171: no code only for learning, no link kept with an account");
                state = await ScalarAsync(PlaceState, ("@a", area));
            }
            finally
            {
                await UpAsync();
                if (row is not null) await ExecAsync("INSERT INTO app.schema_version (name, checksum, applied_at) VALUES (N'0171_personal_links_and_learning_places.sql', @c, @now);", ("@c", row), ("@now", now));
            }
            check(Equals(state, await ScalarAsync(PlaceState, ("@a", area))), "0171: touches no row that is there");
            await UpAsync();
            var after = await StateAsync(second);
            check(after.Yes("ready") && after.Text("state") == "known" && !after.Yes("learnOnly") && (await OpenAsync(second)).Status == 200 && await LearnedAsync(second) == 2,
                "after 0171, without a restart: the link of before goes on, with 2 of 2 batches, and says that it is one of before");
            check(await CountAsync("SELECT COUNT(*) FROM app.invitation WHERE learn_only = 1;") == 0 && await CountAsync("SELECT COUNT(*) FROM app.access WHERE learn_only = 1;") == 0, "0171: no code and no place becomes one only for learning");
        }

        private static void Seat_Forget() => typeof(Library).Assembly.GetType("Api.Schema")!.GetMethod("ForgetPersonalLinks", BindingFlags.NonPublic | BindingFlags.Static)!.Invoke(null, null);

        private async Task HandOverAsync(Actor lead, Actor reader, Actor stranger, Guid area, Guid pupils, Guid library)
        {
            var place = await PlaceAsync(area, pupils);
            for (var i = 0; i < 3; i++) if ((await AnswerAsync(place.Token, library, area)) is { Status: not 200 } no) throw new InvalidOperationException($"setup: no answers: {no.Status} {no.Body}");
            check(await LearnedAsync(place.Token) == 3, "learned: 3 batches with the old link");

            JsonElement Row(Reply list, Guid id) => list.List("seats").Single(s => s.GetProperty("seatId").GetString() == Ids.ToText(id));
            var seats = await GetAsync($"/workspace/area/{area}/seats", lead);
            check(seats.Yes("links") && seats.List("seats").All(s => s.GetProperty("linkSealed").ValueKind == JsonValueKind.Null)
                && await CountAsync("SELECT COUNT(*) FROM app.access WHERE id = @i AND link_sealed IS NOT NULL;", ("@i", place.Id)) == 1,
                "whoever leads: no link is given out any more, also not the copy that still lies there");

            /* Looking uses nothing up. */
            for (var i = 0; i < 3; i++) await StateAsync(place.Token);
            check(await CountAsync("SELECT view_count FROM app.access WHERE id = @i;", ("@i", place.Id)) == 0 && (await StateAsync(place.Token)).Text("state") == "known", "looking at a link counts nothing and changes nothing");

            /* Not without a signature, not by whoever only reads, not by somebody else. */
            var next = Token.NewSecret();
            var unsigned = await PostAsync($"/workspace/seat/{place.Id}/relink", new { tokenSha256 = Base64Url.Encode(Hash(next)), seatKeySealed = Sealed(), linkSealed = Sealed() }, lead);
            check(unsigned.Status == 400 && (await OpenAsync(place.Token)).Status == 200, "an app from before (a reminder to many): refused, and the link that works goes on working");
            check((await HandAsync(reader, place.Id, next)).Status is 403 or 404 && (await HandAsync(stranger, place.Id, next)).Status is 403 or 404
                && (await SignedAsync(lead, "link-new", place.Id, $"/workspace/seat/{place.Id}/relink", NewLink(next), lead.Person, stranger.Rsa)).Status == 400
                && (await OpenAsync(place.Token)).Status == 200, "a new link: only whoever leads, only with their own signature; until then the old one works");

            var by = Sealed(60);
            var handed = await HandAsync(lead, place.Id, next, by);
            check(handed.Status == 200 && handed.Yes("handed"), $"a new link to hand over {(handed.Status == 200 ? "" : handed.Body)}");
            check(await CountAsync("SELECT COUNT(*) FROM app.change WHERE thing_kind = N'seat' AND thing_id = @i AND act = N'link-new';", ("@i", place.Id)) == 1, "… stands in the signed record");
            var ended = await OpenAsync(place.Token);
            check(ended.Status == 404 && ended.Text("code") == "link-ended" && ended.Text("kind") == "leader", "the old link says that whoever leads made a new one");

            /* What was handed over opens nothing by itself, whoever asks, whatever the address. */
            var ways = new (string Name, Func<Task<Reply>> Ask)[]
            {
                ("open", () => OpenAsync(next)),
                ("answers", () => GetAsync($"/seat/{next}/learn/batches")),
                ("answer", () => AnswerAsync(next, library, area)),
                ("chats", () => GetAsync($"/seat/{next}/chats")),
                ("sessions", () => GetAsync($"/seat/{next}/cogita/sessions")),
                ("libraries", () => GetAsync($"/seat/{next}/libraries")),
                ("identity", () => PostAsync($"/seat/{next}/identity", new { })),
                ("bind", () => PostAsync($"/seat/{next}/bind", new { roleId = lead.Person.ToString(), seatKeySealed = Sealed() }, lead)),
                ("holder", () => PostAsync($"/seat/{next}/holder-link", new { roleId = lead.Person.ToString(), linkSealed = Sealed() }, lead)),
                ("renewal", () => PostAsync($"/seat/{next}/renewal", new { })),
                ("confirm", () => PostAsync($"/seat/{next}/confirm", new { }))
            };
            var open = new List<string>();
            foreach (var (name, ask) in ways) { var got = await ask(); if (got.Status is >= 200 and < 300 || got.Status >= 500) open.Add($"{name}:{got.Status}"); }
            check(open.Count == 0, $"a link that waits opens nothing directly {string.Join(", ", open)}");
            check((await OpenAsync(next)) is { Status: 409 } waits && waits.Text("code") == "handed", "… and says that it waits (an app from before shows these words)");

            /* A preview, three times: still there. */
            for (var i = 0; i < 3; i++) await StateAsync(next);
            var state = await StateAsync(next);
            check(state.Text("state") == "handed" && state.Text("seatKeySealed") is not null && state.List("notes") is [var note, ..] && note.GetProperty("kind").GetString() == "leader"
                && note.GetProperty("bySealed").GetString() == by && note.GetProperty("signed").GetBoolean(), "a message that previews its links uses nothing up; the person reads who made it");
            check(Row(await GetAsync($"/workspace/area/{area}/seats", lead), place.Id) is var row && row.GetProperty("handedAt").ValueKind == JsonValueKind.String && !row.GetProperty("linkOwn").GetBoolean(), "whoever leads sees that it waits");

            /* Taken over: once more with the same after a lost answer; the second person is told. */
            var mine = Token.NewSecret();
            check((await TakeAsync(next, mine)).Status == 200 && (await TakeAsync(next, mine)).Status == 200, "taken over; the same once more (the answer was lost): yes again");
            check(await LearnedAsync(mine) == 3 && await LearnedAsync(next) == -1 && await LearnedAsync(place.Token) == -1, "learned: 3 of 3 with the new link, nothing with the two that ended");
            var late = await TakeAsync(next, Token.NewSecret());
            check(late.Status == 404 && late.Text("code") == "link-ended" && late.Text("kind") == "first" && (await StateAsync(next)) is var closed && closed.Text("state") == "ended" && closed.Text("kind") == "first" && closed.Text("seatId") is null,
                "whoever comes second stands before a closed door, is told when it was opened, and nothing else");
            check((await StateAsync(mine)).Text("state") == "own" && Row(await GetAsync($"/workspace/area/{area}/seats", lead), place.Id).GetProperty("linkOwn").GetBoolean(), "only the person has it, and whoever leads sees that much");

            /* Somebody else was first: whoever leads helps with one step, and the one who was first is out. */
            var again = Token.NewSecret();
            check((await HandAsync(lead, place.Id, again)).Status == 200 && (await OpenAsync(mine)).NoPlace, "one step of whoever leads ends the link of whoever was first");
            var forgotten = Token.NewSecret();
            check((await HandAsync(lead, place.Id, forgotten)).Status == 200 && (await StateAsync(again)).Text("state") == "ended", "a second new link ends the first one that still waited");

            /* Two at once. */
            var both = new[] { Token.NewSecret(), Token.NewSecret() };
            var race = await Task.WhenAll(both.Select(t => TakeAsync(forgotten, t)));
            check(race.Count(r => r.Status == 200) == 1 && race.Count(r => r.Status == 404) == 1, "two who open it at once: exactly one has it");
            var winner = both[Array.FindIndex(race, r => r.Status == 200)];
            check(await LearnedAsync(winner) == 3 && await LearnedAsync(both.Single(t => t != winner)) == -1, "learned: 3 of 3 for the one, nothing for the other");

            /* The person makes a new one themselves, with the link. */
            var own = Token.NewSecret();
            check((await TakeAsync(winner, own)).Status == 200 && await LearnedAsync(own) == 3 && (await StateAsync(winner)).Text("kind") == "person", "a new link with the old one: 3 of 3, the old one ended");
            check((await StateAsync(own)).List("notes").Count == 6, "the person reads every step: three by whoever leads, two first openings, one of their own");
            check((await TakeAsync(own, own)).Status is 404 or 409 && (await OpenAsync(own)).Status == 200, "a link cannot take the place of itself");
            var other = await PlaceAsync(area, pupils);
            check((await TakeAsync(other.Token, own)).Status != 200 && (await OpenAsync(other.Token)).Status == 200 && (await OpenAsync(own)).Text("seatId") == Ids.ToText(place.Id), "the link of one place cannot become the link of another");

            /* Withdrawn is withdrawn. */
            check((await PostAsync($"/workspace/seat/{other.Id}/revoke", new { }, lead)).Status == 200 && (await HandAsync(lead, other.Id, Token.NewSecret())).Status == 409 && (await TakeAsync(other.Token, Token.NewSecret())).Status == 404,
                "a place that was withdrawn gets no new link, and its link is not taken over");
        }

        private async Task QuestionsAsync(Actor lead, Guid area)
        {
            var place = await PlaceAsync(area);
            var token = Token.NewSecret();
            var proof = RandomNumberGenerator.GetBytes(32);
            var question = Guid.NewGuid().ToString();
            var made = await SignedAsync(lead, "link-new", place.Id, $"/workspace/seat/{place.Id}/relink",
                new { tokenSha256 = Base64Url.Encode(Hash(token)), seatKeySealed = Sealed(), verifySha256 = Base64Url.Encode(SHA256.HashData(proof)), verifyFields = new[] { question } }, lead.Person);
            var asks = await StateAsync(token);
            check(made.Status == 200 && asks.Text("state") == "handed" && asks.Json.GetProperty("verify").ValueKind == JsonValueKind.Object && asks.Text("seatKeySealed") is null && asks.List("notes").Count == 0,
                "a link that asks first: the questions come before anything else, also before who made it");
            check((await TakeAsync(token, Token.NewSecret())).Status != 200, "… and it is not taken over without the answers");
            check((await PostAsync($"/seat/{token}/verify", new { proof = Sealed(32) })).Status != 200 && (await TakeAsync(token, Token.NewSecret())).Status != 200, "… nor with wrong ones");
            check((await PostAsync($"/seat/{token}/verify", new { proof = Base64Url.Encode(proof) })).Status == 200, "the right answers are taken");
            var own = Token.NewSecret();
            check((await StateAsync(token)).Text("seatKeySealed") is not null && (await TakeAsync(token, own)).Status == 200 && (await OpenAsync(own)).Status == 200, "then it is taken over, and the new link does not ask again");
        }

        private async Task AccountsAsync(Actor lead, Actor stranger, Guid area, Guid pupils, Guid library)
        {
            var pupil = await AccountAsync("pupil");
            var parent = await AccountAsync("parent");
            var place = await PlaceAsync(area, pupils);
            for (var i = 0; i < 4; i++) await AnswerAsync(place.Token, library, area);
            var kept = Sealed();
            check((await PostAsync($"/seat/{place.Token}/bind", new { roleId = pupil.Person.ToString(), seatKeySealed = Sealed(), linkSealed = kept }, pupil)).Status == 200, "the place is connected with an account");
            var own = (await RowsAsync(GetAsync("/workspace/seats", pupil), "seats")).Single();
            check(own.GetProperty("linkSealed").GetString() == kept && own.GetProperty("mayRenew").GetBoolean() && (await RowsAsync(GetAsync("/workspace/seats", lead), "seats")).Count == 0,
                "the account keeps the link, sealed for the person; nobody else is given it");
            check(!(await GetAsync($"/workspace/area/{area}/seats", lead)).Body.Contains(kept, StringComparison.Ordinal), "… whoever leads neither");

            var refused = await HandAsync(lead, place.Id, Token.NewSecret());
            check(refused.Status == 409 && refused.Text("code") == "link-theirs" && await LearnedAsync(place.Token) == 4, "whoever leads makes no new link for a place that is connected; the link goes on, 4 of 4");
            object Own(string token, Guid role) => new { tokenSha256 = Base64Url.Encode(Hash(token)), seatKeySealed = Sealed(), roleId = role.ToString(), linkSealed = Sealed() };
            var path = $"/workspace/seat/{place.Id}/own-link";
            var tries = new[]
            {
                await SignedAsync(lead, "link-own", place.Id, path, Own(Token.NewSecret(), lead.Person), lead.Person),
                await SignedAsync(lead, "link-own", place.Id, path, Own(Token.NewSecret(), pupil.Person), pupil.Person),
                await SignedAsync(stranger, "link-own", place.Id, path, Own(Token.NewSecret(), stranger.Person), stranger.Person),
                await PostAsync(path, Own(Token.NewSecret(), pupil.Person), pupil),
                await SignedAsync(pupil, "link-own", place.Id, path, Own(Token.NewSecret(), pupil.Person), pupil.Person, lead.Rsa),
                await PostAsync(path, Own(Token.NewSecret(), pupil.Person))
            };
            check(tries.All(r => r.Status is 400 or 401 or 403 or 404) && await LearnedAsync(place.Token) == 4, $"only the person themselves, signed: {string.Join(",", tries.Select(r => r.Status))}; the link goes on");

            var second = Token.NewSecret();
            var made = await SignedAsync(pupil, "link-own", place.Id, path, Own(second, pupil.Person), pupil.Person);
            check(made.Status == 200 && await LearnedAsync(second) == 4 && (await StateAsync(place.Token)).Text("kind") == "account", $"a lost link: the person makes a new one with the account, 4 of 4 {(made.Status == 200 ? "" : made.Body)}");
            check((await RowsAsync(GetAsync("/workspace/seats", pupil), "seats")).Single().GetProperty("linkSealed").GetString() != kept, "… and the account keeps the new one, not the old");

            /* A new link made with the link: the copy that ended is gone; the holder deposits the new one, nobody else can. */
            var third = Token.NewSecret();
            await TakeAsync(second, third);
            check((await RowsAsync(GetAsync("/workspace/seats", pupil), "seats")).Single().GetProperty("linkSealed").ValueKind == JsonValueKind.Null, "the account keeps no link that has ended");
            var copy = Sealed();
            check(!(await PostAsync($"/seat/{third}/holder-link", new { roleId = stranger.Person.ToString(), linkSealed = copy }, stranger)).Yes("kept")
                && (await PostAsync($"/seat/{third}/holder-link", new { roleId = pupil.Person.ToString(), linkSealed = copy }, stranger)).Status == 403
                && await CountAsync("SELECT COUNT(*) FROM app.access_holder WHERE access_id = @i;", ("@i", place.Id)) == 1, "keeping a link connects nobody, and is done for nobody else");
            check((await PostAsync($"/seat/{third}/holder-link", new { roleId = pupil.Person.ToString(), linkSealed = copy }, pupil)).Yes("kept")
                && (await PostAsync($"/seat/{second}/holder-link", new { roleId = pupil.Person.ToString(), linkSealed = Sealed() }, pupil)).Status == 404
                && (await RowsAsync(GetAsync("/workspace/seats", pupil), "seats")).Single().GetProperty("linkSealed").GetString() == copy, "the person's account gets the link in force, never one that ended");

            /* A parent who is connected as well stays connected. */
            check((await PostAsync($"/seat/{third}/bind", new { roleId = parent.Person.ToString(), seatKeySealed = Sealed() }, parent)).Status == 200 && await SignedAsync(pupil, "link-own", place.Id, path, Own(Token.NewSecret(), pupil.Person), pupil.Person) is { Status: 200 }
                && await CountAsync("SELECT COUNT(*) FROM app.access_holder WHERE access_id = @i AND until IS NULL;", ("@i", place.Id)) == 2 && (await RowsAsync(GetAsync("/workspace/seats", parent), "seats")).Single().GetProperty("mayRenew").GetBoolean(),
                "a parent who is connected with the place stays connected when the child makes a new link, and can make one too");

            /* The accounts are gone: whoever leads can help again. */
            await ExecAsync("UPDATE app.role SET revoked_at = @now WHERE id IN (@a, @b);", ("@now", now), ("@a", pupil.Person), ("@b", parent.Person));
            var last = Token.NewSecret();
            var helped = Token.NewSecret();
            check((await HandAsync(lead, place.Id, last)).Status == 200 && (await TakeAsync(last, helped)).Status == 200 && await LearnedAsync(helped) == 4, "both accounts deleted: whoever leads hands over a new link, 4 of 4");
        }

        private async Task OlderAppAsync(Guid area, Guid pupils, Guid library)
        {
            var place = await PlaceAsync(area, pupils);
            for (var i = 0; i < 2; i++) await AnswerAsync(place.Token, library, area);
            await ExecAsync("UPDATE app.access SET created_at = DATEADD(day, -90, @now), link_renewed_at = NULL WHERE id = @i;", ("@now", now), ("@i", place.Id));
            var due = await PostAsync($"/seat/{place.Token}/renewal", new { });
            check(due.Status == 200 && !due.Yes("due"), "an app from before asks whether to renew: no, no link ends by itself");
            var next = Token.NewSecret();
            var body = new { tokenSha256 = Base64Url.Encode(Hash(next)), seatKeySealed = Sealed(), linkSealed = Sealed() };
            check((await PostAsync($"/seat/{place.Token}/rotate", body)).Status == 200 && (await PostAsync($"/seat/{place.Token}/rotate", body)).Status == 200 && await LearnedAsync(next) == 2, "an app from before changes its link after a correction: 2 of 2, also when it asks twice");
            check(await CountAsync("SELECT COUNT(*) FROM app.access WHERE id = @i AND link_sealed IS NOT NULL;", ("@i", place.Id)) == 0, "… and its copy for the office is not kept");
        }

        /* -- only for learning ------------------------------------------------------------------------------------------------ */

        private async Task<(string Proof, Guid Role)> CodeAsync(Guid pupils, bool learn)
        {
            var (role, _) = await RoleAsync("role");
            codes.Add(role);
            await ExecAsync("INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');",
                ("@from", role), ("@to", pupils), ("@b", Blob), ("@now", now));
            var proof = RandomNumberGenerator.GetBytes(32);
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, max_uses, learn_only, aim)
                VALUES (NEWID(), @role, @tok, @b, @role, @now, DATEADD(day, 30, @now), N'area-link', 1000, @learn, N'workspace/klasa/zz-link');
                """, ("@role", role), ("@tok", SHA256.HashData(proof)), ("@b", Blob), ("@now", now), ("@learn", learn));
            return (Base64Url.Encode(proof), role);
        }

        private async Task<Place> JoinAsync(string proof, Guid area)
        {
            var place = new Place(Guid.NewGuid(), Token.NewSecret());
            var got = await PostAsync("/links/person", new
            {
                proof, areaId = area.ToString(), epoch = 1, seatId = place.Id.ToString(), tokenSha256 = Base64Url.Encode(Hash(place.Token)), seatKeySealed = Sealed(), seatKeyForArea = Sealed(),
                linkSealed = Sealed(), roleKeySealed = Sealed(), nameSealed = Sealed(60), nameEpoch = 1, ownNameSealed = Sealed(60)
            });
            if (got.Status != 200) throw new InvalidOperationException($"setup: nobody joined: {got.Status} {got.Body}");
            return place;
        }

        private async Task LearningAsync(Actor lead, Guid area, Guid pupils, Guid library)
        {
            var chat = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.chat (id, area_id, kind, posting_policy, created_by_role_id, created_at) VALUES (@c, @a, N'area', N'members', @r, @now);", ("@c", chat), ("@a", area), ("@r", lead.Person), ("@now", now));
            var calendar = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.calendar (id, area_id, title, created_at) VALUES (@c, @a, N'zz-link', @now);", ("@c", calendar), ("@a", area), ("@now", now));

            await ExecAsync("INSERT INTO app.calendar_item (id, calendar_id, owner_role_id, starts_at, ends_at, created_at, updated_at, visibility_area_id) VALUES (NEWID(), @c, @r, DATEADD(day, 1, @now), DATEADD(hour, 25, @now), @now, @now, @a);",
                ("@c", calendar), ("@r", lead.Person), ("@now", now), ("@a", area));

            var oldCode = await CodeAsync(pupils, false);
            var newCode = await CodeAsync(pupils, true);
            Place whole = await JoinAsync(oldCode.Proof, area), learns = await JoinAsync(newCode.Proof, area);
            check(!(await StateAsync(whole.Token)).Yes("learnOnly") && (await StateAsync(learns.Token)).Yes("learnOnly") && (await OpenAsync(learns.Token)).Yes("learnOnly"), "a new code makes places only for learning, an old one makes them as before");
            check((await StateAsync(whole.Token)).Text("state") == "own" && await CountAsync("SELECT COUNT(*) FROM app.access WHERE id IN (@a, @b) AND link_sealed IS NOT NULL;", ("@a", whole.Id), ("@b", learns.Id)) == 0,
                "whoever joins has a link of their own from the first moment; the copy an app from before sends along is not kept");

            /* What learning needs, the same for both. */
            foreach (var (name, place) in new[] { ("old code", whole), ("only for learning", learns) })
            {
                var needs = new[]
                {
                    (await OpenAsync(place.Token)).Status, (await AnswerAsync(place.Token, library, area)).Status, (await GetAsync($"/seat/{place.Token}/libraries")).Status,
                    (await GetAsync($"/seat/{place.Token}/library/{library}")).Status, (await GetAsync($"/seat/{place.Token}/library/{library}/entries")).Status,
                    (await GetAsync($"/seat/{place.Token}/cogita/sessions")).Status, (await GetAsync($"/seat/{place.Token}/learn/batches")).Status
                };
                check(needs.All(s => s == 200) && (await GetAsync($"/seat/{place.Token}/libraries")).Body.Contains(Ids.ToText(library), StringComparison.OrdinalIgnoreCase) && await LearnedAsync(place.Token) == 1,
                    $"{name}: worlds, answers, lessons and own results ({string.Join(",", needs)})");
            }

            /* What it does not need: the old kind keeps it, the new one is refused by every address. */
            var id = Guid.NewGuid();
            (string Name, Func<string, Task<Reply>> Ask)[] ways =
            [
                ("messages", t => GetAsync($"/seat/{t}/chat/{chat}/messages")),
                ("write", t => PostAsync($"/seat/{t}/chat/{chat}/messages", new { messageId = id.ToString(), epoch = 1, bodySealed = Sealed(), signature = Sealed(), signedAt = now.ToUnixTimeSeconds() })),
                ("features", t => GetAsync($"/seat/{t}/chat/{chat}/features")),
                ("topics", t => GetAsync($"/seat/{t}/chat/{chat}/topics")),
                ("typing", t => PostAsync($"/seat/{t}/chat/{chat}/typing", new { })),
                ("ask", t => GetAsync($"/seat/{t}/ask/{id}")),
                ("step", t => PostAsync($"/seat/{t}/step", new { registrationId = id.ToString(), stepId = id.ToString(), done = true })),
                ("task", t => PostAsync($"/seat/{t}/task", new { registrationId = id.ToString(), stepId = id.ToString() })),
                ("presence", t => PostAsync($"/seat/{t}/presence", new { registrationId = id.ToString(), stepId = id.ToString() }))
            ];
            var opens = new List<string>();
            foreach (var (name, ask) in ways)
            {
                var got = await ask(learns.Token);
                if (got.Status is not (404 or 403)) opens.Add($"{name}:{got.Status}");
            }
            check(opens.Count == 0, $"only for learning: refused — {ways.Length} ways {string.Join(", ", opens)}");

            bool Tells(Reply got, Guid what) => got.Body.Contains(Ids.ToText(what), StringComparison.OrdinalIgnoreCase);
            var reads = await GetAsync($"/seat/{whole.Token}/chat/{chat}/messages");
            check(reads.Status == 200 && Tells(await GetAsync($"/seat/{whole.Token}/chats"), chat), $"a place of an old code reads the conversation of the class as before {(reads.Status == 200 ? "" : reads.Status + reads.Body)}");
            check(!Tells(await GetAsync($"/seat/{learns.Token}/chats"), chat), "only for learning: the conversation is not even named");
            check(Tells(await OpenAsync(whole.Token), calendar) && !Tells(await OpenAsync(learns.Token), calendar), "dates: the old kind is told the calendar, the new one is not");
            Reply asLearner = await GetAsync($"/calendar/{calendar}/public?seat={learns.Token}"), asVisitor = await GetAsync($"/calendar/{calendar}/public"), asWhole = await GetAsync($"/calendar/{calendar}/public?seat={whole.Token}");
            check(asLearner.Status == asVisitor.Status && asLearner.List("occurrences").Count == asVisitor.List("occurrences").Count && asWhole.List("occurrences").Count == asVisitor.List("occurrences").Count + 1, "dates: asked directly with the link, it gets what a visitor gets; a place of an old code gets the date as before");

            /* The code itself, held without joining. */
            var byOld = await PostAsync("/links/chats", new { proofs = new[] { oldCode.Proof } });
            var byNew = await PostAsync("/links/chats", new { proofs = new[] { newCode.Proof } });
            check(Tells(byOld, chat) && !Tells(byNew, chat) && (await PostAsync($"/links/chat/{chat}/messages", new { proofs = new[] { newCode.Proof } })).Status is 403 or 404
                && (await PostAsync($"/links/chat/{chat}/messages", new { proofs = new[] { oldCode.Proof } })).Status == 200, "the code held without joining: the new one reads no conversation, the old one as before");
            check(!Tells(await GetAsync("/workspace/areas", null, newCode.Proof), area) || (await GetAsync("/workspace/areas", null, oldCode.Proof)).Status != 200, "… and opens no group");
            check(Tells(await GetAsync("/workspace/libraries", null, newCode.Proof), library), "… but the worlds of the class");

            /* A whole place does not become a learning one, nor the other way round, by any new link. */
            string mine = Token.NewSecret(), next = Token.NewSecret();
            check((await HandAsync(lead, learns.Id, next)).Status == 200 && (await TakeAsync(next, mine)).Status == 200 && (await StateAsync(mine)).Yes("learnOnly") && await LearnedAsync(mine) == 1 && (await GetAsync($"/seat/{mine}/chat/{chat}/messages")).Status is 403 or 404,
                "a new link for a learning place: 1 of 1, and still only for learning");
            var pupil = await AccountAsync("learner");
            check((await PostAsync($"/seat/{mine}/bind", new { roleId = pupil.Person.ToString(), seatKeySealed = Sealed(), linkSealed = Sealed() }, pupil)).Status == 200
                && (await RowsAsync(GetAsync("/workspace/seats", pupil), "seats")).Single() is var held && held.GetProperty("learnOnly").GetBoolean() && held.GetProperty("under").GetString() == "workspace/klasa/zz-link" && !held.GetRawText().Contains(Ids.ToText(calendar), StringComparison.OrdinalIgnoreCase),
                "it can be connected with an account, which reads its page (the class) and no dates there either");
            check(!Tells(await GetAsync("/workspace/chats", pupil), chat), "… and the account does not come into the conversation with it");

            /* 0171, R37 — every kind of collection, contests and lessons, and every address that writes (PersonalLinkChecks.Learning.cs). */
            var learner = new Place(learns.Id, mine);
            var sessions = new List<Guid>();
            await CollectionsAsync(area, whole, learner, oldCode.Proof, newCode.Proof);
            await LessonsAsync(lead, area, whole, learner, sessions);
            await WritingAsync(area, library, chat, calendar, whole, learner, oldCode.Proof, newCode.Proof, sessions);
            await HolderWritesAsync(pupil, await AccountAsync("nobody"), area, library, chat, calendar, learner, sessions);
            foreach (var session in sessions) await ExecAsync("DELETE FROM app.cogita_session_event WHERE session_id = @s; DELETE FROM app.cogita_session WHERE id = @s;", ("@s", session));

            /* A new code ends no place. */
            await ExecAsync("UPDATE app.invitation SET revoked_at = @now WHERE role_id IN (@a, @b);", ("@now", now), ("@a", oldCode.Role), ("@b", newCode.Role));
            check(await LearnedAsync(whole.Token) == 1 && await LearnedAsync(mine) == 2 && (await GetAsync($"/seat/{whole.Token}/chat/{chat}/messages")).Status == 200, "the code of the class is made anew: whoever is in stays, with every answer, with what they could do");
            await ExecAsync("DELETE FROM app.calendar_item WHERE calendar_id = @c; DELETE FROM app.calendar WHERE id = @c;", ("@c", calendar));
        }
    }
}
