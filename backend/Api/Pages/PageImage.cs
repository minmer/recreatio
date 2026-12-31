using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// BILDER EINER SEITE (0062) — vor allem die Hintergründe der Slajdy.
///
/// <para>
/// <b>So offen wie die Seite.</b> Ein Hintergrund wird jedem gezeigt, der die
/// Seite öffnet, auch ohne Konto: auf einer öffentlichen Seite allen, auf
/// einer Seite nur mit Zugang denen, für die sie aufgeht; was nur in einem Teil
/// für eine Gruppe steht, nur ihr
/// (<see cref="PageFiles"/> — dort steht auch, wie die Adresse das trägt).
/// </para>
///
/// <para>
/// <b>Hochladen darf, wer die Seite schreibt</b> (<see cref="Access"/>) — und
/// nur Bekanntes: der Typ steht in einer festen Liste, und die ersten Bytes
/// müssen dazu passen. Ausgeliefert wird mit genau diesem Typ und
/// <c>nosniff</c>, damit aus einem „Bild" nie eine Seite wird.
/// </para>
///
/// <para>
/// <b>0063 — auch Dateien.</b> Die Bausteine aus den Ereignisseiten (Pliki,
/// Mapa) bringen das Regulamin als PDF, Dokumente und GPX-Tracks mit. Alles,
/// was kein Bild ist, geht als Download hinaus und unter einer Sandbox: eine
/// XML-Datei, die der Browser als Seite öffnete, liefe sonst unter der Adresse
/// des Dienstes — dort, wo die Sitzung liegt.
/// </para>
///
/// <para>
/// <b>2026-10-19 — auch Filme und Klänge</b> (eine Präsentation: ein Feuer in
/// Schleife, die Geräusche eines Gartens). Sie gehen wie Bilder hinaus — im
/// Element, nicht als Download — und mit Teilabruf (<c>Range</c>): ohne ihn
/// spielt Safari kein MP4, und kein Browser kann im Film springen.
/// </para>
///
/// <para>
/// <b>0155 — die Dateien einer VERSIEGELTEN Seite sind versiegelt</b> (2026-12-25). Der Browser versiegelt jede
/// unter einem eigenen Schlüssel; den Schlüssel, Namen, Art und Grösse unter dem Seitenschlüssel (<c>sealed_meta</c>,
/// eine Hülle wie die Stücke der Seite, <see cref="Page.IsEnvelope"/>). Hier liegt dann nur
/// <c>&lt;id&gt;.sealed</c>; ausgeliefert wird es denen, für die die Seite aufgeht (<see cref="PageFiles"/>) — lesen kann es,
/// wer ihren Schlüssel hat. Eine Datei, die vor dem Versiegeln offen lag, wird DANEBEN versiegelt (<c>open_kept</c>): die offene
/// geht nie mehr hinaus und wird gelöscht, wenn der Eigentümer bestätigt. Wieder öffnen geht denselben Weg zurück.
/// </para>
/// </summary>
public static class PageImage
{
    private const int MaxImageBytes = 8 * 1024 * 1024;
    private const int MaxFileBytes = 25 * 1024 * 1024;
    private const int MaxMediaBytes = 30 * 1024 * 1024;

    private static readonly string[] Images = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

    /// <summary>2026-10-19 — Filme und Klänge einer Präsentation (die Liste steht auch in <c>pageImages.ts</c>).</summary>
    private static readonly string[] Media = ["video/mp4", "video/webm", "audio/mpeg", "audio/mp4", "audio/ogg", "audio/wav"];

    /// <summary>0063 — was ausser Bildern an einer Seite liegen darf.</summary>
    private static readonly string[] Documents =
    [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "application/vnd.oasis.opendocument.text",
        "application/vnd.oasis.opendocument.spreadsheet",
        "application/vnd.oasis.opendocument.presentation",
        "application/gpx+xml"
    ];

    public static bool IsImage(string type) => Images.Contains(type);

    /// <summary>2026-10-19 — ein Film oder ein Klang: ausgeliefert wie ein Bild, mit Teilabruf.</summary>
    public static bool IsMedia(string type) => Media.Contains(type);

    public static bool Allowed(string type) => Images.Contains(type) || Documents.Contains(type) || Media.Contains(type);

    public static int MaxBytesOf(string type) => IsImage(type) ? MaxImageBytes : IsMedia(type) ? MaxMediaBytes : MaxFileBytes;

    /// <summary>0155 — so steht eine versiegelte Datei in der Zeile; ihre Art liegt in ihrer Hülle.</summary>
    public const string SealedType = "application/octet-stream";

    /// <summary>0155 — die grösste Datei (30 MB) und was das Versiegeln anhängt (Kopf, Nonce, Etikett: 48 Byte), mit Rand.</summary>
    public const int MaxSealedBytes = MaxMediaBytes + 1024;

    /// <summary>0155 — die Hülle mit Schlüssel, Name, Art und Grösse einer Datei; kurz, aber nie ohne Grenze.</summary>
    public const int MaxMetaLength = 2000;

    /// <summary>0155 — die Kopfzeile, in der der Browser die Hülle einer versiegelten Datei mitschickt.</summary>
    public const string MetaHeader = "X-File-Meta";

    /// <summary>Passt die Hülle zur Seite — eine Hülle, unter der jetzigen Fassung des Seitenschlüssels?</summary>
    public static bool MetaFits(string? meta, int version) =>
        meta is not null && meta.Length <= MaxMetaLength && Page.IsEnvelope(meta)
        && meta.StartsWith($"{Page.SealPrefix}{version}.", StringComparison.Ordinal);

