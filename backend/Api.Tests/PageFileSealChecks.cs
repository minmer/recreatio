using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 0155 — DIE DATEIEN EINER VERSIEGELTEN SEITE.
///
/// <para>
/// <b>Ohne Datenbank:</b> welche Hülle zu welcher Fassung passt.
/// </para>
///
/// <para>
/// <b>Mit Datenbank</b> (<see cref="Phase0Db"/>, nie die Produktion): die echten Endpunkte über Reflexion — auf einer
/// versiegelten Seite kommt nichts Offenes an; eine versiegelte Datei geht hinaus nur als
/// versiegelte Bytes ohne Namen und Art; eine offene alte wird daneben versiegelt und geht danach nur noch versiegelt
/// hinaus, ihre offene Abschrift bleibt bis zur Bestätigung; ein neuer Seitenschlüssel braucht genau die Hüllen aller
/// Dateien, wieder offen erst, wenn keine mehr versiegelt ist; Wegnehmen räumt beide Dateien weg. Zeilen mit dem
/// Präfix <c>zz-pfs</c>, Dateien in einem eigenen Ordner, der danach verschwindet.
/// </para>
/// </summary>
internal static class PageFileSealChecks
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        Pure(check);

        var connection = Phase0Db.Connection("PageFileSealChecks");
        if (connection is null) { Console.WriteLine($"PageFileSealChecks: {count} checks passed (no database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var folder = Path.Combine(Path.GetTempPath(), $"zz-pfs-{Guid.NewGuid():N}");
        try
        {
            await new Scenario(connection, folder, check).RunAsync();
        }
        finally
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        Console.WriteLine($"PageFileSealChecks: {count} checks passed (with database).");
    }

    private static string Envelope(int version) => $"rcs1.{version}.{new string('A', 70)}";

    private static void Pure(Action<bool, string> check)
    {
        check(PageImage.MetaFits(Envelope(3), 3), "file meta: an envelope under the page key's version fits");
        check(!PageImage.MetaFits(Envelope(2), 3) && !PageImage.MetaFits(Envelope(13), 1), "file meta: under another version it does not");
        check(!PageImage.MetaFits("{\"n\":\"photo.png\"}", 1) && !PageImage.MetaFits(null, 1) && !PageImage.MetaFits("", 1),
            "file meta: anything open (a name in JSON) or nothing is no meta");
        check(!PageImage.MetaFits($"rcs1.1.{new string('A', PageImage.MaxMetaLength)}", 1), "file meta: never without a limit");
        check(PageImage.MaxSealedBytes > 30 * 1024 * 1024 + 48, "file meta: the largest file still fits once sealed");
    }

    private sealed record Key(Guid Id, RSA Rsa);

    private sealed record Actor(string Name, Guid Account, Key Root, Key Person, string Secret);

    private sealed record Reply(int Status, string Body, byte[] Bytes, string? Type, string? Disposition);

    private sealed class Scenario(string connectionString, string folder, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

        /* Ein Bild, wie es offen ankäme: der Kopf eines PNG und etwas danach — erfunden. */
        private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, .. Enumerable.Range(0, 120).Select((i) => (byte)i)];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly IConfiguration config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Page:ImageDirectory"] = folder }).Build();
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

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

        private async Task<object?> ScalarAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            var v = await cmd.ExecuteScalarAsync();
            return v is DBNull ? null : v;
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

        private async Task HoldsAsync(Guid from, Guid to) =>
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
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
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at)
                VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-pfs-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id),
                ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root.Id, person.Id);
            return new Actor(name, account, root, person, secret);
        }

        /// <summary>Der Endpunkt selbst (private Methode), mit Keks, Kopfzeilen und genau diesen Bytes im Körper.</summary>
        private async Task<Reply> CallAsync(
            Type type, string method, Actor? who, byte[]? body, string? contentType,
            IReadOnlyDictionary<string, string>? headers, bool withConfig, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            foreach (var (name, value) in headers ?? new Dictionary<string, string>()) ctx.Request.Headers[name] = value;
            if (contentType is not null) ctx.Request.ContentType = contentType;
            ctx.Request.Body = new MemoryStream(body ?? []);
            ctx.Request.ContentLength = body?.Length ?? 0;
            var response = new MemoryStream();
            ctx.Response.Body = response;

            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)
                    ?? throw new MissingMethodException(type.Name, method);
            object?[] args = withConfig ? [ctx, db, config, .. rest] : [ctx, db, .. rest];
            await (Task)m.Invoke(null, args)!;
            var bytes = response.ToArray();
            return new Reply(ctx.Response.StatusCode, Encoding.UTF8.GetString(bytes), bytes, ctx.Response.ContentType,
                ctx.Response.Headers.ContentDisposition.ToString());
        }

        private Task<Reply> UploadOpenAsync(Actor who, string path, byte[] bytes) =>
            CallAsync(typeof(PageImage), "UploadAsync", who, bytes, "image/png", null, true, path, "made-up-photo.png", null, null);

        private Task<Reply> UploadSealedAsync(Actor who, string path, Guid id, byte[] bytes, string meta) =>
            CallAsync(typeof(PageImage), "UploadAsync", who, bytes, PageImage.SealedType,
                new Dictionary<string, string> { [PageImage.MetaHeader] = meta }, true, path, null, "1", Ids.ToText(id));

        private Task<Reply> ServeAsync(Guid id, Actor? who = null) => CallAsync(typeof(PageImage), "ServeAsync", who, null, null, null, true, id);

        private Task<Reply> SealBesideAsync(Actor who, Guid id, byte[] bytes, string meta) =>
            CallAsync(typeof(PageImage), "SealBesideAsync", who, bytes, PageImage.SealedType,
                new Dictionary<string, string> { [PageImage.MetaHeader] = meta }, true, id);

        private Task<Reply> OpenAgainAsync(Actor who, Guid id, byte[]? bytes) =>
            CallAsync(typeof(PageImage), "OpenAgainAsync", who, bytes, bytes is null ? null : "image/png", null, true, id, "made-up-photo.png");

        /// <summary>Den Schlüssel der Seite erneuern oder sie öffnen — unterschrieben wie <c>signChange</c>.</summary>
        private Task<Reply> SealPageAsync(Actor who, Key owner, string path, string bodyText)
        {
            var record = new ChangeRecord
            {
                Act = "page-seal", Thing = Changes.PageThing(path), RoleId = owner.Id, ByRoleId = who.Root.Id, PersonId = who.Person.Id,
                Body = ChangeRecord.BodyOf(Encoding.UTF8.GetBytes(bodyText)), At = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            };
            var proof = new Changes.Proof(record.Act, record.Thing, Ids.ToText(owner.Id), Ids.ToText(who.Person.Id), record.Body, record.At,
                Ids.ToText(who.Root.Id), Base64Url.Encode(record.Sign(who.Root.Rsa)));
            return CallAsync(typeof(Page), "SealAsync", who, Encoding.UTF8.GetBytes(bodyText), "application/json",
                new Dictionary<string, string> { [Changes.Header] = Base64Url.Encode(JsonSerializer.SerializeToUtf8Bytes(proof, Json)) },
                false, path, JsonSerializer.Deserialize<Page.SealRequest>(bodyText, Json));
        }

        private static string SealBody(object? seal, IEnumerable<object> files) => JsonSerializer.Serialize(new
        {
            seal, title = (string?)null, lead = (string?)null, theme = (string?)null, logic = (string?)null, subject = (string?)null,
            parts = Array.Empty<object>(), menu = (string?)null, files
        }, Json);

        private string Disk(Guid id, string ext) => Path.Combine(folder, id.ToString("N") + ext);

        private async Task<(string? Type, string? Name, string? Meta, bool Kept)?> RowAsync(Guid id)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SELECT content_type, name, sealed_meta, open_kept FROM app.page_image WHERE id = @id;", c);
            cmd.Parameters.AddWithValue("@id", id);
            await using var r = await cmd.ExecuteReaderAsync();
            if (!await r.ReadAsync()) return null;
            return (r.GetString(0), r.IsDBNull(1) ? null : r.GetString(1), r.IsDBNull(2) ? null : r.GetString(2), r.GetBoolean(3));
        }

        /* -- Der Ablauf -------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            if (await ScalarAsync("SELECT COL_LENGTH('app.page_image', 'sealed_meta');") is null)
            {
                check(false, "0155: app.page_image.sealed_meta exists on the test database");
                return;
            }

            var a = await AccountAsync("a");
            var stranger = await AccountAsync("stranger");

            /* Eine Gruppe R, die A's Person hält; R führt die Adresse. Die Seite ist nur mit Zugang (Bereich X) und versiegelt (Fassung 1). */
            var r = await RoleAsync("group");
            await HoldsAsync(a.Person.Id, r.Id);
            var area = Guid.NewGuid();
            var path = $"zz-pfs-{stamp}";
            var slug = Guid.NewGuid();
            var wrap = new string('k', 60);
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@area, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@area, 1, N'initial', @now);
                INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (@id, @p, @now, @r, @now);
                INSERT INTO app.slug_area (slug_id, area_id) VALUES (@id, @area);
                UPDATE app.slug SET page_seal = @seal WHERE id = @id;
                """, ("@area", area), ("@name", $"zz-pfs {stamp}"), ("@now", now), ("@id", slug), ("@p", path), ("@r", r.Id),
                ("@seal", $"{{\"v\":1,\"w\":[{{\"a\":\"{area}\",\"e\":1,\"k\":\"{wrap}\"}}]}}"));

            /* 1. Auf einer versiegelten Seite kommt nichts Offenes an — der Browser versiegelt (Urteil „sealed"). */
            var open = await UploadOpenAsync(a, path, Png);
            check(open.Status == 409 && open.Body.Contains("\"verdict\":\"sealed\"", StringComparison.Ordinal)
                  && (int)(await ScalarAsync("SELECT COUNT(*) FROM app.page_image WHERE slug_id = @s;", ("@s", slug)))! == 0,
                "sealed page: an open file is refused (409, verdict sealed) and nothing is stored");

            /* 2. Versiegelt hochladen: nur unter der jetzigen Fassung, nur als Hülle. */
            var sealedBytes = RandomNumberGenerator.GetBytes(200);
            var first = Guid.NewGuid();
            check((await UploadSealedAsync(a, path, first, sealedBytes, Envelope(2))).Status == 409, "sealed upload: a meta under another key version is refused");
            check((await UploadSealedAsync(a, path, first, sealedBytes, "{\"n\":\"photo.png\"}")).Status == 409, "sealed upload: an open meta is refused");
            check((await UploadSealedAsync(stranger, path, first, sealedBytes, Envelope(1))).Status == 403, "sealed upload: only who writes the page");
            var up = await UploadSealedAsync(a, path, first, sealedBytes, Envelope(1));
            var row = await RowAsync(first);
            check(up.Status == 200 && row is { Type: PageImage.SealedType, Name: null, Kept: false } && row.Value.Meta == Envelope(1),
                "sealed upload: stored without a name and without its type, with its meta");
            check(File.Exists(Disk(first, ".sealed")) && !File.Exists(Disk(first, ".img"))
                  && File.ReadAllBytes(Disk(first, ".sealed")).SequenceEqual(sealedBytes),
                "sealed upload: on disk only the sealed bytes");
            check((await UploadSealedAsync(a, path, first, sealedBytes, Envelope(1))).Status == 409, "sealed upload: the same id twice is refused");

            /* 3. Wer die Seite nicht öffnet, bekommt nichts; wer sie öffnet, die versiegelten Bytes, ohne Namen, ohne Art. */
            check((await ServeAsync(first)).Status == 404 && (await ServeAsync(first, stranger)).Status == 404, "stranger with the id: the page does not open for them, nor does its file");
            var served = await ServeAsync(first, a);
            check(served.Status == 200 && served.Type == PageImage.SealedType && served.Bytes.SequenceEqual(sealedBytes)
                  && string.IsNullOrEmpty(served.Disposition),
                "who may open the page: only the sealed bytes, as octet-stream, without a file name");

            /* 4. Eine alte offene Datei derselben Seite — so lag es bis 0155. */
            var old = Guid.NewGuid();
            Directory.CreateDirectory(folder);
            await File.WriteAllBytesAsync(Disk(old, ".img"), Png);
            await ExecAsync("""
                INSERT INTO app.page_image (id, slug_id, content_type, byte_length, name, created_at, created_by_role_id)
                VALUES (@id, @s, N'image/png', @n, N'made-up-photo.png', @now, @r);
                """, ("@id", old), ("@s", slug), ("@n", Png.Length), ("@now", now), ("@r", r.Id));
            check((await ServeAsync(old, a)).Type == "image/png", "old open file: still served open before it is sealed");

            var beside = RandomNumberGenerator.GetBytes(Png.Length + 48);
            check((await SealBesideAsync(stranger, old, beside, Envelope(1))).Status == 404, "seal beside: only who writes the page; anybody else hears the same as about no file");
            check((await SealBesideAsync(a, old, beside, Envelope(2))).Status == 409, "seal beside: under the current key version only");
            var sealedBeside = await SealBesideAsync(a, old, beside, Envelope(1));
            var oldRow = await RowAsync(old);
            check(sealedBeside.Status == 200 && oldRow is { Kept: true, Name: "made-up-photo.png", Type: "image/png" } && oldRow.Value.Meta == Envelope(1),
                "seal beside: sealed, the open copy kept (name and type stay until confirmed)");
            var afterBeside = await ServeAsync(old, a);
            check(afterBeside.Type == PageImage.SealedType && afterBeside.Bytes.SequenceEqual(beside) && File.Exists(Disk(old, ".img")),
                "seal beside: from now on only the sealed file goes out; the open one still lies beside it");
            check((await SealBesideAsync(a, old, beside, Envelope(1))).Status == 409, "seal beside: a sealed file is not sealed again");

            /* 5. Die Liste für den Editor und die Seite für wen sie liest. */
            var list = await CallAsync(typeof(PageImage), "ListAsync", a, null, null, null, true, path);
            check(list.Status == 200 && list.Body.Contains("\"openKept\":true", StringComparison.Ordinal)
                  && list.Body.Contains($"\"sealed\":\"{Envelope(1)}\"", StringComparison.Ordinal),
                "list: sealed files with their meta, kept copies marked");
            var page = await CallAsync(typeof(Page), "ShowAsync", a, null, null, null, true, path, null, null, null, null, null);
            check(page.Status == 200 && page.Body.Contains(Ids.ToText(first), StringComparison.Ordinal) && page.Body.Contains(Ids.ToText(old), StringComparison.Ordinal)
                  && page.Body.Contains("\"files\":[", StringComparison.Ordinal),
                "page: who may read it gets both sealed files with their metas");
            var refused = await CallAsync(typeof(Page), "ShowAsync", stranger, null, null, null, true, path, null, null, null, null, null);
            check(refused.Status == 403 && !refused.Body.Contains(Ids.ToText(first), StringComparison.Ordinal), "page: a stranger gets neither the page nor its file list");

            /* 6. Ein neuer Seitenschlüssel braucht genau die Hüllen aller versiegelten Dateien — unter ihm. */
            var v2 = new { v = 2, w = new[] { new { a = Ids.ToText(area), e = 1, k = wrap } } };
            check((await SealPageAsync(a, r, path, SealBody(v2, [new { id = Ids.ToText(first), meta = Envelope(2) }]))).Status == 409,
                "renew: a file left out is refused");
            check((await SealPageAsync(a, r, path, SealBody(v2, [new { id = Ids.ToText(first), meta = Envelope(1) }, new { id = Ids.ToText(old), meta = Envelope(2) }]))).Status == 400,
                "renew: a meta still under the old key is refused");
            var renewed = await SealPageAsync(a, r, path, SealBody(v2, [new { id = Ids.ToText(first), meta = Envelope(2) }, new { id = Ids.ToText(old), meta = Envelope(2) }]));
            check(renewed.Status == 200 && (await RowAsync(first))?.Meta == Envelope(2) && (await RowAsync(old))?.Meta == Envelope(2)
                  && File.ReadAllBytes(Disk(first, ".sealed")).SequenceEqual(sealedBytes),
                "renew: both metas under the new key in the same step; the files themselves stay");

            /* 7. Wieder offen: erst, wenn keine Datei mehr versiegelt ist. */
            check((await SealPageAsync(a, r, path, SealBody(null, []))).Status == 409
                  && await ScalarAsync("SELECT page_seal FROM app.slug WHERE id = @id;", ("@id", slug)) is string,
                "unseal: refused while files are still sealed; the page stays sealed");

            /* 8. Der Eigentümer bestätigt: die offene Abschrift geht. */
            var confirmed = await CallAsync(typeof(PageImage), "ConfirmSealedAsync", a, null, null, null, true, path);
            var confirmedRow = await RowAsync(old);
            check(confirmed.Status == 200 && confirmed.Body.Contains("\"deleted\":1", StringComparison.Ordinal) && !File.Exists(Disk(old, ".img"))
                  && confirmedRow is { Kept: false, Name: null, Type: PageImage.SealedType },
                "confirm: the open copy is deleted, the row keeps no name and no type");

            /* 9. Öffnen: ohne offene Abschrift nur mit der geöffneten Datei, geprüft wie beim ersten Hochladen. */
            check((await OpenAgainAsync(a, old, null)).Status == 409, "open again: without a kept copy, the opened file must be sent");
            check((await OpenAgainAsync(a, old, Encoding.UTF8.GetBytes("<html>not a picture at all</html>"))).Status == 400, "open again: checked like an upload");
            var reopened = await OpenAgainAsync(a, old, Png);
            check(reopened.Status == 200 && (await RowAsync(old)) is { Meta: null, Type: "image/png", Name: "made-up-photo.png" }
                  && !File.Exists(Disk(old, ".sealed")) && (await ServeAsync(old, a)).Bytes.SequenceEqual(Png),
                "open again: open on disk and in the row, the sealed file gone");
            check((await OpenAgainAsync(a, first, Png)).Status == 200, "open again: the second file too");

            var unsealed = await SealPageAsync(a, r, path, SealBody(null, []));
            check(unsealed.Status == 200 && await ScalarAsync("SELECT page_seal FROM app.slug WHERE id = @id;", ("@id", slug)) is null,
                "unseal: once every file is open, the page opens");

            /* 10. Wegnehmen räumt beide Dateien weg. */
            var both = Guid.NewGuid();
            await File.WriteAllBytesAsync(Disk(both, ".img"), Png);
            await File.WriteAllBytesAsync(Disk(both, ".sealed"), beside);
            await ExecAsync("""
                INSERT INTO app.page_image (id, slug_id, content_type, byte_length, name, created_at, created_by_role_id, sealed_meta, open_kept)
                VALUES (@id, @s, N'image/png', @n, N'made-up-photo.png', @now, @r, @m, 1);
                """, ("@id", both), ("@s", slug), ("@n", Png.Length), ("@now", now), ("@r", r.Id), ("@m", Envelope(2)));
            var dropped = await CallAsync(typeof(PageImage), "DeleteAsync", a, null, null, null, true, both, null);
            check(dropped.Status == 200 && !File.Exists(Disk(both, ".img")) && !File.Exists(Disk(both, ".sealed")) && await RowAsync(both) is null,
                "delete: the row, the open and the sealed file go together");
        }
    }
}
