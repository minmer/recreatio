using System.IO.Compression;
using System.Net.Http.Headers;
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
/// 0172 — A LIBRARY THAT KEEPS RIGHTS (Library.Rights.cs). The service itself is asked, over HTTP, by everybody there is: a visitor, a pupil with a place and
/// one with an account, a pupil of another class, an access link, a member who reads, whoever writes, whoever leads, a stranger, an assistant. Each gets
/// exactly what the marks say, for a text, its earlier version, a file and a picture. And a library that does not keep rights answers byte for byte as it
/// did: without the tables, with them, and to an app that does not know them.
/// </summary>
internal static partial class RightsReachChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        foreach (var path in new[] { "Sql/0172_sources.sql", "Sql/down/0172_sources_down.sql" })
        {
            var sql = Regex.Replace(Source(path), @"/\*.*?\*/", "", RegexOptions.Singleline).ToUpperInvariant();
            var found = TooNew.Where(sql.Contains).ToList();
            check(found.Count == 0 && !Regex.IsMatch(sql, @"DROP\s+(CONSTRAINT|TABLE|INDEX|COLUMN)\s+IF\s+EXISTS"), $"{path}: nothing newer than SQL Server 2012 {string.Join(", ", found)}");
        }
        check(!Regex.IsMatch(Regex.Replace(Source("Sql/0172_sources.sql"), @"/\*.*?\*/", "", RegexOptions.Singleline), @"\b(UPDATE|DELETE|MERGE|TRUNCATE|DROP)\b(?!\s+CASCADE)(?<!ON DELETE)", RegexOptions.IgnoreCase), "0172 only adds");

        var id = Guid.NewGuid().ToString();
        check(Library.ReadReach(null) is { Rows.Count: 0, Error: null } && Library.ReadReach([new(id, null, 4)]) is { Rows.Count: 1, Error: null } && Library.ReadReach([new(id), new(null, id, 0)]) is { Rows.Count: 2 }, "marks: none, one entry, an entry and a file");
        foreach (var (bad, why) in new (Library.SaveManyReach, string)[] { (new(null), "neither"), (new(id, id, 4), "both"), (new("x", null, 4), "unreadable"), (new(id, "x", 4), "an unreadable file beside an entry"), (new(id, null, 5), "further than everybody"), (new(id, null, -1), "below nobody") })
            check(Library.ReadReach([bad]) is { Rows: null, Error: not null }, $"marks refused: {why}");
        check(Library.ReadReach([new(id, null, 4), new(id, null, 0)]).Rows is null, "marks refused: the same thing twice");

        var connection = Phase0Db.Connection("RightsReachChecks");
        if (connection is null) { Console.WriteLine($"RightsReachChecks: {count} checks passed (no database)."); return; }
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var folder = Path.Combine(Path.GetTempPath(), $"zz-rights-{Guid.NewGuid():N}");
        await using var scenario = new Scenario(connection, folder, check);
        try { await scenario.RunAsync(); }
        finally
        {
            await scenario.CleanAsync();
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        Console.WriteLine($"RightsReachChecks: {count} checks passed (with database).");
    }

    private static readonly string[] TooNew =
    [
        "STRING_AGG", "STRING_SPLIT", "OPENJSON", "JSON_VALUE", "JSON_QUERY", "JSON_MODIFY", "FOR JSON", "ISJSON", "TRIM(", "TRANSLATE(", "CONCAT_WS", "CREATE OR ALTER",
        "SESSION_CONTEXT", "DATEDIFF_BIG", "AT TIME ZONE", "COMPRESS(", "GREATEST(", "LEAST(", "GENERATE_SERIES"
    ];

    private static string Source(string path, [CallerFilePath] string here = "") => File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "Api", path));

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);
    private sealed record Reply(int Status, string Body, byte[] Bytes, string Cache)
    {
        public JsonElement Json => JsonDocument.Parse(Body).RootElement;
        public string? Verdict => Status is 409 && Json.TryGetProperty("verdict", out var v) ? v.GetString() : null;
        public bool Has(Guid id) => Body.Contains(Ids.ToText(id), StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>One who asks: the way to their library, and what they send along.</summary>
    private sealed record Reader(string Name, int Level, string Base, Actor? Who = null, string? Link = null, bool Open = false, bool Seat = false);

    /// <summary>A thing in the library: how far it goes, by its marks.</summary>
    private sealed record Thing(string Name, Guid Id, int Reach, bool File = false, bool OldHeld = false);

    private sealed partial class Scenario(string connectionString, string folder, Action<bool, string> check) : IAsyncDisposable
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private static readonly JsonSerializerOptions Camel = new(JsonSerializerDefaults.Web);
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> areas = [];
        private readonly List<Guid> codes = [];
        private WebApplication? app;
        private HttpClient? http;

        /* -- ground ------------------------------------------------------------------------------------------------------- */

        private async Task<object?> ScalarAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c) { CommandTimeout = 120 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            return await cmd.ExecuteScalarAsync();
        }

        private Task ExecAsync(string sql, params (string Name, object? Value)[] args) => ScalarAsync(sql, args);
        private async Task<int> CountAsync(string sql, params (string Name, object? Value)[] args) => Convert.ToInt32(await ScalarAsync(sql, args));
        private static string Sealed(int size = 96) => Base64Url.Encode(RandomNumberGenerator.GetBytes(size));

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            using var rsa = RSA.Create(2048);
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @spki, @spki, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@spki", rsa.ExportSubjectPublicKeyInfo()), ("@b", Blob), ("@now", now));
            return id;
        }

        private Task HoldsAsync(Guid from, Guid to) => ExecAsync("""
            INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at) VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
            """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));

        private async Task<Actor> AccountAsync(string name)
        {
            Guid root = await RoleAsync("account"), person = await RoleAsync("person"), account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id) VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-rights-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root, person);
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name, Guid? personal = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, personal_role_id) VALUES (@id, @name, 1, @now, @personal);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-rights {name} {stamp}"), ("@now", now), ("@personal", personal ?? (object)System.Data.SqlTypes.SqlGuid.Null));
            areas.Add(id);
            return id;
        }

        private Task MemberAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at) VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @role, @now);
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private async Task<string> PlaceAsync(Guid area, Guid role, bool learns = false)
        {
            var token = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, origin, status, learn_only) VALUES (@id, @area, @tok, @b, 1, @now, @b, N'link', N'active', @learn);
                INSERT INTO app.access_grant (access_id, area_id, sealed_blob, epoch, created_at) VALUES (@id, @area, @b, 1, @now);
                INSERT INTO app.access_role (access_id, role_id, key_sealed, granted_at) VALUES (@id, @role, @b, @now);
                """, ("@id", Guid.NewGuid()), ("@area", area), ("@tok", SHA256.HashData(Encoding.UTF8.GetBytes(token))), ("@b", Blob), ("@now", now), ("@role", role), ("@learn", learns));
            return token;
        }

        /// <summary>An access link: whoever has its address reads as the role behind it.</summary>
        private async Task<(string Proof, Guid Role)> LinkAsync(Guid area, string capability = "read")
        {
            var role = await RoleAsync("role");
            codes.Add(role);
            await MemberAsync(role, area, capability);
            var proof = RandomNumberGenerator.GetBytes(32);
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, max_uses) VALUES (NEWID(), @role, @tok, @b, @role, @now, DATEADD(day, 30, @now), N'area-link', 1000);
                """, ("@role", role), ("@tok", SHA256.HashData(proof)), ("@b", Blob), ("@now", now));
            return (Base64Url.Encode(proof), role);
        }

        private async Task<Guid> LibraryAsync(Guid area, string kind = "books", bool ruled = true)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.library (id, area_id, kind, name_sealed, epoch, created_at, updated_at, area_rule_at) VALUES (@id, @area, @kind, @b, 1, @now, @now, @rule);",
                ("@id", id), ("@area", area), ("@kind", kind), ("@b", Blob), ("@now", now), ("@rule", ruled ? now : (object)System.Data.SqlTypes.SqlDateTime.Null));
            return id;
        }

        private Task OpenGroupAsync(Guid area) => ExecAsync("UPDATE app.area SET public_level = N'read' WHERE id = @a; UPDATE app.area_epoch SET key_public = @key WHERE area_id = @a;", ("@a", area), ("@key", RandomNumberGenerator.GetBytes(32)));

        private async Task StartAsync()
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
            if (Environment.GetEnvironmentVariable("CHECKS_LOG") != "1") builder.Logging.ClearProviders();
            builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
            builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["Chat:AttachmentDirectory"] = folder, ["Cogita:FileDirectory"] = folder, [Changes.Switch] = "false", ["Operator:RoleId"] = Guid.NewGuid().ToString() });
            builder.Services.AddSignalR();
            builder.Services.AddSingleton<Db>();
            builder.Services.AddSingleton<Push>();
            builder.Services.AddSingleton<ChatDelivery>();
            builder.Services.AddSingleton<RecordWatch>();
            app = builder.Build();
            app.UseMiddleware<ApiErrorMiddleware>();
            Changes.UseBuffering(app);
            Auth.Map(app); Workspace.Map(app); Roles.Map(app); Access.Map(app); Area.Map(app); Seat.Map(app); Library.Map(app); AiAccess.Map(app); Cogita.Map(app);
            await app.StartAsync();
            http = new HttpClient(new HttpClientHandler { UseCookies = false }) { BaseAddress = new Uri(app.Urls.Single()), Timeout = TimeSpan.FromSeconds(120) };
        }

        public async ValueTask DisposeAsync()
        {
            http?.Dispose();
            if (app is not null) await app.DisposeAsync();
        }

        private async Task<Reply> SendAsync(HttpMethod method, string path, Actor? who = null, object? body = null, string? link = null, byte[]? bytes = null)
        {
            using var request = new HttpRequestMessage(method, path);
            if (bytes is not null) { request.Content = new ByteArrayContent(bytes); request.Content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream"); }
            else if (body is not null) request.Content = new StringContent(JsonSerializer.Serialize(body, Camel), Encoding.UTF8, "application/json");
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            if (link is not null) request.Headers.Add(Callers.Header, link);
            using var response = await http!.SendAsync(request);
            var raw = await response.Content.ReadAsByteArrayAsync();
            return new Reply((int)response.StatusCode, Encoding.UTF8.GetString(raw), raw, response.Headers.CacheControl?.ToString() ?? "");
        }

        private Task<Reply> GetAsync(string path, Actor? who = null, string? link = null) => SendAsync(HttpMethod.Get, path, who, link: link);
        private Task<Reply> PostAsync(string path, object body, Actor? who = null, string? link = null) => SendAsync(HttpMethod.Post, path, who, body, link);
        private Task<Reply> AskAsync(Reader r, string rest) => GetAsync(r.Base + rest, r.Who, r.Link);

        public async Task CleanAsync()
        {
            foreach (var code in codes) await ExecAsync("DELETE FROM app.invitation WHERE role_id = @r;", ("@r", code));
            foreach (var area in areas)
                await ExecAsync("""
                    SELECT id INTO #s FROM app.access WHERE area_id = @area;
                    SELECT id INTO #l FROM app.library WHERE area_id = @area;
                    DELETE FROM app.ai_access_part WHERE access_id IN (SELECT id FROM app.ai_access WHERE area_id = @area);
                    DELETE FROM app.ai_access WHERE area_id = @area;
                    DELETE FROM app.controller_attachment WHERE area_id = @area;
                    DELETE FROM app.data_controller_version WHERE controller_id IN (SELECT id FROM app.data_controller WHERE home_area_id = @area);
                    DELETE FROM app.data_controller WHERE home_area_id = @area;
                    DELETE FROM app.library_moved WHERE from_library_id IN (SELECT id FROM #l) OR entry_id IN (SELECT id FROM app.library_entry WHERE library_id IN (SELECT id FROM #l));
                    DELETE FROM app.library_entry_version_left WHERE from_library_id IN (SELECT id FROM #l) OR entry_id IN (SELECT id FROM app.library_entry WHERE library_id IN (SELECT id FROM #l));
                    DELETE FROM app.library_entry_version WHERE entry_id IN (SELECT id FROM app.library_entry WHERE library_id IN (SELECT id FROM #l));
                    DELETE FROM app.library_file WHERE library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library_live WHERE entry_id IN (SELECT id FROM app.library_entry WHERE library_id IN (SELECT id FROM #l));
                    DELETE FROM app.library_entry WHERE library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library WHERE area_id = @area;
                    DELETE FROM app.area_import_key WHERE area_id = @area;
                    DELETE FROM app.access_role WHERE access_id IN (SELECT id FROM #s);
                    DELETE FROM app.access_grant WHERE access_id IN (SELECT id FROM #s);
                    DELETE FROM app.access WHERE area_id = @area;
                    """, ("@area", area));
        }

        /* -- saving, as the app does it ------------------------------------------------------------------------------------- */

        private static object Entry(Guid id, string kind, int version = 0, string? words = null) => new { entryId = id.ToString(), kind, epoch = 1, @sealed = words ?? Sealed(), version };
        private Task<Reply> SaveAsync(Actor who, Guid library, object[] entries, object[]? reach = null, object[]? remove = null) => PostAsync($"/workspace/library/{library}/entries/save", new { entries, remove, reach }, who);
        /// <summary>Only marks change; that it was taken is part of the ground of the checks after it.</summary>
        private async Task MarksAsync(Guid library, params object[] marks)
        {
            var got = await SaveAsync(lead, library, [], marks);
            if (got.Status != 200) throw new InvalidOperationException($"setup: marks were not taken: {got.Status} {got.Body}");
        }
        private static object Mark(Guid entry, int? reach, DateTimeOffset? until = null, bool? assistant = null) => new { entryId = entry.ToString(), reach, until, assistant };
        private static object FileMark(Guid file, int? reach) => new { fileId = file.ToString(), reach };
        private Task<Reply> UploadAsync(Actor who, Guid library, Guid file, int? reach = null) => SendAsync(HttpMethod.Put, $"/workspace/library/{library}/file/{file}?epoch=1{(reach is null ? "" : $"&reach={reach}")}", who, bytes: RandomNumberGenerator.GetBytes(64));
        private Task<Reply> KeepAsync(Actor who, Guid library, bool keeps, int? seen = null) => PostAsync($"/workspace/library/{library}/rights", new { keeps, seen }, who);

        /// <summary>Switched off as the page does it: asked, told how many, said again. How many it was.</summary>
        private async Task<int> OffAsync(Guid library)
        {
            var got = await KeepAsync(lead, library, false);
            if (got.Status == 200) return 0;
            var count = got.Json.GetProperty("count").GetInt32();
            if ((await KeepAsync(lead, library, false, count)).Status != 200) throw new InvalidOperationException($"setup: not switched off: {got.Status} {got.Body}");
            return count;
        }

        private Task CloseGroupAsync(Guid area) => ExecAsync("UPDATE app.area SET public_level = N'none' WHERE id = @a; UPDATE app.area_epoch SET key_public = NULL WHERE area_id = @a;", ("@a", area));

        /// <summary>A new entry; with a mark whoever leads saves it, because only they open something further than the members.</summary>
        private async Task<Guid> NewAsync(Actor who, Guid library, string kind, params object?[] mark)
        {
            var id = Guid.NewGuid();
            var got = await SaveAsync(mark.Length > 0 ? lead : who, library, [Entry(id, kind)], mark.Length == 0 ? null : [Mark(id, (int?)mark[0], mark.Length > 1 ? (DateTimeOffset?)mark[1] : null, mark.Length > 2 ? (bool?)mark[2] : null)]);
            if (got.Status != 200) throw new InvalidOperationException($"setup: {kind} was not saved: {got.Status} {got.Body}");
            return id;
        }

        /* -- the checks ---------------------------------------------------------------------------------------------------- */

        private Actor lead = null!, writer = null!, reader = null!, pupil = null!, stranger = null!;
        private Guid group, otherClass, openGroup;
        private string place = "", learner = "", other = "", linkProof = "", writingLink = "";

        public async Task RunAsync()
        {
            await StartAsync();
            (lead, writer, reader, pupil, stranger) = (await AccountAsync("lead"), await AccountAsync("writer"), await AccountAsync("reader"), await AccountAsync("pupil"), await AccountAsync("stranger"));
            (group, otherClass, openGroup) = (await AreaAsync("class"), await AreaAsync("other class"), await AreaAsync("open"));
            foreach (var area in new[] { group, openGroup })
            {
                await MemberAsync(lead.Person, area, "admin");
                await MemberAsync(writer.Person, area, "write");
                await MemberAsync(reader.Person, area, "read");
            }
            await MemberAsync(lead.Person, otherClass, "admin");
            var pupils = await PupilsAsync(group);
            await HoldsAsync(pupil.Root, pupils);
            place = await PlaceAsync(group, pupils);
            learner = await PlaceAsync(group, pupils, learns: true);
            other = await PlaceAsync(otherClass, await PupilsAsync(otherClass));
            linkProof = (await LinkAsync(group)).Proof;
            writingLink = (await LinkAsync(group, "write")).Proof;
            await OpenGroupAsync(openGroup);

            await SameAsBeforeAsync();
            await LadderAsync();
            await SyncAsync();
            await RefusalsAsync();
            await PicturesAsync();
            await MovesAsync();
            await ConnectorAsync();
            await SwitchAsync();
            await OldWordsAsync();
            await TwoStepsAsync();
            await SwitchedOffAsync();
            await NamesAsync();
            await OtherWordsAsync();
            await WhoOpensAsync();
            await LiveAsync();
            await WayRoundAsync();
            await WordsOnTheWayAsync();
            await OnItsWayAsync();
            await AtOnceAsync();
        }

        private async Task<Guid> PupilsAsync(Guid area)
        {
            var role = await RoleAsync("group");
            await MemberAsync(role, area, "read");
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, updated_at) VALUES (@a, N'role', N'students', @r, @now);", ("@a", area), ("@r", role), ("@now", now));
            return role;
        }

        private Reader[] Readers(Guid library, bool open = false)
        {
            var workspace = $"/workspace/library/{library}";
            string seat(string token) => $"/seat/{token}/library/{library}";
            var all = new List<Reader>
            {
                new("whoever leads", 0, workspace, lead), new("whoever writes", 0, workspace, writer), new("a member", 1, workspace, reader), new("a stranger with an account", 9, workspace, stranger),
                new("a visitor at the inner address", 9, workspace)
            };
            if (!open) all.AddRange(
            [
                new("a pupil with an account", 2, workspace, pupil), new("a pupil with a place", 2, seat(place), Seat: true), new("a pupil of another class", 9, seat(other), Seat: true), new("an access link", 3, workspace, Link: linkProof),
                new("an access link that writes", 3, workspace, Link: writingLink), new("a member who also has the link", 1, workspace, reader, linkProof)
            ]);
            else all.Add(new("a visitor", 4, $"/library/{library}", Open: true));
            return [.. all];
        }

        /* -- a library that does not keep rights ---------------------------------------------------------------------------- */

        /// <summary>Everything one can ask of a library, by everybody: the answers as one text.</summary>
        private async Task<string> EverythingAsync(Guid closed, Guid open, List<Thing> things, List<Thing> openThings)
        {
            var said = new StringBuilder();
            void Add(string what, Reply got)
            {
                /* The time of the answer itself is the one thing that differs each time. */
                var body = Regex.Replace(got.Body, "\"now\":\"[^\"]*\"", "");
                said.Append(what).Append(' ').Append(got.Status).Append(' ').Append(got.Cache).Append(' ').Append(Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(body)))).Append(' ').Append(body.Length).Append('\n');
            }
            var since = Uri.EscapeDataString(now.AddDays(-1).ToString("O"));
            foreach (var (library, all, isOpen) in new[] { (closed, things, false), (open, openThings, true) })
            {
                foreach (var r in Readers(library, isOpen))
                {
                    var list = r.Open ? "" : "/entries";
                    var way = r.Open ? "/open" : list;
                    foreach (var q in new[] { "", "?light=1", $"?since={since}", $"?since={since}&light=1", $"?ids={string.Join(",", all.Where(t => !t.File).Select(t => t.Id))}", "?kinds=sourcepart,work" }) Add($"{r.Name} {way}{q}", await AskAsync(r, way + q));
                    if (!r.Open) Add($"{r.Name} pick", await PostAsync(r.Base + "/entries/pick", new { ids = all.Where(t => !t.File).Select(t => t.Id.ToString()) }, r.Who, r.Link));
                    if (!r.Open && !r.Seat) { Add($"{r.Name} files", await AskAsync(r, "/files")); foreach (var t in all.Where(t => !t.File)) { Add($"{r.Name} versions {t.Name}", await AskAsync(r, $"/entry/{t.Id}/versions")); Add($"{r.Name} version {t.Name}", await AskAsync(r, $"/entry/{t.Id}/version/1")); } }
                    foreach (var t in all.Where(t => t.File)) Add($"{r.Name} file {t.Name}", await AskAsync(r, $"/file/{t.Id}{(r.Open ? "/sealed" : "")}"));
                }
            }
            foreach (var who in new[] { lead, writer, reader, pupil, stranger, null }) Add("list", await GetAsync("/workspace/libraries", who));
            Add("list link", await GetAsync("/workspace/libraries", null, linkProof));
            foreach (var token in new[] { place, learner, other }) { Add("place list", await GetAsync($"/seat/{token}/libraries")); Add("place row", await GetAsync($"/seat/{token}/library/{closed}")); }
            foreach (var who in new[] { lead, reader, stranger, null }) Add("where", await GetAsync($"/library/where?ids={string.Join(",", things.Concat(openThings).Where(t => !t.File).Select(t => t.Id))}", who));
            return said.ToString();
        }

        /// <summary>The first lines that differ, for the message of a check.</summary>
        private static string Differs(string a, string b)
        {
            string[] x = a.Split('\n'), y = b.Split('\n');
            var lines = Enumerable.Range(0, Math.Max(x.Length, y.Length)).Where(i => x.ElementAtOrDefault(i) != y.ElementAtOrDefault(i)).ToList();
            return lines.Count == 0 ? "" : $"— {lines.Count} of {x.Length} differ: {string.Join(" | ", lines.Take(4).Select(i => $"{x.ElementAtOrDefault(i)} → {y.ElementAtOrDefault(i)}"))}";
        }

        private async Task SameAsBeforeAsync()
        {
            Guid closed = await LibraryAsync(group), open = await LibraryAsync(openGroup);
            async Task<List<Thing>> FillAsync(Guid library)
            {
                var out_ = new List<Thing>();
                foreach (var kind in new[] { "work", "quote", "sourcetext", "sourcepart", "trash", "importlog" })
                {
                    var id = await NewAsync(writer, library, kind);
                    if ((await SaveAsync(writer, library, [Entry(id, kind, 1)])).Status != 200) throw new InvalidOperationException("setup: no second version");
                    out_.Add(new Thing(kind, id, 4));
                }
                var file = Guid.NewGuid();
                if ((await UploadAsync(writer, library, file)).Status != 200) throw new InvalidOperationException("setup: no file");
                out_.Add(new Thing("file", file, 4, true));
                return out_;
            }
            List<Thing> things = await FillAsync(closed), openThings = await FillAsync(open);
            /* The same body from an app that knows nothing of marks went in above: old app, new service. */
            var with = await EverythingAsync(closed, open, things, openThings);
            check(with.Contains("a visitor /open 200") && Regex.IsMatch(with, "a pupil with a place file file 200 [^\n]*max-age=86400") && with.Contains("an access link file file 200"), $"a library that does not keep rights gives texts and files to all its readers, kept for a day {string.Join(" | ", with.Split('\n').Where(l => l.Contains(" file ")).Take(20))}");

            if (await CountAsync("SELECT (SELECT COUNT(*) FROM app.library_guard) + (SELECT COUNT(*) FROM app.library_reach);") > 0) { Console.WriteLine("RightsReachChecks: this database holds marks of 0172 — the checks without the script are left out."); return; }
            var row = await ScalarAsync("SELECT checksum FROM app.schema_version WHERE name = N'0172_sources.sql';");
            async Task UpAsync() { foreach (var batch in Regex.Split(Source("Sql/0172_sources.sql"), @"^GO\s*$", RegexOptions.Multiline)) if (batch.Trim().Length > 0) await ExecAsync(batch); }
            try
            {
                await ExecAsync(Source("Sql/down/0172_sources_down.sql"));
                Schema.ForgetRights();
                check(await CountAsync("SELECT COUNT(*) FROM app.schema_version WHERE name LIKE N'0172%';") == 0 && await ScalarAsync("SELECT OBJECT_ID(N'app.library_reach', N'U');") is DBNull, "0172 taken back: the tables are gone and migrate knows that it has to run again");
                var without = await EverythingAsync(closed, open, things, openThings);
                check(without == with, $"without 0172 everybody gets, byte for byte, the same answers as with it {Differs(with, without)}");
                check((await GetAsync("/workspace/library/features", lead)).Json is var f && f.TryGetProperty("rights", out var no) && !no.GetBoolean(), "without 0172 the service says that it knows no marks");
                var id = Guid.NewGuid();
                var refused = await SaveAsync(writer, closed, [Entry(id, "sourcepart")], [Mark(id, 0)]);
                check(refused.Verdict == "migration" && await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id = @id;", ("@id", id)) == 0, "without 0172 a save with marks is refused whole, nothing of it is written");
                check((await UploadAsync(writer, closed, Guid.NewGuid(), 0)).Verdict == "migration" && (await KeepAsync(lead, closed, true)).Verdict == "migration", "without 0172 neither a file with a mark nor the switch");
                check((await GetAsync($"/workspace/library/{closed}/rights", lead)).Json.GetProperty("known").GetBoolean() == false, "without 0172 the page is told that the service does not know");
                check((await SaveAsync(writer, closed, [Entry(things[3].Id, "sourcepart", 2)])).Status == 200 && (await SaveAsync(writer, closed, [Entry(things[3].Id, "sourcepart", 3)])).Status == 200, "without 0172 saving goes on");
                with = await EverythingAsync(closed, open, things, openThings);
            }
            finally
            {
                await UpAsync();
                if (row is not null and not DBNull) await ExecAsync("INSERT INTO app.schema_version (name, checksum, applied_at) VALUES (N'0172_sources.sql', @c, @now);", ("@c", row), ("@now", now));
            }
            await UpAsync();
            var again = await EverythingAsync(closed, open, things, openThings);
            check(again == with, $"0172 again, twice, without a restart: the same answers {Differs(with, again)}");
            check((await GetAsync("/workspace/library/features", lead)).Json.GetProperty("rights").GetBoolean(), "after 0172 the service says that it knows the marks");

            /* A mark in a library that does not keep rights changes nothing for anybody: it only waits. */
            await MarksAsync(closed, Mark(things[0].Id, 0), Mark(things[3].Id, 0), FileMark(things[6].Id, 0));
            var marked = await EverythingAsync(closed, open, things, openThings);
            check(await CountAsync("SELECT COUNT(*) FROM app.library_reach;") == 3 && marked == with, $"marks without the switch: the same answers {Differs(with, marked)}");
            var lost = "";
            try { await ExecAsync(Source("Sql/down/0172_sources_down.sql")); } catch (SqlException e) { lost = e.Message; }
            check(lost.Length > 0 && await CountAsync("SELECT COUNT(*) FROM app.library_reach;") == 3, "the down script refuses while marks would be lost");
            await ExecAsync("DELETE FROM app.library_reach;");
        }

        /* -- who gets what -------------------------------------------------------------------------------------------------- */

        private async Task LadderAsync()
        {
            foreach (var open in new[] { false, true })
            {
                var library = await LibraryAsync(open ? openGroup : group);
                var things = new List<Thing>
                {
                    new("a description", await NewAsync(writer, library, "work"), 4), new("a quotation", await NewAsync(writer, library, "quote"), 4), new("a text nobody said a word about", await NewAsync(writer, library, "sourcepart"), 0),
                    new("the trash", await NewAsync(writer, library, "trash"), 0), new("a record of an import", await NewAsync(writer, library, "importlog"), 0)
                };
                var marks = new List<object>();
                async Task AddAsync(string name, string kind, int reach, int? goes = null, DateTimeOffset? until = null)
                {
                    var id = await NewAsync(writer, library, kind);
                    marks.Add(Mark(id, reach, until));
                    things.Add(new(name, id, goes ?? reach, OldHeld: true));
                }
                foreach (var kind in new[] { "sourcepart", "wording", "lit_text", "figures" })
                    for (var reach = 0; reach <= 4; reach++) await AddAsync($"{kind} for {reach}", kind, reach);
                await AddAsync("a text whose permission ended", "sourcepart", 4, 0, now.AddDays(-1));
                await AddAsync("a text whose permission still runs", "sourcepart", 4, 4, now.AddDays(30));
                await AddAsync("a description somebody closed", "work", 0);
                await AddAsync("a description that goes to members", "work", 1);
                foreach (var t in things.ToList())
                {
                    var kind = (string)(await ScalarAsync("SELECT kind FROM app.library_entry WHERE id = @id;", ("@id", t.Id)))!;
                    if ((await SaveAsync(writer, library, [Entry(t.Id, kind, 1)])).Status != 200) throw new InvalidOperationException("setup: no second version");
                }
                /* It was a whole text once and is a description now: the words are still in its first version. */
                var was = await NewAsync(writer, library, "sourcepart");
                await SaveAsync(writer, library, [Entry(was, "work", 1)]);
                foreach (var reach in new int?[] { null, 0, 1, 2, 3, 4 })
                {
                    var file = Guid.NewGuid();
                    if ((await UploadAsync(writer, library, file)).Status != 200) throw new InvalidOperationException("setup: no file");
                    if (reach is not null) marks.Add(FileMark(file, reach));
                    things.Add(new(reach is null ? "a picture nobody said a word about" : $"a file for {reach}", file, reach ?? 0, true));
                }

                await MarksAsync(library, [.. marks]);

                var on = await KeepAsync(lead, library, true);
                check(on.Status == 200 && on.Json.GetProperty("keeps").GetBoolean(), $"{(open ? "public" : "closed")} group: whoever leads switches it on");
                foreach (var r in Readers(library, open)) await AskedByAsync(r, things, was);

                if (!open) await PlacesAsync(library, things);
                else
                {
                    var ids = string.Join(",", things.Where(t => !t.File).Select(t => t.Id));
                    foreach (var (name, who, level) in new[] { ("a visitor", (Actor?)null, 4), ("a stranger", stranger, 4), ("a member", reader, 1), ("whoever writes", writer, 0) })
                    {
                        var found = await GetAsync($"/library/where?ids={ids}", who);
                        var wrong = things.Where(t => !t.File && found.Has(t.Id) != t.Reach >= level).Select(t => t.Name).ToList();
                        check(found.Status == 200 && wrong.Count == 0, $"where: {name} is told of what goes to them and of nothing else {string.Join(", ", wrong)}");
                    }
                }
            }
        }

        /// <summary>Text, single entry, light, by kind, picked, earlier version, files, one file — each as the marks say, and a no like for something that does not exist.</summary>
        private async Task AskedByAsync(Reader r, List<Thing> things, Guid was)
        {
            var may = (Thing t) => r.Level < 9 && t.Reach >= r.Level;
            var entries = things.Where(t => !t.File).ToList();
            var way = r.Open ? "/open" : "/entries";
            string Ids_(IEnumerable<Thing> some) => string.Join(",", some.Select(t => t.Id));
            foreach (var (q, name) in new[] { ("", "all"), ("?light=1", "light"), ($"?ids={Ids_(entries)}", "by id") })
            {
                var got = await AskAsync(r, way + q);
                if (r.Level == 9) { check(got.Status is 401 or 403 or 404, $"{r.Name}: nothing at all ({name}: {got.Status})"); continue; }
                var wrong = entries.Where(t => got.Has(t.Id) != may(t)).Select(t => t.Name).ToList();
                check(got.Status == 200 && wrong.Count == 0, $"{r.Name}, {name}: exactly what goes to them {string.Join(", ", wrong)}");
            }
            if (!r.Open)
            {
                var got = await PostAsync(r.Base + "/entries/pick", new { ids = entries.Select(t => t.Id.ToString()) }, r.Who, r.Link);
                var wrong = entries.Where(t => got.Has(t.Id) != may(t)).Select(t => t.Name).ToList();
                check(r.Level == 9 ? got.Status is 401 or 403 or 404 : got.Status == 200 && wrong.Count == 0, $"{r.Name}, picked: exactly what goes to them {got.Status} {string.Join(", ", wrong)}");
            }

            var nothing = await AskAsync(r, $"/file/{Guid.NewGuid()}{(r.Open ? "/sealed" : "")}");
            foreach (var t in things.Where(t => t.File))
            {
                var got = await AskAsync(r, $"/file/{t.Id}{(r.Open ? "/sealed" : "")}");
                check(may(t) ? got.Status == 200 && got.Bytes.Length == 64 : got.Status == nothing.Status && got.Body == nothing.Body, $"{r.Name}, {t.Name}: {(may(t) ? "comes" : "as if there were none")} ({got.Status})");
                if (may(t) && r.Level > 0) check(got.Cache.Contains("no-cache") && !got.Cache.Contains("max-age"), $"{r.Name}, {t.Name}: asked for every time ({got.Cache})");
            }
            if (r.Open || r.Seat) return;

            var files = await AskAsync(r, "/files");
            check(r.Level == 9 ? files.Status is 401 or 403 or 404 : files.Status == 200 && things.Where(t => t.File).All(t => files.Has(t.Id) == may(t)), $"{r.Name}: the list of files names only theirs");
            var none = await AskAsync(r, $"/entry/{Guid.NewGuid()}/versions");
            var noOne = await AskAsync(r, $"/entry/{Guid.NewGuid()}/version/1");
            foreach (var t in entries)
            {
                Reply all = await AskAsync(r, $"/entry/{t.Id}/versions"), one = await AskAsync(r, $"/entry/{t.Id}/version/1");
                /* The mark speaks about the words of today: of a whole text, and of anything somebody marked, the earlier ones are for whoever writes. */
                if (may(t) && r.Level > 0 && t.OldHeld)
                {
                    if (all.Status != 200 || all.Json.GetProperty("versions").GetArrayLength() != 0 || one.Status != 404 || one.Json.TryGetProperty("sealed", out _)) check(false, $"{r.Name}, {t.Name}: today's words come, the earlier ones do not ({all.Status} {all.Body}, {one.Status})");
                }
                else if (may(t)) { if (all.Status != 200 || one.Status != 200) check(false, $"{r.Name}, {t.Name}: the earlier version comes ({all.Status}, {one.Status})"); }
                else if (all.Status != none.Status || all.Body != none.Body || one.Status != noOne.Status || one.Body != noOne.Body) check(false, $"{r.Name}, {t.Name}: no earlier version, as if there were no such entry ({all.Status} {all.Body}, {one.Status} {one.Body})");
            }
            check(true, $"{r.Name}: earlier versions of descriptions nobody marked, and of nothing else, {entries.Count} asked");
            if (r.Level is 0 or 9) return;
            Reply before = await AskAsync(r, $"/entry/{was}/version/1"), today = await AskAsync(r, $"/entries?ids={was}");
            check(before.Status == 404 && today.Has(was) && (await AskAsync(r, $"/entry/{was}/versions")).Json.GetProperty("versions").GetArrayLength() == 0, $"{r.Name}: what was a whole text once stays closed, although the entry is a description today ({before.Status}, {today.Status})");
        }

        /// <summary>A place only for learning reads a library of sources by id only; there the marks decide, not whoever knows the id.</summary>
        private async Task PlacesAsync(Guid library, List<Thing> things)
        {
            var entries = things.Where(t => !t.File).ToList();
            var got = await GetAsync($"/seat/{learner}/library/{library}/entries?ids={string.Join(",", entries.Select(t => t.Id))}");
            var wrong = entries.Where(t => got.Has(t.Id) != t.Reach >= 2).Select(t => t.Name).ToList();
            check(got.Status == 200 && wrong.Count == 0, $"a place only for learning, by id: what goes to a class, never a chapter it only knows the id of {string.Join(", ", wrong)}");
            var picked = await PostAsync($"/seat/{learner}/library/{library}/entries/pick", new { ids = entries.Select(t => t.Id.ToString()) });
            check(picked.Status == 200 && entries.All(t => picked.Has(t.Id) == t.Reach >= 2), "a place only for learning, picked: the same");
            var row = (await GetAsync($"/seat/{learner}/library/{library}")).Json;
            var shown = row.TryGetProperty("library", out var inner) ? inner : row;
            check(shown.GetProperty("entries").GetInt32() == entries.Count(t => t.Reach >= 2) + 1, $"a place is told a number that fits what it gets ({shown.GetProperty("entries").GetInt32()})");
            foreach (var (name, who, link, level) in new[] { ("a member", reader, null, 1), ("a pupil", pupil, null, 2), ("whoever writes", writer, null, 0), ("a link", (Actor?)null, linkProof, 3) })
            {
                var mine = (await GetAsync("/workspace/libraries", who, link)).Json.GetProperty("libraries").EnumerateArray().Single(l => Guid.Parse(l.GetProperty("libraryId").GetString()!) == library).GetProperty("entries").GetInt32();
                check(mine == entries.Count(t => t.Reach >= level) + 1, $"the list of libraries tells {name} a number that fits what they get ({mine})");
            }
        }

        /* -- what the devices keep ------------------------------------------------------------------------------------------ */

        /// <summary>An app keeps a copy and asks what changed. What no longer goes to it leaves the copy; what never went to it is not named.</summary>
        private async Task SyncAsync()
        {
            var library = await LibraryAsync(group);
            Guid text = await NewAsync(writer, library, "sourcepart"), work = await NewAsync(writer, library, "work");
            Reader member = new("a member", 1, $"/workspace/library/{library}", reader), seat = new("a pupil", 2, $"/seat/{place}/library/{library}", Seat: true);
            /* The service looks two seconds further back than it is asked, so the checks ask two seconds later. */
            async Task<JsonElement?> SinceAsync(Reader r, DateTimeOffset at, Guid id)
            {
                var got = await AskAsync(r, $"/entries?since={Uri.EscapeDataString(at.AddSeconds(2).ToString("O"))}");
                return got.Json.GetProperty("entries").EnumerateArray().Where(e => Guid.Parse(e.GetProperty("entryId").GetString()!) == id).Select(e => (JsonElement?)e).SingleOrDefault();
            }
            static bool Gone(JsonElement? e) => e is { } x && x.GetProperty("deletedAt").ValueKind == JsonValueKind.String && x.GetProperty("sealed").ValueKind == JsonValueKind.Null;
            static bool There(JsonElement? e) => e is { } x && x.GetProperty("deletedAt").ValueKind == JsonValueKind.Null && x.GetProperty("sealed").ValueKind == JsonValueKind.String;
            async Task<DateTimeOffset> TickAsync() { await Task.Delay(30); var at = DateTimeOffset.UtcNow; await Task.Delay(30); return at; }

            var at = await TickAsync();
            await KeepAsync(lead, library, true);
            check(Gone(await SinceAsync(member, at, text)) && Gone(await SinceAsync(seat, at, text)) && await SinceAsync(member, at, work) is null, "switched on: the text leaves the copies on the devices, the description is not even asked for");
            at = await TickAsync();
            check(await SinceAsync(member, at, text) is null, "and it is said once, not every time");
            await MarksAsync(library, Mark(text, 1));
            check(There(await SinceAsync(member, at, text)) && Gone(await SinceAsync(seat, at, text)), "wider for members: it comes back to them, the class is told again that it is gone");
            at = await TickAsync();
            await MarksAsync(library, Mark(text, 0));
            check(Gone(await SinceAsync(member, at, text)), "narrower again: it leaves the copies");
            at = await TickAsync();
            await MarksAsync(library, Mark(text, 0));
            check(await SinceAsync(member, at, text) is null, "said again the same: nobody asks anew");
            var secret = await NewAsync(writer, library, "sourcepart", 0);
            check(await SinceAsync(member, at, secret) is null && await SinceAsync(seat, at, secret) is null, "a text that never went to them is not named, not even as gone");
            var forMembers = await NewAsync(writer, library, "sourcepart", 1);
            at = await TickAsync();
            await MarksAsync(library, Mark(forMembers, 0));
            check(Gone(await SinceAsync(member, at, forMembers)) && await SinceAsync(seat, at, forMembers) is null, "one that only members had: they are told it is gone, the class is not");
            at = await TickAsync();
            var ends = await NewAsync(writer, library, "sourcepart", 2, DateTimeOffset.UtcNow.AddSeconds(5));
            check(There(await SinceAsync(seat, at, ends)), "a permission that runs: it comes");
            at = await TickAsync();
            await Task.Delay(5200);
            check(Gone(await SinceAsync(seat, at, ends)), "it ended by itself: the text leaves the copies without anybody saving anything");
            at = await TickAsync();
            await OffAsync(library);
            check(There(await SinceAsync(member, at, text)) && There(await SinceAsync(seat, at, secret)), "switched off: what was withheld comes back to the devices");
            await SaveAsync(writer, library, [], null, [new { entryId = text.ToString(), version = 1 }]);
            await KeepAsync(lead, library, true);
            check(await CountAsync("SELECT COUNT(*) FROM app.library_reach WHERE entry_id = @e;", ("@e", text)) == 1 && Gone(await SinceAsync(member, now.AddDays(-1), text)), "an entry in the trash stays gone, and its mark waits for the day it is taken back");
        }

        /* -- what may not come in -------------------------------------------------------------------------------------------- */

        private async Task RefusalsAsync()
        {
            Guid open = await LibraryAsync(openGroup), closed = await LibraryAsync(group);
            var there = await NewAsync(writer, open, "sourcepart");
            int[] no = [(await KeepAsync(writer, open, true)).Status, (await KeepAsync(reader, open, true)).Status, (await KeepAsync(stranger, open, true)).Status];
            check(no.All(s => s is 403 or 404), $"only whoever leads switches it on ({string.Join(", ", no)})");
            await KeepAsync(lead, open, true);
            await KeepAsync(lead, closed, true);

            async Task<bool> NotSavedAsync(Task<Reply> asked, Guid id) { var got = await asked; return got.Verdict == "rights" && await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id = @id AND library_id = @l;", ("@id", id), ("@l", open)) == 0; }
            foreach (var kind in new[] { "sourcepart", "wording", "lit_text", "figures" })
            {
                Guid a = Guid.NewGuid(), b = Guid.NewGuid(), c = Guid.NewGuid(), d = Guid.NewGuid();
                check(await NotSavedAsync(SaveAsync(writer, open, [Entry(a, kind)]), a) && await NotSavedAsync(SaveAsync(writer, open, [Entry(b, kind)], [Mark(b, 3)]), b)
                    && await NotSavedAsync(SendAsync(HttpMethod.Put, $"/workspace/library/{open}/entry/{c}", writer, new { kind, epoch = 1, @sealed = Sealed(), version = 0 }), c), $"{kind} into a public group without the word that everybody may read it: refused, together and alone, and nothing of it is written");
                check((await SaveAsync(lead, open, [Entry(d, kind)], [Mark(d, 4)])).Status == 200 && (await SaveAsync(writer, closed, [Entry(a, kind)])).Status == 200, $"{kind} with the word goes in; into a closed group it goes without one, and only the writers read it");
            }
            check((await SaveAsync(writer, open, [Entry(Guid.NewGuid(), "work"), Entry(Guid.NewGuid(), "quote")])).Status == 200, "descriptions and quotations go in as ever");
            check((await SaveAsync(writer, open, [Entry(there, "sourcepart", 1)])).Status == 200, "a text that lay there before may still be corrected");
            var turned = await NewAsync(writer, open, "work");
            check((await SaveAsync(writer, open, [Entry(turned, "sourcepart", 1)])).Verdict == "rights", "a description that becomes a whole text is a text that arrives");
            check((await UploadAsync(writer, open, Guid.NewGuid())).Verdict == "rights" && (await UploadAsync(writer, open, Guid.NewGuid(), 2)).Verdict == "rights" && (await UploadAsync(lead, open, Guid.NewGuid(), 4)).Status == 200 && (await UploadAsync(writer, closed, Guid.NewGuid())).Status == 200,
                "a file into a public group: only with the word that everybody may have it");
            check((await SaveAsync(writer, open, [], [Mark(Guid.NewGuid(), 4)])).Status == 400 && (await SaveAsync(writer, open, [], [Mark((Guid)(await ScalarAsync("SELECT TOP 1 id FROM app.library_entry WHERE library_id = @l;", ("@l", closed)))!, 4)])).Status == 400, "a mark for something of another library is refused");
            no = [(await SaveAsync(reader, closed, [], [Mark(there, 4)])).Status, (await SaveAsync(pupil, closed, [], [Mark(there, 4)])).Status, (await PostAsync($"/workspace/library/{closed}/entries/save", new { entries = Array.Empty<object>(), reach = new[] { Mark(there, 4) } }, null, writingLink)).Status];
            check(no.All(s => s is 401 or 403 or 404), $"whoever only reads widens nothing, and no link does ({string.Join(", ", no)})");

            /* Several libraries in one save: one of them says no, nothing is written anywhere. */
            Guid x = Guid.NewGuid(), y = Guid.NewGuid();
            object Parts(object[]? reach) => new { parts = new object[] { new { library = closed.ToString(), entries = new[] { Entry(x, "sourcepart") } }, new { library = open.ToString(), entries = new[] { Entry(y, "sourcepart") }, reach } } };
            var together = await PostAsync("/workspace/library/save-together", Parts(null), writer);
            check(together.Verdict == "rights" && await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id IN (@x, @y);", ("@x", x), ("@y", y)) == 0, $"several libraries at once: one no, and nothing is written in any ({together.Status})");
            check((await PostAsync("/workspace/library/save-together", Parts([Mark(y, 4)]), lead)).Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.library_reach WHERE entry_id = @y AND reach = 4;", ("@y", y)) == 1, "with the mark all of it goes in");

            /* Opening the group. */
            var key = new { level = "read", key = Base64Url.Encode(RandomNumberGenerator.GetBytes(32)) };
            var opening = await PostAsync($"/workspace/area/{group}/public", key, lead);
            check(opening.Verdict == "rights" && await CountAsync("SELECT COUNT(*) FROM app.area_epoch WHERE area_id = @a AND key_public IS NOT NULL;", ("@a", group)) == 0, $"a group whose library keeps rights is not opened to everybody while texts in it are not for everybody ({opening.Status} {opening.Body})");
            var later = await AreaAsync("later");
            await MemberAsync(lead.Person, later, "admin");
            await OpenGroupAsync(later);
            var unruled = await LibraryAsync(later, ruled: false);
            await ExecAsync("INSERT INTO app.library_entry (id, library_id, kind, sealed, epoch, version, created_at, updated_at) VALUES (NEWID(), @l, N'sourcepart', @b, 1, 1, @now, @now);", ("@l", unruled), ("@b", Blob), ("@now", now));
            await KeepAsync(lead, unruled, true);
            check((await PostAsync($"/workspace/library/{unruled}/area-rule", new { }, lead)).Verdict == "rights", "nor is the library itself confirmed as public");
        }

        /* -- the pictures of a text, in a public group ------------------------------------------------------------------- */

        private async Task PicturesAsync()
        {
            var library = await LibraryAsync(openGroup);
            Guid shown = await NewAsync(writer, library, "figures", 4), silent = await NewAsync(writer, library, "figures"), forClass = await NewAsync(writer, library, "figures"), free = Guid.NewGuid(), kept = Guid.NewGuid();
            await MarksAsync(library, Mark(forClass, 2));
            if ((await UploadAsync(lead, library, free, 4)).Status != 200 || (await UploadAsync(writer, library, kept)).Status != 200) throw new InvalidOperationException("setup: no picture");
            Reader visitor = new("a visitor", 4, $"/library/{library}", Open: true), member = new("a member", 1, $"/workspace/library/{library}", reader);
            var record = await NewAsync(writer, library, "rights");
            foreach (var q in new[] { "", "?light=1", $"?ids={record}", "?kinds=rights" }) check(!(await AskAsync(visitor, "/open" + q)).Has(record), $"who gave a permission is told to members, never to a visitor ({q})");
            check((await AskAsync(member, "/entries")).Has(record), "… and a member reads the record");
            string Since(DateTimeOffset at) => $"?since={Uri.EscapeDataString(at.AddSeconds(2).ToString("O"))}";
            string[] ways() => ["", "?light=1", $"?ids={shown},{silent},{forClass}", "?kinds=figures", Since(now.AddDays(-1))];
            async Task<JsonElement?> OneAsync(string query, Guid id) => (await AskAsync(visitor, "/open" + query)).Json.GetProperty("entries").EnumerateArray().Where(e => Guid.Parse(e.GetProperty("entryId").GetString()!) == id).Select(e => (JsonElement?)e).SingleOrDefault();
            static bool Whole(JsonElement? e) => e is { } x && x.GetProperty("sealed").ValueKind == JsonValueKind.String && x.GetProperty("deletedAt").ValueKind == JsonValueKind.Null;
            static bool Gone(JsonElement? e) => e is { } x && x.GetProperty("sealed").ValueKind == JsonValueKind.Null && x.GetProperty("deletedAt").ValueKind == JsonValueKind.String;
            async Task<bool> NoneAsync() { foreach (var q in ways()) { var got = await AskAsync(visitor, "/open" + q); if (got.Status != 200 || got.Has(shown) || got.Has(silent) || got.Has(forClass)) return false; } return true; }
            async Task<bool> KeepsSaidAsync(Reader r, string way) => (await AskAsync(r, way)).Json.TryGetProperty("keeps", out var k) && k.ValueKind == JsonValueKind.True;

            check(await NoneAsync(), "pictures in a public library that keeps no rights: a visitor is not told of them, whatever a mark says");
            check((await AskAsync(member, "/entries")).Has(shown) && (await AskAsync(member, "/entries")).Has(silent) && !await KeepsSaidAsync(member, "/entries") && !await KeepsSaidAsync(visitor, "/open"), "a member gets them there as ever, and nobody is told that rights are kept");

            var at = DateTimeOffset.UtcNow;
            await KeepAsync(lead, library, true);
            foreach (var q in ways()) check(Whole(await OneAsync(q, shown)) && await OneAsync(q, silent) is null && await OneAsync(q, forClass) is null, $"it keeps rights: a visitor gets the pictures of the text everybody may have, and is not told of the others, not even as gone ({q})");
            check((await AskAsync(visitor, $"/file/{free}/sealed")).Status == 200 && (await AskAsync(visitor, $"/file/{kept}/sealed")).Status == 404, "the entry names both pictures; only the one with its own word comes");
            var mine = await AskAsync(member, "/entries");
            check(mine.Has(shown) && mine.Has(forClass) && !mine.Has(silent) && (await AskAsync(member, $"/file/{kept}")).Status == 404 && await KeepsSaidAsync(member, "/entries") && await KeepsSaidAsync(visitor, "/open") && await KeepsSaidAsync(new("whoever writes", 0, member.Base, writer), "/entries"), "a member gets what goes to members; all of them are told that rights are kept, also whoever writes: their prints follow the records");
            check(mine.Body.EndsWith("]}", StringComparison.Ordinal), "the rows are the last thing in the answer: the app reads a long list in pieces");

            await Task.Delay(30);
            at = DateTimeOffset.UtcNow;
            await Task.Delay(30);
            await MarksAsync(library, Mark(shown, 1), Mark(forClass, 1));
            check(Gone(await OneAsync(Since(at), shown)) && await OneAsync(Since(at), forClass) is null && await OneAsync("", shown) is null, "taken back: whoever had them learns that they are gone, and hears nothing of the others");
            await MarksAsync(library, Mark(shown, 4));
            await Task.Delay(30);
            at = DateTimeOffset.UtcNow;
            await Task.Delay(30);
            await CloseGroupAsync(openGroup);
            await OffAsync(library);
            await OpenGroupAsync(openGroup);
            check(await OneAsync("", shown) is null && Gone(await OneAsync(Since(at), shown)) && await OneAsync(Since(at), silent) is null, $"switched off: no visitor gets pictures any more, and the copies of those who had them are told");

            /* A group is opened later. */
            var later = await AreaAsync("pictures later");
            foreach (var (who, how) in new[] { (lead, "admin"), (writer, "write") }) await MemberAsync(who.Person, later, how);
            var there = await LibraryAsync(later);
            await KeepAsync(lead, there, true);
            Guid entry = await NewAsync(writer, there, "figures", 4), picture = Guid.NewGuid();
            await UploadAsync(writer, there, picture);
            Task<Reply> OpenAsync() => PostAsync($"/workspace/area/{later}/public", new { level = "read", key = Base64Url.Encode(RandomNumberGenerator.GetBytes(32)) }, lead);
            var opening = await OpenAsync();
            check(opening.Verdict == "rights" && opening.Json.GetProperty("count").GetInt32() == 1, $"one picture without a word of its own keeps the group closed, although its text may go to everybody ({opening.Status} {opening.Body})");
            await MarksAsync(there, FileMark(picture, 4), Mark(entry, 2));
            check((await OpenAsync()).Verdict == "rights", "and so does the entry that names the pictures");
            await MarksAsync(there, Mark(entry, 4));
            var opened = await OpenAsync();
            /* The next question of the service is another one: who answers for the data of a public group. */
            check(opened.Status == 409 && opened.Verdict != "rights", $"with both words the rights stand in the way no more ({opened.Status} {opened.Body})");
            await OpenGroupAsync(later);
            Reader anybody = new("a visitor", 4, $"/library/{there}", Open: true);
            check((await AskAsync(anybody, "/open")).Has(entry) && (await AskAsync(anybody, $"/file/{picture}/sealed")).Status == 200, "and then everybody gets both");
        }

        /* -- moving ----------------------------------------------------------------------------------------------------------- */

        private async Task MovesAsync()
        {
            var personal = await AreaAsync("mine", lead.Person);
            await MemberAsync(lead.Person, personal, "admin");
            Guid from = await LibraryAsync(group), plain = await LibraryAsync(group), keeps = await LibraryAsync(group), open = await LibraryAsync(openGroup), openKeeps = await LibraryAsync(openGroup), mine = await LibraryAsync(personal);
            foreach (var one in new[] { from, keeps, openKeeps }) await KeepAsync(lead, one, true);
            Task<Reply> MoveAsync(Guid id, Guid to, string kind) => PostAsync($"/workspace/library/{from}/entry/{id}/move", new { toLibrary = to.ToString(), kind, epoch = 1, @sealed = Sealed(), version = 1, again = true }, lead);
            Task<Reply> TogetherAsync(Guid to, params Guid[] ids) => PostAsync("/workspace/library/move-together", new { moves = ids.Select(i => new { entryId = i.ToString(), from = from.ToString(), to = to.ToString(), version = 1 }) }, lead);
            async Task<bool> IsAt(Guid id, Guid library) => await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id = @id AND library_id = @l;", ("@id", id), ("@l", library)) == 1;

            foreach (var together in new[] { false, true })
            {
                async Task<string> TryAsync(int? reach, Guid to, string kind = "sourcepart")
                {
                    var id = reach is null ? await NewAsync(writer, from, kind) : await NewAsync(writer, from, kind, reach);
                    var sameGroup = to == plain || to == keeps;
                    var got = together ? await TogetherAsync(to, id) : await MoveAsync(id, to, kind);
                    if (together && !sameGroup) return got.Status == 200 ? "went" : "other group";
                    var went = await IsAt(id, to);
                    if (went && await CountAsync("SELECT COUNT(*) FROM app.library_reach WHERE entry_id = @id;", ("@id", id)) != (reach is null && kind == "work" ? 0 : 1)) return "lost its mark";
                    return got.Status == 200 && went ? "went" : got.Verdict == "rights" && await IsAt(id, from) ? "no" : $"{got.Status} {got.Body}";
                }
                var how = together ? "together" : "alone";
                var said = new[] { await TryAsync(null, plain), await TryAsync(2, plain), await TryAsync(3, plain), await TryAsync(null, plain, "work"), await TryAsync(null, keeps), await TryAsync(0, keeps) };
                check(said.SequenceEqual(["no", "no", "went", "went", "went", "went"]), $"moved {how}: into a library that does not keep rights only what a link may have; into one that does, with its mark ({string.Join(", ", said)})");
                if (together) continue;
                var far = new[] { await TryAsync(3, open), await TryAsync(4, open), await TryAsync(3, openKeeps), await TryAsync(4, openKeeps), await TryAsync(null, mine) };
                check(far.SequenceEqual(["no", "went", "no", "went", "went"]), $"moved {how}: into a public group only what everybody may have; to oneself always ({string.Join(", ", far)})");
            }

            /* What was here before it moved away: its earlier versions keep the same rule. */
            var gone = await NewAsync(writer, from, "sourcepart", 0);
            await MoveAsync(gone, keeps, "sourcepart");
            var left = await GetAsync($"/workspace/library/{from}/entry/{gone}/versions", reader);
            check(left.Status == 404 && (await GetAsync($"/workspace/library/{from}/entry/{gone}/version/1", reader)).Status == 404 && (await GetAsync($"/workspace/library/{from}/entry/{gone}/versions", writer)).Status == 200, $"what moved away: whoever reads gets no old version of it either ({left.Status})");
        }

        /* -- the connector --------------------------------------------------------------------------------------------------- */

        private async Task ConnectorAsync()
        {
            Guid library = await LibraryAsync(group), free = await LibraryAsync(group);
            Guid work = await NewAsync(writer, library, "work"), closedWork = await NewAsync(writer, library, "work", null, null, false), part = await NewAsync(writer, library, "sourcepart", 4), textOpen = await NewAsync(writer, library, "sourcetext", null, null, true),
                textSilent = await NewAsync(writer, library, "sourcetext"), textEnded = await NewAsync(writer, library, "sourcetext", null, now.AddDays(-1), true), freeText = await NewAsync(writer, free, "sourcetext"), freePart = await NewAsync(writer, free, "sourcepart");

            var (link, secret, c) = (Guid.NewGuid(), Token.NewSecret(), RandomNumberGenerator.GetBytes(32));
            await ExecAsync("""
                INSERT INTO app.ai_access (id, area_id, account_id, token_sha256, created_at, expires_at, uses, whole_area, key_wrapped, key_id, epoch, key_sealed, token_sealed)
                VALUES (@id, @area, @account, @hash, @now, DATEADD(day, 30, @now), 0, 0, @wrapped, @key, 1, @b, @b);
                """, ("@id", link), ("@area", group), ("@account", lead.Account), ("@hash", Token.HashSecret(secret)), ("@now", now), ("@wrapped", Crypto.Seal(AiAccess.LinkKey(secret, link), AiAccess.WrapAad(link), c)), ("@key", Crypto.KeyId(c)), ("@b", new byte[64]));
            async Task CopyAsync(Guid of, (Guid Id, string Kind)[] entries, Guid[] texts)
            {
                var json = JsonSerializer.SerializeToUtf8Bytes(new
                {
                    v = 1, library = Ids.ToText(of), entries = entries.Select(e => new { id = Ids.ToText(e.Id), kind = e.Kind, title = "zz" }),
                    texts = texts.Select(t => new { id = Ids.ToText(t), work = Ids.ToText(work), parts = new[] { new { key = "1", blocks = new[] { new { type = "paragraph", text = "zz words" } } } } })
                });
                using var out_ = new MemoryStream();
                using (var gz = new GZipStream(out_, CompressionLevel.Fastest, true)) gz.Write(json);
                await ExecAsync("INSERT INTO app.ai_access_part (access_id, library_id, snapshot, mark, entries, made_at) VALUES (@a, @l, @s, 'zz', 1, @now);", ("@a", link), ("@l", of), ("@s", Crypto.Seal(c, AiAccess.SnapshotAad(of), out_.ToArray())), ("@now", now));
            }
            var pictures = await NewAsync(writer, library, "figures", 4);
            await CopyAsync(library, [(work, "work"), (closedWork, "work"), (part, "sourcepart"), (pictures, "figures")], [textOpen, textSilent, textEnded]);
            await CopyAsync(free, [(freePart, "sourcepart")], [freeText]);

            async Task<(HashSet<Guid> Items, HashSet<Guid> Texts)> ReadAsync()
            {
                var (opened, problem) = await AiAccess.OpenLinkAsync(app!.Services.GetRequiredService<Db>(), secret, "127.0.0.1", "http://localhost", CancellationToken.None);
                using var o = opened ?? throw new InvalidOperationException($"setup: the link of the assistant does not open: {problem}");
                return ([.. o.Parts.SelectMany(p => p.Items).Select(i => Guid.Parse(i.Id))], [.. o.Parts.SelectMany(p => p.Texts).Select(t => Guid.Parse(t.Id))]);
            }
            async Task<string> MarkAsync(Guid of) => (await GetAsync($"/workspace/library/marks?ids={of}", lead)).Body;
            var before = await ReadAsync();
            check(before.Items.SetEquals([work, closedWork, part, pictures, freePart]) && before.Texts.SetEquals([textOpen, textSilent, textEnded, freeText]), "an assistant: everything of its copy, as long as no library keeps rights");
            string mark = await MarkAsync(library), freeMark = await MarkAsync(free);
            await KeepAsync(lead, library, true);
            var after = await ReadAsync();
            check(after.Items.SetEquals([work, freePart]) && after.Texts.SetEquals([textOpen, freeText]), "an assistant: of the library that keeps rights only descriptions and the texts somebody opened to it, whatever its copy holds; of the other one everything");
            var guarded = await MarkAsync(library);
            check(guarded != mark && await MarkAsync(free) == freeMark, "the copy of the library that keeps rights is out of date, the other one is not");
            await MarksAsync(library, Mark(textSilent, null, null, true));
            check((await ReadAsync()).Texts.Contains(textSilent) && await MarkAsync(library) != guarded, "opened to it: it reads the text, and the copy is made again");
            await MarksAsync(library, Mark(textSilent, null, null, false));
            check(!(await ReadAsync()).Texts.Contains(textSilent), "closed again: at once, before any new copy");
        }

        /* -- on and off ------------------------------------------------------------------------------------------------------- */

        private async Task SwitchAsync()
        {
            Guid library = await LibraryAsync(group), knowledge = await LibraryAsync(group, "knowledge");
            Guid free = await NewAsync(writer, library, "sourcepart", 4), kept = await NewAsync(writer, library, "sourcepart"), file = Guid.NewGuid();
            await UploadAsync(writer, library, file);
            check((await KeepAsync(lead, knowledge, true)).Status == 400, "a world keeps no rights: it holds no texts of others");
            var asked = await GetAsync($"/workspace/library/{library}/rights", writer);
            var said = asked.Json;
            check(!said.GetProperty("keeps").GetBoolean() && said.GetProperty("known").GetBoolean() && !said.GetProperty("leads").GetBoolean() && asked.Has(free) && asked.Has(kept) && asked.Has(file), "before switching on: whoever writes sees every whole text and file, and how far it goes");
            var readers = said.GetProperty("readers");
            check(readers.GetProperty("members").GetBoolean() && readers.GetProperty("classes").GetBoolean() && readers.GetProperty("links").GetBoolean() && !readers.GetProperty("everybody").GetBoolean(), "and who reads there");
            foreach (var (name, who, link) in new[] { ("a member", reader, null), ("a pupil", pupil, null), ("a stranger", stranger, null), ("a link", (Actor?)null, linkProof), ("a visitor", null, null) })
                check((await GetAsync($"/workspace/library/{library}/rights", who, link)).Status is 401 or 403 or 404, $"{name} is not told what the marks say");
            await KeepAsync(lead, library, true);
            var off = await KeepAsync(lead, library, false);
            check(off.Verdict == "widens" && off.Json.GetProperty("count").GetInt32() == 2 && (await KeepAsync(lead, library, false, 1)).Verdict == "widens" && !(await GetAsync($"/workspace/library/{library}/entries", reader)).Has(kept), "switching off: only with the number of what goes out again");
            check((await KeepAsync(writer, library, false, 2)).Status == 403 && (await KeepAsync(lead, library, false, 2)).Status == 200 && (await GetAsync($"/workspace/library/{library}/entries", reader)).Has(kept), "with the number whoever leads switches it off, and it is as it was");
        }
    }
}