    public static void Map(WebApplication app)
    {
        app.MapPost("/workspace/page-image/{*path}", UploadAsync);
        app.MapGet("/workspace/page-images/{*path}", ListAsync);
        app.MapDelete("/workspace/page-image-file/{id:guid}", DeleteAsync);
        app.MapGet("/page-image/{id:guid}", ServeAsync);
        app.MapGet("/page-image/{id:guid}/outside", PageFiles.OutsideAsync);

        /* 0155 — eine offene Datei einer versiegelten Seite daneben versiegeln, eine versiegelte wieder öffnen, die offenen Abschriften löschen. */
        app.MapPut("/workspace/page-image-file/{id:guid}/sealed", SealBesideAsync);
        app.MapPost("/workspace/page-image-file/{id:guid}/open", OpenAgainAsync);
        app.MapPost("/workspace/page-files-confirm/{*path}", ConfirmSealedAsync);
    }

    internal static string Root(IConfiguration config) =>
        Path.GetFullPath(config["Page:ImageDirectory"] ?? Path.Combine(AppContext.BaseDirectory, "public-page-files"));

    internal static string FileOf(IConfiguration config, Guid id) => Path.Combine(Root(config), id.ToString("N") + ".img");

    /// <summary>0155 — die versiegelte Datei, neben der offenen.</summary>
    internal static string SealedFileOf(IConfiguration config, Guid id) => Path.Combine(Root(config), id.ToString("N") + ".sealed");

    /// <summary>Beide, wo eine Datei liegen kann — wer sie wegräumt, räumt beide weg.</summary>
    internal static IEnumerable<string> FilesOf(IConfiguration config, Guid id) => [FileOf(config, id), SealedFileOf(config, id)];

    /// <summary><c>false</c>: one of them is still there.</summary>
    internal static bool DeleteFiles(IConfiguration config, Guid id)
    {
        var gone = true;
        foreach (var path in FilesOf(config, id))
        {
            try { File.Delete(path); }
            catch (DirectoryNotFoundException) { }
            catch (IOException) { gone = false; }
            catch (UnauthorizedAccessException) { gone = false; }
        }
        return gone;
    }

    /* -- 0155: ob es die Spalten schon gibt ----------------------------------------------------------- */

    private static volatile bool sealedReady;
    private static long sealedCheckedAt;

