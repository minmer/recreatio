using System.Net;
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
/// 2026-12-30 — A FILE GOES TO WHOEVER MAY OPEN THE PAGE (<see cref="PageFiles"/>).
///
/// <para><b>Without a database:</b> the key in the address: for one file, for a time, not to be made or changed by anybody else.</para>
///
/// <para>
/// <b>With a database</b> (<see cref="Phase0Db"/>, never the production): the real endpoints of pages, files and cards over HTTP, on a port of
/// this computer, asked by a stranger, a member with an account, the holder of a link, a seat, the leader, and by each of them after they
/// were removed. Rows with the prefix <c>zz-pfa</c>, files in a folder of their own that goes afterwards.
/// </para>
/// </summary>
internal static partial class PageFileAccessChecks
{
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, .. Enumerable.Range(0, 120).Select((i) => (byte)i)];
    private static readonly byte[] Film = [0, 0, 0, 0x20, (byte)'f', (byte)'t', (byte)'y', (byte)'p', .. Enumerable.Range(0, 400).Select((i) => (byte)i)];

    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        var folder = Path.Combine(Path.GetTempPath(), $"zz-pfa-{Guid.NewGuid():N}");
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        try
        {
            Pure(check, folder);
            PureKeys(check, folder);
            var connection = Phase0Db.Connection("PageFileAccessChecks");
            if (connection is null) { Console.WriteLine($"PageFileAccessChecks: {count} checks passed (no database)."); return; }
            Environment.SetEnvironmentVariable("API_CONNECTION", connection);
            await using var scenario = new Scenario(connection, folder, check);
            await scenario.RunAsync();
            await scenario.NamingAsync();
            await scenario.OpeningAsync();
            await scenario.WaitingAsync();
            await scenario.PartsAndMenusAsync();
            await scenario.GroupOnlyAsync();
            await scenario.PlacesAsync();
            await scenario.BlockedAsync();
            await scenario.ManyHoldersAsync();
            await scenario.SecretAsync();
            Console.WriteLine($"PageFileAccessChecks: {count} checks passed (with database).");
        }
        finally
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            PageFiles.Forget();
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }

    private static IConfiguration ConfigOf(string folder) => new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?> { ["Page:ImageDirectory"] = folder }).Build();

    private static void Pure(Action<bool, string> check, string folder)
    {
        var config = ConfigOf(Path.Combine(folder, "pure"));
        var now = DateTimeOffset.Parse("2026-12-30T13:00:00Z");
        var file = Guid.NewGuid();
        var place = PageFiles.Place.Page(Guid.NewGuid());
        var reader = new PageFiles.Reader(PageFiles.ReaderKind.Seat, Guid.NewGuid());
        var key = PageFiles.Sign(config, file, place, reader, now);

        check(PageFiles.Read(config, file, key, now) is { } said && said.Place == place && said.Reader == reader, "key: says for which place and for whom");
        var card = PageFiles.Place.Area(place.Id);
        check(PageFiles.Read(config, file, PageFiles.Sign(config, file, card, reader, now), now)?.Place == card, "key: a card is another place than a page");
        check(key == PageFiles.Sign(config, file, place, reader, now.AddHours(10)), "key: the same for twelve hours, so the browser's cache goes on working");
        check(key != PageFiles.Sign(config, file, place, reader, now.AddHours(12)), "key: a new one afterwards");
        check(PageFiles.Read(config, file, key, now.AddHours(12)) is not null, "key: holds for twelve hours at least");
        check(PageFiles.Read(config, file, key, now.AddHours(24)) is null, "key: over after a day at the latest");
        check(PageFiles.Read(config, Guid.NewGuid(), key, now) is null, "key: of another file opens nothing");
        var dot = key.IndexOf('.');
        check(PageFiles.Read(config, file, $"{long.Parse(key[..dot]) + 1}{key[dot..]}", now) is null, "key: its end cannot be moved");
        var bytes = Base64Url.Decode(key[(dot + 1)..]);
        check(Enumerable.Range(0, bytes.Length).All((i) =>
        {
            var changed = bytes.ToArray();
            changed[i] ^= 1;
            return PageFiles.Read(config, file, $"{key[..dot]}.{Base64Url.Encode(changed)}", now) is null;
        }), "key: changed in any byte it is none");
        check(new[] { null, "", ".", "1", "1.", "x.y", key[..^4], key + "AAAA", new string('9', 200) }.All((one) => PageFiles.Read(config, file, one, now) is null), "key: anything else is none");
        check(PageFiles.Read(ConfigOf(Path.Combine(folder, "other")), file, key, now) is null, "key: of another service is none");
        check(!Convert.ToHexString(bytes).Contains(reader.Id.ToString("N"), StringComparison.OrdinalIgnoreCase)
              && !Convert.ToHexString(bytes).Contains(place.Id.ToString("N"), StringComparison.OrdinalIgnoreCase), "key: does not show whom it was made for");
        check(PageFiles.IdsIn($"{{\"url\":\"page-image:{file}\",\"b\":\"PAGE-IMAGE:{place.Id}\",\"c\":\"page-image:@need\"}}").SetEquals([file, place.Id]), "named files: found in any text");
    }

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);

    private sealed record Reply(int Status, string Body, byte[] Bytes, HttpResponseHeaders Headers, HttpContentHeaders Content)
    {
        public JsonElement Json => JsonDocument.Parse(Body).RootElement;
        public string? Key(Guid file) => Json.TryGetProperty("fileKeys", out var keys) && keys.ValueKind == JsonValueKind.Object
            && keys.TryGetProperty(Ids.ToText(file), out var key) ? key.GetString() : null;
    }

    private sealed partial class Scenario(string connectionString, string folder, Action<bool, string> check) : IAsyncDisposable
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly HttpClient http = new(new SocketsHttpHandler { UseCookies = false });
        private WebApplication? app;

        public async ValueTask DisposeAsync()
        {
            http.Dispose();
            if (app is not null) await app.DisposeAsync();
        }

        private async Task StartAsync()
        {
            var builder = WebApplication.CreateSlimBuilder();
            builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["Page:ImageDirectory"] = folder, [Changes.Switch] = "false" });
            builder.Logging.ClearProviders();
            builder.Services.AddSingleton<Db>();
            app = builder.Build();
            app.Urls.Add("http://127.0.0.1:0");
            Page.Map(app);
            PageImage.Map(app);
            Profiles.Map(app);
            Menu.Map(app);
            Module.Map(app);
            Slug.Map(app);
            Area.Map(app);
            AreaEvent.Map(app);
            Reports.Map(app);
            await app.StartAsync();
            http.BaseAddress = new Uri(app.Urls.First());
        }

        /* -- Asking ------------------------------------------------------------------------------------------- */

        private async Task<Reply> AskAsync(string path, Actor? who = null, HttpMethod? method = null, byte[]? body = null, params (string Name, string Value)[] headers)
        {
            using var request = new HttpRequestMessage(method ?? HttpMethod.Get, path);
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            foreach (var (name, value) in headers) request.Headers.TryAddWithoutValidation(name, value);
            if (body is not null)
            {
                request.Content = new ByteArrayContent(body);
                request.Content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
            }
            using var response = await http.SendAsync(request);
            var bytes = await response.Content.ReadAsByteArrayAsync();
            return new Reply((int)response.StatusCode, Encoding.UTF8.GetString(bytes), bytes, response.Headers, response.Content.Headers);
        }

        private async Task<Reply> SaveAsync(HttpMethod method, string path, Actor who, object body)
        {
            using var request = new HttpRequestMessage(method, path);
            request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            request.Content = new StringContent(JsonSerializer.Serialize(body, new JsonSerializerOptions(JsonSerializerDefaults.Web)), Encoding.UTF8, "application/json");
            using var response = await http.SendAsync(request);
            var bytes = await response.Content.ReadAsByteArrayAsync();
            return new Reply((int)response.StatusCode, Encoding.UTF8.GetString(bytes), bytes, response.Headers, response.Content.Headers);
        }

        private Task<Reply> FileAsync(Guid id, string? key = null, Actor? who = null, params (string, string)[] headers) =>
            AskAsync($"/page-image/{id}{(key is null ? "" : $"?k={Uri.EscapeDataString(key)}")}", who, null, null, headers);

        private async Task<int> StatusAsync(Guid id, string? key = null, Actor? who = null) => (await FileAsync(id, key, who)).Status;

        /* -- Making -------------------------------------------------------------------------------------------- */

        private async Task ExecAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        private Task HoldsAsync(Guid from, Guid to) => ExecAsync("""
            INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
            VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
            """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));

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
                """, ("@id", account), ("@login", $"zz-pfa-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root, person);
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-pfa {name} {stamp}"), ("@now", now));
            return id;
        }

        private Task MayAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private Task RemovedAsync(Guid role, Guid area) =>
            ExecAsync("UPDATE app.certificate SET revoked_at = SYSDATETIMEOFFSET() WHERE subject_role_id = @r AND scope_id = @a;", ("@r", role), ("@a", area));

        private async Task<(Guid Id, string Path)> PageAsync(string name, Guid leader, Guid? area)
        {
            var id = Guid.NewGuid();
            var path = $"zz-pfa-{name}-{stamp}";
            await ExecAsync("""
                INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (@id, @p, @now, @r, @now);
                INSERT INTO app.slug_page (slug_id, title, updated_at) VALUES (@id, @p, @now);
                """, ("@id", id), ("@p", path), ("@now", now), ("@r", leader));
            if (area is { } bound) await ExecAsync("INSERT INTO app.slug_area (slug_id, area_id) VALUES (@id, @a);", ("@id", id), ("@a", bound));
            return (id, path);
        }

        private async Task<Guid> FileOfAsync(Guid page, string type = "image/png", byte[]? bytes = null)
        {
            var id = Guid.NewGuid();
            Directory.CreateDirectory(folder);
            await File.WriteAllBytesAsync(Path.Combine(folder, id.ToString("N") + ".img"), bytes ?? Png);
            await ExecAsync("INSERT INTO app.page_image (id, slug_id, content_type, byte_length, name, created_at) VALUES (@id, @s, @t, 128, N'made-up', @now);",
                ("@id", id), ("@s", page), ("@t", type), ("@now", now));
            return id;
        }

        private Task ShowsAsync(Guid page, params Guid[] files) => ExecAsync("""
            INSERT INTO app.slug_part (id, slug_id, kind, position, layout, config, created_at) VALUES (NEWID(), @s, N'gallery', 0, N'{}', @c, @now);
            """, ("@s", page), ("@now", now), ("@c", JsonSerializer.Serialize(new { items = files.Select((one) => new { url = $"page-image:{one}" }) })));

        /* -- The run --------------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            await StartAsync();

            var leader = await AccountAsync("leader");
            var member = await AccountAsync("member");
            var stranger = await AccountAsync("stranger");
            var group = await RoleAsync("group");
            await HoldsAsync(leader.Person, group);
            var area = await AreaAsync("club");
            await MayAsync(member.Person, area, "read");

            /* A seat (the personal link of a form) and a link with access, both without an account. */
            var seatToken = Token.NewSecret();
            var seat = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@id, @a, @t, @b, 1, @now, @b);
                """, ("@id", seat), ("@a", area), ("@t", SHA256.HashData(Encoding.UTF8.GetBytes(seatToken))), ("@b", Blob), ("@now", now));
            var linkRole = await RoleAsync("role");
            await MayAsync(linkRole, area, "read");
            var proof = RandomNumberGenerator.GetBytes(32);
            var link = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, max_uses)
                VALUES (@id, @r, @t, @b, @by, @now, DATEADD(day, 30, @now), N'area-link', 50);
                """, ("@id", link), ("@r", linkRole), ("@t", SHA256.HashData(proof)), ("@b", Blob), ("@by", leader.Person), ("@now", now));
            var asSeat = $"seats={seatToken}";
            var asLink = $"links={Base64Url.Encode(proof)}";

            var open = await PageAsync("open", group, null);
            var closed = await PageAsync("closed", group, area);
            var openFile = await FileOfAsync(open.Id);
            var file = await FileOfAsync(closed.Id);
            var film = await FileOfAsync(closed.Id, "video/mp4", Film);
            var paper = await FileOfAsync(closed.Id, "application/pdf", "%PDF-1.7 made up"u8.ToArray());
            var alsoOpen = await FileOfAsync(closed.Id);
            await ShowsAsync(open.Id, openFile, alsoOpen);
            await ShowsAsync(closed.Id, file, film, paper);

            /* 1. A public page: as ever. */
            var plain = await FileAsync(openFile);
            check(plain.Status == 200 && plain.Bytes.SequenceEqual(Png) && plain.Headers.CacheControl is { Public: true, MaxAge.TotalSeconds: 300 },
                "public page: everybody gets the file, without a key, cached everywhere");
            check(await StatusAsync(openFile, "1.nonsense") == 200, "public page: a key that is none does no harm");
            var openPage = await AskAsync($"/page/{open.Path}?keys=1");
            check(openPage.Status == 200 && openPage.Json.GetProperty("fileKeys").ValueKind == JsonValueKind.Null && openPage.Body.Contains($"page-image:{openFile}", StringComparison.Ordinal),
                "public page: goes out without keys, its files named as before");

            /* 2. A stranger. */
            check(await StatusAsync(file) == 404 && await StatusAsync(file, null, stranger) == 404, "limited page: a stranger gets 404, with and without an account");
            check((await FileAsync(file)).Headers.CacheControl is { NoStore: true }, "limited page: the refusal is not kept by anybody");
            check((await AskAsync($"/page/{closed.Path}")).Status == 403 && await StatusAsync(Guid.NewGuid()) == 404, "limited page: refused itself; a file that does not exist looks the same");

            /* 3. Everybody the page opens for gets keys, and the files with them, without anything else. */
            async Task<Reply> PageForAsync(string query, Actor? who = null) => await AskAsync($"/page/{closed.Path}?keys=1{query}", who);
            var forMember = await PageForAsync("", member);
            var forSeat = await PageForAsync($"&{asSeat}");
            var forLink = await PageForAsync($"&{asLink}");
            var forLeader = await PageForAsync("", leader);
            foreach (var (name, page) in new[] { ("member", forMember), ("seat", forSeat), ("link", forLink), ("leader", forLeader) })
            {
                var got = await FileAsync(file, page.Key(file));
                check(page.Status == 200 && page.Key(file) is not null && got.Status == 200 && got.Bytes.SequenceEqual(Png), $"{name}: the page gives a key, the key gives the file");
                check(got.Headers.CacheControl is { Private: true, Public: false, MaxAge.TotalSeconds: 300 }, $"{name}: kept only in the browser that asked");
            }
            check(new[] { forMember, forSeat, forLink, forLeader }.Select((one) => one.Key(file)).Distinct().Count() == 4, "keys: each reader has their own");
            check((await PageForAsync("", member)).Key(file) == forMember.Key(file), "keys: the same reader gets the same key again");
            check(await StatusAsync(file, null, member) == 200 && await StatusAsync(file, null, leader) == 200, "an account that may open the page gets the file without a key, too");
            check((await FileAsync(file, null, member)).Headers.CacheControl is { Private: true, NoCache: true }, "without a key: asked again each time");

            /* 4. Films in pieces, papers as downloads, a second question answered shortly. */
            var piece = await FileAsync(film, forSeat.Key(film), null, ("Range", "bytes=10-19"));
            check(piece.Status == 206 && piece.Bytes.SequenceEqual(Film[10..20]), "film: a piece of it, with a key");
            check((await FileAsync(film, null, null, ("Range", "bytes=10-19"))).Status == 404, "film: no piece without one");
            check((await FileAsync(paper, forLink.Key(paper))).Content.ContentDisposition?.DispositionType == "attachment", "paper: a download with its name");
            var tag = (await FileAsync(file, forSeat.Key(file))).Headers.ETag!.ToString();
            check((await FileAsync(file, forSeat.Key(file), null, ("If-None-Match", tag))).Status == 304, "asked again: 304 with a key");
            check((await FileAsync(file, null, null, ("If-None-Match", tag))).Status == 404, "asked again without one: 404, also for whoever knows the mark of the file");

            /* 5. Keys that are none. */
            check(await StatusAsync(film, forSeat.Key(file)) == 404, "swapped: the key of one file does not open another");
            var good = forSeat.Key(file)!;
            check(await StatusAsync(file, good[..^2] + (good[^2] == 'A' ? "B" : "A") + good[^1]) == 404, "forged: a changed key is refused");
            var over = PageFiles.Sign(ConfigOf(folder), file, PageFiles.Place.Page(closed.Id), new PageFiles.Reader(PageFiles.ReaderKind.Seat, seat), now.AddHours(-24));
            check(await StatusAsync(file, over) == 404, "expired: a key of yesterday is refused");
            var foreign = PageFiles.Sign(ConfigOf(folder), file, PageFiles.Place.Page(closed.Id), new PageFiles.Reader(PageFiles.ReaderKind.Account, stranger.Account), now);
            check(await StatusAsync(file, foreign) == 404, "a well-made key for somebody the page does not open for is refused");

            /* 6. An app that knows no keys: full addresses instead of names; who may change the page keeps the names. */
            var old = await AskAsync($"/page/{closed.Path}?{asSeat}");
            var address = $"{http.BaseAddress!.ToString().TrimEnd('/')}/page-image/{file}?k=";
            var config = old.Json.GetProperty("parts")[0].GetProperty("config").GetString()!;
            var url = JsonDocument.Parse(config).RootElement.GetProperty("items")[0].GetProperty("url").GetString()!;
            check(old.Status == 200 && url.StartsWith(address, StringComparison.Ordinal) && (await AskAsync(new Uri(url).PathAndQuery)).Status == 200,
                "an older app with a seat: the page carries addresses that open");
            check((await AskAsync($"/page/{closed.Path}", member)).Body.Contains($"/page-image/{file}?k=", StringComparison.Ordinal), "an older app with an account that only reads: the same");
            check((await AskAsync($"/page/{closed.Path}?{asSeat}", leader)).Body.Contains($"page-image:{file}", StringComparison.Ordinal), "whoever may change the page always gets the names, so nothing else is saved");

            /* 7. A file that a public page shows as well, a menu, a card: public. Somebody else's page makes nothing public. */
            PageFiles.Forget();
            var shared = await FileAsync(alsoOpen);
            check(shared.Status == 200 && shared.Headers.CacheControl is { Public: true }, "shown on a public page, too: everybody gets it");
            var logo = await FileOfAsync(closed.Id);
            await ExecAsync("INSERT INTO app.slug_menu (slug_id, menu, updated_at) VALUES (@c, @m, @now); INSERT INTO app.slug_menu (slug_id, uses_slug_id, updated_at) VALUES (@o, @c, @now);",
                ("@c", closed.Id), ("@o", open.Id), ("@now", now), ("@m", $"[{{\"label\":\"Start\",\"kind\":\"abs\",\"target\":\"\",\"children\":[],\"image\":\"page-image:{logo}\"}}]"));
            var cardFile = await FileOfAsync(closed.Id);
            var cardArea = await AreaAsync("event");
            await MayAsync(group, cardArea, "admin");
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, slug_id, image_id, created_at, updated_at) VALUES (@a, N'event', @s, @i, @now, @now);",
                ("@a", cardArea), ("@s", open.Id), ("@i", cardFile), ("@now", now));
            var theirs = await RoleAsync("group");
            await HoldsAsync(stranger.Person, theirs);
            var alien = await PageAsync("alien", theirs, null);
            await ShowsAsync(alien.Id, file);
            var later = await FileOfAsync(closed.Id);
            await ExecAsync("UPDATE app.slug SET page_theme = @t WHERE id = @id;", ("@id", open.Id), ("@t", $"{{\"style\":{{\"groundImage\":\"page-image:{later}\"}}}}"));
            PageFiles.Forget();
            check(await StatusAsync(logo) == 200, "in a menu that a public page took over: everybody gets it");
            check(await StatusAsync(cardFile) == 200, "on the card of a public page: everybody gets it");
            check(await StatusAsync(later) == 200, "behind a public page: everybody gets it");
            check(await StatusAsync(file) == 404, "a stranger who writes the id into a page of their own opens nothing");
            check((await AskAsync($"/page/{alien.Path}?keys=1", stranger)).Key(file) is null, "… and gets no key for it either");

            /* 8. Another limited page of the same leader shows it: its readers get it there, and only there. */
            var other = await AreaAsync("choir");
            var singer = await AccountAsync("singer");
            await MayAsync(singer.Person, other, "read");
            var second = await PageAsync("choir", group, other);
            await ShowsAsync(second.Id, file);
            var forSinger = await AskAsync($"/page/{second.Path}?keys=1", singer);
            check(forSinger.Key(file) is not null && await StatusAsync(file, forSinger.Key(file)) == 200, "on a second limited page: its readers get the file there");
            check((await AskAsync($"/page/{closed.Path}", singer)).Status == 403, "… without the first page opening for them");

            /* 9. An alias of the page. */
            var alias = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at, alias_of) VALUES (@id, @p, @now, @r, @now, @to);",
                ("@id", alias), ("@p", $"zz-pfa-alias-{stamp}"), ("@now", now), ("@r", group), ("@to", closed.Path));
            var byAlias = await AskAsync($"/page/zz-pfa-alias-{stamp}?keys=1&{asSeat}");
            check(byAlias.Key(file) is not null && await StatusAsync(file, byAlias.Key(file)) == 200, "under a second address: the same");

            /* 10. The editor: the list of files, a new one; the card of a group for its members. */
            var list = await AskAsync($"/workspace/page-images/{closed.Path}", leader);
            check(list.Key(film) is not null && await StatusAsync(film, list.Key(film)) == 200, "editor: the list carries the keys");
            var made = await AskAsync($"/workspace/page-image/{closed.Path}?name=new.png", leader, HttpMethod.Post, Png);
            var madeId = Guid.Parse(made.Json.GetProperty("id").GetString()!);
            check(made.Status == 200 && await StatusAsync(madeId, made.Key(madeId)) == 200 && await StatusAsync(madeId) == 404, "editor: a new file comes with its key, and only so");
            var fresh = await AskAsync($"/workspace/page-image/{open.Path}?name=new.png", leader, HttpMethod.Post, Png);
            check(fresh.Status == 200 && fresh.Json.GetProperty("fileKeys").ValueKind == JsonValueKind.Null && await StatusAsync(Guid.Parse(fresh.Json.GetProperty("id").GetString()!)) == 200, "editor: on a public page a new file needs no key");
            await MayAsync(group, area, "admin");
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, image_id, card_area_id, card_epoch, card_sealed, created_at, updated_at) VALUES (@a, N'group', @i, @a, 1, @b, @now, @now);",
                ("@a", area), ("@i", film), ("@b", Blob), ("@now", now));
            var card = await AskAsync($"/area/{area}/profile", member);
            check(card.Key(film) is not null && await StatusAsync(film, card.Key(film)) == 200, "the card of a group: its members get the picture");
            var cardByLink = await AskAsync($"/area/{area}/profile", null, null, null, (Callers.Header, Base64Url.Encode(proof)));
            check(cardByLink.Key(film) is not null && await StatusAsync(film, cardByLink.Key(film)) == 200, "… and so does whoever holds a link");
            check((await AskAsync($"/area/{area}/profile")).Json.GetProperty("imageId").ValueKind == JsonValueKind.Null, "… a stranger not even its name");

            /* 11. Removed: no new keys at once, the old ones end with what is remembered (half a minute), the session as well. */
            PageFiles.Forget();
            check(await StatusAsync(file, forMember.Key(file)) == 200, "before: the member's old address opens");
            await RemovedAsync(member.Person, area);
            check(await PageForAsync("", member) is { Status: 403 } gone && gone.Key(file) is null, "former member: the page and new keys are refused at once");
            PageFiles.Forget();
            check(await StatusAsync(file, forMember.Key(file)) == 404 && await StatusAsync(file, null, member) == 404, "former member: neither the old address nor the session opens the file");
            check(await StatusAsync(film, card.Key(film)) == 404, "former member: nor the address from the card");
            check(await StatusAsync(file, forSeat.Key(file)) == 200 && await StatusAsync(file, forLink.Key(file)) == 200, "… the others keep theirs");
            await ExecAsync("UPDATE app.access SET revoked_at = SYSDATETIMEOFFSET() WHERE id = @id; UPDATE app.invitation SET revoked_at = SYSDATETIMEOFFSET() WHERE id = @l;", ("@id", seat), ("@l", link));
            PageFiles.Forget();
            check(await StatusAsync(file, forSeat.Key(file)) == 404 && await StatusAsync(file, forLink.Key(file)) == 404 && await StatusAsync(film, cardByLink.Key(film)) == 404,
                "a seat and a link taken back: their addresses end, too");
            check(await StatusAsync(file, forLeader.Key(file)) == 200, "the leader's goes on");
            await ExecAsync("UPDATE app.account SET disabled_at = SYSDATETIMEOFFSET() WHERE id = @id;", ("@id", singer.Account));
            PageFiles.Forget();
            check(await StatusAsync(file, forSinger.Key(file)) == 404, "a closed account: its addresses end");

            /* 12. The page „po wydarzeniu", prepared but not yet to be seen. */
            var after = await PageAsync("after", group, null);
            var afterFile = await FileOfAsync(after.Id);
            await ShowsAsync(after.Id, afterFile);
            var eventArea = await AreaAsync("trip");
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, after_slug_id, created_at, updated_at) VALUES (@a, N'event', @s, @now, @now);", ("@a", eventArea), ("@s", after.Id), ("@now", now));
            var prepared = await AskAsync($"/page/{after.Path}?keys=1", leader);
            check(await StatusAsync(afterFile) == 404 && await StatusAsync(afterFile, prepared.Key(afterFile)) == 200, "a page for afterwards: until the end only for who prepares it");
            await ExecAsync("UPDATE app.area_profile SET archived_at = @now WHERE area_id = @a;", ("@a", eventArea), ("@now", now));
            check(await StatusAsync(afterFile) == 200, "… then for everybody");

            /* 13. A sealed page: keys for all of its files, for the service cannot see which ones it shows. */
            await ExecAsync("UPDATE app.slug SET page_seal = @seal WHERE id = @id;", ("@id", closed.Id),
                ("@seal", $"{{\"v\":1,\"w\":[{{\"a\":\"{area}\",\"e\":1,\"k\":\"{new string('k', 60)}\"}}]}}"));
            var sealedPage = await PageForAsync("", leader);
            check(sealedPage.Key(file) is not null && sealedPage.Key(paper) is not null, "sealed page: a key for every file of it");

            /* 14. Taking a file away. */
            var used = await AskAsync($"/workspace/page-image-file/{alsoOpen}", leader, HttpMethod.Delete);
            check(used.Status == 409 && used.Json.GetProperty("verdict").GetString() == "used" && used.Json.GetProperty("pages")[0].GetString() == open.Path
                  && await StatusAsync(alsoOpen) == 200, "delete: a file another page shows stays, and the answer names the page");
            var onCard = await AskAsync($"/workspace/page-image-file/{cardFile}", leader, HttpMethod.Delete);
            check(onCard.Status == 409 && onCard.Json.GetProperty("cards").GetInt32() == 1, "delete: the picture of a card, too");
            check((await AskAsync($"/workspace/page-image-file/{alsoOpen}", stranger, HttpMethod.Delete)).Status == 404, "delete: only who writes the page, and nobody else hears where it is used");
            check((await AskAsync($"/workspace/page-image-file/{alsoOpen}?anyway=1", leader, HttpMethod.Delete)).Status == 200 && await StatusAsync(alsoOpen) == 404, "delete: all the same, when asked for");
            check((await AskAsync($"/workspace/page-image-file/{paper}", leader, HttpMethod.Delete)).Status == 200, "delete: a file only its own page shows goes at once");

            /* 15. Many pictures of one page are one question about access. */
            PageFiles.Forget();
            var again = await PageForAsync("", leader);
            var watch = System.Diagnostics.Stopwatch.StartNew();
            var all = await Task.WhenAll(Enumerable.Range(0, 30).Select((_) => FileAsync(film, again.Key(film))));
            var limitedMs = watch.ElapsedMilliseconds;
            watch.Restart();
            var allOpen = await Task.WhenAll(Enumerable.Range(0, 30).Select((_) => FileAsync(openFile)));
            check(all.All((one) => one.Status == 200) && allOpen.All((one) => one.Status == 200), "thirty at once: all come");
            Console.WriteLine($"PageFileAccessChecks: 30 files at once, limited {limitedMs} ms, public {watch.ElapsedMilliseconds} ms.");
        }

        private static string Shot(Guid file) => $"{{\"url\":\"page-image:{file}\"}}";

        private async Task<Guid> PartAsync(Guid page, Guid file, Guid? audience = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.slug_part (id, slug_id, kind, position, layout, config, created_at, audience_area_id) VALUES (@id, @s, N'image', 1, N'{}', @c, @now, @a);",
                ("@id", id), ("@s", page), ("@c", Shot(file)), ("@now", now), ("@a", (object?)audience ?? DBNull.Value));
            return id;
        }

        private async Task<(string Token, Guid Id)> SeatAsync(Guid area)
        {
            var (token, id) = (Token.NewSecret(), Guid.NewGuid());
            await ExecAsync("INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@id, @a, @t, @b, 1, @now, @b);",
                ("@id", id), ("@a", area), ("@t", SHA256.HashData(Encoding.UTF8.GetBytes(token))), ("@b", Blob), ("@now", now));
            return (token, id);
        }

        /// <summary>Naming a file of another page with limited access: only for whom that page opens. What stands already stays.</summary>
        public async Task NamingAsync()
        {
            var inside = await AccountAsync("inside");
            var outside = await AccountAsync("outside");
            var (club, crew, third) = (await AreaAsync("club2"), await AreaAsync("crew"), await AreaAsync("third"));
            var (clubLeads, both) = (await RoleAsync("group"), await RoleAsync("group"));
            await HoldsAsync(inside.Person, clubLeads);
            await HoldsAsync(inside.Person, both);
            await HoldsAsync(outside.Person, both);
            await MayAsync(inside.Person, club, "read");
            await MayAsync(both, crew, "read");
            await MayAsync(both, third, "read");
            var home = await PageAsync("home", clubLeads, club);
            var open = await PageAsync("shared", both, null);
            var bound = await PageAsync("bound", both, crew);
            var files = new List<Guid>();
            for (var i = 0; i < 8; i++) files.Add(await FileOfAsync(home.Id));
            var own = await FileOfAsync(bound.Id);

            object Parts(params object[] parts) => new { path = bound.Path, parts };
            object Part(Guid id, Guid file, Guid? module = null, Guid? audience = null) =>
                new { id, kind = "image", layout = "{}", config = Shot(file), moduleId = module?.ToString(), audienceAreaId = audience?.ToString() };
            var (one, two) = (Guid.NewGuid(), Guid.NewGuid());

            var refused = await SaveAsync(HttpMethod.Put, "/workspace/parts", outside, Parts(Part(one, files[0])));
            check(refused.Status == 403 && refused.Json.GetProperty("error").GetString()!.StartsWith("Nie zapisano", StringComparison.Ordinal), "parts: a file from a page that does not open for whoever saves is refused, in words");
            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", outside, Parts(Part(one, own)))).Status == 200, "parts: the page's own file is saved");
            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", inside, Parts(Part(one, own), Part(two, files[0])))).Status == 200, "parts: whoever can open that page may name its file");
            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", outside, Parts(Part(two, files[0]), Part(one, own)))).Status == 200, "parts: what stands on the page already stays, whoever saves");
            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", outside, Parts(Part(one, own), Part(two, files[1])))).Status == 403, "parts: another file of that page is asked about again");

            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", inside, Parts(Part(one, own), Part(two, files[2], audience: crew)))).Status == 200, "part for an area: saved by whoever can open the page of the file");
            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", outside, Parts(Part(one, own), Part(two, files[2])))).Status == 403, "… and not turned into one for everybody by somebody else");

            Task<Reply> Areas(Actor who, params Guid[] ids) => SaveAsync(HttpMethod.Post, "/workspace/slug/areas", who, new { path = bound.Path, areaIds = ids });
            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", inside, Parts(Part(two, files[2])))).Status == 200, "part: for everybody of the page, by whoever can open the page of the file");
            check((await Areas(outside, crew, third)).Status == 403 && (await Areas(inside, crew, third)).Status == 200, "one more area for the page: the same question");

            foreach (var (what, body) in new (string, Func<Guid, object>)[] { ("page-look", (f) => new { mode = "page", theme = Shot(f) }), ("page-logic", (f) => new { logic = Shot(f) }), ("page-subject", (f) => new { subject = Shot(f) }) })
            {
                Task<Reply> Put(Actor who, Guid f) => SaveAsync(HttpMethod.Put, $"/workspace/{what}/{open.Path}", who, body(f));
                check((await Put(outside, files[3])).Status == 403 && (await Put(inside, files[3])).Status == 200 && (await Put(outside, files[3])).Status == 200, $"{what}: refused, saved, stays");
                await ExecAsync("UPDATE app.slug SET page_theme = NULL, page_logic = NULL, page_subject = NULL WHERE id = @id;", ("@id", open.Id));
            }

            Task<Reply> Own(Actor who, Guid f) => SaveAsync(HttpMethod.Post, "/workspace/menu", who,
                new { path = open.Path, items = new[] { new { label = "Start", kind = "abs", target = "", image = $"page-image:{f}" } } });
            check((await Own(outside, files[4])).Status == 403, "menu: refused");
            check((await Own(inside, files[4])).Status == 200 && (await Own(outside, files[4])).Status == 200, "menu: saved, stays");
            await ExecAsync("INSERT INTO app.slug_menu (slug_id, menu, updated_at) VALUES (@s, @m, @now);", ("@s", bound.Id), ("@now", now),
                ("@m", $"[{{\"label\":\"Start\",\"kind\":\"abs\",\"target\":\"\",\"children\":[],\"image\":\"page-image:{files[5]}\"}}]"));
            Task<Reply> Borrow(Actor who) => SaveAsync(HttpMethod.Post, "/workspace/menu", who, new { path = open.Path, uses = bound.Path });
            check((await Borrow(outside)).Status == 403 && (await Borrow(inside)).Status == 200, "menu taken over: what it shows counts as well");

            var module = Guid.NewGuid();
            Task<Reply> Create(Actor who, Guid id, Guid f) => SaveAsync(HttpMethod.Post, "/workspace/module", who, new { moduleId = id, kind = "image", name = "made-up", config = Shot(f) });
            check((await Create(outside, module, files[6])).Status == 403 && (await Create(outside, module, own)).Status == 200, "module: a new one is asked about, too");
            await ExecAsync("INSERT INTO app.slug_part (id, slug_id, kind, position, layout, module_id, created_at) VALUES (NEWID(), @s, N'image', 5, N'{}', @m, @now);", ("@s", open.Id), ("@m", module), ("@now", now));
            Task<Reply> Update(Actor who, Guid f) => SaveAsync(HttpMethod.Post, $"/workspace/module/{module}", who, new { name = "made-up", config = Shot(f) });
            check((await Update(outside, files[6])).Status == 403, "module: a change that names a file is asked about");
            check((await Update(inside, files[6])).Status == 200 && (await Update(outside, files[6])).Status == 200, "module: saved, stays");
            PageFiles.Forget();
            check(await StatusAsync(files[6]) == 200 && await StatusAsync(files[0]) == 404 && await StatusAsync(files[7]) == 404, "only what was saved this way is public");
            var guest = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, name, config, created_at) VALUES (@id, N'image', N'made-up', @c, @now);", ("@id", guest), ("@c", Shot(files[7])), ("@now", now));
            object Guest() => Parts(new { id = Guid.NewGuid(), kind = "image", layout = "{}", config = (string?)null, moduleId = guest.ToString() });
            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", outside, Guest())).Status == 403 && (await SaveAsync(HttpMethod.Put, "/workspace/parts", inside, Guest())).Status == 200,
                "a module put on a page: what it shows counts as well");

            /* The same module twice on one page, each time for the people of another area. */
            object Twice(Guid? first, Guid? second) => Parts(
                new { id = one, kind = "image", layout = "{}", config = (string?)null, moduleId = guest.ToString(), audienceAreaId = first?.ToString() },
                new { id = two, kind = "image", layout = "{}", config = (string?)null, moduleId = guest.ToString(), audienceAreaId = second?.ToString() });
            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", inside, Twice(crew, third))).Status == 200
                  && (await SaveAsync(HttpMethod.Put, "/workspace/parts", outside, Twice(crew, third))).Status == 200, "the same module for two areas: saved, and saved again unchanged by somebody else");
            check((await SaveAsync(HttpMethod.Put, "/workspace/parts", outside, Twice(crew, null))).Status == 403, "… one of the two for everybody of the page: asked about");
        }

        /// <summary>A page or a card opens for more people: the pages whose files it shows must open for whoever decides that.</summary>
        public async Task OpeningAsync()
        {
            var inside = await AccountAsync("inside3");
            var outside = await AccountAsync("outside3");
            var (clubLeads, both) = (await RoleAsync("group"), await RoleAsync("group"));
            await HoldsAsync(inside.Person, clubLeads);
            await HoldsAsync(inside.Person, both);
            await HoldsAsync(outside.Person, both);
            var (club, happening, cards, shown) = (await AreaAsync("club3"), await AreaAsync("event3"), await AreaAsync("cards3"), await AreaAsync("shown3"));
            await MayAsync(inside.Person, club, "read");
            foreach (var led in new[] { happening, cards, shown }) await MayAsync(both, led, "admin");
            var home = await PageAsync("home3", clubLeads, club);
            var after = await PageAsync("after3", both, null);
            var main = await PageAsync("main3", both, null);
            var (photo, picture) = (await FileOfAsync(home.Id), await FileOfAsync(home.Id));
            await ShowsAsync(after.Id, photo);

            var (calendar, over, coming) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
            await ExecAsync("""
                INSERT INTO app.calendar (id, area_id, title, created_at) VALUES (@cal, @area, N'made-up', @now);
                INSERT INTO app.calendar_item (id, calendar_id, owner_role_id, starts_at, ends_at, created_at, updated_at, visibility_area_id)
                VALUES (@over, @cal, @role, DATEADD(day, -2, @now), DATEADD(day, -1, @now), @now, @now, @area),
                       (@coming, @cal, @role, DATEADD(day, 1, @now), DATEADD(day, 2, @now), @now, @now, @area);
                INSERT INTO app.area_profile (area_id, kind, after_slug_id, item_id, archive_mode, created_at, created_by_role_id, updated_at)
                VALUES (@area, N'event', @after, NULL, N'manual', @now, @role, @now);
                INSERT INTO app.area_profile (area_id, kind, card_area_id, card_epoch, card_sealed, image_id, archive_mode, created_at, created_by_role_id, updated_at)
                VALUES (@shown, N'group', @cards, 1, @b, @picture, N'manual', @now, @role, @now);
                """, ("@cal", calendar), ("@area", happening), ("@now", now), ("@over", over), ("@coming", coming), ("@role", both), ("@after", after.Id),
                ("@shown", shown), ("@cards", cards), ("@b", Blob), ("@picture", picture));

            Task<Reply> Profile(Actor who, object body) => SaveAsync(HttpMethod.Post, $"/workspace/area/{happening}/profile", who, body);
            Task<Reply> Event(Actor who, object body) => SaveAsync(HttpMethod.Post, $"/workspace/area/{happening}/event", who, body);
            Task<Reply> Archive(Actor who, bool archived) => SaveAsync(HttpMethod.Post, $"/workspace/area/{happening}/archive", who, new { archived });
            check((await Profile(outside, new { afterPath = "" })).Status == 403, "page for afterwards: taken off the event before the end — asked about");
            check((await Profile(outside, new { afterPath = main.Path })).Status == 403, "… another page in its place: the same");
            check((await Profile(outside, new { itemId = over })).Status == 403 && (await Event(outside, new { itemId = over })).Status == 403, "… an appointment that is over: the same");
            check((await Profile(outside, new { off = true })).Status == 403 && (await Event(outside, new { off = true })).Status == 403, "… the event no event any more: the same");
            check((await Archive(outside, true)).Status == 403, "… archived: the same");
            check((await Profile(outside, new { category = "x", itemId = coming })).Status == 200 && (await Event(outside, new { itemId = coming, kind = "y" })).Status == 200, "what leaves the page closed is saved");
            PageFiles.Forget();
            check(await StatusAsync(photo) == 404, "until then the file is not public");
            check((await Archive(inside, true)).Status == 200, "archived by whoever can open the page of the file");
            PageFiles.Forget();
            check(await StatusAsync(photo) == 200, "… and the file is as public as the page");
            check((await Archive(outside, false)).Status == 200 && (await Archive(outside, true)).Status == 403, "brought back by anybody who leads the event; archived again: asked again");
            check((await Profile(inside, new { afterPath = "" })).Status == 200, "taken off by whoever can open the page of the file");

            await ExecAsync("""
                INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, N'made-up', @since);
                INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
                """, ("@id", Guid.NewGuid()), ("@area", cards), ("@since", now.AddDays(-1)));
            Task<Reply> Public(Actor who, string level) => SaveAsync(HttpMethod.Post, $"/workspace/area/{cards}/public", who, new { level, key = Base64Url.Encode(new byte[32]) });
            check((await Public(outside, "read")).Status == 403, "area of a card made public: asked about the picture of the card");
            PageFiles.Forget();
            check(await StatusAsync(picture) == 404, "… and nothing went out");
            check((await Public(inside, "read")).Status == 200, "… by whoever can open the page of the picture");
            PageFiles.Forget();
            check(await StatusAsync(picture) == 200, "… and the picture is as public as the card");
            check((await Public(outside, "write")).Status == 200 && (await Public(outside, "none")).Status == 200, "a public area with another level, or closed again: nothing new goes out");

            Task<Reply> Move(Actor who) => SaveAsync(HttpMethod.Post, $"/workspace/area/{shown}/profile", who, new { path = main.Path });
            check((await Move(outside)).Status == 403 && (await Move(inside)).Status == 200, "a card gets a public main page: the same question");
        }

        /// <summary>One look over all pages takes a while: whoever does not need its answer does not wait, and whoever waits holds no connection.</summary>
        public async Task WaitingAsync()
        {
            var (group, others) = (await RoleAsync("group"), await RoleAsync("group"));
            var leader = await AccountAsync("leads6");
            await HoldsAsync(leader.Person, group);
            var limited = await PageAsync("wlimited", group, await AreaAsync("waiting"));
            var open = await PageAsync("wopen", group, null);
            var (file, picture) = (await FileOfAsync(limited.Id), await FileOfAsync(open.Id));
            await ShowsAsync(limited.Id, file);
            await ShowsAsync(open.Id, picture);
            var key = (await AskAsync($"/page/{limited.Path}?keys=1", leader)).Key(file);

            PageFiles.Forget();
            await PageFiles.Elsewhere.Line.WaitAsync();
            List<Task<int>> waiting;
            try
            {
                /* More than the database gives connections to one service (100). */
                waiting = Enumerable.Range(0, 130).Select((_) => StatusAsync(file)).ToList();
                await Task.Delay(1500);
                var quick = Task.WhenAll(StatusAsync(picture), StatusAsync(file, key));
                check(await Task.WhenAny(quick, Task.Delay(TimeSpan.FromSeconds(12))) == quick && (await quick).All((one) => one == 200), "while others wait for a look: a public picture and one with a key are given at once");
                check(waiting.All((one) => !one.IsCompleted), "… and the others still wait");
            }
            finally
            {
                PageFiles.Elsewhere.Line.Release();
            }
            check((await Task.WhenAll(waiting)).All((one) => one == 404), "then each of them has its answer");

            /* Forty public pages, led by four roles, each shows a file of four pages with limited access. */
            async Task<(long Trips, HashSet<Guid> Files)> LookAsync()
            {
                await using var c = new SqlConnection(connectionString);
                await c.OpenAsync();
                c.StatisticsEnabled = true;
                var files = (await PageFiles.LookAsync(c, CancellationToken.None)).Public;
                return ((long)c.RetrieveStatistics()["ServerRoundtrips"]!, files);
            }
            var before = await LookAsync();
            var roles = new List<Guid>();
            for (var i = 0; i < 4; i++)
            {
                roles.Add(await RoleAsync("group"));
                await HoldsAsync((await AccountAsync($"pairs{i}")).Person, roles[i]);
            }
            var files = new List<Guid>();
            for (var i = 0; i < 4; i++)
            {
                var area = await AreaAsync($"pairs{i}");
                if (i == 0) await MayAsync(roles[3], area, "read");
                files.Add(await FileOfAsync((await PageAsync($"whome{i}", others, area)).Id));
            }
            for (var i = 0; i < 40; i++) await ShowsAsync((await PageAsync($"wplace{i}", roles[i % 4], null)).Id, [.. files]);
            var watch = System.Diagnostics.Stopwatch.StartNew();
            var with = await LookAsync();
            Console.WriteLine($"PageFileAccessChecks: 160 more pairs of place and page: {with.Trips - before.Trips} questions more, the look {watch.ElapsedMilliseconds} ms.");
            check(with.Files.Contains(files[0]) && !files.Skip(1).Any(with.Files.Contains), "many places at a time: the same answer as for one");
            check(with.Trips - before.Trips < 160, "… asked once per page and role, not once per pair");
        }

        /// <summary>A sealed page with the open menu of another one; a public page with a part only for the people of an area.</summary>
        public async Task PartsAndMenusAsync()
        {
            var leader = await AccountAsync("leads2");
            var member = await AccountAsync("reads2");
            var group = await RoleAsync("group");
            await HoldsAsync(leader.Person, group);
            var (area, other) = (await AreaAsync("sealed"), await AreaAsync("other"));
            await MayAsync(member.Person, area, "read");
            var seat = await SeatAsync(area);

            var menuPage = await PageAsync("menu", group, other);
            var logo = await FileOfAsync(menuPage.Id);
            var sealedPage = await PageAsync("envelope", group, area);
            var inner = await FileOfAsync(sealedPage.Id);
            await ExecAsync("""
                INSERT INTO app.slug_menu (slug_id, menu, updated_at) VALUES (@m, @menu, @now);
                INSERT INTO app.slug_menu (slug_id, uses_slug_id, updated_at) VALUES (@s, @m, @now);
                UPDATE app.slug SET page_seal = @seal WHERE id = @s;
                """, ("@m", menuPage.Id), ("@s", sealedPage.Id), ("@now", now),
                ("@menu", $"[{{\"label\":\"Start\",\"kind\":\"abs\",\"target\":\"\",\"children\":[],\"image\":\"page-image:{logo}\"}}]"),
                ("@seal", $"{{\"v\":1,\"w\":[{{\"a\":\"{area}\",\"e\":1,\"k\":\"{new string('k', 60)}\"}}]}}"));
            var bySeat = await AskAsync($"/page/{sealedPage.Path}?keys=1&seats={seat.Token}");
            check(bySeat.Status == 200 && await StatusAsync(logo, bySeat.Key(logo)) == 200 && bySeat.Key(logo) is not null, "sealed page with the open menu of another page: the logo has its key");
            check(bySeat.Key(inner) is not null && await StatusAsync(inner, bySeat.Key(inner)) == 200, "… and so have its own files");

            var publicPage = await PageAsync("party", group, null);
            var photo = await FileOfAsync(menuPage.Id);
            var part = await PartAsync(publicPage.Id, photo, area);
            var bySeat2 = await AskAsync($"/page/{publicPage.Path}?keys=1&seats={seat.Token}");
            var byMember = await AskAsync($"/page/{publicPage.Path}?keys=1", member);
            var byLeader = await AskAsync($"/page/{publicPage.Path}?keys=1", leader);
            foreach (var (name, page, who) in new[] { ("seat", bySeat2, (Actor?)null), ("member", byMember, member), ("leader", byLeader, leader) })
                check(page.Key(photo) is not null && (await FileAsync(photo, page.Key(photo), who)) is { Status: 200, Headers.CacheControl.Private: true }, $"part for an area on a public page, {name}: its file has a key");
            var forAll = await AskAsync($"/page/{publicPage.Path}?keys=1");
            check(forAll.Status == 200 && !forAll.Body.Contains(Ids.ToText(photo), StringComparison.OrdinalIgnoreCase) && await StatusAsync(photo) == 404, "… a stranger gets the page without the part, and not the file");
            var older = await AskAsync($"/page/{publicPage.Path}", member);
            var url = JsonDocument.Parse(older.Json.GetProperty("parts")[0].GetProperty("config").GetString()!).RootElement.GetProperty("url").GetString()!;
            check((await AskAsync(new Uri(url).PathAndQuery, member)).Status == 200, "… an app that knows no keys gets an address that opens");
            await RemovedAsync(member.Person, area);
            await ExecAsync("UPDATE app.access SET revoked_at = SYSDATETIMEOFFSET() WHERE id = @id;", ("@id", seat.Id));
            PageFiles.Forget();
            check(await StatusAsync(photo, byMember.Key(photo), member) == 404 && await StatusAsync(photo, bySeat2.Key(photo)) == 404, "… who left the area loses the file, although the page is public");
            check(await StatusAsync(photo, byLeader.Key(photo), leader) == 200, "… who leads the page keeps it");
            await ExecAsync("DELETE FROM app.slug_part WHERE id = @id;", ("@id", part));
            PageFiles.Forget();
            check(await StatusAsync(photo, byLeader.Key(photo)) == 404, "… and with the part its addresses end");
        }

        private async Task<Guid> BlockAsync(string kind, Guid item)
        {
            var report = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.report (id, item_kind, item_id, reason, state, operator_role_id, decision_sha256, receipt_sha256, received_at)
                VALUES (@r, @k, @i, N'other', N'blocked', NEWID(), @h, @h, @now);
                INSERT INTO app.takedown (id, item_kind, item_id, state, report_id, reason_code, since) VALUES (@r, @k, @i, N'blocked', @r, N'other', @now);
                """, ("@r", report), ("@k", kind), ("@i", item), ("@h", RandomNumberGenerator.GetBytes(32)), ("@now", now));
            PageFiles.Forget();
            return report;
        }

        private async Task RestoreAsync(Guid report)
        {
            await ExecAsync("DELETE FROM app.takedown WHERE id = @r; DELETE FROM app.report WHERE id = @r;", ("@r", report));
            PageFiles.Forget();
        }

        /// <summary>Blocked after a report: the page, or the only part that shows a file.</summary>
        public async Task BlockedAsync()
        {
            var leader = await AccountAsync("leads3");
            var group = await RoleAsync("group");
            await HoldsAsync(leader.Person, group);
            var area = await AreaAsync("blocked");
            var seat = await SeatAsync(area);
            var closed = await PageAsync("bclosed", group, area);
            var open = await PageAsync("bopen", group, null);
            var (file, openFile, twice) = (await FileOfAsync(closed.Id), await FileOfAsync(open.Id), await FileOfAsync(open.Id));
            await PartAsync(closed.Id, file);
            var only = await PartAsync(open.Id, openFile);
            var first = await PartAsync(open.Id, twice);
            await PartAsync(open.Id, twice);
            var key = (await AskAsync($"/page/{closed.Path}?keys=1&seats={seat.Token}")).Key(file);
            check(await StatusAsync(file, key) == 200 && await StatusAsync(openFile) == 200, "before: the files open");

            var report = await BlockAsync("page", closed.Id);
            check((await AskAsync($"/page/{closed.Path}?keys=1&seats={seat.Token}")).Status == 451, "blocked page: the page goes to nobody");
            check(await StatusAsync(file, key) != 200 && await StatusAsync(file, null, leader) != 200, "blocked page: nor does its file, by key or by session, whoever leads it");
            await RestoreAsync(report);
            check(await StatusAsync(file, key) == 200, "restored: the same address opens again");

            report = await BlockAsync("page", open.Id);
            check(await FileAsync(openFile) is { Status: 451, Headers.CacheControl.NoStore: true }, "blocked public page: its file goes to nobody");
            await RestoreAsync(report);

            await PartAsync(open.Id, file);
            PageFiles.Forget();
            check(await StatusAsync(file) == 200, "shown on a public page: public");
            report = await BlockAsync("page", open.Id);
            check(await StatusAsync(file) == 404 && await StatusAsync(file, key) == 200, "that page blocked: public no more, the readers of its own page keep it");
            await RestoreAsync(report);

            report = await BlockAsync("part", only);
            check(await StatusAsync(openFile) == 451, "blocked part: a file that only this part shows goes to nobody");
            await RestoreAsync(report);
            report = await BlockAsync("part", first);
            check(await StatusAsync(twice) == 200 && await StatusAsync(openFile) == 200, "blocked part: a file that another part shows, too, stays");
            await RestoreAsync(report);
        }

        /// <summary>A public page led by a role of sixty people, one of whom can open the page of the picture; and the script that finds pictures nobody vouches for.</summary>
        public async Task ManyHoldersAsync()
        {
            var (crowd, few, owners) = (await RoleAsync("group"), await RoleAsync("group"), await RoleAsync("group"));
            await ExecAsync("""
                DECLARE @i int = 0, @root uniqueidentifier, @person uniqueidentifier;
                WHILE @i < 60
                BEGIN
                    SELECT @root = NEWID(), @person = NEWID();
                    INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                    VALUES (@root, N'account', @b, @b, @now, @b, @b, @b), (@person, N'person', @b, @b, @now, @b, @b, @b);
                    INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                    VALUES (NEWID(), @login + CAST(@i AS nvarchar(9)), @b, @b, @b, @b, @now, @root);
                    INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                    VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds'), (NEWID(), @person, @crowd, @person, @b, @now, N'holds');
                    SET @i = @i + 1;
                END;
                """, ("@b", Blob), ("@now", now), ("@login", $"zz-pfa-many-{stamp}-"), ("@crowd", crowd));
            var last = await AccountAsync("last");
            await HoldsAsync(last.Person, crowd);
            var outsider = await AccountAsync("outsider");
            await HoldsAsync(outsider.Person, few);
            var area = await AreaAsync("many");
            await MayAsync(last.Person, area, "read");
            var home = await PageAsync("mhome", owners, area);
            var (big, small) = (await PageAsync("mbig", crowd, null), await PageAsync("msmall", few, null));
            var (shown, missing) = (await FileOfAsync(home.Id), await FileOfAsync(home.Id));
            await ShowsAsync(big.Id, shown);
            await ShowsAsync(small.Id, missing);
            PageFiles.Forget();
            var watch = System.Diagnostics.Stopwatch.StartNew();
            check(await StatusAsync(shown) == 200, "sixty people lead a public page, one of them can open the page of the picture: everybody gets it");
            Console.WriteLine($"PageFileAccessChecks: 61 holders of the leading role, the first look {watch.ElapsedMilliseconds} ms.");
            check(await StatusAsync(missing) == 404, "nobody who leads the public page can open the page of the picture: it stays limited");

            PageFiles.Forget();
            watch.Restart();
            await StatusAsync(shown);
            Console.WriteLine($"PageFileAccessChecks: … and the next one {watch.ElapsedMilliseconds} ms.");

            /* Personal links that open the page through a role: one, and then 300 with very many ways to that role (4 storeys of 7, each held by all of the next). */
            var (tower, top) = (await PageAsync("mtower", owners, area), await RoleAsync("group"));
            await MayAsync(top, area, "read");
            var climber = await AccountAsync("climber");
            var ledByClimber = await RoleAsync("group");
            await HoldsAsync(climber.Person, ledByClimber);
            var (byClimber, high) = (await PageAsync("mclimb", ledByClimber, null), await FileOfAsync(tower.Id));
            await ShowsAsync(byClimber.Id, high);
            var (aside, onlyLink, below) = (await AreaAsync("mtowerelse"), Guid.NewGuid(), await RoleAsync("group"));
            await HoldsAsync(below, top);
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@id, @a, @t, @b, 1, @now, @b);
                INSERT INTO app.access_role (access_id, role_id, granted_at) VALUES (@id, @r, @now);
                INSERT INTO app.access_holder (access_id, role_id, since) VALUES (@id, @p, @now);
                """, ("@id", onlyLink), ("@a", aside), ("@t", RandomNumberGenerator.GetBytes(32)), ("@b", Blob), ("@now", now), ("@r", below), ("@p", climber.Person));
            PageFiles.Forget();
            check(await StatusAsync(high) == 200, "whoever leads a public page opens the page of the picture through the role of their personal link: everybody gets it");
            await ExecAsync("DELETE FROM app.access_holder WHERE access_id = @id; DELETE FROM app.access_role WHERE access_id = @id;", ("@id", onlyLink));
            PageFiles.Forget();
            check(await StatusAsync(high) == 404, "… without that link: nobody");
            await ExecAsync("""
                CREATE TABLE #g (i int NOT NULL PRIMARY KEY, id uniqueidentifier NOT NULL);
                INSERT INTO #g SELECT TOP 28 ROW_NUMBER() OVER (ORDER BY object_id) - 1, NEWID() FROM sys.all_objects;
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed) SELECT id, N'group', @b, @b, @now, @b, @b, @b FROM #g;
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                SELECT NEWID(), g.id, h.id, g.id, @b, @now, N'holds' FROM #g g JOIN #g h ON h.i / 7 = g.i / 7 + 1
                UNION ALL SELECT NEWID(), g.id, @top, g.id, @b, @now, N'holds' FROM #g g WHERE g.i / 7 = 3;
                CREATE TABLE #l (i int NOT NULL PRIMARY KEY, id uniqueidentifier NOT NULL);
                INSERT INTO #l SELECT TOP 300 ROW_NUMBER() OVER (ORDER BY object_id) - 1, NEWID() FROM sys.all_objects;
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) SELECT id, @else, HASHBYTES('SHA2_256', CAST(id AS binary(16))), @b, 1, @now, @b FROM #l;
                INSERT INTO app.access_role (access_id, role_id, granted_at) SELECT l.id, g.id, @now FROM #l l JOIN #g g ON g.i = l.i % 7;
                INSERT INTO app.access_holder (access_id, role_id, since) SELECT id, @person, @now FROM #l WHERE i = 299;
                """, ("@b", Blob), ("@now", now), ("@top", top), ("@else", aside), ("@person", climber.Person));
            var asking = typeof(PageFiles).GetNestedType("Vouching", System.Reflection.BindingFlags.NonPublic)!;
            var openers = asking.GetMethod("OpenersAsync", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance)!;
            await using (var own = new SqlConnection(connectionString))
            {
                await own.OpenAsync();
                watch.Restart();
                var may = await (Task<HashSet<Guid>>)openers.Invoke(Activator.CreateInstance(asking, own, CancellationToken.None), [tower.Id])!;
                check(may.SetEquals([last.Account, climber.Account]), $"who can open a page, with 300 personal links under four storeys of roles: exactly these two ({may.Count})");
            }
            Console.WriteLine($"PageFileAccessChecks: 300 personal links under four storeys of roles: {watch.ElapsedMilliseconds} ms (way by way it takes longer than the time limit of the database).");
            await ExecAsync("DELETE x FROM app.access_role x JOIN app.access a ON a.id = x.access_id WHERE a.area_id = @else;", ("@else", aside));

            static string? Script(string? from)
            {
                for (; from is not null; from = Path.GetDirectoryName(from))
                    if (Path.Combine(from, "backend", "Api", "Sql", "diagnostics", "page-files.sql") is var one && File.Exists(one)) return one;
                return null;
            }
            if ((Script(AppContext.BaseDirectory) ?? Script(Directory.GetCurrentDirectory())) is not { } script)
            {
                Console.WriteLine("PageFileAccessChecks: page-files.sql not found from here — skipped.");
                return;
            }
            var sql = await File.ReadAllTextAsync(script);
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            await using var reader = await cmd.ExecuteReaderAsync();
            await reader.ReadAsync();
            var (all, given, not) = (reader.GetInt32(1), reader.GetInt32(2), reader.GetInt32(3));
            await reader.NextResultAsync();
            var rows = new List<(string Kind, string On, string Of, int Files)>();
            while (await reader.ReadAsync()) rows.Add((reader.GetString(1), reader.GetString(2), reader.GetString(3), reader.GetInt32(4)));
            check(all == given + not && given > 0 && rows.Contains(("page", small.Path, home.Path, 1)) && rows.All((one) => one.On != big.Path), "page-files.sql: names the page with the missing picture, and not the other one");
        }

        /// <summary>The secret beside the files: damaged, it is replaced once; what is missing and what is refused look the same.</summary>
        public async Task SecretAsync()
        {
            var leader = await AccountAsync("leads5");
            var group = await RoleAsync("group");
            await HoldsAsync(leader.Person, group);
            var page = await PageAsync("secret", group, await AreaAsync("secret"));
            var (file, lost) = (await FileOfAsync(page.Id), await FileOfAsync(page.Id));
            await ShowsAsync(page.Id, file, lost);
            async Task<string> KeyAsync() => (await AskAsync($"/page/{page.Path}?keys=1", leader)).Key(file)!;
            var before = await KeyAsync();
            PageFiles.Restart();
            check(await KeyAsync() == before && await StatusAsync(file, before) == 200, "the service started anew: the same secret, the same keys");
            var secret = Path.Combine(folder, "page-files.key");
            await File.WriteAllBytesAsync(secret, [1, 2, 3]);
            PageFiles.Restart();
            var after = await KeyAsync();
            check(new FileInfo(secret).Length == 32 && after != before && await StatusAsync(file, before) == 404 && await StatusAsync(file, after) == 200, "a damaged secret is replaced, and new keys open");
            PageFiles.Restart();
            check(await KeyAsync() == after && await StatusAsync(file, after) == 200, "… once: the next start keeps it");

            static string Look(Reply one) => $"{one.Status} {one.Headers.CacheControl} {one.Content.ContentType} {one.Body}";
            var refused = Look(await FileAsync(file));
            File.Delete(Path.Combine(folder, lost.ToString("N") + ".img"));
            check(refused.StartsWith("404 no-store", StringComparison.Ordinal) && refused == Look(await FileAsync(Guid.NewGuid())) && refused == Look(await FileAsync(lost, null, leader)),
                "not for you, not there, lost on the disk: one and the same answer");

            var unused = await FileOfAsync(page.Id);
            var images = (await AskAsync($"/workspace/page-images/{page.Path}", leader)).Json.GetProperty("images").EnumerateArray()
                .ToDictionary((one) => Guid.Parse(one.GetProperty("id").GetString()!), (one) => one.GetProperty("shown"));
            check(images[file].GetBoolean() && !images[unused].GetBoolean(), "editor: the list says which files the page itself shows");
        }
    }
}
