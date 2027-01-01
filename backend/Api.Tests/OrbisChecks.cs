using System.Diagnostics;
using System.Net;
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
/// 2026-12-29 (0167) — THE LAYERS OF ORBIS WORLDS (documentation/orbis/ARCHITECTURE.md §3–5; <c>Library.Orbis.cs</c>).
///
/// <para><b>Without a database:</b> the kind, that nothing moves, what the scripts may use, which files a removal may name, that AI links do not know the kind.</para>
///
/// <para>
/// <b>With a database</b> (<see cref="Phase0Db"/>, never production): the real routes over HTTP. Before the migration (the answer of
/// <c>features</c>, a refusal instead of a 500); several layers in one area; rights; a stale version writes nothing; what a visitor of a public
/// layer gets, and that nothing in it says that something lies on it; files, one and many; answers of a member, of a learner who is no member,
/// of a seat and of a link; AI links; the end of a layer and of its area. Rows are named <c>zz-orbis</c> and go at the end.
/// </para>
/// </summary>
internal static class OrbisChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        Pure(check);
        Rule(check);
        await OrbisReadChecks.RunAsync(check);

        var connection = Phase0Db.Connection("OrbisChecks");
        if (connection is null) { Console.WriteLine($"OrbisChecks: {count} checks passed (no database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var folder = Path.Combine(Path.GetTempPath(), $"zz-orbis-{Guid.NewGuid():N}");
        await using var scenario = new Scenario(connection, folder, check);
        try { await scenario.RunAsync(); }
        finally
        {
            await scenario.CleanAsync();
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        Console.WriteLine($"OrbisChecks: {count} checks passed (with database).");
    }

    /* -- the sources ------------------------------------------------------------------------------------------------------ */

    private static string Source(string path, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "Api", path));

    /// <summary>The script without its comments.</summary>
    private static string Statements(string path) => Regex.Replace(Source(path), @"/\*.*?\*/", "", RegexOptions.Singleline);

    /// <summary>Newer than SQL Server 2014 (production): a LocalDB would take them, so only this finds them.</summary>
    private static readonly string[] TooNew =
    [
        "STRING_AGG", "STRING_SPLIT", "OPENJSON", "JSON_VALUE", "JSON_QUERY", "JSON_MODIFY", "FOR JSON", "ISJSON", "TRIM(", "TRANSLATE(", "CONCAT_WS", "CREATE OR ALTER",
        "SESSION_CONTEXT", "DATEDIFF_BIG", "AT TIME ZONE", "COMPRESS(", "GREATEST(", "LEAST(", "GENERATE_SERIES", "APPROX_COUNT"
    ];

    private static void Pure(Action<bool, string> check)
    {
        check(Library.LibraryKind("orbis") == "orbis", "kind: the service knows orbis");
        check(new[] { "books", "knowledge", "writing", "liturgy", "notes", "studio", "orbis" }.All(k => !Library.MayMove("orbis", k, true) && !Library.MayMove(k, "orbis", true)
            && !Library.MayMove("orbis", k, false) && !Library.MayMove(k, "orbis", false)), "moving: nothing goes into a layer or out of it, not even into another layer");
        check(Library.AllowsOrbis("([kind]=N'studio' OR [kind]=N'orbis')") && !Library.AllowsOrbis("([kind]=N'studio' OR [kind]=N'books')") && !Library.AllowsOrbis(null),
            "features: yes only when the constraint names the kind");

        string One() => Guid.NewGuid().ToString();
        var twice = One();
        check(Library.ReadFileIds([twice, twice, One()]) is { Count: 2 } && Library.ReadFileIds(null) is null && Library.ReadFileIds([]) is null && Library.ReadFileIds([One(), "x"]) is null
            && Library.ReadFileIds([.. Enumerable.Range(0, 500).Select(_ => One())]) is { Count: 500 } && Library.ReadFileIds([.. Enumerable.Range(0, 501).Select(_ => One())]) is null,
            "removing files: 1 to 500 readable ids, each once");

        foreach (var path in new[] { "Sql/0167_orbis.sql", "Sql/down/0167_orbis_down.sql" })
        {
            var sql = Statements(path).ToUpperInvariant();
            var found = TooNew.Where(sql.Contains).ToList();
            check(found.Count == 0 && !Regex.IsMatch(sql, @"DROP\s+(CONSTRAINT|TABLE|INDEX|COLUMN)\s+IF\s+EXISTS"), $"{path}: nothing newer than SQL Server 2012 {string.Join(", ", found)}");
        }
        check(!Statements("Sql/0167_orbis.sql").Contains("CREATE ", StringComparison.OrdinalIgnoreCase), "0167: no index, so several layers per area");
        /* 2026-12-29 (0168) — a link may name a layer; the kinds a link can hold stand in ONE closed list, Orbis only after the migration. */
        var ai = Source("Library/AiAccess.cs");
        check(ai.Split("kind IN ({await PartKindsAsync(connection, tx, ct)})").Length == 4 && ai.Split("kind IN (").Length == 4
            && ai.Contains("\"N'books', N'writing', N'knowledge', N'liturgy', N'studio'\" + (await Schema.ReviewAsync(connection, ct, tx) ? \", N'orbis'\" : \"\")", StringComparison.Ordinal),
            "AI: every list of an area's collections names its kinds, from one closed list (a new kind does not slip in)");
    }

    /// <summary>2026-12-30 — which layers a link or a place opens (Library.OrbisGate.cs), without a database.</summary>
    private static void Rule(Action<bool, string> check)
    {
        Guid klass = Guid.NewGuid(), home = Guid.NewGuid(), world = Guid.NewGuid(), layer = Guid.NewGuid(), other = Guid.NewGuid(), pupils = Guid.NewGuid(), friends = Guid.NewGuid();
        string World(Guid id) => $"world-{Ids.ToText(id)}";
        string Layer(Guid top, Guid low) => $"layer-{Ids.ToText(top)}-{Ids.ToText(low)}";
        var keys = new (Guid, string, Guid?)[] { (klass, World(world), null), (klass, Layer(world, layer), null), (klass, Layer(other, other), null), (klass, "layer-x", null), (klass, "layer-" + new string('z', 73), null) };
        var attached = Library.ReadAttached(keys);
        check(attached.Count == 2 && attached.Contains(new(klass, world)) && attached.Contains(new(klass, layer, true)), "attached: a world and the layers said to lie beneath it; a layer of a world that is not attached, or an unreadable line, says nothing");
        var based = Library.ReadAttached([(klass, "base", world), (klass, $"base-{Ids.ToText(layer)}", world), (klass, "was-x", world), (home, $"base-{Ids.ToText(other)}", other), (home, "world-x", null)]);
        check(based.Count == 1 && based[0] == new Library.Attached(home, other), "attached: a base of a class or course counts too, but only where the key and the reference name the same one");

        var classes = new HashSet<Guid> { klass };
        Library.Way[] pupil = [new(pupils, klass, false), new(pupils, home, false)];
        bool Opens(Library.Way[] ways, Guid library, Guid at, bool open = false) => Library.OpensLayer(ways, attached, classes, classes, library, at, open);
        check(Opens(pupil, world, home) && Opens(pupil, layer, home) && !Opens(pupil, other, home), "rule: a class opens what is attached to it and what lies beneath, nothing else of that area");
        check(!Opens(pupil, other, klass) && !Opens([new(null, klass, false)], other, klass), "rule: also in its own area only what is attached");
        check(Opens([new(friends, home, false)], other, home), "rule: a link of the group itself opens the layers of the group");
        check(Opens([.. pupil, new(friends, home, false)], other, home), "rule: both ways together open both");
        check(Opens([.. pupil, new(friends, home, true)], other, home), "rule: who writes in an area reads all of it");
        check(!Opens([new(friends, klass, false)], world, home) && Opens([new(friends, klass, false)], world, home, true) && !Opens([new(friends, klass, false)], other, home, true),
            "rule: attaching gives nothing in an area the role does not reach, unless everybody reads the world");
        check(!Opens([], world, home, true), "rule: nobody, nothing");
        var none = new HashSet<Guid>();
        check(!Library.OpensLayer(pupil, [], classes, classes, world, home, false) && Library.OpensLayer(pupil, [], none, none, world, home, false), "rule: nothing attached any more, the role of a class still in the other area: closed; roles of two ordinary groups read both");
        check(Library.OpensLayer(pupil, [], none, classes, other, klass, false) && !Library.OpensLayer(pupil, [], none, classes, world, home, false),
            "rule: a group with a knowledge base of its own opens its own worlds as before; its role is a guest elsewhere all the same");
        Library.Way[] guest = [new(pupils, klass, false), new(pupils, home, false, true)];
        check(Opens(guest, world, home) && Opens(guest, layer, home) && !Opens(guest, other, home) && !Library.OpensLayer(guest, [], none, none, world, home, false), "rule: with the key alone only what is attached");
        check(!Opens([new(pupils, klass, false, true), new(pupils, home, false, true)], world, home), "rule: the key of the class's group alone is not belonging to the class");
        check(Library.ReadAttached([(klass, "was-" + World(world), null), (klass, "was-" + Layer(world, layer), null), (klass, Layer(world, layer), null)]).Count == 0
            && Library.LayerNamed(World(world)) == world && Library.LayerNamed(Layer(world, layer)) == layer && Library.LayerNamed("base-" + world) is null, "attached: a world that was taken off is not attached");
    }

    private static string PathOf(string path, [CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, "..", "Api", path);

    /* -- with a database -------------------------------------------------------------------------------------------------- */

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);

    private sealed record Reply(HttpStatusCode Code, byte[] Bytes)
    {
        public int Status => (int)Code;
        public string Body => Encoding.UTF8.GetString(Bytes);
        public JsonElement Json => JsonDocument.Parse(Bytes).RootElement;
        public string? Verdict => Json.TryGetProperty("verdict", out var v) ? v.GetString() : null;
        public List<JsonElement> List(string name) => [.. Json.GetProperty(name).EnumerateArray()];
        public bool Names(Guid id) => Body.Contains(Ids.ToText(id), StringComparison.OrdinalIgnoreCase);
    }

    private sealed class Scenario(string connectionString, string folder, Action<bool, string> check) : IAsyncDisposable
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> areas = [];
        private WebApplication? app;
        private HttpClient? http;

        private async Task ExecAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c) { CommandTimeout = 120 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<object?> ScalarAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand(sql, c) { CommandTimeout = 120 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            return await cmd.ExecuteScalarAsync();
        }

        private async Task<int> CountAsync(string sql, params (string Name, object? Value)[] args) => (int)(await ScalarAsync(sql, args))!;

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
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
                """, ("@id", account), ("@login", $"zz-orbis-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@person", person), ("@hash", Token.HashSecret(secret)));
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name, Guid? personal = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, personal_role_id) VALUES (@id, @name, 1, @now, @personal);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-orbis {name} {stamp}"), ("@now", now), ("@personal", personal));
            areas.Add(id);
            return id;
        }

        private Task MemberAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
            VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @role, @now);
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private Task OpenAreaAsync(Guid area, bool open) => ExecAsync(
            "UPDATE app.area SET public_level = @level WHERE id = @a; UPDATE app.area_epoch SET key_public = @key WHERE area_id = @a;",
            ("@a", area), ("@level", open ? "read" : "none"), ("@key", open ? RandomNumberGenerator.GetBytes(32) : System.Data.SqlTypes.SqlBinary.Null));

        private static string Sealed(int size = 96) => Base64Url.Encode(RandomNumberGenerator.GetBytes(size));

        private async Task StartAsync()
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
            builder.Logging.ClearProviders();
            builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
            builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["Cogita:FileDirectory"] = folder });
            builder.Services.AddSignalR();
            builder.Services.AddSingleton(new Db(new ConfigurationBuilder().Build()));
            app = builder.Build();
            app.UseMiddleware<ApiErrorMiddleware>();
            Library.Map(app);
            Area.Map(app);
            Profiles.Map(app);
            Calendar.Map(app);
            Cogita.Map(app);
            AiAccess.Map(app);
            await app.StartAsync();
            http = new HttpClient(new HttpClientHandler { UseCookies = false }) { BaseAddress = new Uri(app.Urls.Single()) };
        }

        public async ValueTask DisposeAsync()
        {
            http?.Dispose();
            if (app is not null) await app.DisposeAsync();
        }

        private async Task<Reply> SendAsync(HttpMethod method, string path, Actor? who, HttpContent? content = null, string? link = null)
        {
            using var request = new HttpRequestMessage(method, path) { Content = content };
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            if (link is not null) request.Headers.Add("X-Recreatio-Links", link);
            using var response = await http!.SendAsync(request);
            return new Reply(response.StatusCode, await response.Content.ReadAsByteArrayAsync());
        }

        private Task<Reply> GetAsync(string path, Actor? who, string? link = null) => SendAsync(HttpMethod.Get, path, who, link: link);
        private Task<Reply> PostAsync(string path, Actor? who, object body, string? link = null) => SendAsync(HttpMethod.Post, path, who, JsonContent.Create(body), link);

        private static object Row(Guid id, string kind, int version = 0) => new { entryId = id.ToString(), kind, epoch = 1, @sealed = Sealed(), version };

        private Task<Reply> SaveAsync(Actor who, Guid library, params object[] rows) => PostAsync($"/workspace/library/{library}/entries/save", who, new { entries = rows });

        private async Task<(Reply Reply, Guid Id)> CreateAsync(Actor who, Guid area, string kind = "orbis")
        {
            var id = Guid.NewGuid();
            return (await PostAsync("/workspace/libraries", who, new { libraryId = id.ToString(), areaId = area.ToString(), epoch = 1, nameSealed = Base64Url.Encode(Blob), kind }), id);
        }

        private async Task<Guid> MadeAsync(Actor who, Guid area, string kind = "orbis")
        {
            var (reply, id) = await CreateAsync(who, area, kind);
            if (reply.Status != 200) throw new InvalidOperationException($"setup: no collection {kind}: {reply.Status} {reply.Body}");
            return id;
        }

        private async Task<(Guid Id, byte[] Bytes)> FileAsync(Actor who, Guid library)
        {
            var id = Guid.NewGuid();
            var bytes = RandomNumberGenerator.GetBytes(200);
            var content = new ByteArrayContent(bytes);
            content.Headers.ContentType = new("application/octet-stream");
            var reply = await SendAsync(HttpMethod.Put, $"/workspace/library/{library}/file/{id}?epoch=1", who, content);
            if (reply.Status != 200) throw new InvalidOperationException($"setup: no file: {reply.Status} {reply.Body}");
            return (id, bytes);
        }

        private static object Answers(Guid library, Guid area, Guid? person) => new
        {
            batches = new[]
            {
                new
                {
                    batchId = Guid.NewGuid().ToString(), libraryId = library.ToString(), areaId = area.ToString(), kind = "answers", holderRoleId = person?.ToString(),
                    @sealed = Sealed(), keyForHolder = Sealed()
                }
            }
        };

        /// <summary>What a visitor is given, without the clock.</summary>
        private async Task<string> VisitAsync(Guid library, string query = "")
        {
            var reply = await GetAsync($"/library/{library}/open{query}", null);
            return $"{reply.Status} {Regex.Replace(reply.Body, "\"now\":\"[^\"]*\"", "")}";
        }

        public async Task CleanAsync()
        {
            foreach (var area in areas)
                await ExecAsync("""
                    SELECT id INTO #l FROM app.library WHERE area_id = @area;
                    DELETE FROM app.ai_access_part WHERE access_id IN (SELECT id FROM app.ai_access WHERE area_id = @area);
                    DELETE FROM app.ai_access WHERE area_id = @area;
                    DELETE FROM app.learn_batch WHERE library_id IN (SELECT id FROM #l) OR area_id = @area;
                    DELETE FROM app.learn_due WHERE library_id IN (SELECT id FROM #l) OR holder_access_id IN (SELECT id FROM app.access WHERE area_id = @area);
                    DELETE FROM app.library_file WHERE library_id IN (SELECT id FROM #l);
                    DELETE v FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library_entry WHERE library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library WHERE area_id = @area;
                    DELETE FROM app.area_import_key WHERE area_id = @area;
                    DELETE FROM app.area_profile WHERE area_id = @area;
                    DELETE h FROM app.access_holder h JOIN app.access a ON a.id = h.access_id WHERE a.area_id = @area;
                    DELETE r FROM app.access_role r JOIN app.access a ON a.id = r.access_id WHERE a.area_id = @area;
                    DELETE g FROM app.access_grant g JOIN app.access a ON a.id = g.access_id WHERE a.area_id = @area;
                    DELETE FROM app.access WHERE area_id = @area;
                    """, ("@area", area));
        }

        /* -- the checks --------------------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            await StartAsync();
            var author = await AccountAsync("author");
            var friend = await AccountAsync("friend");
            var learner = await AccountAsync("learner");
            var below = await AreaAsync("base");
            var above = await AreaAsync("upper");
            var own = await AreaAsync("own", learner.Person);
            await MemberAsync(author.Person, below, "admin");
            await MemberAsync(author.Person, above, "admin");
            await MemberAsync(friend.Person, above, "read");
            await MemberAsync(learner.Person, own, "write");
            await OpenAreaAsync(below, true);

            await BeforeMigrationAsync(author, below);
            var features = await GetAsync("/workspace/library/features", null);
            check(features.Status == 200 && features.Json.GetProperty("orbis").GetBoolean() && features.Json.EnumerateObject().All(p => p.Name is "orbis" or "review" or "places" or "rights") && features.Json.GetProperty("places").GetBoolean(), "features: said without an account, and nothing else");

            var ground = await LayersAsync(author, friend, learner, below, above);
            await VisitorAsync(author, friend, learner, ground.Base, ground.Upper, below);
            await FilesAsync(author, friend, learner, ground.Base, ground.Upper);
            await AnswersAsync(author, friend, learner, ground.Base, ground.Upper, below, above, own);
            await MovesAsync(author, ground.Base, ground.Second, below);
            await DoorsAsync(author);
            await GuestsAsync(author);
            await AiAsync(author, below, ground.Base);
            await EndAsync(author, learner, ground.Base, ground.Second, ground.Upper, above, own);
        }

        /// <summary>The service is there, 0167 is not: with the scripts themselves, and only on a database without a layer.</summary>
        private async Task BeforeMigrationAsync(Actor author, Guid area)
        {
            if (await CountAsync("SELECT COUNT(*) FROM app.library WHERE kind = N'orbis';") > 0)
            {
                Console.WriteLine("OrbisChecks: this database holds layers — the checks before the migration are left out.");
                return;
            }
            var remembered = typeof(Library).Assembly.GetType("Api.Schema")!.GetField("orbis", BindingFlags.NonPublic | BindingFlags.Static)!;
            const string definition = "SELECT definition FROM sys.check_constraints WHERE name = 'ck_library_kind' AND parent_object_id = OBJECT_ID('app.library');";
            var with = (string)(await ScalarAsync(definition))!;
            try
            {
                await ExecAsync(Source("Sql/down/0167_orbis_down.sql"));
                remembered.SetValue(null, false);
                check((await GetAsync("/workspace/library/features", null)).Body.Contains("\"orbis\":false", StringComparison.Ordinal), "before 0167: features says no");
                var (refused, id) = await CreateAsync(author, area);
                check(refused.Status == 409 && refused.Verdict == "migration" && refused.Json.GetProperty("error").GetString()!.Contains("0167", StringComparison.Ordinal)
                    && await CountAsync("SELECT COUNT(*) FROM app.library WHERE id = @id;", ("@id", id)) == 0, "before 0167: a layer is refused with words, not with a 500, and nothing is there");
                var other = await CreateAsync(author, area, "knowledge");
                check(other.Reply.Status == 200, "before 0167: the other kinds are made as before");
            }
            finally
            {
                await ExecAsync(Source("Sql/0167_orbis.sql").Replace("\nGO", "\n", StringComparison.Ordinal));
            }
            check((await GetAsync("/workspace/library/features", null)).Body.Contains("\"orbis\":true", StringComparison.Ordinal), "after 0167: features says yes at the next question, without a restart");
            await ExecAsync(Source("Sql/0167_orbis.sql").Replace("\nGO", "\n", StringComparison.Ordinal));
            check((string)(await ScalarAsync(definition))! == with, "0167: down and up again gives the same constraint, once more changes nothing");
        }

        private readonly Guid world = Guid.NewGuid(), region = Guid.NewGuid(), chunk = Guid.NewGuid(), import = Guid.NewGuid();
        private readonly Guid upperWorld = Guid.NewGuid(), over = Guid.NewGuid(), upperImport = Guid.NewGuid();

        private async Task<(Guid Base, Guid Second, Guid Upper)> LayersAsync(Actor author, Actor friend, Actor learner, Guid below, Guid above)
        {
            var first = await MadeAsync(author, below);
            var second = await MadeAsync(author, below);
            check(await CountAsync("SELECT COUNT(*) FROM app.library WHERE area_id = @a AND kind = N'orbis' AND area_rule_at IS NOT NULL;", ("@a", below)) == 2, "layers: several in one area, each follows the area at once");
            check((await CreateAsync(friend, above)).Reply is { Status: 403 } no && no.Body.Contains("Orbis", StringComparison.Ordinal) && (await CreateAsync(learner, above)).Reply.Status == 403,
                "layers: made only by who writes in the area");

            var saved = await SaveAsync(author, first, Row(world, "orbis-world"), Row(region, "orbis-region"), Row(chunk, "orbis-chunk"), Row(import, "orbis-import"));
            check(saved.Status == 200, $"entries: the index of a layer in one save {(saved.Status == 200 ? "" : saved.Body)}");
            async Task<string> StateAsync() => string.Join(" ", new object?[]
            {
                await ScalarAsync("SELECT COUNT(*) FROM app.library_entry WHERE library_id = @l;", ("@l", first)),
                await ScalarAsync("SELECT CHECKSUM_AGG(CHECKSUM(id, kind, version, HASHBYTES('SHA1', CONVERT(varbinary(8000), sealed)), CONVERT(nvarchar(40), updated_at, 127), CONVERT(nvarchar(40), deleted_at, 127))) FROM app.library_entry WHERE library_id = @l;", ("@l", first)),
                await ScalarAsync("SELECT COUNT(*) FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id = @l;", ("@l", first))
            });
            check((await SaveAsync(author, first, Row(chunk, "orbis-chunk", 1))).Status == 200, "entries: a change at the version seen");
            var state = await StateAsync();
            var stale = await PostAsync($"/workspace/library/{first}/entries/save", author, new
            {
                entries = new[] { Row(Guid.NewGuid(), "orbis-region"), Row(world, "orbis-world", 1), Row(chunk, "orbis-chunk", 1) },
                remove = new[] { new { entryId = region.ToString(), version = 1 } }
            });
            check(stale.Status == 409 && stale.List("problems").Count == 1 && await StateAsync() == state, "entries: one stale version, and nothing of the whole save is written");
            return (first, second, await MadeAsync(author, above));
        }

        private async Task VisitorAsync(Actor author, Actor friend, Actor learner, Guid ground, Guid upper, Guid below)
        {
            var since = Uri.EscapeDataString(now.AddMinutes(-5).ToString("O"));
            var before = (await VisitAsync(ground), await VisitAsync(ground, $"?since={since}"), await VisitAsync(ground, "?paged=1&light=1"));

            check((await SaveAsync(author, upper, Row(upperWorld, "orbis-world"), Row(over, "orbis-region"), Row(upperImport, "orbis-import"))).Status == 200, "upper layer: saved");
            check((await SaveAsync(author, upper, Row(over, "orbis-region", 1))).Status == 200, "upper layer: changed");
            var upperFile = await FileAsync(author, upper);
            check((await PostAsync("/workspace/learn/batches", author, Answers(upper, await OwnerAreaAsync(upper), author.Person))).Status == 200, "upper layer: somebody has learned in it");

            var open = await GetAsync($"/library/{ground}/open", null);
            check(open.Status == 200 && open.List("entries").Count == 3 && open.Names(world) && open.Names(region) && open.Names(chunk) && open.List("entries").All(e => e.GetProperty("sealed").GetString() is not null),
                "visitor: a layer in a public area is public like a library, index and all");
            check(before == (await VisitAsync(ground), await VisitAsync(ground, $"?since={since}"), await VisitAsync(ground, "?paged=1&light=1")),
                "visitor: with a layer on it the base answers the very same, whole, as changes and in pages");
            check(!open.Names(upper) && !open.Names(upperWorld) && !open.Names(over) && !open.Names(upperFile.Id), "visitor: no id of the upper layer in what the base gives");

            check(!open.Names(import), "import records: not in the whole");
            var byId = await GetAsync($"/library/{ground}/open?ids={import},{world}", null);
            check(byId.Status == 200 && byId.List("entries").Count == 1 && !byId.Names(import), "import records: not by id");
            check((await SaveAsync(author, ground, Row(import, "orbis-import", 1))).Status == 200, "import records: changed");
            check(!(await VisitAsync(ground, $"?since={since}")).Contains(Ids.ToText(import), StringComparison.OrdinalIgnoreCase), "import records: not in the changes");
            var later = Guid.NewGuid();
            check((await SaveAsync(author, ground, Row(later, "orbis-import"))).Status == 200
                && (await PostAsync($"/workspace/library/{ground}/entries/remove", author, new { ids = new[] { later.ToString() } })).Status == 200
                && !(await VisitAsync(ground, $"?since={since}")).Contains(Ids.ToText(later), StringComparison.OrdinalIgnoreCase), "import records: a removed one leaves no mark for a visitor");
            check((await GetAsync($"/workspace/library/{ground}/entries", author)).Names(import), "import records: a member reads them");

            var asked = $"/library/where?ids={world},{import},{upperWorld},{upperImport}";
            var nobody = await GetAsync(asked, null);
            check(nobody.List("found").Count == 1 && nobody.Names(world) && nobody.Names(ground) && !nobody.Names(upper), "where: a visitor finds the entry of the public layer, not its import record, and not the upper one");
            check((await GetAsync(asked, learner)).List("found").Count == 1, "where: nor does somebody with an account who is no member");
            check((await GetAsync(asked, author)).List("found").Count == 4, "where: a member finds all of them");

            foreach (var who in new[] { null, learner })
                check((await GetAsync($"/library/{upper}/open", who)).Status == 404 && (await GetAsync($"/library/{upper}/file/{upperFile.Id}/sealed", who)).Status == 404
                    && (await GetAsync($"/library/{ground}/file/{upperFile.Id}/sealed", who)).Status == 404, "upper layer in a closed area: not there for others, nor its files");
            check((await GetAsync($"/workspace/library/{upper}/entries", learner)).Status == 404 && !(await GetAsync("/workspace/libraries", learner)).Names(upper), "upper layer: not listed and not read by a stranger");
            var listed = (await GetAsync("/workspace/libraries", friend)).List("libraries");
            check(listed.Count == 1 && listed[0].GetProperty("kind").GetString() == "orbis" && !listed[0].GetProperty("writes").GetBoolean() && (await GetAsync($"/workspace/library/{upper}/entries", friend)).List("entries").Count == 3,
                "upper layer: a reader of its area gets it, without the right to write");
            check((await SaveAsync(friend, upper, Row(Guid.NewGuid(), "orbis-region"))).Status == 403, "upper layer: a reader does not write");

            await OpenAreaAsync(below, false);
            check((await GetAsync($"/library/{ground}/open", null)).Status == 404, "visitor: a closed area closes its layer");
            await OpenAreaAsync(below, true);
        }

        private async Task<Guid> OwnerAreaAsync(Guid library) => (Guid)(await ScalarAsync("SELECT area_id FROM app.library WHERE id = @l;", ("@l", library)))!;

        private async Task FilesAsync(Actor author, Actor friend, Actor learner, Guid ground, Guid upper)
        {
            var pack = await FileAsync(author, ground);
            var closed = await FileAsync(author, upper);
            var read = await GetAsync($"/library/{ground}/file/{pack.Id}/sealed", null);
            check(read.Status == 200 && read.Bytes.AsSpan().SequenceEqual(pack.Bytes), "files: a visitor of a public layer gets a pack, sealed as it was stored");
            check((await GetAsync($"/workspace/library/{upper}/file/{closed.Id}", friend)).Bytes.AsSpan().SequenceEqual(closed.Bytes) && (await GetAsync($"/workspace/library/{upper}/file/{closed.Id}", learner)).Status == 404,
                "files: of a closed layer only for who reads its area");

            /* As an import leaves them: 500 old packs, their rows and their files on the disk. */
            var old = Enumerable.Range(0, 498).Select(_ => Guid.NewGuid()).ToList();
            await ExecAsync(string.Join("\n", old.Select(f => $"INSERT INTO app.library_file (id, library_id, epoch, size, created_at) VALUES ('{f}', @l, 1, 8, @now);")), ("@l", ground), ("@now", now));
            string OnDisk(Guid library, Guid file) => Path.Combine(folder, library.ToString("N"), file.ToString("N") + ".sealed");
            foreach (var f in old) await File.WriteAllBytesAsync(OnDisk(ground, f), Blob);
            var path = $"/workspace/library/{ground}/files/remove";
            object Of(IEnumerable<Guid> ids) => new { ids = ids.Select(i => i.ToString()).ToList() };
            check((await PostAsync(path, null, Of(old))).Status == 401 && (await PostAsync(path, learner, Of(old))).Status == 404
                && (await PostAsync($"/workspace/library/{upper}/files/remove", friend, Of([closed.Id]))).Status == 403, "files, many: only for who may write there");
            check((await PostAsync(path, author, Of([.. old, .. Enumerable.Range(0, 3).Select(_ => Guid.NewGuid())]))).Status == 400 && (await PostAsync(path, author, Of([]))).Status == 400
                && (await PostAsync(path, author, new { ids = new[] { "x" } })).Status == 400, "files, many: from 1 to 500 ids");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_file WHERE library_id = @l;", ("@l", ground)) == 499, "files, many: the refusals removed nothing");

            var clock = Stopwatch.StartNew();
            var removed = await PostAsync(path, author, Of([.. old, Guid.NewGuid(), closed.Id]));
            clock.Stop();
            check(removed.Status == 200 && removed.Json.GetProperty("deleted").GetInt32() == 498, "files, many: 498 in one request; an unknown id and one of another collection are passed over");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_file WHERE library_id = @l;", ("@l", ground)) == 1 && old.All(f => !File.Exists(OnDisk(ground, f)))
                && File.Exists(OnDisk(ground, pack.Id)) && File.Exists(OnDisk(upper, closed.Id)), "files, many: rows and disk are clean, everything not named stays");
            check((await PostAsync(path, author, Of(old))).Json.GetProperty("deleted").GetInt32() == 0, "files, many: a second try is no mistake");
            Console.WriteLine($"OrbisChecks: 498 files removed in {clock.ElapsedMilliseconds} ms.");
        }

        private async Task AnswersAsync(Actor author, Actor friend, Actor learner, Guid ground, Guid upper, Guid below, Guid above, Guid own)
        {
            const string path = "/workspace/learn/batches";
            check((await PostAsync(path, friend, Answers(upper, above, friend.Person))).Status == 200, "answers: a member, into the area of the layer");
            check((await PostAsync(path, learner, Answers(ground, own, learner.Person))).Status == 200, "answers: a learner of a public layer who is no member, into an area of their own");
            var mine = await GetAsync($"{path}?libraryId={ground}", learner);
            check(mine.List("batches").Count == 1 && mine.List("batches")[0].GetProperty("areaId").GetString() == Ids.ToText(own), "answers: and gets them back");
            var due = new { libraryId = ground.ToString(), holderRoleId = learner.Person.ToString(), dueAt = now.AddDays(1), dueCount = 3 };
            check((await PostAsync("/workspace/learn/due", learner, due)).Status == 200, "answers: the next date too");
            check((await PostAsync(path, learner, Answers(ground, below, learner.Person))) is { Status: 403, Verdict: "area" }, "answers: never into the area of the base, which the learner does not read as a member");
            check((await PostAsync(path, learner, Answers(upper, own, learner.Person))).Status == 404
                && (await PostAsync("/workspace/learn/due", learner, new { libraryId = upper.ToString(), holderRoleId = learner.Person.ToString(), dueCount = 1 })).Status == 404, "answers: a closed layer is not there for a stranger");
            check((await PostAsync(path, learner, Answers(ground, own, friend.Person))).Status == 403, "answers: only for a person of one's own");
            check((await PostAsync(path, null, Answers(ground, own, learner.Person))).Status == 401, "answers: without an account they stay on the device");

            var old = await MadeAsync(author, below, "knowledge");
            check((await PostAsync(path, learner, Answers(old, own, learner.Person))).Status == 404, "answers: for a knowledge base nothing has changed");
            await OpenAreaAsync(below, false);
            check((await PostAsync(path, learner, Answers(ground, own, learner.Person))).Status == 404, "answers: once the area is closed, no longer");
            await OpenAreaAsync(below, true);

            var author_ = await GetAsync($"/workspace/learn/library/{ground}/areas", author);
            var kept = await GetAsync($"/workspace/learn/area/{below}/batches", author);
            check(author_.Status == 200 && author_.List("areas").Count == 0 && author_.Json.GetProperty("hiddenLearners").GetInt32() == 0 && kept.List("batches").Count == 0,
                "answers: the author of the base learns nothing about who learns, nor that something lies on it");

            /* A seat (a person without an account): in the area of the upper layer. */
            var seat = Guid.NewGuid();
            var token = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, origin, status) VALUES (@id, @area, @tok, @b, 1, @now, @b, N'office', N'active');
                INSERT INTO app.access_grant (access_id, area_id, sealed_blob, epoch, created_at) VALUES (@id, @area, @b, 1, @now);
                """, ("@id", seat), ("@area", above), ("@tok", SHA256.HashData(Encoding.UTF8.GetBytes(token))), ("@b", Blob), ("@now", now));
            check((await GetAsync($"/seat/{token}/library/{upper}", null)) is { Status: 200 } row && row.Json.GetProperty("kind").GetString() == "orbis"
                && (await GetAsync($"/seat/{token}/library/{upper}/entries", null)).List("entries").Count == 3, "seat: reads the layer of its area");
            check((await PostAsync($"/seat/{token}/learn/batches", null, Answers(upper, above, null))).Status == 200 && (await PostAsync($"/seat/{token}/learn/batches", null, Answers(ground, above, null))).Status == 200,
                "seat: stores its answers to the upper layer and to the public base, in its own area");
            check((await GetAsync($"/seat/{token}/learn/batches", null)).List("batches").Count == 2, "seat: and gets them back");

            /* A link: a role that reads the area of the upper layer, held by whoever has the secret. */
            var role = await RoleAsync("role");
            await MemberAsync(role, above, "read");
            var proof = RandomNumberGenerator.GetBytes(32);
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, max_uses)
                VALUES (NEWID(), @role, @tok, @b, @role, @now, DATEADD(day, 30, @now), N'area-link', 1000);
                """, ("@role", role), ("@tok", SHA256.HashData(proof)), ("@b", Blob), ("@now", now));
            var link = Base64Url.Encode(proof);
            check((await GetAsync("/workspace/libraries", null, link)).Names(upper) && (await GetAsync($"/workspace/library/{upper}/entries", null, link)).Status == 200, "link: lists and reads the layer");
            check((await PostAsync(path, null, Answers(upper, above, friend.Person), link)).Status == 401, "link: without an account its answers stay on the device, as today");
        }

        private async Task MovesAsync(Actor author, Guid ground, Guid second, Guid below)
        {
            var knowledge = await MadeAsync(author, below, "knowledge");
            foreach (var to in new[] { second, knowledge })
            {
                var one = await PostAsync($"/workspace/library/{ground}/entry/{region}/move", author, new { toLibrary = to.ToString(), kind = "orbis-region", epoch = 1, @sealed = Sealed(), version = 1 });
                var many = await PostAsync("/workspace/library/move-together", author, new { moves = new[] { new { entryId = region.ToString(), from = ground.ToString(), to = to.ToString(), version = 1 } } });
                check(one.Status == 400 && many.Status == 400, "moving: refused, one entry and many, into another layer and into a knowledge base");
            }
            check(await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id = @e AND library_id = @l AND version = 1;", ("@e", region), ("@l", ground)) == 1, "moving: the entry is where it was");
        }

        /// <summary>A place in a group: its own area, and what its role holds (0091).</summary>
        private async Task<string> PlaceAsync(Guid area, Guid? role)
        {
            var seat = Guid.NewGuid();
            var token = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, origin, status) VALUES (@id, @area, @tok, @b, 1, @now, @b, N'office', N'active');
                INSERT INTO app.access_grant (access_id, area_id, sealed_blob, epoch, created_at) VALUES (@id, @area, @b, 1, @now);
                IF @role IS NOT NULL INSERT INTO app.access_role (access_id, role_id, key_sealed, granted_at) VALUES (@id, @role, @b, @now);
                """, ("@id", seat), ("@area", area), ("@role", (object?)role ?? System.Data.SqlTypes.SqlGuid.Null), ("@tok", SHA256.HashData(Encoding.UTF8.GetBytes(token))), ("@b", Blob), ("@now", now));
            return token;
        }

        private async Task<string> LinkAsync(Guid role)
        {
            var proof = RandomNumberGenerator.GetBytes(32);
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, max_uses)
                VALUES (NEWID(), @role, @tok, @b, @role, @now, DATEADD(day, 30, @now), N'area-link', 1000);
                """, ("@role", role), ("@tok", SHA256.HashData(proof)), ("@b", Blob), ("@now", now));
            return Base64Url.Encode(proof);
        }

        private Task RememberAsync(Guid klass, string key, Guid? library) => ExecAsync(
            "INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, ref_text, updated_at) VALUES (@a, N'library', @k, @r, NULL, @now);",
            ("@a", klass), ("@k", key), ("@r", (object?)library ?? System.Data.SqlTypes.SqlGuid.Null), ("@now", now));

        private sealed record World(Guid Id, Guid Entry, Guid File);
        private async Task<World> WorldAsync(Actor who, Guid area)
        {
            var id = await MadeAsync(who, area);
            var entry = Guid.NewGuid();
            if ((await SaveAsync(who, id, Row(entry, "orbis-world"))).Status != 200) throw new InvalidOperationException("setup: no world entry");
            if ((await SaveAsync(who, id, Row(entry, "orbis-world", 1))).Status != 200) throw new InvalidOperationException("setup: no second version");
            return new World(id, entry, (await FileAsync(who, id)).Id);
        }

        /// <summary>Every way into a world without an account, asked directly: what opens (a report is let through, only nobody here takes it: 409). <paramref name="token"/> a place, <paramref name="link"/> a held link.</summary>
        private async Task<List<string>> OpenAsync(World world, Guid stores, string? token, string? link)
        {
            var open = new List<string>();
            async Task Ask(string name, Task<Reply> asked) { var got = await asked; if (got.Status == 200 || (name == "report" && got.Status == 409)) open.Add(name); else if (got.Status is not (404 or 401)) open.Add($"{name}:{got.Status}"); }
            var one = new { ids = new[] { world.Entry.ToString() } };
            var way = token is null ? "/workspace" : $"/seat/{token}";
            await Ask("entries", GetAsync($"{way}/library/{world.Id}/entries", null, link));
            await Ask("light", GetAsync($"{way}/library/{world.Id}/entries?light=1&ids={world.Entry}", null, link));
            await Ask("pick", PostAsync($"{way}/library/{world.Id}/entries/pick", null, one, link));
            await Ask("file", GetAsync($"{way}/library/{world.Id}/file/{world.File}", null, link));
            await Ask("report", PostAsync($"{way}/learn/library/{world.Id}/report", null, new { batchId = Guid.NewGuid().ToString(), kind = "flags", @sealed = Sealed(), keyForArea = Sealed() }, link));
            if ((await GetAsync($"{way}/libraries", null, link)).Names(world.Id)) open.Add("list");
            if (token is not null)
            {
                await Ask("row", GetAsync($"{way}/library/{world.Id}", null));
                await Ask("answers", PostAsync($"{way}/learn/batches", null, Answers(world.Id, stores, null)));
                await Ask("due", PostAsync($"{way}/learn/due", null, new { libraryId = world.Id.ToString(), dueAt = now.AddDays(1), dueCount = 1 }));
            }
            else
            {
                await Ask("files", GetAsync($"{way}/library/{world.Id}/files", null, link));
                await Ask("versions", GetAsync($"{way}/library/{world.Id}/entry/{world.Entry}/versions", null, link));
                await Ask("version", GetAsync($"{way}/library/{world.Id}/entry/{world.Entry}/version/1", null, link));
                if ((await GetAsync($"/library/where?ids={world.Entry}", null, link)).Names(world.Id)) open.Add("where");
            }
            return open;
        }

        private static readonly string[] AllOfPlace = ["entries", "light", "pick", "file", "report", "list", "row", "answers", "due"];
        private static readonly string[] AllOfLink = ["entries", "light", "pick", "file", "report", "list", "files", "versions", "version", "where"];

        /// <summary>2026-12-30 (D91) — A LINK OR A PLACE OPENS ONLY THE WORLDS IT WAS MADE FOR: a class with an attached world, its layer, and others around it.</summary>
        private async Task DoorsAsync(Actor author)
        {
            var home = await AreaAsync("worlds");
            var klass = await AreaAsync("class");
            var far = await AreaAsync("elsewhere");
            foreach (var area in new[] { home, klass, far }) await MemberAsync(author.Person, area, "admin");
            World attached = await WorldAsync(author, home), layer = await WorldAsync(author, home), beside = await WorldAsync(author, home), draft = await WorldAsync(author, klass), foreign = await WorldAsync(author, far);
            var earlier = await MadeAsync(author, home, "knowledge");

            /* As the console of a teacher does it: the pupils' role reads the class and the area of the world; the code gives this role. */
            var pupils = await RoleAsync("group");
            await MemberAsync(pupils, klass, "read");
            await MemberAsync(pupils, home, "read");
            var code = await RoleAsync("role");
            await ExecAsync("INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @a, @b, @a, @s, @now, N'holds');",
                ("@a", code), ("@b", pupils), ("@s", Blob), ("@now", now));
            var place = await PlaceAsync(klass, code);
            var link = await LinkAsync(code);
            async Task<string> Place(World w) => string.Join(",", await OpenAsync(w, klass, place, null));
            async Task<string> Link(World w) => string.Join(",", await OpenAsync(w, klass, null, link));
            string whole = string.Join(",", AllOfPlace), wholeLink = string.Join(",", AllOfLink);

            await RememberAsync(klass, $"base-{Ids.ToText(earlier)}", earlier);
            check(await Place(attached) == "" && await Link(attached) == "" && await Place(beside) == "" && await Link(beside) == "",
                "class: only an earlier world is attached, so no world of Orbis opens, neither by a place nor by the code");
            check((await GetAsync($"/seat/{place}/library/{earlier}", null)).Status == 200 && (await GetAsync($"/workspace/library/{earlier}/entries", null, link)).Status == 200, "class: the earlier world opens as before");

            await RememberAsync(klass, $"world-{Ids.ToText(attached.Id)}", null);
            await RememberAsync(klass, $"layer-{Ids.ToText(attached.Id)}-{Ids.ToText(layer.Id)}", null);
            var got = await Place(attached);
            check(got == whole, $"class: the attached world opens for a place, with every way it needs ({got})");
            got = await Link(attached);
            check(got == wholeLink, $"class: and for the code alone, to read ({got})");
            check(await Place(layer) == whole && await Link(layer) == wholeLink, "class: the layer beneath it too");
            check((await GetAsync($"/seat/{place}/libraries", null)).List("libraries").Where(l => l.GetProperty("kind").GetString() == "orbis").Select(l => (l.GetProperty("libraryId").GetString(), l.GetProperty("beneath").GetBoolean())).ToHashSet()
                .SetEquals([(Ids.ToText(attached.Id), false), (Ids.ToText(layer.Id), true)]), "class: the list of a place names the world to learn, and says which layer only lies beneath it");
            foreach (var (world, what) in new[] { (beside, "another world of the same area"), (draft, "a world in the class's own area that nobody attached"), (foreign, "a world of another group") })
            {
                got = $"{await Place(world)}|{await Link(world)}";
                check(got == "|", $"class: {what} opens by no way ({got})");
            }
            check((await GetAsync($"/seat/{place}/library/{foreign.Id}", null)).Body == (await GetAsync($"/seat/{place}/library/{Guid.NewGuid()}", null)).Body
                && (await GetAsync($"/seat/{place}/library/{beside.Id}", null)).Body == (await GetAsync($"/seat/{place}/library/{Guid.NewGuid()}", null)).Body
                && (await GetAsync($"/workspace/library/{beside.Id}/entries", null, link)).Body == (await GetAsync($"/workspace/library/{Guid.NewGuid()}/entries", null, link)).Body
                && (await GetAsync($"/library/{beside.Id}/open", null)).Body == (await GetAsync($"/library/{Guid.NewGuid()}/open", null)).Body, "closed: the same answer as for a world that does not exist");

            /* The answers of a place come back to it, and only to it. */
            var second = await PlaceAsync(klass, code);
            check((await GetAsync($"/seat/{place}/learn/batches?libraryId={attached.Id}", null)).List("batches").Count == 1 && (await GetAsync($"/seat/{second}/learn/batches", null)).List("batches").Count == 0,
                "class: two pupils of one class do not see each other's answers");

            /* A link of the group of the worlds itself, and one that belongs to both. */
            var friends = await RoleAsync("role");
            await MemberAsync(friends, home, "read");
            var ours = await LinkAsync(friends);
            check(string.Join(",", await OpenAsync(beside, home, null, ours)) == wholeLink && (await OpenAsync(draft, home, null, ours)).Count == 0 && (await OpenAsync(foreign, home, null, ours)).Count == 0,
                "link of a group: the worlds of this group, not those of a class or of another group");
            check(string.Join(",", await OpenAsync(beside, home, null, $"{link},{ours}")) == wholeLink, "two links in one browser: each opens its own");

            /* The account is as before. */
            var pupil = await AccountAsync("pupil");
            await HoldsAsync(pupil.Person, pupils);
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, ref_text, updated_at) VALUES (@a, N'role', N'students', @r, NULL, @now);", ("@a", klass), ("@r", pupils), ("@now", now));
            check(!(await GetAsync("/workspace/libraries", pupil)).Names(beside.Id) && (await GetAsync("/workspace/libraries", pupil)).Names(attached.Id) && (await GetAsync($"/workspace/library/{attached.Id}/entries", pupil)).Status == 200
                && (await GetAsync($"/workspace/library/{attached.Id}/file/{attached.File}", pupil)).Status == 200 && (await GetAsync($"/workspace/library/{beside.Id}/file/{beside.File}", pupil)).Status == 404
                && !(await GetAsync($"/workspace/library/where?ids={beside.Entry}", pupil)).Names(beside.Id) && (await GetAsync($"/workspace/library/{beside.Id}/review", pupil)).Status == 404
                && (await GetAsync("/workspace/libraries", pupil)).Names(earlier) && (await GetAsync($"/workspace/library/{beside.Id}/entries", pupil)).Status == 404, "account: a pupil of the class opens only what the class has attached");

            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a AND item_key = N'students';", ("@a", klass));
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, ref_text, updated_at) VALUES (@a, N'role', N'candidates', @r, NULL, @now), (@a, N'link', N'class-join', (SELECT id FROM app.invitation WHERE role_id = @c), NULL, @now);",
                ("@a", klass), ("@r", pupils), ("@c", code), ("@now", now));
            async Task<int> Beside() => (await GetAsync($"/workspace/library/{beside.Id}/entries", pupil)).Status;
            async Task<int> Lines(string key) => await CountAsync("SELECT COUNT(*) FROM app.area_import_key WHERE area_id = @a AND item_key = @k;", ("@a", klass), ("@k", key));
            Task<Reply> KeyAsync(string kind, string key, Guid? to, bool remove) => PostAsync($"/workspace/area/{klass}/import-keys", author, new { keys = new[] { new { kind, key, refId = to?.ToString(), remove } } });
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a AND item_key = N'class-join';", ("@a", klass));
            check(await Beside() == 404, "account: the pupils' role is known by the name it has in a plan (candidates)");
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a AND item_key = N'candidates';", ("@a", klass));
            check(await Beside() == 200, "setup: a role that nothing says is the one of the pupils reads the group it was let into");
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, ref_text, updated_at) VALUES (@a, N'role', N'wolves', @r, NULL, @now), (@a, N'link', N'class-join', (SELECT id FROM app.invitation WHERE role_id = @c), NULL, @now);",
                ("@a", klass), ("@r", pupils), ("@c", code), ("@now", now));
            check(await Beside() == 404, "account: the pupils' role is known by the code of the class");
            /* Closing the joining takes the code away, and moves no line. Who learns is remembered under a key of its own, which nobody takes away. */
            var learns = $"learning-role-{Ids.ToText(pupils)}";
            var shut = await KeyAsync("link", "class-join", null, true);
            check(shut.Status == 200 && await Lines("class-join") == 0 && await Lines(learns) == 1 && await Beside() == 404, "closing the joining: the pupils open what they opened before, and no more");
            var tries = $"{(await KeyAsync("role", learns, null, true)).Status},{(await KeyAsync("role", learns.ToUpperInvariant(), null, true)).Status}";
            await KeyAsync("role", "\uFF4C" + learns[1..], null, true);
            check(tries == "403,403" && await Lines(learns) == 1 && await Beside() == 404, $"who learns: remembered for as long as the role is in the group ({tries})");
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a AND item_key = @k;", ("@a", klass), ("@k", learns));
            check((await KeyAsync("role", learns, pupils, false)).Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.area_import_key WHERE area_id = @a AND item_key = @k AND ref_id IS NULL;", ("@a", klass), ("@k", learns)) == 1 && await Beside() == 404,
                "who learns: said when the class is made, before there is a code; without a reference, so that nobody takes it for the name of the position");
            check((await KeyAsync("role", $"learning-role-{Ids.ToText(author.Person)}", null, false)).Status == 200 && await Lines($"learning-role-{Ids.ToText(author.Person)}") == 0 && (await KeyAsync("role", "learning-role-x", null, false)).Status == 400,
                "who learns: nobody who leads the group becomes a pupil by a line");
            /* The place reaches the group of the worlds by a key of its own, without a role. */
            var third = await PlaceAsync(klass, null);
            await ExecAsync("INSERT INTO app.access_grant (access_id, area_id, sealed_blob, epoch, created_at) SELECT id, @h, @b, 1, @now FROM app.access WHERE token_sha256 = @t;", ("@h", home), ("@b", Blob), ("@now", now), ("@t", SHA256.HashData(Encoding.UTF8.GetBytes(third))));
            check(string.Join(",", await OpenAsync(attached, klass, third, null)) == whole && (await OpenAsync(beside, klass, third, null)).Count == 0, "place: with the key of the group given to it directly, the same line");
            var teacher = await AccountAsync("teacher");
            await HoldsAsync(teacher.Person, pupils);
            await MemberAsync(teacher.Person, home, "read");
            check((await GetAsync("/workspace/libraries", teacher)).Names(beside.Id) && (await GetAsync($"/workspace/library/{beside.Id}/entries", teacher)).Status == 200, "account: who belongs to the group in any other way reads all of it, as before");
            var linked = await AccountAsync("linked");
            await HoldsAsync(linked.Person, friends);
            check((await GetAsync($"/workspace/library/{beside.Id}/entries", linked)).Status == 200 && !(await GetAsync("/workspace/libraries", linked)).Names(draft.Id), "account: by a link of the group itself, the worlds of this group");
            await HoldsAsync(linked.Person, code);
            check((await GetAsync($"/workspace/library/{draft.Id}/entries", linked)).Status == 404 && (await GetAsync($"/workspace/library/{beside.Id}/entries", linked)).Status == 200, "account: joining a class closes nothing that the link of a group gave");
            await ScriptAsync(async lists =>
            {
                string Row(string list, Guid id, params string[] columns) => string.Join(",", lists.Where(r => r["list"] == list && r.Values.Contains(id.ToString())).Select(r => string.Join("/", columns.Select(k => r[k]))));
                string[] who = ["accounts", "links", "places"];
                var said = $"{Row("worlds", beside.Id, who)}|{Row("worlds", draft.Id, [.. who, "in_the_class_itself"])}|{Row("worlds", attached.Id, who)}|{Row("worlds", layer.Id, who)}|{Row("worlds", foreign.Id, who)}|{Row("groups whose worlds close", home, "worlds", "accounts")}";
                check(said == "1/1/3|3/1/3/1||||1/1", $"orbis-open.sql: counts who would lose which world, and leaves out what stays open ({said})");
                check(lists.Any(r => r["list"].StartsWith("classes", StringComparison.Ordinal) && r["bases_attached"] == "1" && r["group_name"].Contains("worlds", StringComparison.Ordinal)), "orbis-open.sql: names the class that reads the whole group of an earlier base");
                await Task.CompletedTask;
            });

            /* A world for everybody, attached: the area of the world never lets the pupils in. */
            await OpenAreaAsync(far, true);
            var visitors = await Place(foreign);
            check(visitors == "report,answers,due", $"public world, not attached: a place may learn with it, but it is not one of its own ({visitors})");
            await RememberAsync(klass, $"world-{Ids.ToText(foreign.Id)}", null);
            visitors = await Place(foreign);
            check(visitors == "report,list,row,answers,due", $"public world, attached: it is one of the class's; its content comes by the way for everybody ({visitors})");
            await OpenAreaAsync(far, false);
            check(await Place(foreign) == "", "public world, attached and closed again: nothing opens any more");

            /* Taken off the class: closed at once, the layer with it. */
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a AND item_key = @k;", ("@a", klass), ("@k", $"world-{Ids.ToText(attached.Id)}"));
            check(await Place(attached) == "" && await Place(layer) == "" && await Link(attached) == "", "taken off the class: the world and its layer are closed at once");
            check((await GetAsync($"/seat/{place}/learn/batches?libraryId={attached.Id}", null)).List("batches").Count == 1, "… and what the pupil learned stays theirs");
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a;", ("@a", klass));
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, created_at, updated_at) VALUES (@a, N'class', @now, @now);", ("@a", klass), ("@now", now));
            check(await Place(attached) == "" && await Link(beside) == "" && await Place(draft) == "", "a class with nothing attached any more: its role stands in the other area, and opens nothing there");
        }

        /// <summary>The read-only list for the owner, run as it is; every row with its columns.</summary>
        private async Task ScriptAsync(Func<List<Dictionary<string, string>>, Task> told)
        {
            var script = PathOf("Sql/diagnostics/orbis-open.sql");
            if (!File.Exists(script)) { Console.WriteLine("OrbisChecks: orbis-open.sql not found from here — skipped."); return; }
            var rows = new List<Dictionary<string, string>>();
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using (var cmd = new SqlCommand(await File.ReadAllTextAsync(script), c))
            await using (var reader = await cmd.ExecuteReaderAsync())
            {
                do while (await reader.ReadAsync()) rows.Add(Enumerable.Range(0, reader.FieldCount).ToDictionary(reader.GetName, i => reader[i].ToString()!));
                while (await reader.NextResultAsync());
            }
            await told(rows);
        }

        private Task HoldsAsync(Guid who, Guid role) => ExecAsync(
            "INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @a, @b, @a, @s, @now, N'holds');", ("@a", who), ("@b", role), ("@s", Blob), ("@now", now));

        private Task<Reply> KeysAsync(Guid area, Actor who, bool remove, params string[] keys) =>
            PostAsync($"/workspace/area/{area}/import-keys", who, new { keys = keys.Select(k => new { kind = "library", key = k, remove }) });

        /// <summary>A class whose only tie to another group is a world of it, attached the way the console does: the key alone, no membership.</summary>
        private async Task GuestsAsync(Actor author)
        {
            var home = await AreaAsync("guest worlds");
            var klass = await AreaAsync("guest class");
            var far = await AreaAsync("guest far");
            await MemberAsync(author.Person, home, "admin");
            await MemberAsync(author.Person, klass, "admin");
            World attached = await WorldAsync(author, home), layer = await WorldAsync(author, home), beside = await WorldAsync(author, home);
            var bases = await MadeAsync(author, home, "knowledge");
            var books = await MadeAsync(author, home, "books");
            var calendar = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.calendar (id, area_id, title, created_at) VALUES (@c, @a, N'zz-orbis', @now); INSERT INTO app.calendar_item (id, calendar_id, owner_role_id, starts_at, ends_at, created_at, updated_at, visibility_area_id) VALUES (NEWID(), @c, @r, @now, DATEADD(hour, 1, @now), @now, @now, @a);",
                ("@c", calendar), ("@a", home), ("@now", now), ("@r", author.Person));
            var pupils = await RoleAsync("group");
            await MemberAsync(pupils, klass, "read");
            var code = await RoleAsync("role");
            await HoldsAsync(code, pupils);
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, ref_text, updated_at) VALUES (@a, N'role', N'students', @r, NULL, @now);", ("@a", klass), ("@r", pupils), ("@now", now));
            var place = await PlaceAsync(klass, code);
            var link = await LinkAsync(code);
            var pupil = await AccountAsync("guest pupil");
            await HoldsAsync(pupil.Person, pupils);
            var own = await AreaAsync("guest own", pupil.Person);
            await MemberAsync(pupil.Person, own, "write");

            /* Who may give the key, and who may name a world. */
            object Guest(Guid role, Guid issuer, int epoch = 1) => new { roleId = role.ToString(), epoch, wrappedKey = Sealed(), issuerRoleId = issuer.ToString() };
            var lead = await AccountAsync("guest lead");
            await MemberAsync(lead.Person, klass, "admin");
            var refused = new[]
            {
                (await PostAsync($"/workspace/area/{home}/guest", null, Guest(pupils, author.Person))).Status,
                (await PostAsync($"/workspace/area/{home}/guest", lead, Guest(pupils, lead.Person))).Status,
                (await PostAsync($"/workspace/area/{home}/guest", author, Guest(pupils, lead.Person))).Status,
                (await PostAsync($"/workspace/area/{home}/guest", author, Guest(pupil.Root, author.Person))).Status,
                (await PostAsync($"/workspace/area/{own}/guest", pupil, Guest(pupils, pupil.Person))).Status,
                (await PostAsync($"/workspace/area/{home}/guest", author, Guest(Guid.NewGuid(), author.Person))).Status,
                (await PostAsync($"/workspace/area/{home}/guest", author, Guest(pupils, author.Person, 2))).Status
            };
            check(string.Join(",", refused) == "401,403,403,409,403,404,409" && await CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'shared_view' AND key_ref IN (@a, @b);", ("@a", home), ("@b", own)) == 0,
                $"the key alone: given only by who may let people in, never to an account, never for a private group ({string.Join(",", refused)})");
            string worldLine = $"world-{Ids.ToText(attached.Id)}", layerLine = $"layer-{Ids.ToText(attached.Id)}-{Ids.ToText(layer.Id)}";
            check((await KeysAsync(klass, lead, false, worldLine)).Status == 403 && (await KeysAsync(klass, lead, false, $"world-{Guid.NewGuid()}")).Status == 403 && (await KeysAsync(klass, lead, false, $"world-{bases}")).Status == 403
                && await CountAsync("SELECT COUNT(*) FROM app.area_import_key WHERE area_id = @a AND item_kind = N'library';", ("@a", klass)) == 0, "attaching: who leads only the class names no world of another group, and is not told whether it exists");
            check((await PostAsync($"/workspace/area/{home}/guest", author, Guest(pupils, author.Person))).Status == 200 && (await PostAsync($"/workspace/area/{home}/guest", author, Guest(pupils, author.Person))).Status == 200
                && await CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'shared_view' AND key_ref = @a AND role_id = @r AND destroyed_at IS NULL;", ("@a", home), ("@r", pupils)) == 1, "the key alone: given once, however often it is asked");
            check(await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id = @a AND subject_role_id = @r;", ("@a", home), ("@r", pupils)) == 0, "the key alone: no certificate, the role does not belong to the group");
            async Task<string> Doors(World w, string? token, string? held) => string.Join(",", await OpenAsync(w, klass, token, held));
            check(await Doors(attached, place, null) == "" && await Doors(attached, null, link) == "" && (await GetAsync($"/workspace/library/{attached.Id}/entries", pupil)).Status == 404, "the key alone opens nothing as long as nothing is attached");
            check((await KeysAsync(klass, author, false, worldLine, layerLine)).Status == 200 && (await KeysAsync(klass, lead, false, worldLine, layerLine)).Status == 200, "attaching: named by who may let people in there; naming it again is for everybody who writes in the class");
            check((await KeysAsync(klass, lead, false, $"world-{beside.Id}")).Status == 403, "attaching: another world of the same group needs the right there again");

            /* The reference of a line is looked at like its key, and opens something only together with it. */
            async Task<int> Line(Actor who, string key, Guid to) => (await PostAsync($"/workspace/area/{klass}/import-keys", who, new { keys = new[] { new { kind = "library", key, refId = to.ToString() } } })).Status;
            var lines = $"{await Line(lead, $"base-{beside.Id}", beside.Id)},{await Line(lead, "base", beside.Id)},{await Line(lead, $"base-{bases}", beside.Id)},{await Line(lead, worldLine, beside.Id)},{await Line(lead, $"base-{bases}", bases)}";
            check(lines == "403,403,403,403,200", $"attaching: a world named by the reference of a line needs the same right, whatever the key says; a knowledge base is remembered as before ({lines})");
            await ExecAsync("UPDATE app.area_import_key SET ref_id = @w WHERE area_id = @a AND item_key = @k;", ("@w", beside.Id), ("@a", klass), ("@k", $"base-{bases}"));
            check(await Doors(beside, place, null) == "" && (await KeysAsync(klass, lead, false, $"world-{beside.Id}")).Status == 403 && await Line(lead, $"base-{beside.Id}", beside.Id) == 403, "attached: a line whose key names something else than its reference opens nothing, and is no reason to name the world");
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a AND item_key LIKE N'base-%';", ("@a", klass));
            check(await Line(author, $"base-{beside.Id}", beside.Id) == 200 && await Doors(beside, await PlaceAsync(klass, code), null) == string.Join(",", AllOfPlace) && await Line(lead, $"base-{beside.Id}", beside.Id) == 200, "attached as an earlier app does it: by who may let people in there, and it opens");
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a AND item_key LIKE N'base-%';", ("@a", klass));

            /* Who reads there without belonging is said to the ones who belong. */
            var friend = await AccountAsync("guest reader");
            await MemberAsync(friend.Person, home, "read");
            async Task<string> ReadersAsync(Actor who) => string.Join(";", (await GetAsync($"/workspace/area/{home}/members", who)).List("guests").Select(g => $"{string.Join("+", g.GetProperty("roleIds").EnumerateArray().Select(r => r.GetString()))}:{string.Join("+", g.GetProperty("classes").EnumerateArray().Select(n => n.ValueKind == JsonValueKind.Null ? "-" : n.GetString()!.Contains("guest class", StringComparison.Ordinal) ? "named" : "other"))}"));
            var guests = $"{await ReadersAsync(author)}|{await ReadersAsync(friend)}";
            check(guests == $"{Ids.ToText(pupils)}:named|{Ids.ToText(pupils)}:-" && !(await GetAsync($"/workspace/area/{home}/members", author)).List("members").Any(m => m.GetProperty("roleId").GetString() == Ids.ToText(pupils)),
                $"members: the role that holds the key alone is listed, with the name of the class for who lets people in ({guests})");

            string whole = string.Join(",", AllOfPlace), wholeLink = string.Join(",", AllOfLink);
            string byPlace = await Doors(attached, place, null) + "|" + await Doors(layer, place, null), byLink = await Doors(attached, null, link) + "|" + await Doors(layer, null, link);
            check(byPlace == $"{whole}|{whole}" && byLink == $"{wholeLink}|{wholeLink}", $"attached: the world and its layer open for a place and for the code, in every way ({byPlace}; {byLink})");
            var listed = await GetAsync("/workspace/libraries", pupil);
            check(listed.Names(attached.Id) && listed.Names(layer.Id) && (await GetAsync($"/workspace/library/{attached.Id}/entries", pupil)).Status == 200 && (await GetAsync($"/workspace/library/{layer.Id}/file/{layer.File}", pupil)).Status == 200
                && (await PostAsync("/workspace/learn/batches", pupil, Answers(attached.Id, own, pupil.Person))).Status == 200
                && (await PostAsync("/workspace/learn/due", pupil, new { libraryId = attached.Id.ToString(), holderRoleId = pupil.Person.ToString(), dueAt = now, dueCount = 1 })).Status == 200, "attached: and for a pupil with an account, to learn with it");
            check(await Doors(beside, place, null) == "" && await Doors(beside, null, link) == "" && (await GetAsync($"/workspace/library/{beside.Id}/entries", pupil)).Status == 404 && !listed.Names(beside.Id), "attached: another world of the group stays closed");

            /* A place linked with an account: what was learned with it comes along, although the account is in no class. */
            var linked = await AccountAsync("guest linked");
            var theirs = await AreaAsync("guest linked own", linked.Person);
            await MemberAsync(linked.Person, theirs, "write");
            async Task<int> Along(World w) => (await PostAsync("/workspace/learn/batches", linked, Answers(w.Id, theirs, linked.Person))).Status;
            async Task HoldAsync(string set) => await ExecAsync($"UPDATE h SET {set} FROM app.access_holder h JOIN app.access a ON a.id = h.access_id WHERE a.token_sha256 = @t;", ("@now", now), ("@t", SHA256.HashData(Encoding.UTF8.GetBytes(place))));
            var stranger = await Along(attached);
            await ExecAsync("INSERT INTO app.access_holder (access_id, role_id, added_by_role_id, since, seat_key_sealed) SELECT id, @r, @r, @now, @b FROM app.access WHERE token_sha256 = @t;",
                ("@r", linked.Person), ("@now", now), ("@b", Blob), ("@t", SHA256.HashData(Encoding.UTF8.GetBytes(place))));
            var along = $"{stranger},{await Along(attached)},{await Along(layer)},{await Along(beside)},{(await GetAsync($"/workspace/library/{attached.Id}/entries", linked)).Status}";
            var alive = SHA256.HashData(Encoding.UTF8.GetBytes(place));
            await ExecAsync("UPDATE app.access SET revoked_at = @now WHERE token_sha256 = @t;", ("@now", now), ("@t", alive));
            along += $",{await Along(attached)}";
            await ExecAsync("UPDATE app.access SET revoked_at = NULL WHERE token_sha256 = @t;", ("@t", alive));
            await HoldAsync("until = @now");
            along += $",{await Along(attached)}";
            check(along == $"{stranger},200,200,{stranger},404,{stranger},{stranger}" && stranger is 403 or 404, $"linked with a place: the answers of its worlds are taken, no others, and only as long as the place lives and is linked ({along})");

            /* What the words of the consent are chosen by. */
            async Task<string> LearnsAsync(Guid? area)
            {
                await using var c = new SqlConnection(connectionString);
                await c.OpenAsync();
                var said = await Library.LearnsWithAsync(c, code, area is null ? "workspace/areas" : $"workspace/klasa/{Ids.ToText(area.Value)}/{Ids.ToText(attached.Id)}", default);
                return said is null ? "null" : JsonSerializer.Serialize(said);
            }
            var learns = await LearnsAsync(null) + await LearnsAsync(klass);
            await RememberAsync(klass, $"base-{bases}", bases);
            learns += await LearnsAsync(klass) + await LearnsAsync(far);
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a AND item_key LIKE N'base-%';", ("@a", klass));
            check(learns == """null{"worlds":true,"bases":false}{"worlds":true,"bases":true}null""", $"the code of a class says whether it learns with worlds, with knowledge bases or both, and nothing of a group it does not open ({learns})");

            /* Nothing else of the group. Its calendar answers everybody, but says no more than to a stranger. */
            async Task<string> DaysAsync(string path, Actor? who, string? held) => (await GetAsync($"{path}?from={now.AddDays(-2):yyyy-MM-dd}&to={now.AddDays(3):yyyy-MM-dd}{(held is null ? "" : $"&links={held}")}", who)).Body;
            var open = new List<string>();
            foreach (var (who, held, what) in new (Actor?, string?, string)[] { (pupil, null, "account"), (null, link, "link") })
            {
                foreach (var path in new[] { "members", "setup", "profile", "import-keys", "history", "ai-access", "seats", "controller", "renewals" })
                    if ((await GetAsync($"/workspace/area/{home}/{path}", who, held)).Status is not (401 or 403 or 404)) open.Add($"{what}:{path}");
                foreach (var one in new[] { bases, books })
                    if ((await GetAsync($"/workspace/library/{one}/entries", who, held)).Status != 404) open.Add($"{what}:collection");
                var all = await GetAsync("/workspace/libraries", who, held);
                if (all.Names(bases) || all.Names(books)) open.Add($"{what}:list");
                if ((await GetAsync("/workspace/areas", who, held)).Names(home)) open.Add($"{what}:areas");
                if ((await GetAsync("/workspace/calendars", who, held)).Names(calendar)) open.Add($"{what}:calendars");
                if (who is not null && await DaysAsync($"/workspace/calendar/{calendar}/items", who, null) != await DaysAsync($"/workspace/calendar/{calendar}/items", lead, null)) open.Add($"{what}:calendar");
                if (held is not null && await DaysAsync($"/calendar/{calendar}/public", null, held) != await DaysAsync($"/calendar/{calendar}/public", null, null)) open.Add($"{what}:days");
            }
            foreach (var one in new[] { bases, books })
            {
                if ((await GetAsync($"/seat/{place}/library/{one}", null)).Status != 404 || (await GetAsync($"/seat/{place}/library/{one}/entries", null)).Status != 404) open.Add("place:collection");
                if ((await GetAsync($"/seat/{place}/libraries", null)).Names(one)) open.Add("place:list");
                if ((await PostAsync($"/seat/{place}/learn/batches", null, Answers(one, klass, null))).Status != 404) open.Add("place:answers");
            }
            if ((await PostAsync($"/seat/{place}/learn/batches", null, Answers(attached.Id, home, null))).Status == 200) open.Add("place:answers into the group");
            if ((await PostAsync("/workspace/learn/batches", pupil, Answers(attached.Id, home, pupil.Person))).Status == 200) open.Add("account:answers into the group");
            check(await DaysAsync($"/workspace/calendar/{calendar}/items", author, null) != await DaysAsync($"/workspace/calendar/{calendar}/items", lead, null), "setup: the calendar says more to its own group than to a stranger");
            check(open.Count == 0, $"attached: nothing else of the group opens, for a place, the code and an account ({string.Join(", ", open)})");
            check((await GetAsync($"/workspace/area/{home}/keys", pupil)).List("keys").Count == 1 && (await GetAsync($"/workspace/area/{home}/keys", null, link)).List("keys").Count == 1 && (await GetAsync($"/workspace/area/{home}/keys", lead)).Status == 404,
                "the key alone: handed out to who holds it");
            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                var bundle = JsonSerializer.SerializeToElement(await RoleBundle.BuildAsync(c, [code], default), JsonSerializerOptions.Web);
                check(bundle.GetProperty("epochGrants").EnumerateArray().Count(g => g.GetProperty("areaId").GetString() == Ids.ToText(home) && g.GetProperty("epoch").GetInt32() == 1) == 1
                    && !bundle.GetProperty("areas").GetRawText().Contains(Ids.ToText(home), StringComparison.Ordinal) && bundle.GetProperty("areas").GetRawText().Contains(Ids.ToText(klass), StringComparison.Ordinal),
                    "the key alone: a place and a link get the key, not the name or the calendars of the group");
            }

            /* The door of a session on a page: a place's own area is no reason to open a world of it. */
            var stray = await WorldAsync(author, klass);
            using (var client = new HttpClient { BaseAddress = http!.BaseAddress })
            {
                async Task<int> Play(World w, string? token)
                {
                    Guid part = Guid.NewGuid(), slug = Guid.NewGuid(), session = Guid.NewGuid();
                    await ExecAsync("""
                        INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (@s, @p, @now, @r, @now);
                        INSERT INTO app.slug_page (slug_id, title, updated_at) VALUES (@s, N'zz-orbis', @now);
                        INSERT INTO app.slug_part (id, slug_id, kind, position, layout, config, created_at) VALUES (@m, @s, N'cogita-play', 0, N'{}', @c, @now);
                        """, ("@s", slug), ("@p", $"zz-orbis-{stamp}/{slug:N}"), ("@now", now), ("@r", author.Person), ("@m", part), ("@c", $$"""{"library":"{{w.Id}}"}"""));
                    using var request = new HttpRequestMessage(HttpMethod.Post, "/cogita/play")
                    {
                        Content = JsonContent.Create(new { sessionId = session.ToString(), moduleId = part.ToString(), libraryId = w.Id.ToString(), titleSealed = Sealed(), hostHash = Sealed(32), joinHash = Sealed(32) })
                    };
                    if (token is not null) request.Headers.Add("X-Recreatio-Seat", token);
                    using var response = await client.SendAsync(request);
                    await ExecAsync("""
                        DELETE FROM app.cogita_session_temporary WHERE session_id = @x; DELETE FROM app.cogita_session WHERE id = @x;
                        DELETE FROM app.slug_part WHERE slug_id = @s; DELETE FROM app.slug_page WHERE slug_id = @s; DELETE FROM app.slug WHERE id = @s;
                        """, ("@x", session), ("@s", slug));
                    return (int)response.StatusCode;
                }
                var played = $"{await Play(attached, place)},{await Play(stray, place)},{await Play(beside, place)},{await Play(attached, null)}";
                check(played == "200,404,404,404", $"session on a page: a place plays with a world of its class, not with one that only lies in its group ({played})");
            }

            /* Taken off: closed at once. What was learned before and comes later is taken, from who was there. */
            var early = await PlaceAsync(klass, code);
            /* The place is older than that, only its class came later; the same for an account. */
            await ExecAsync("""
                UPDATE r SET granted_at = DATEADD(day, 2, @now) FROM app.access_role r JOIN app.access a ON a.id = r.access_id WHERE a.token_sha256 = @t;
                UPDATE g SET created_at = DATEADD(day, 2, @now) FROM app.access_grant g JOIN app.access a ON a.id = g.access_id WHERE a.token_sha256 = @t;
                """, ("@now", now), ("@t", SHA256.HashData(Encoding.UTF8.GetBytes(early))));
            var after = await AccountAsync("guest after");
            await HoldsAsync(after.Person, pupils);
            await ExecAsync("UPDATE app.role_edge SET created_at = DATEADD(day, 2, @now) WHERE from_role_id = @r AND to_role_id = @p;", ("@now", now), ("@r", after.Person), ("@p", pupils));
            var afterOwn = await AreaAsync("guest after own", after.Person);
            await MemberAsync(after.Person, afterOwn, "write");
            async Task<int> Keys() => await CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'shared_view' AND key_ref = @a AND role_id = @r AND destroyed_at IS NULL;", ("@a", home), ("@r", pupils));
            check((await KeysAsync(klass, lead, true, layerLine)).Status == 200 && await Keys() == 1 && (await KeysAsync(klass, author, false, layerLine)).Status == 200, "taken off: as long as one world of the group is attached, the key stays");
            check((await KeysAsync(klass, lead, true, worldLine, layerLine)).Status == 200, "taken off: by who writes in the class");
            async Task<string> Late(string token, World w) => $"{(await PostAsync($"/seat/{token}/learn/batches", null, Answers(w.Id, klass, null))).Status}";
            var closed = await Doors(attached, place, null);
            check(closed == "report,answers,due" && await Doors(attached, null, link) == "" && (await GetAsync($"/workspace/library/{attached.Id}/entries", pupil)).Status == 404 && !(await GetAsync("/workspace/libraries", pupil)).Names(attached.Id),
                $"taken off: the world closes at once for a place, the code and an account ({closed})");
            check(await Late(place, attached) == "200" && await Late(place, layer) == "200" && (await PostAsync("/workspace/learn/batches", pupil, Answers(attached.Id, own, pupil.Person))).Status == 200, "taken off: answers from before are still taken from a place and an account of then");
            async Task<int> LateAccount(Actor who, Guid into) => (await PostAsync("/workspace/learn/batches", who, Answers(attached.Id, into, who.Person))).Status;
            check(await Late(early, attached) == "404" && await Late(place, beside) == "404" && await LateAccount(after, afterOwn) is 403 or 404, "taken off: not from a place or an account that came to the class since, and not for a world the class never had");
            check(await Keys() == 0 && (await GetAsync($"/workspace/area/{home}/members", author)).List("guests").Count == 0, "taken off: with the last world of the group the key goes, and nobody is listed there any more");
            /* The lines about what was attached are the service's own. */
            var forged = $"{(await KeysAsync(klass, author, false, $"was-world-{beside.Id}")).Status},{(await KeysAsync(klass, author, false, $"WAS-{worldLine}")).Status},{(await KeysAsync(klass, author, true, $"was-{worldLine}")).Status},{(await KeysAsync(klass, author, false, $"\uFF57as-{worldLine}")).Status}";
            check(forged == "403,403,403,403" && await Late(place, beside) == "404", $"taken off: nobody else says that a world was attached earlier ({forged})");
            await ExecAsync("UPDATE app.area_import_key SET updated_at = DATEADD(day, -31, @now) WHERE area_id = @a AND item_key LIKE N'was-%';", ("@a", klass), ("@now", now));
            check(await Late(place, attached) == "404" && await LateAccount(pupil, own) is 403 or 404 && await LateAccount(linked, theirs) is 403 or 404, "taken off: after 30 days nothing more is taken");
            await HoldAsync("until = NULL");
            check(await LateAccount(linked, theirs) == 200, "linked with a place: what was learned with it comes along whenever its person says so");
            await HoldAsync("until = @now");
            check(await LateAccount(linked, theirs) is 403 or 404, "… and only as long as it is linked");
            check((await KeysAsync(klass, lead, false, worldLine)).Status == 403 && (await KeysAsync(klass, author, false, worldLine)).Status == 200 && await Doors(attached, place, null) == "" && (await PostAsync($"/workspace/area/{home}/guest", author, Guest(pupils, author.Person))).Status == 200
                && await CountAsync("SELECT COUNT(*) FROM app.area_import_key WHERE area_id = @a AND item_key = @k;", ("@a", klass), ("@k", $"was-{worldLine}")) == 0 && await Doors(attached, place, null) == whole, "taken off and attached again: needs the right again, and opens again");

            /* Out of the group. */
            check((await PostAsync($"/workspace/area/{home}/drop", author, new { roleId = pupils.ToString() })).Status == 200 && await Doors(attached, place, null) == "" && (await GetAsync($"/workspace/area/{home}/keys", pupil)).Status == 404,
                "taking the role out of the group takes the key too");
            check((await PostAsync($"/workspace/area/{home}/guest", author, Guest(pupils, author.Person))).Status == 200 && await Doors(attached, place, null) == whole && await Doors(beside, place, null) == "" && (await GetAsync($"/workspace/library/{bases}/entries", pupil)).Status == 404,
                "… and given back it opens the worlds of the class again, and nothing else: so a knowledge base of the same group can be taken off alone");
            await ExecAsync("DELETE FROM app.calendar_item WHERE calendar_id = @c; DELETE FROM app.calendar WHERE id = @c;", ("@c", calendar));

            /* A group made from a plan names its own base by the plan's word: that does not make it a class. */
            await MemberAsync(author.Person, far, "admin");
            var its = await WorldAsync(author, far);
            var team = await RoleAsync("group");
            await MemberAsync(team, far, "read");
            var teamLink = await RoleAsync("role");
            await HoldsAsync(teamLink, team);
            var joined = await LinkAsync(teamLink);
            await RememberAsync(far, "base", await MadeAsync(author, far, "knowledge"));
            check(await Doors(its, null, joined) == wholeLink, "a group from a plan with a base of its own: its link opens the worlds of the group as before");
        }

        private async Task AiAsync(Actor author, Guid below, Guid ground)
        {
            var access = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.ai_access (id, area_id, account_id, token_sha256, created_at, expires_at, uses, whole_area, key_wrapped, key_id, epoch, key_sealed, token_sealed)
                VALUES (@id, @area, @account, @hash, @now, DATEADD(day, 30, @now), 0, 1, @b, @key, 1, @b, @b);
                """, ("@id", access), ("@area", below), ("@account", author.Account), ("@hash", RandomNumberGenerator.GetBytes(32)), ("@now", now), ("@b", new byte[64]), ("@key", RandomNumberGenerator.GetBytes(16)));
            /* 2026-12-29 (0168) — "the whole area" means its layers too, the later ones as well; a link never reaches into another area. */
            var bases = await CountAsync("SELECT COUNT(*) FROM app.library WHERE area_id = @a AND kind IN (N'knowledge', N'orbis');", ("@a", below));
            var listed = await GetAsync($"/workspace/area/{below}/ai-access", author);
            check(bases > 1 && listed.Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.ai_access_part WHERE access_id = @a;", ("@a", access)) == bases,
                "AI: a link that follows its area takes its knowledge bases and its layers");
            var layers = "SELECT COUNT(*) FROM app.ai_access_part p JOIN app.library l ON l.id = p.library_id WHERE p.access_id = @a AND l.kind = N'orbis';";
            var had = await CountAsync(layers, ("@a", access));
            await MadeAsync(author, below);
            check(await CountAsync(layers, ("@a", access)) == had + 1, "AI: also a layer made later");
            var named = Guid.NewGuid();
            var asked = await PostAsync($"/workspace/area/{below}/ai-access", author, new { id = named.ToString(), libraries = new[] { ground.ToString() }, days = 30 });
            check((asked.Status == 200) == (await CountAsync("SELECT COUNT(*) FROM app.library WHERE id = @l AND area_id = @a;", ("@l", ground), ("@a", below)) == 1)
                && await CountAsync("SELECT COUNT(*) FROM app.ai_access_part p JOIN app.library l ON l.id = p.library_id JOIN app.ai_access a ON a.id = p.access_id WHERE a.area_id <> l.area_id;") == 0,
                $"AI: a link names layers of its own area only ({asked.Status})");
        }

        private async Task EndAsync(Actor author, Actor learner, Guid ground, Guid second, Guid upper, Guid above, Guid own)
        {
            var mine = await RolesAsync(author);
            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                var plan = await AreaDeletion.PreviewOfAsync(c, mine, above, default);
                check(plan is not null && plan.Counts["orbis"] == 1 && plan.Counts["libraries"] == 0 && plan.Counts["knowledgeBases"] == 0 && plan.Counts["entries"] == 3 && plan.Counts["files"] == 2,
                    "end of an area: the layer is counted as a layer, not as a library");
            }
            var seen = await VisitAsync(ground);
            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                await using var tx = (SqlTransaction)await c.BeginTransactionAsync();
                await AreaPurge.PrepareAsync(c, tx, default);
                await using (var dead = new SqlCommand("INSERT INTO #dead (id) VALUES (@a);", c, tx)) { dead.Parameters.AddWithValue("@a", above); await dead.ExecuteNonQueryAsync(); }
                var left = new AreaPurge.Leftovers();
                await AreaPurge.AreasAsync(c, tx, now, left, default);
                await tx.CommitAsync();
                check(left.Libraries.Contains(upper), "end of an area: the folder of the layer's files goes after it (the same way as with a deleted account)");
            }
            check(await CountAsync("""
                SELECT (SELECT COUNT(*) FROM app.library WHERE id = @l) + (SELECT COUNT(*) FROM app.library_entry WHERE library_id = @l) + (SELECT COUNT(*) FROM app.library_file WHERE library_id = @l)
                     + (SELECT COUNT(*) FROM app.library_entry_version WHERE entry_id IN (@w, @o, @i)) + (SELECT COUNT(*) FROM app.learn_batch WHERE library_id = @l);
                """, ("@l", upper), ("@w", upperWorld), ("@o", over), ("@i", upperImport)) == 0, "end of an area: nothing of the layer is left");
            check(await VisitAsync(ground) == seen, "end of an area: the base below is untouched");

            check((await SendAsync(HttpMethod.Delete, $"/workspace/library/{second}", learner)).Status == 404 && (await SendAsync(HttpMethod.Delete, $"/workspace/library/{second}", author)).Status == 200
                && await CountAsync("SELECT COUNT(*) FROM app.library WHERE id IN (@a, @b);", ("@a", ground), ("@b", second)) == 1, "end of a layer: only by who writes there, and only this one");
            check((await GetAsync($"/workspace/learn/batches?libraryId={ground}", learner)).List("batches").Count == 1 && own != Guid.Empty, "end of a layer: the learner's answers to the other one stay");
        }

        private async Task<List<Guid>> RolesAsync(Actor who)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            return [.. (await Workspace.RolesOfAsync(c, who.Account, default)).Select(r => r.Id)];
        }
    }
}