    /// <summary>Gibt es <c>page_image.sealed_meta</c>? Der Dienst geht manchmal vor der Migration hinaus. Ein „ja" gilt für immer, ein „nein" eine halbe Minute.</summary>
    internal static async Task<bool> SealedReadyAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (sealedReady) return true;
        var now = Environment.TickCount64;
        var last = Interlocked.Read(ref sealedCheckedAt);
        if (last != 0 && now - last < 30_000) return false;
        await using var cmd = new SqlCommand(
            "SELECT CASE WHEN COL_LENGTH(N'app.page_image', N'sealed_meta') IS NULL OR COL_LENGTH(N'app.page_image', N'open_kept') IS NULL THEN 0 ELSE 1 END;", connection, tx);
        var there = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
        Interlocked.Exchange(ref sealedCheckedAt, now);
        if (there) sealedReady = true;
        return there;
    }

    /// <summary>Die versiegelten Dateien einer Seite: Kennung und Hülle — was der Browser zum Öffnen braucht.</summary>
    internal static async Task<List<(Guid Id, string Meta)>> SealedOfAsync(SqlConnection connection, Guid slugId, CancellationToken ct, SqlTransaction? tx = null)
    {
        var found = new List<(Guid, string)>();
        if (!await SealedReadyAsync(connection, ct, tx)) return found;
        await using var cmd = new SqlCommand(
            "SELECT id, sealed_meta FROM app.page_image WHERE slug_id = @slug AND sealed_meta IS NOT NULL ORDER BY created_at;", connection, tx);
        cmd.Parameters.AddWithValue("@slug", slugId);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) found.Add((reader.GetGuid(0), reader.GetString(1)));
        return found;
    }

    /// <summary>Die Fassung des Seitenschlüssels — oder <c>null</c>: die Seite ist offen.</summary>
    private static async Task<int?> SealVersionAsync(SqlConnection connection, Guid slugId, CancellationToken ct) =>
        Page.ReadSeal(await Page.SealOfAsync(connection, slugId, ct))?.Version;

    /// <summary>Den ganzen Körper der Anfrage lesen — höchstens <paramref name="most"/> Byte.</summary>
    private static async Task<byte[]?> BodyAsync(HttpContext ctx, int most)
    {
        if (ctx.Request.ContentLength is not long size || size < 1 || size > most) return null;
        var limit = ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
        if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = most;
        using var buffer = new MemoryStream();
        await ctx.Request.Body.CopyToAsync(buffer, ctx.RequestAborted);
        var bytes = buffer.ToArray();
        return bytes.Length == size ? bytes : null;
    }

    /// <summary>Passen die ersten Bytes zum genannten Typ? Sonst ist es keine Datei dieser Art.</summary>
    public static bool Looks(string type, ReadOnlySpan<byte> head) => type switch
    {
        "image/jpeg" => head.Length >= 3 && head[0] == 0xFF && head[1] == 0xD8 && head[2] == 0xFF,
        "image/png" => head.Length >= 8 && head[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }),
        "image/gif" => head.Length >= 4 && head[0] == 'G' && head[1] == 'I' && head[2] == 'F' && head[3] == '8',
        "image/webp" => head.Length >= 12 && head[0] == 'R' && head[1] == 'I' && head[2] == 'F' && head[3] == 'F'
                        && head[8] == 'W' && head[9] == 'E' && head[10] == 'B' && head[11] == 'P',
        "image/avif" => head.Length >= 12 && head[4] == 'f' && head[5] == 't' && head[6] == 'y' && head[7] == 'p'
                        && head[8] == 'a' && head[9] == 'v' && head[10] == 'i',
        "application/pdf" => head.Length >= 5 && head[..5].SequenceEqual("%PDF-"u8),

        /* 2026-10-19 — Filme und Klänge: MP4/M4A tragen „ftyp" ab dem vierten Byte, WebM ist EBML, MP3 beginnt mit ID3 oder einem Rahmen. */
        "video/mp4" or "audio/mp4" => head.Length >= 8 && head[4] == 'f' && head[5] == 't' && head[6] == 'y' && head[7] == 'p',
        "video/webm" => head.Length >= 4 && head[0] == 0x1A && head[1] == 0x45 && head[2] == 0xDF && head[3] == 0xA3,
        "audio/mpeg" => (head.Length >= 3 && head[0] == 'I' && head[1] == 'D' && head[2] == '3')
                        || (head.Length >= 2 && head[0] == 0xFF && (head[1] & 0xE0) == 0xE0),
        "audio/ogg" => head.Length >= 4 && head[0] == 'O' && head[1] == 'g' && head[2] == 'g' && head[3] == 'S',
        "audio/wav" => head.Length >= 12 && head[0] == 'R' && head[1] == 'I' && head[2] == 'F' && head[3] == 'F'
                       && head[8] == 'W' && head[9] == 'A' && head[10] == 'V' && head[11] == 'E',

        /* Word, Excel, PowerPoint und OpenDocument sind ZIP-Archive. */
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            or "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            or "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            or "application/vnd.oasis.opendocument.text"
            or "application/vnd.oasis.opendocument.spreadsheet"
            or "application/vnd.oasis.opendocument.presentation"
            => head.Length >= 4 && head[0] == 'P' && head[1] == 'K' && head[2] == 3 && head[3] == 4,

        "application/gpx+xml" => LooksLikeGpx(head),
        _ => false
    };

    /// <summary>Ein GPX ist XML mit <c>&lt;gpx</c> im Kopf; davor stehen höchstens BOM, Leerraum, Deklaration, Kommentare.</summary>
    private static bool LooksLikeGpx(ReadOnlySpan<byte> head)
    {
        var text = System.Text.Encoding.UTF8.GetString(head).TrimStart('﻿', ' ', '\t', '\r', '\n');
        return (text.StartsWith("<?xml", StringComparison.Ordinal) || text.StartsWith("<gpx", StringComparison.Ordinal))
            && text.Contains("<gpx", StringComparison.Ordinal);
    }

    /// <summary>Wer auf dieser Adresse schreiben darf — dieselbe Frage wie beim Titel.</summary>
    private static async Task<(Guid SlugId, Guid Role, Guid Account)?> WriterAsync(
        HttpContext ctx, Db db, SqlConnection connection, string? path)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return null; }

        var wanted = Slug.Normalise(path);
        if (!Slug.IsWellFormed(wanted)) { await Fail(ctx, 400, "To nie jest adres."); return null; }

        Guid slugId;
        await using (var cmd = new SqlCommand("SELECT id FROM app.slug WHERE path = @path AND alias_of IS NULL;", connection))
        {
            cmd.Parameters.AddWithValue("@path", wanted);
            if (await cmd.ExecuteScalarAsync(ctx.RequestAborted) is not Guid found)
            {
                await Fail(ctx, 404, "Tego adresu nie ma w rejestrze.");
                return null;
            }
            slugId = found;
        }

        var grip = await Access.OfAsync(connection, who.Value.AccountId, wanted, ctx.RequestAborted);
        if (!grip.MayWrite || grip.OwnerRoleId is null)
        {
            await Fail(ctx, 403, "Tego adresu nie prowadzi żadna z Twoich ról i nie masz do niego prawa zapisu.");
            return null;
        }

        if (await PageBin.RefusedAsync(ctx, connection, slugId)) return null;

        return (slugId, grip.ViaRoleId ?? grip.OwnerRoleId.Value, who.Value.AccountId);
    }

    /// <summary>
    /// 2026-12-30 — asked before anything is said about a file that is named by its id alone: whoever may not change its page hears the same as
    /// about a file that does not exist.
    /// </summary>
    private static async Task<bool> MayWriteAsync(HttpContext ctx, Db db, SqlConnection connection, string path) =>
        await Auth.WhoAsync(ctx, db) is { } who && (await Access.OfAsync(connection, who.AccountId, path, ctx.RequestAborted)).MayWrite;

    /// <summary>2026-12-30 — the keys for the editor's own files of this page (<see cref="PageFiles"/>); <c>null</c>: everybody sees all of them on the public page.</summary>
    private static Task<Dictionary<string, string>?> KeysForWriterAsync(
        HttpContext ctx, SqlConnection connection, IConfiguration config, (Guid SlugId, Guid Role, Guid Account) writer) =>
        PageFiles.KeysAsync(connection, config, PageFiles.Place.Page(writer.SlugId),
            new PageFiles.Reader(PageFiles.ReaderKind.Account, writer.Account), [], ctx.RequestAborted, allOf: writer.SlugId, opened: writer.SlugId, editable: true);

    private static async Task UploadAsync(HttpContext ctx, Db db, IConfiguration config, string? path, string? name, string? @sealed,
        [Microsoft.AspNetCore.Mvc.FromQuery(Name = "id")] string? fileId)
    {
        if (@sealed == "1")
        {
            await UploadSealedAsync(ctx, db, config, path, fileId);
            return;
        }

        var type = (ctx.Request.ContentType ?? string.Empty).Split(';')[0].Trim().ToLowerInvariant();
        if (!Allowed(type))
        {
            await Fail(ctx, 400, "Tylko obrazy (JPEG, PNG, WebP, GIF, AVIF), filmy (MP4, WebM), dźwięki (MP3, M4A, OGG, WAV), PDF, dokumenty Office i OpenDocument albo ślad GPX.");
            return;
        }

        var most = MaxBytesOf(type);
        if (ctx.Request.ContentLength is not long size || size < 16 || size > most)
        {
            await Fail(ctx, 400, IsImage(type) ? "Obraz może mieć najwyżej 8 MB." : IsMedia(type) ? "Film albo dźwięk może mieć najwyżej 30 MB." : "Plik może mieć najwyżej 25 MB.");
            return;
        }

        var limit = ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
        if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = most;

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var writer = await WriterAsync(ctx, db, connection, path);
        if (writer is null) return;

        /* 0155 — auf einer versiegelten Seite kommt nichts Offenes an: der Browser versiegelt (Urteil „sealed", er lädt neu). */
        if (await SealedReadyAsync(connection, ctx.RequestAborted) && await SealVersionAsync(connection, writer.Value.SlugId, ctx.RequestAborted) is not null)
        {
            await Page.SealMismatch(ctx, true);
            return;
        }

        using var buffer = new MemoryStream();
        await ctx.Request.Body.CopyToAsync(buffer, ctx.RequestAborted);
        var bytes = buffer.ToArray();

        if (bytes.Length != size || !Looks(type, bytes.AsSpan(0, Math.Min(512, bytes.Length))))
        {
            await Fail(ctx, 400, IsImage(type) ? "To nie jest obraz tego rodzaju." : IsMedia(type) ? "To nie jest film ani dźwięk tego rodzaju." : "Zawartość pliku nie pasuje do jego rodzaju.");
            return;
        }

        var id = Ids.NewId();
        Directory.CreateDirectory(Root(config));
        var file = FileOf(config, id);
        await File.WriteAllBytesAsync(file, bytes, ctx.RequestAborted);

        try
        {
            await using var insert = new SqlCommand("""
                INSERT INTO app.page_image (id, slug_id, content_type, byte_length, name, created_at, created_by_role_id)
                VALUES (@id, @slug, @type, @size, @name, @now, @role);
                """, connection);
            insert.Parameters.AddWithValue("@id", id);
            insert.Parameters.AddWithValue("@slug", writer.Value.SlugId);
            insert.Parameters.AddWithValue("@type", type);
            insert.Parameters.AddWithValue("@size", bytes.Length);
            insert.Parameters.AddWithValue("@name", (object?)Trimmed(name) ?? DBNull.Value);
            insert.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            insert.Parameters.AddWithValue("@role", writer.Value.Role);
            await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        catch
        {
            File.Delete(file);
            throw;
        }

        await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(id), contentType = type, size = bytes.Length, fileKeys = await KeysForWriterAsync(ctx, connection, config, writer.Value) });
    }

    /// <summary>
    /// 0155 — EINE VERSIEGELTE DATEI an eine versiegelte Seite legen. Die Kennung wählt der Browser (sie steht im
    /// Etikett der Hülle); Name und Art kennt der Dienst nicht, nur die Grösse.
    /// </summary>
    private static async Task UploadSealedAsync(HttpContext ctx, Db db, IConfiguration config, string? path, string? given)
    {
        var type = (ctx.Request.ContentType ?? string.Empty).Split(';')[0].Trim().ToLowerInvariant();
        if (type != SealedType || !Guid.TryParse(given, out var id) || id == Guid.Empty)
        {
            await Fail(ctx, 400, "Zaszyfrowany plik idzie jako application/octet-stream, ze swoim identyfikatorem.");
            return;
        }

        var meta = ctx.Request.Headers[MetaHeader].ToString();
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await SealedReadyAsync(connection, ctx.RequestAborted))
        {
            await Fail(ctx, 409, "Szyfrowanie plików jeszcze nie działa na tym serwerze (brakuje migracji 0155).");
            return;
        }

        var writer = await WriterAsync(ctx, db, connection, path);
        if (writer is null) return;

        var version = await SealVersionAsync(connection, writer.Value.SlugId, ctx.RequestAborted);
        if (version is null) { await Page.SealMismatch(ctx, false); return; }
        if (!MetaFits(meta, version.Value)) { await Page.SealMismatch(ctx, true); return; }

        var bytes = await BodyAsync(ctx, MaxSealedBytes);
        if (bytes is null || bytes.Length < 49)
        {
            await Fail(ctx, 400, "Plik może mieć najwyżej 30 MB.");
            return;
        }

        await using (var taken = new SqlCommand("SELECT COUNT(*) FROM app.page_image WHERE id = @id;", connection))
        {
            taken.Parameters.AddWithValue("@id", id);
            if ((int)(await taken.ExecuteScalarAsync(ctx.RequestAborted))! > 0) { await Fail(ctx, 409, "Ten plik już jest."); return; }
        }

        Directory.CreateDirectory(Root(config));
        var file = SealedFileOf(config, id);
        await File.WriteAllBytesAsync(file, bytes, ctx.RequestAborted);

        try
        {
            await using var insert = new SqlCommand("""
                INSERT INTO app.page_image (id, slug_id, content_type, byte_length, name, created_at, created_by_role_id, sealed_meta, open_kept)
                VALUES (@id, @slug, @type, @size, NULL, @now, @role, @meta, 0);
                """, connection);
            insert.Parameters.AddWithValue("@id", id);
            insert.Parameters.AddWithValue("@slug", writer.Value.SlugId);
            insert.Parameters.AddWithValue("@type", SealedType);
            insert.Parameters.AddWithValue("@size", bytes.Length);
            insert.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            insert.Parameters.AddWithValue("@role", writer.Value.Role);
            insert.Parameters.AddWithValue("@meta", meta);
            await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        catch
        {
            File.Delete(file);
            throw;
        }

        await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(id), contentType = SealedType, size = bytes.Length, @sealed = true, fileKeys = await KeysForWriterAsync(ctx, connection, config, writer.Value) });
    }

    /// <summary>Die Zeile einer Datei, mit der Adresse ihrer Seite — und ob sie versiegelt ist.</summary>
    private sealed record FileRow(Guid SlugId, string Path, string Type, string? Name, string? Meta, bool OpenKept);

    private static async Task<FileRow?> FileRowAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT i.slug_id, s.path, i.content_type, i.name, i.sealed_meta, i.open_kept
            FROM app.page_image i JOIN app.slug s ON s.id = i.slug_id WHERE i.id = @id;
            """, connection);
        cmd.Parameters.AddWithValue("@id", id);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return null;
        return new FileRow(reader.GetGuid(0), reader.GetString(1), reader.GetString(2), reader.IsDBNull(3) ? null : reader.GetString(3),
            reader.IsDBNull(4) ? null : reader.GetString(4), reader.GetBoolean(5));
    }

    /// <summary>
    /// 0155 — EINE OFFENE DATEI EINER VERSIEGELTEN SEITE DANEBEN VERSIEGELN. Von jetzt an geht nur die versiegelte
    /// hinaus; die offene bleibt liegen (<c>open_kept</c>), bis der Eigentümer bestätigt (<see cref="ConfirmSealedAsync"/>).
    /// </summary>
    private static async Task SealBesideAsync(HttpContext ctx, Db db, IConfiguration config, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await SealedReadyAsync(connection, ctx.RequestAborted))
        {
            await Fail(ctx, 409, "Szyfrowanie plików jeszcze nie działa na tym serwerze (brakuje migracji 0155).");
            return;
        }

        var row = await FileRowAsync(connection, id, ctx.RequestAborted);
        if (row is null || !await MayWriteAsync(ctx, db, connection, row.Path)) { await Fail(ctx, 404, "Takiego pliku nie ma."); return; }
        if (await WriterAsync(ctx, db, connection, row.Path) is null) return;

        var version = await SealVersionAsync(connection, row.SlugId, ctx.RequestAborted);
        if (version is null) { await Page.SealMismatch(ctx, false); return; }
        if (row.Meta is not null) { await Fail(ctx, 409, "Ten plik jest już zaszyfrowany."); return; }

        var meta = ctx.Request.Headers[MetaHeader].ToString();
        if (!MetaFits(meta, version.Value)) { await Page.SealMismatch(ctx, true); return; }

        var bytes = await BodyAsync(ctx, MaxSealedBytes);
        if (bytes is null || bytes.Length < 49) { await Fail(ctx, 400, "Plik może mieć najwyżej 30 MB."); return; }

        var file = SealedFileOf(config, id);
        await File.WriteAllBytesAsync(file, bytes, ctx.RequestAborted);

        await using var update = new SqlCommand(
            "UPDATE app.page_image SET sealed_meta = @meta, open_kept = 1 WHERE id = @id AND sealed_meta IS NULL;", connection);
        update.Parameters.AddWithValue("@meta", meta);
        update.Parameters.AddWithValue("@id", id);
        if (await update.ExecuteNonQueryAsync(ctx.RequestAborted) != 1)
        {
            await Fail(ctx, 409, "Ten plik jest już zaszyfrowany.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(id), @sealed = true, openKept = true });
    }

    /// <summary>
    /// 0155 — EINE VERSIEGELTE DATEI WIEDER ÖFFNEN (die Seite wird wieder offen). Liegt die offene Abschrift noch da,
    /// genügt eine leere Anfrage; sonst schickt der Browser die geöffnete Datei mit ihrer Art und ihrem Namen, und sie
    /// wird geprüft wie beim ersten Hochladen.
    /// </summary>
    private static async Task OpenAgainAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, string? name)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await SealedReadyAsync(connection, ctx.RequestAborted)) { await Fail(ctx, 404, "Takiego pliku nie ma."); return; }

        var row = await FileRowAsync(connection, id, ctx.RequestAborted);
        if (row is null || !await MayWriteAsync(ctx, db, connection, row.Path)) { await Fail(ctx, 404, "Takiego pliku nie ma."); return; }
        if (await WriterAsync(ctx, db, connection, row.Path) is null) return;
        if (row.Meta is null) { await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(id), @sealed = false }); return; }

        if ((ctx.Request.ContentLength ?? 0) == 0)
        {
            if (!row.OpenKept || !File.Exists(FileOf(config, id)))
            {
                await Fail(ctx, 409, "Otwartej kopii już nie ma — wyślij otwarty plik.");
                return;
            }

            await using var restore = new SqlCommand(
                "UPDATE app.page_image SET sealed_meta = NULL, open_kept = 0 WHERE id = @id AND sealed_meta IS NOT NULL;", connection);
            restore.Parameters.AddWithValue("@id", id);
            await restore.ExecuteNonQueryAsync(ctx.RequestAborted);
            try { File.Delete(SealedFileOf(config, id)); } catch (IOException) { }
            await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(id), @sealed = false });
            return;
        }

        var type = (ctx.Request.ContentType ?? string.Empty).Split(';')[0].Trim().ToLowerInvariant();
        if (!Allowed(type)) { await Fail(ctx, 400, "Tego rodzaju pliku strona nie przyjmuje."); return; }

        var bytes = await BodyAsync(ctx, MaxBytesOf(type));
        if (bytes is null || bytes.Length < 16 || !Looks(type, bytes.AsSpan(0, Math.Min(512, bytes.Length))))
        {
            await Fail(ctx, 400, "Zawartość pliku nie pasuje do jego rodzaju.");
            return;
        }

        await File.WriteAllBytesAsync(FileOf(config, id), bytes, ctx.RequestAborted);
        await using (var update = new SqlCommand("""
            UPDATE app.page_image
               SET content_type = @type, byte_length = @size, name = @name, sealed_meta = NULL, open_kept = 0
             WHERE id = @id;
            """, connection))
        {
            update.Parameters.AddWithValue("@type", type);
            update.Parameters.AddWithValue("@size", bytes.Length);
            update.Parameters.AddWithValue("@name", (object?)Trimmed(name) ?? DBNull.Value);
            update.Parameters.AddWithValue("@id", id);
            await update.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        try { File.Delete(SealedFileOf(config, id)); } catch (IOException) { }
        await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(id), @sealed = false });
    }

    /// <summary>
    /// 0155 — DER EIGENTÜMER BESTÄTIGT: die offenen Abschriften der versiegelten Dateien dieser Seite gehen. Danach steht
    /// in der Zeile kein Name und keine Art mehr, nur die Grösse der versiegelten Datei.
    /// </summary>
    private static async Task ConfirmSealedAsync(HttpContext ctx, Db db, IConfiguration config, string? path)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var writer = await WriterAsync(ctx, db, connection, path);
        if (writer is null) return;
        if (!await SealedReadyAsync(connection, ctx.RequestAborted)) { await ctx.Response.WriteAsJsonAsync(new { deleted = 0 }); return; }

        var kept = new List<Guid>();
        await using (var cmd = new SqlCommand(
            "SELECT id FROM app.page_image WHERE slug_id = @slug AND sealed_meta IS NOT NULL AND open_kept = 1;", connection))
        {
            cmd.Parameters.AddWithValue("@slug", writer.Value.SlugId);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) kept.Add(reader.GetGuid(0));
        }

        var deleted = 0;
        foreach (var id in kept)
        {
            var sealedFile = new FileInfo(SealedFileOf(config, id));
            if (!sealedFile.Exists || sealedFile.Length is < 49 or > MaxSealedBytes) continue;   // ohne versiegelte Datei bleibt die offene

            await using (var update = new SqlCommand("""
                UPDATE app.page_image
                   SET open_kept = 0, name = NULL, content_type = @type, byte_length = @size
                 WHERE id = @id AND sealed_meta IS NOT NULL AND open_kept = 1;
                """, connection))
            {
                update.Parameters.AddWithValue("@type", SealedType);
                update.Parameters.AddWithValue("@size", (int)sealedFile.Length);
                update.Parameters.AddWithValue("@id", id);
                if (await update.ExecuteNonQueryAsync(ctx.RequestAborted) != 1) continue;
            }
            try { File.Delete(FileOf(config, id)); } catch (IOException) { }
            deleted++;
        }

        await ctx.Response.WriteAsJsonAsync(new { deleted });
    }

    private static string? Trimmed(string? name)
    {
        var said = (name ?? string.Empty).Trim();
        return said.Length == 0 ? null : said.Length > 200 ? said[..200] : said;
    }

    /// <summary>Die Bilder dieser Adresse — für die Auswahl im Editor, neueste zuerst.</summary>
    private static async Task ListAsync(HttpContext ctx, Db db, IConfiguration config, string? path)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var writer = await WriterAsync(ctx, db, connection, path);
        if (writer is null) return;

        var sealedColumns = await SealedReadyAsync(connection, ctx.RequestAborted)
            ? "sealed_meta, open_kept" : "CAST(NULL AS nvarchar(2000)), CAST(0 AS bit)";
        var fileKeys = await KeysForWriterAsync(ctx, connection, config, writer.Value);

        /* 2026-12-30 — what the page shows now, for the question before a file goes; on a sealed page the service cannot see it. */
        var shown = await Page.SealOfAsync(connection, writer.Value.SlugId, ctx.RequestAborted) is null
            ? await PageFiles.ShownOnAsync(connection, writer.Value.SlugId, ctx.RequestAborted) : null;
        await using var cmd = new SqlCommand($"""
            SELECT id, content_type, byte_length, name, created_at, {sealedColumns}
            FROM app.page_image WHERE slug_id = @slug ORDER BY created_at DESC;
            """, connection);
        cmd.Parameters.AddWithValue("@slug", writer.Value.SlugId);

        var images = new List<object>();
        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        while (await reader.ReadAsync(ctx.RequestAborted))
        {
            images.Add(new
            {
                id = Ids.ToText(reader.GetGuid(0)),
                contentType = reader.GetString(1),
                size = reader.GetInt32(2),
                name = reader.IsDBNull(3) ? null : reader.GetString(3),
                createdAt = reader.GetDateTimeOffset(4),
                /* 0155 — versiegelt: die Hülle mit Name, Art und Grösse; `openKept`: die offene Abschrift liegt noch da. */
                @sealed = reader.IsDBNull(5) ? null : reader.GetString(5),
                openKept = reader.GetBoolean(6),
                shown = shown?.Contains(reader.GetGuid(0))
            });
        }

        await ctx.Response.WriteAsJsonAsync(new { images, fileKeys });
    }

    /// <summary>
    /// Eine Datei wegnehmen. 2026-12-30 — another page, a menu, a card or a module may show it, too: then nothing goes, and the answer says where
    /// (verdict <c>used</c>); with <paramref name="anyway"/> it goes all the same.
    /// </summary>
    private static async Task DeleteAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, string? anyway)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        string? path;
        await using (var cmd = new SqlCommand(
            "SELECT s.path FROM app.page_image i JOIN app.slug s ON s.id = i.slug_id WHERE i.id = @id;", connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            path = await cmd.ExecuteScalarAsync(ctx.RequestAborted) as string;
        }

        if (path is null || !await MayWriteAsync(ctx, db, connection, path)) { await Fail(ctx, 404, "Takiego pliku nie ma."); return; }
        if (await WriterAsync(ctx, db, connection, path) is not { } writer) return;

        if (anyway != "1" && await PageFiles.UsesAsync(connection, id, writer.SlugId, ctx.RequestAborted) is { Any: true } uses)
        {
            /* A page with limited access is named only to who leads it; the others are only counted. */
            var pages = new List<string>();
            foreach (var page in uses.Pages)
                if (!page.Limited || (await Access.OfAsync(connection, writer.Account, page.Path, ctx.RequestAborted)).MayWrite) pages.Add(page.Path);
            var others = uses.Pages.Count - pages.Count + uses.Modules;
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            await ctx.Response.WriteAsJsonAsync(new
            {
                error = "Ten plik jest używany także gdzie indziej" + (pages.Count > 0 ? $" ({string.Join(", ", pages.Take(5))})" : "") + " — najpierw usuń go stamtąd.",
                verdict = "used", pages, cards = uses.Cards, others
            });
            return;
        }

        /* 0131 — das Bild einer Wizytówka zeigt dann auf nichts mehr. */
        await using (var drop = new SqlCommand("UPDATE app.slug_page SET image_id = NULL WHERE image_id = @id; UPDATE app.area_profile SET image_id = NULL WHERE image_id = @id; DELETE FROM app.page_image WHERE id = @id;", connection))
        {
            drop.Parameters.AddWithValue("@id", id);
            await drop.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        DeleteFiles(config, id);

        await ctx.Response.WriteAsJsonAsync(new { deleted = true });
    }

    /// <summary>
    /// Ausliefern — was eine öffentliche Seite allen zeigt, ohne Konto und für jeden; eine Datei einer Seite nur mit Zugang denen, für die die
    /// Seite aufgeht, eine, die nur ein Teil für eine Gruppe zeigt, nur ihr (<see cref="PageFiles.GivenAsync"/>), sonst wie eine, die es nicht gibt.
    /// </summary>
    private static async Task ServeAsync(HttpContext ctx, Db db, IConfiguration config, Guid id)
    {
        string type;
        string? name;
        var isSealed = false;
        var given = PageFiles.Given.Everybody;

        /* Eine Antwort für „gibt es nicht" und „nicht für dich": 404, und niemand hebt sie auf. */
        void NotHere()
        {
            ctx.Response.StatusCode = StatusCodes.Status404NotFound;
            ctx.Response.Headers.CacheControl = "no-store";
        }

        Guid home;
        bool limited, blocked;
        PageFiles.Front front;
        await using (var connection = await db.OpenAsync(ctx.RequestAborted))
        {
            var sealedColumn = await SealedReadyAsync(connection, ctx.RequestAborted) ? "sealed_meta" : "CAST(NULL AS nvarchar(2000))";
            await using var cmd = new SqlCommand($"""
                SELECT i.content_type, i.name, {sealedColumn}, i.slug_id, CASE WHEN {PageFiles.Limited("i.slug_id")} THEN 1 ELSE 0 END,
                       CASE WHEN {Takedowns.Exists("file", "i.id")} OR {Takedowns.ReportedPage("i.slug_id")} THEN 1 ELSE 0 END
                FROM app.page_image i WHERE i.id = @id;
                """, connection);
            cmd.Parameters.AddWithValue("@id", id);
            await using (var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted))
            {
                if (!await reader.ReadAsync(ctx.RequestAborted)) { NotHere(); return; }
                type = reader.GetString(0);
                name = reader.IsDBNull(1) ? null : reader.GetString(1);
                isSealed = !reader.IsDBNull(2);
                home = reader.GetGuid(3);
                limited = reader.GetInt32(4) == 1;
                blocked = reader.GetInt32(5) == 1;
            }
            front = await PageFiles.FrontAsync(connection, home);
        }

        /* 2026-12-30 — zeigt sie nur ein Teil für eine Gruppe? Ab hier hält die Anfrage keine Verbindung fest. */
        var narrow = await PageFiles.NarrowAsync(db, front, id, ctx.RequestAborted);

        /* Wer die Seite oder den Teil nicht öffnet, bekommt dieselbe Antwort wie für eine Datei, die es nicht gibt. */
        if (limited || narrow)
        {
            given = await PageFiles.GivenAsync(ctx, db, config, id, home, narrow);
            if (given == PageFiles.Given.No)
            {
                /* Die Gruppe selbst hört, dass ihr Teil gesperrt ist. */
                if (narrow && await PageFiles.BlockedForAsync(ctx, db, config, id, front)) await Takedowns.BlockedResponse(ctx);
                else NotHere();
                return;
            }
        }

        /* 0130 — nach einer Meldung gesperrt (sie selbst, ihre Seite, oder jeder Baustein, der sie zeigt): die Datei geht an niemanden hinaus. */
        if (blocked || (await PageFiles.OnlyInBlocked.GetAsync(db, ctx.RequestAborted)).Contains(id))
        {
            await Takedowns.BlockedResponse(ctx);
            return;
        }

        /*
         * Für alle: fünf Minuten, überall. Über einen Schlüssel: fünf Minuten, nur in diesem Browser. Über die Sitzung (die Adresse
         * sagt nicht, für wen): jedes Mal nachgefragt — das kostet nur ein 304.
         */
        var cache = given switch
        {
            PageFiles.Given.Everybody => "public, max-age=300",
            PageFiles.Given.ByKey => "private, max-age=300",
            _ => "private, no-cache"
        };

        /*
         * 0155 — VERSIEGELT: nur die versiegelte Datei geht hinaus, ohne Namen und ohne Art — lesen kann sie, wer die Seite
         * öffnet (der Browser macht daraus die Datei). Die offene Abschrift, die vielleicht noch daneben liegt, nie.
         */
        if (isSealed)
        {
            var sealedFile = SealedFileOf(config, id);
            if (!File.Exists(sealedFile)) { NotHere(); return; }
            var sealedTag = $"\"{id:N}s\"";
            ctx.Response.Headers.CacheControl = cache;
            ctx.Response.Headers.ETag = sealedTag;
            if (ctx.Request.Headers.IfNoneMatch.ToString().Contains(sealedTag, StringComparison.Ordinal))
            {
                ctx.Response.StatusCode = StatusCodes.Status304NotModified;
                return;
            }
            ctx.Response.ContentType = SealedType;
            ctx.Response.Headers.XContentTypeOptions = "nosniff";
            ctx.Response.Headers.ContentSecurityPolicy = "default-src 'none'; sandbox";
            ctx.Response.Headers["Cross-Origin-Resource-Policy"] = "cross-origin";
            await ctx.Response.SendFileAsync(sealedFile, ctx.RequestAborted);
            return;
        }

        var file = FileOf(config, id);
        if (!File.Exists(file)) { NotHere(); return; }

        if (!IsImage(type) && !IsMedia(type))
        {
            /* Ein Download, nie eine Seite — und selbst wenn doch: ohne Skript, ohne Herkunft. */
            ctx.Response.Headers.ContentDisposition = Disposition(name, id);
            ctx.Response.Headers.ContentSecurityPolicy = "default-src 'none'; sandbox";
        }

        /*
         * 0130 — FÜNF MINUTEN, DANN NACHFRAGEN, nicht ein Jahr „unveränderlich": eine nach
         * einer Meldung gesperrte Datei soll aus den Browsern verschwinden. Eine Datei ändert
         * sich nie (sie wird ersetzt) — das Nachfragen kostet deshalb nur ein 304.
         */
        var etag = $"\"{id:N}\"";
        ctx.Response.Headers.CacheControl = cache;
        ctx.Response.Headers.ETag = etag;
        if (ctx.Request.Headers.IfNoneMatch.ToString().Contains(etag, StringComparison.Ordinal))
        {
            ctx.Response.StatusCode = StatusCodes.Status304NotModified;
            return;
        }

        ctx.Response.ContentType = type;
        ctx.Response.Headers.XContentTypeOptions = "nosniff";
        ctx.Response.Headers["Cross-Origin-Resource-Policy"] = "cross-origin";

        /* 2026-10-19 — ein Film, ein Klang: in Stücken, wie der Browser sie verlangt (Range → 206). */
        if (IsMedia(type))
        {
            await Results.File(file, type, enableRangeProcessing: true).ExecuteAsync(ctx);
            return;
        }

        await ctx.Response.SendFileAsync(file, ctx.RequestAborted);
    }

    /// <summary>„attachment" mit dem Namen der Datei — für alte Browser in ASCII, für alle anderen als UTF-8.</summary>
    public static string Disposition(string? name, Guid id)
    {
        var shown = string.IsNullOrWhiteSpace(name) ? $"plik-{id:N}" : name.Trim();
        var ascii = new string(shown.Select((c) => c is >= ' ' and < (char)127 and not '"' and not '\\' and not ';' ? c : '_').ToArray());
        return $"attachment; filename=\"{ascii}\"; filename*=UTF-8''{Uri.EscapeDataString(shown)}";
    }

    private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
