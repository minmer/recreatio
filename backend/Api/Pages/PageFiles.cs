using System.Buffers.Binary;
using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WHO GETS A FILE OF A PAGE (2026-12-30) — whoever may open the page.
///
/// <para>
/// <b>A public page: everybody</b>, with nothing in the address. A file is just as public when a public page, the menu of a public page or a
/// public card shows it, although it belongs to a page with limited access (<see cref="OpenElsewhereAsync"/>).
/// </para>
///
/// <para>
/// <b>A page with limited access: whoever the page opens for.</b> There is no second rule about that: <see cref="Page.OpensAsync"/> asks the
/// same three questions as the page itself (an account, a seat, a link). A picture is asked for by the browser, which can send neither the
/// seat nor the link along, and not always the session. So the page is given out together with a KEY for each of its files
/// (<c>fileKeys</c>), which stands in the address: <c>/page-image/{id}?k=…</c>.
/// </para>
///
/// <para>
/// <b>A key is no permission of its own.</b> It says for which file, through which page and for whom it was made, and at every request the
/// service asks whether the page still opens for this reader (remembered for <see cref="Remembered"/>). Whoever loses access therefore loses
/// the files within that time, and whoever keeps it may leave the page open for hours. Besides, a key ends by itself after 12 to 24 hours,
/// so that an address that was passed on does not live for long. Within 12 hours the same reader gets the same key: the browser's cache
/// goes on working.
/// </para>
///
/// <para>
/// <b>Naming a file is a decision about it, too.</b> Whoever saves a page, a menu or a module that newly names a file of a page with limited
/// access must be able to open that page with this account (<see cref="RefusalAsync"/>); a seat or a link of the same browser does not count.
/// </para>
///
/// <para>
/// <b>Reported and blocked</b> (0130): a file of a blocked page goes to nobody, nor does one that only a blocked part shows
/// (<see cref="OnlyInBlocked"/>); a blocked page opens no files of other pages either.
/// </para>
///
/// <para>
/// <b>Without a key</b> the session decides (an account that may open the page): an address typed by hand, an app that knows no keys.
/// </para>
/// </summary>
internal static partial class PageFiles
{
    internal enum ReaderKind : byte { Account = 0, Seat = 1, Link = 2 }

    /// <summary>For whom a page opened: an account, a seat (<c>app.access</c>) or a link with access (<c>app.invitation</c>).</summary>
    internal readonly record struct Reader(ReaderKind Kind, Guid Id);

    internal enum PlaceKind : byte
    {
        /// <summary>A page, by the address that was asked for (maybe an alias).</summary>
        Page = 0,
        /// <summary>The card of a group, read in this area.</summary>
        Area = 1,
        /// <summary>One part of a page that is only for the people of an area (0133).</summary>
        Part = 2
    }

    /// <summary>What showed the file.</summary>
    internal readonly record struct Place(PlaceKind Kind, Guid Id)
    {
        internal static Place Page(Guid slug) => new(PlaceKind.Page, slug);
        internal static Place Area(Guid area) => new(PlaceKind.Area, area);
        internal static Place Part(Guid part) => new(PlaceKind.Part, part);
    }

    /// <summary>
    /// How long an answer about access is remembered: 30 pictures of one page are one question. Each answer that is remembered was asked
    /// afresh, never made from another remembered one, so that nothing is older than this.
    /// </summary>
    internal static readonly TimeSpan Remembered = TimeSpan.FromSeconds(30);

    /// <summary>A key is made for the running window and holds until the end of the next one.</summary>
    internal static readonly TimeSpan Window = TimeSpan.FromHours(12);

    internal const string QueryName = "k";

    /* -- Which pages are not for everybody --------------------------------------------------------------- */

    /// <summary>
    /// SQL: the page <paramref name="slug"/> does not open for everybody: bound to areas (0051), the page for afterwards (0133) before the end,
    /// or in the bin (0169) — then it opens for nobody, and a file of it goes out only where another page shows it.
    /// </summary>
    internal static string Limited(string slug) => $"({Bound(slug)} OR {PageBin.Out(slug)})";

    private static string Bound(string slug) => $"""
        (EXISTS (SELECT 1 FROM app.slug_area la WHERE la.slug_id = {slug})
         OR EXISTS (SELECT 1 FROM app.area_profile lp LEFT JOIN app.calendar_item li ON li.id = lp.item_id
                     WHERE lp.after_slug_id = {slug} AND lp.archived_at IS NULL
                       AND (li.ends_at IS NULL OR li.ends_at >= SYSDATETIMEOFFSET())))
        """;

    /* -- The key --------------------------------------------------------------------------------------------- */

    private sealed record Secrets(byte[] Mark, byte[] Cover);

    private static readonly ConcurrentDictionary<string, Secrets> SecretsOf = new(StringComparer.OrdinalIgnoreCase);

    private const int SecretSize = 32;

    /// <summary>
    /// The secret of the keys: made once by the service, in the folder of the files. Lost or damaged (not of its length), a new one takes its
    /// place there; the keys given before end with it, and the next page gives new ones. Where nothing can be written, it holds as long as
    /// the service runs.
    /// </summary>
    private static Secrets SecretsFor(IConfiguration config) => SecretsOf.GetOrAdd(PageImage.Root(config), (folder) =>
    {
        var file = Path.Combine(folder, "page-files.key");
        byte[]? secret = null;
        try
        {
            secret = Stored(file);
            if (secret is null)
            {
                Directory.CreateDirectory(folder);
                var damaged = File.Exists(file);
                var draft = $"{file}.{Guid.NewGuid():N}";
                File.WriteAllBytes(draft, RandomNumberGenerator.GetBytes(SecretSize));
                try { File.Move(draft, file, overwrite: damaged); }
                catch (IOException) { File.Delete(draft); /* another process was first: its secret holds */ }
                secret = Stored(file);
            }
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        secret ??= RandomNumberGenerator.GetBytes(SecretSize);
        return new Secrets(HMACSHA256.HashData(secret, "page-file mark v1"u8), HMACSHA256.HashData(secret, "page-file cover v1"u8));
    });

    private static byte[]? Stored(string file) => File.Exists(file) && File.ReadAllBytes(file) is { Length: SecretSize } found ? found : null;

    private const int MarkSize = 16;
    private const int SaidSize = 1 + 16 + 16;

    private static byte[] MarkOf(Secrets secrets, Guid file, long until, ReadOnlySpan<byte> said)
    {
        Span<byte> text = stackalloc byte[16 + 8 + SaidSize];
        file.TryWriteBytes(text, bigEndian: true, out _);
        BinaryPrimitives.WriteInt64BigEndian(text[16..], until);
        said.CopyTo(text[24..]);
        return HMACSHA256.HashData(secrets.Mark, text)[..MarkSize];
    }

    /// <summary>Whom and through what is nobody's business: covered with a stream that follows from the mark.</summary>
    private static void Cover(Secrets secrets, ReadOnlySpan<byte> mark, Span<byte> said)
    {
        var stream = HMACSHA512.HashData(secrets.Cover, mark);
        for (var i = 0; i < said.Length; i++) said[i] ^= stream[i];
    }

    internal static long WindowOf(DateTimeOffset at) => at.ToUnixTimeSeconds() / (long)Window.TotalSeconds;

    /// <summary><c>&lt;last window&gt;.&lt;mark and covered text&gt;</c>. The browser reads the first part to know when to ask for new keys.</summary>
    internal static string Sign(IConfiguration config, Guid file, Place place, Reader reader, DateTimeOffset now)
    {
        var secrets = SecretsFor(config);
        var until = WindowOf(now) + 1;
        var all = new byte[MarkSize + SaidSize];
        var said = all.AsSpan(MarkSize);
        said[0] = (byte)((byte)reader.Kind | ((byte)place.Kind << 4));
        place.Id.TryWriteBytes(said[1..], bigEndian: true, out _);
        reader.Id.TryWriteBytes(said[17..], bigEndian: true, out _);
        var mark = MarkOf(secrets, file, until, said);
        mark.CopyTo(all, 0);
        Cover(secrets, mark, said);
        return $"{until.ToString(CultureInfo.InvariantCulture)}.{Base64Url.Encode(all)}";
    }

    /// <summary>What a key says — or <c>null</c>: not made here, made for another file, or over.</summary>
    internal static (Place Place, Reader Reader)? Read(IConfiguration config, Guid file, string? key, DateTimeOffset now)
    {
        if (key is null || key.Length is 0 or > 120) return null;
        var dot = key.IndexOf('.');
        if (dot is < 1 or > 12 || !long.TryParse(key.AsSpan(0, dot), NumberStyles.None, CultureInfo.InvariantCulture, out var until)) return null;
        if (WindowOf(now) > until || !Base64Url.TryDecode(key[(dot + 1)..], out var all) || all.Length != MarkSize + SaidSize) return null;

        var secrets = SecretsFor(config);
        var mark = all.AsSpan(0, MarkSize);
        var said = all.AsSpan(MarkSize);
        Cover(secrets, mark, said);
        if (!CryptographicOperations.FixedTimeEquals(mark, MarkOf(secrets, file, until, said))) return null;

        var kind = (ReaderKind)(said[0] & 0x0F);
        var shown = (PlaceKind)(said[0] >> 4);
        if (kind > ReaderKind.Link || shown > PlaceKind.Part) return null;
        return (new Place(shown, new Guid(said.Slice(1, 16), bigEndian: true)), new Reader(kind, new Guid(said.Slice(17, 16), bigEndian: true)));
    }

    /* -- What is remembered for half a minute ------------------------------------------------------------------ */

    private readonly record struct Answer<T>(T Said, long Until);

    /// <summary>Where a place stands that opened: the page (behind an alias: the target) or the area; <c>null</c>: it does not open.</summary>
    private static readonly ConcurrentDictionary<(Place, Reader), Answer<Place?>> Opened = new();
    private static readonly ConcurrentDictionary<(Place, Guid), Answer<bool>> Vouched = new();

    /// <summary>Taken BEFORE the question is asked: an answer is as old as the moment it was looked up.</summary>
    private static long Later => Environment.TickCount64 + (long)Remembered.TotalMilliseconds;

    private static void Keep<TKey, T>(ConcurrentDictionary<TKey, Answer<T>> store, TKey key, T said, long until) where TKey : notnull
    {
        /* Nothing here is needed for longer than half a minute: too many at once, and all of them go. */
        if (store.Count > 20_000) store.Clear();
        store[key] = new Answer<T>(said, until);
    }

    /// <summary>For the checks: as if half a minute had passed.</summary>
    internal static void Forget()
    {
        Opened.Clear();
        Vouched.Clear();
        Elsewhere.Forget();
        OnlyInBlocked.Forget();
    }

    /// <summary>For the checks: as if the service had been started anew — the secret is read from its file again.</summary>
    internal static void Restart()
    {
        Forget();
        SecretsOf.Clear();
    }

    /// <summary>Does the place still open for this reader, and where does it stand?</summary>
    private static async Task<Place?> OpensAsync(SqlConnection connection, Place place, Reader reader, CancellationToken ct)
    {
        if (Opened.TryGetValue((place, reader), out var known) && known.Until > Environment.TickCount64) return known.Said;
        var until = Later;
        Place? where = place.Kind switch
        {
            PlaceKind.Page => await Page.OpensAsync(connection, place.Id, reader, ct) is { } slug ? Place.Page(slug) : null,
            PlaceKind.Part => await PartOpensAsync(connection, place.Id, reader, ct),
            _ => !await Takedowns.IsBlockedAsync(connection, "event", place.Id, ct) && await Page.ReadsAreaAsync(connection, place.Id, reader, ct) ? place : null
        };
        Keep(Opened, (place, reader), where, until);
        return where;
    }

    /// <summary>A part for the people of an area: its page opens, and the reader belongs to them or may change the page.</summary>
    private static async Task<Place?> PartOpensAsync(SqlConnection connection, Guid part, Reader reader, CancellationToken ct)
    {
        Guid slug, area;
        string path;
        await using (var cmd = new SqlCommand($"""
            SELECT p.slug_id, p.audience_area_id, s.path FROM app.slug_part p JOIN app.slug s ON s.id = p.slug_id
            WHERE p.id = @part AND p.audience_area_id IS NOT NULL AND NOT {Takedowns.PartBlocked("p")};
            """, connection))
        {
            cmd.Parameters.AddWithValue("@part", part);
            await using var row = await cmd.ExecuteReaderAsync(ct);
            if (!await row.ReadAsync(ct)) return null;
            (slug, area, path) = (row.GetGuid(0), row.GetGuid(1), row.GetString(2));
        }
        if (await Page.OpensAsync(connection, slug, reader, ct) is null) return null;
        return await Page.ReadsAreaAsync(connection, area, reader, ct)
               || (reader.Kind == ReaderKind.Account && (await Access.OfAsync(connection, reader.Id, path, ct)).MayWrite)
            ? Place.Page(slug) : null;
    }

    /* -- A file shown somewhere else than on its own page ---------------------------------------------------------- */

    /// <summary>
    /// MAY THIS PLACE SHOW FILES OF THAT PAGE? Writing the id of a file into a page of one's own gives nobody a right: somebody who leads the
    /// place must be able to open the page the file belongs to. The same role leading both is the ordinary case.
    /// </summary>
    private static async Task<bool> VouchedAsync(SqlConnection connection, Place place, Guid home, CancellationToken ct)
    {
        if (place == Place.Page(home)) return true;
        if (Vouched.TryGetValue((place, home), out var known) && known.Until > Environment.TickCount64) return known.Said;
        var until = Later;
        var ok = await new Vouching(connection, ct).ForAsync(place, home);
        Keep(Vouched, (place, home), ok, until);
        return ok;
    }

    /// <summary>
    /// The question behind it, for one place or for many at a time: who leads a page, which accounts hold a role and which can open a page is
    /// asked once each, however many places and pages are compared.
    /// </summary>
    private sealed class Vouching(SqlConnection connection, CancellationToken ct)
    {
        private readonly Dictionary<Guid, Guid?> leaders = [];
        private readonly Dictionary<Guid, bool> wasOpen = [];
        private readonly Dictionary<Guid, HashSet<Guid>> holders = [];
        private readonly Dictionary<Guid, HashSet<Guid>> openers = [];
        private readonly Dictionary<(Guid Page, Guid Account), bool> opens = [];

        public async Task<bool> ForAsync(Place place, Guid home)
        {
            var leading = place.Kind == PlaceKind.Area ? await AdminsAsync(place.Id) : await LeaderAsync(place.Id) is { } leads ? [leads] : [];
            if (leading.Count == 0) return false;
            /* A page in the bin that was for everybody: whoever showed a file of it was allowed to. */
            if (await WasOpenAsync(home)) return true;
            if (await LeaderAsync(home) is { } same && leading.Contains(same)) return true;

            var may = await OpenersAsync(home);
            if (may.Count == 0) return false;
            foreach (var role in leading)
                foreach (var account in await HoldersAsync(role))
                    if (may.Contains(account) && await OpensAsync(home, account)) return true;
            return false;
        }

        /// <summary>Is this group led by the role that leads the page, or by somebody who holds that role?</summary>
        public async Task<bool> OwnAsync(Guid area, Guid page)
        {
            if (await LeaderAsync(page) is not { } leader) return false;
            var admins = await AdminsAsync(area);
            if (admins.Contains(leader)) return true;
            var mine = await HoldersAsync(leader);
            foreach (var role in admins)
                if ((await HoldersAsync(role)).Overlaps(mine)) return true;
            return false;
        }

        private async Task<bool> WasOpenAsync(Guid page)
        {
            if (wasOpen.TryGetValue(page, out var known)) return known;
            await using var cmd = new SqlCommand($"SELECT TOP 1 1 FROM app.slug s WHERE s.id = @id AND {PageBin.Out("s.id")} AND NOT {PageBin.IsKept("s.path")} AND NOT {Bound("s.id")};", connection);
            cmd.Parameters.AddWithValue("@id", page);
            return wasOpen[page] = await cmd.ExecuteScalarAsync(ct) is not null;
        }

        private async Task<List<Guid>> AdminsAsync(Guid area)
        {
            var found = new List<Guid>();
            await using var cmd = new SqlCommand("""
                SELECT DISTINCT subject_role_id FROM app.certificate
                WHERE scope_kind = N'area' AND scope_id = @area AND capability = N'admin' AND revoked_at IS NULL AND expires_at > @now;
                """, connection);
            cmd.Parameters.AddWithValue("@area", area);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
            return found;
        }

        /// <summary>The role that leads the page: its own, or the nearest one above.</summary>
        public async Task<Guid?> LeaderAsync(Guid page)
        {
            if (leaders.TryGetValue(page, out var known)) return known;
            await using var cmd = new SqlCommand("""
                SELECT TOP 1 u.claimed_by_role_id
                FROM app.slug s JOIN app.slug u ON u.path = s.path OR LEFT(s.path, LEN(u.path) + 1) = u.path + N'/'
                WHERE s.id = @id AND u.claimed_by_role_id IS NOT NULL ORDER BY LEN(u.path) DESC;
                """, connection);
            cmd.Parameters.AddWithValue("@id", page);
            return leaders[page] = await cmd.ExecuteScalarAsync(ct) as Guid?;
        }

        /// <summary>The accounts that hold this role, however many.</summary>
        private async Task<HashSet<Guid>> HoldersAsync(Guid role) =>
            holders.TryGetValue(role, out var known) ? known : holders[role] = await AccountsAsync("SELECT @leader", role, null, false);

        /// <summary>The accounts that hold something that opens this page: its leading role, a certificate for one of its areas, a link.</summary>
        private async Task<HashSet<Guid>> OpenersAsync(Guid page)
        {
            if (openers.TryGetValue(page, out var known)) return known;
            /* In the bin it opens for nobody; asked is for whom it did (0169). */
            if (await Takedowns.IsReportedPageAsync(connection, page, ct)) return openers[page] = [];
            /* The page „po wydarzeniu" before the end: only for who may change it. */
            var leadersOnly = await Profiles.OfAfterPageAsync(connection, page, ct) is { } before && !before.Ended(DateTimeOffset.UtcNow);
            return openers[page] = await AccountsAsync("""
                SELECT @leader
                UNION SELECT c.subject_role_id FROM app.certificate c JOIN app.slug_area w ON w.area_id = c.scope_id AND w.slug_id = @page
                       WHERE @all = 1 AND c.scope_kind = N'area' AND c.revoked_at IS NULL AND c.expires_at > @now
                         AND c.capability IN (N'read', N'write', N'admin')
                UNION SELECT h.role_id FROM app.access_holder h JOIN app.access a ON a.id = h.access_id
                       WHERE @all = 1 AND h.until IS NULL AND a.revoked_at IS NULL AND a.status = N'active'
                         AND (EXISTS (SELECT 1 FROM app.access_slug g WHERE g.access_id = a.id AND g.slug_id = @page)
                              OR a.area_id IN (SELECT w.area_id FROM app.slug_area w WHERE w.slug_id = @page)
                              OR EXISTS (SELECT 1 FROM app.access_role_area rx JOIN app.slug_area w ON w.area_id = rx.area_id
                                          WHERE rx.access_id = a.id AND w.slug_id = @page))
                """, await LeaderAsync(page), page, !leadersOnly);
        }

        private async Task<HashSet<Guid>> AccountsAsync(string start, Guid? leader, Guid? page, bool all)
        {
            var found = new HashSet<Guid>();
            await using var cmd = new SqlCommand($"""
                DECLARE @up TABLE (id uniqueidentifier NOT NULL PRIMARY KEY);
                WITH up (id, depth) AS (
                    SELECT r.id, 0 FROM app.role r WHERE r.revoked_at IS NULL AND r.id IN ({start})
                    UNION ALL
                    SELECT e.from_role_id, u.depth + 1
                    FROM up u
                    JOIN app.role_edge e ON e.to_role_id = u.id AND {RoleEdges.Live("e")} AND e.edge_kind = N'holds'
                    JOIN app.role r      ON r.id = e.from_role_id AND r.revoked_at IS NULL
                    WHERE u.depth < {RoleGraph.MaxDepth}
                )
                INSERT INTO @up SELECT DISTINCT id FROM up OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});
                SELECT a.id FROM app.account a JOIN @up u ON u.id = a.person_role_id WHERE a.disabled_at IS NULL;
                """, connection);
            cmd.Parameters.Add("@leader", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)leader ?? DBNull.Value;
            cmd.Parameters.Add("@page", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)page ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@all", all ? 1 : 0);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
            return found;
        }

        /// <summary><see cref="Page.OpensAsync"/> has the last word, as everywhere.</summary>
        private async Task<bool> OpensAsync(Guid page, Guid account)
        {
            if (opens.TryGetValue((page, account), out var known)) return known;
            return opens[(page, account)] = await Page.OpensAsync(connection, page, new Reader(ReaderKind.Account, account), ct, evenInBin: true) is not null;
        }
    }

    /// <summary>
    /// SQL: every page and every text on it that names files, <c>{0}</c> the condition on the text <c>t</c>. The module wins over what stands
    /// at its place (0036); a menu also stands on the pages that took it over (0056). <c>aud</c>: only for the people of an area (0133);
    /// <c>blocked</c>: the part is blocked after a report (0130).
    /// </summary>
    private static readonly string TextsSql = $$"""
        SELECT x.slug_id, x.t, x.aud FROM (
            SELECT p.slug_id, COALESCE(m.config, p.config) AS t, p.audience_area_id AS aud, CASE WHEN {{Takedowns.PartBlocked("p")}} THEN 1 ELSE 0 END AS blocked
              FROM app.slug_part p LEFT JOIN app.module m ON m.id = p.module_id
            UNION ALL SELECT p.slug_id, p.layout, p.audience_area_id, 0 FROM app.slug_part p
            UNION ALL SELECT s.id, s.page_theme, NULL, 0 FROM app.slug s
            UNION ALL SELECT s.id, s.page_logic, NULL, 0 FROM app.slug s
            UNION ALL SELECT s.id, s.page_subject, NULL, 0 FROM app.slug s
            UNION ALL SELECT m.slug_id, m.menu, NULL, 0 FROM app.slug_menu m
            UNION ALL SELECT u.slug_id, m.menu, NULL, 0 FROM app.slug_menu u JOIN app.slug_menu m ON m.slug_id = u.uses_slug_id WHERE u.menu IS NULL
        ) x
        WHERE {0}
        """;

    private static string Texts(string condition) => string.Format(CultureInfo.InvariantCulture, TextsSql, condition);

    /// <summary>SQL: the text goes out — neither its part nor its page is blocked after a report (0130).</summary>
    private static readonly string GoesOut = $"x.blocked = 0 AND NOT {Takedowns.Exists("page", "x.slug_id")}";

    [GeneratedRegex("page-image:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Named();

    /// <summary>The files a text names (<c>page-image:&lt;id&gt;</c>).</summary>
    internal static HashSet<Guid> IdsIn(string? text) =>
        text is null ? [] : Named().Matches(text).Select((one) => Guid.Parse(one.Groups[1].ValueSpan)).ToHashSet();

    /// <summary>
    /// A set of files found in one look over all pages, remembered for half a minute. One look at a time, each kind in a line of its own; the
    /// look opens a connection for itself, and whoever waits for it holds none (<see cref="HasAsync"/> takes the <see cref="Db"/>, not a
    /// connection). A look that has begun is finished, also when the one who asked first has gone.
    /// </summary>
    internal sealed class Look(Func<SqlConnection, CancellationToken, Task<HashSet<Guid>>> ask)
    {
        private sealed record Snapshot(HashSet<Guid> Files, long Until);

        private volatile Snapshot? last;

        /// <summary>The line of those who wait; for the checks from outside.</summary>
        internal SemaphoreSlim Line { get; } = new(1, 1);

        internal void Forget() => last = null;

        internal async Task<bool> HasAsync(Db db, Guid file, CancellationToken ct)
        {
            if (last is { } known && known.Until > Environment.TickCount64) return known.Files.Contains(file);
            await Line.WaitAsync(ct);
            try
            {
                if (last is { } fresh && fresh.Until > Environment.TickCount64) return fresh.Files.Contains(file);
                var until = Later;
                await using var connection = await db.OpenAsync(ct);
                var files = await ask(connection, CancellationToken.None);
                last = new Snapshot(files, until);
                return files.Contains(file);
            }
            finally
            {
                Line.Release();
            }
        }
    }

    /// <summary>
    /// The files of pages with limited access that a public page, its menu or a public card shows — by somebody who may. Looked up only when
    /// somebody asks for such a file without a key that opens.
    /// </summary>
    internal static readonly Look Elsewhere = new(LookAsync);

    /// <summary>
    /// The files that nothing but parts blocked after a report show (0130): they go to nobody, like the part. Asked for every file, so it is
    /// one short question as long as no part is blocked.
    /// </summary>
    internal static readonly Look OnlyInBlocked = new(LookInBlockedAsync);

    private static async Task<HashSet<Guid>> LookInBlockedAsync(SqlConnection connection, CancellationToken ct)
    {
        var files = new HashSet<Guid>();
        await using (var cmd = new SqlCommand($"""
            IF EXISTS (SELECT 1 FROM app.takedown WHERE item_at IS NULL AND item_kind IN (N'part', N'form'))
                SELECT COALESCE(m.config, p.config) FROM app.slug_part p LEFT JOIN app.module m ON m.id = p.module_id
                WHERE COALESCE(m.config, p.config) LIKE N'%page-image:%' AND {Takedowns.PartBlocked("p")};
            ELSE SELECT N'' WHERE 1 = 0;
            """, connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) files.UnionWith(IdsIn(reader.GetString(0)));
        }
        if (files.Count == 0) return files;

        await using (var cmd = new SqlCommand($"""
            {Texts($"x.t LIKE N'%page-image:%' AND {GoesOut}")};
            SELECT image_id FROM app.area_profile p WHERE image_id IS NOT NULL AND NOT {Takedowns.Exists("event", "p.area_id")};
            """, connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) files.ExceptWith(IdsIn(reader.GetString(1)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) files.Remove(reader.GetGuid(0));
        }
        return files;
    }

    internal static async Task<HashSet<Guid>> LookAsync(SqlConnection connection, CancellationToken ct)
    {
        var limited = new Dictionary<Guid, Guid>();
        await using (var cmd = new SqlCommand($"SELECT i.id, i.slug_id FROM app.page_image i WHERE {Limited("i.slug_id")};", connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) limited[reader.GetGuid(0)] = reader.GetGuid(1);
        }

        var open = new HashSet<Guid>();
        if (limited.Count == 0) return open;

        var shown = new HashSet<(Place Place, Guid File)>();
        await using (var cmd = new SqlCommand(Texts(
            $"x.t LIKE N'%page-image:%' AND x.aud IS NULL AND {GoesOut} AND NOT {Limited("x.slug_id")}") + ";", connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                foreach (var file in IdsIn(reader.GetString(1)))
                    if (limited.ContainsKey(file)) shown.Add((Place.Page(reader.GetGuid(0)), file));
        }

        /* A card goes out where its main page is public (/events) or where its area is (/area/{id}/profile). */
        await using (var cmd = new SqlCommand($"""
            SELECT p.area_id, p.image_id FROM app.area_profile p
            WHERE p.image_id IS NOT NULL AND NOT {Takedowns.Exists("event", "p.area_id")}
              AND ((p.slug_id IS NOT NULL AND NOT {Limited("p.slug_id")})
                   OR EXISTS (SELECT 1 FROM app.area a JOIN app.area_epoch e ON e.area_id = a.id AND e.key_public IS NOT NULL
                               WHERE a.id = p.card_area_id AND a.public_level <> N'none'));
            """, connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                if (limited.ContainsKey(reader.GetGuid(1))) shown.Add((Place.Area(reader.GetGuid(0)), reader.GetGuid(1)));
        }

        var vouching = new Vouching(connection, ct);
        foreach (var pair in shown.GroupBy((one) => (one.Place, Home: limited[one.File])))
            if (pair.Any((one) => !open.Contains(one.File)) && (pair.Key.Place == Place.Page(pair.Key.Home) || await vouching.ForAsync(pair.Key.Place, pair.Key.Home)))
                open.UnionWith(pair.Select((one) => one.File));
        return open;
    }

    /* -- Giving keys -------------------------------------------------------------------------------------------- */

    /// <summary>
    /// The keys for these files, for a reader who has just been let in at this place; <paramref name="allOf"/>: also for all files of this
    /// page (a sealed page does not tell the service which ones it shows). <paramref name="opened"/>: the caller has just decided that the place
    /// opens, as this page. Files of public pages need no key and are not in it.
    /// </summary>
    internal static async Task<Dictionary<string, string>?> KeysAsync(
        SqlConnection connection, IConfiguration config, Place place, Reader reader, IReadOnlyCollection<Guid> files, CancellationToken ct, Guid? allOf = null, Guid? opened = null)
    {
        var found = new List<(Guid File, Guid Home)>();
        foreach (var some in files.Chunk(500))
        {
            await using var cmd = new SqlCommand(
                $"SELECT i.id, i.slug_id FROM app.page_image i WHERE i.id IN ({string.Join(", ", some.Select((_, i) => $"@f{i}"))}) AND {Limited("i.slug_id")};", connection);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@f{i}", some[i]);
            await using var rows = await cmd.ExecuteReaderAsync(ct);
            while (await rows.ReadAsync(ct)) found.Add((rows.GetGuid(0), rows.GetGuid(1)));
        }
        if (allOf is { } page)
        {
            await using var cmd = new SqlCommand($"SELECT i.id, i.slug_id FROM app.page_image i WHERE i.slug_id = @page AND {Limited("i.slug_id")};", connection);
            cmd.Parameters.AddWithValue("@page", page);
            await using var rows = await cmd.ExecuteReaderAsync(ct);
            while (await rows.ReadAsync(ct)) found.Add((rows.GetGuid(0), rows.GetGuid(1)));
        }
        if (found.Count == 0) return null;

        if (opened is { } slug) Keep(Opened, (place, reader), Place.Page(slug), Later);
        if (await OpensAsync(connection, place, reader, ct) is not { } from) return null;
        var now = DateTimeOffset.UtcNow;
        var keys = new Dictionary<string, string>();
        foreach (var (file, home) in found)
            if (await VouchedAsync(connection, from, home, ct)) keys[Ids.ToText(file)] = Sign(config, file, place, reader, now);
        return keys.Count == 0 ? null : keys;
    }

    /// <summary>The link among those this browser holds that reads the area — for the card of a group.</summary>
    internal static async Task<Reader?> LinkReaderAsync(SqlConnection connection, string? proofs, Guid area, CancellationToken ct)
    {
        foreach (var held in await HeldLinks.ValidAsync(connection, HeldLinks.Proofs(proofs), ct))
        {
            var reader = new Reader(ReaderKind.Link, held.InvitationId);
            if (await Page.ReadsAreaAsync(connection, area, reader, ct)) return reader;
        }
        return null;
    }

    /// <summary>
    /// For an installed app that knows no keys (it does not say <c>keys=1</c>), opened through a link or as a seat, without an account: it puts
    /// the address of the service before <c>page-image:&lt;id&gt;</c> itself, but shows a full address as it is. So it gets full addresses.
    /// </summary>
    internal static string WithAddresses(HttpContext ctx, string json, IReadOnlyDictionary<string, string> keys)
    {
        var host = ctx.Request.Host;
        var scheme = ctx.Request.IsHttps || host.Host is not ("localhost" or "127.0.0.1") ? "https" : ctx.Request.Scheme;
        var service = $"{scheme}://{host}{ctx.Request.PathBase}";
        return Named().Replace(json, (one) => Guid.TryParse(one.Groups[1].ValueSpan, out var id) && keys.TryGetValue(Ids.ToText(id), out var key)
            ? $"{service}/page-image/{Ids.ToText(id)}?{QueryName}={key}" : one.Value);
    }

    /* -- Asked for a file --------------------------------------------------------------------------------------------- */

    internal enum Given
    {
        /// <summary>Not for whoever asks.</summary>
        No,
        /// <summary>For everybody, like the page that shows it.</summary>
        Everybody,
        /// <summary>For the reader of the key in the address.</summary>
        ByKey,
        /// <summary>For the account of this session.</summary>
        BySession
    }

    /// <summary>MAY WHOEVER ASKS HAVE THIS FILE of a page with limited access? No connection is held between the questions: one of them may take a while.</summary>
    internal static async Task<Given> GivenAsync(HttpContext ctx, Db db, IConfiguration config, Guid file, Guid home)
    {
        var ct = ctx.RequestAborted;
        if (Read(config, file, ctx.Request.Query[QueryName].ToString(), DateTimeOffset.UtcNow) is { } said)
        {
            await using var connection = await db.OpenAsync(ct);
            if (await OpensAsync(connection, said.Place, said.Reader, ct) is { } where && await VouchedAsync(connection, where, home, ct)) return Given.ByKey;
        }

        if (await Elsewhere.HasAsync(db, file, ct)) return Given.Everybody;

        if (await Auth.WhoAsync(ctx, db) is not { } who) return Given.No;
        await using (var connection = await db.OpenAsync(ct))
        {
            if (await OpensAsync(connection, Place.Page(home), new Reader(ReaderKind.Account, who.AccountId), ct) is not null) return Given.BySession;
            /* 0169 — a file that was kept when its page went: whoever led the page goes on seeing it, e.g. in the editor of the module. */
            if (await LedKeptAsync(connection, home, who.AccountId, ct)) return Given.BySession;
            return await Reports.JudgesFileAsync(connection, config, who.AccountId, file, ct) ? Given.BySession : Given.No;
        }
    }

    /* -- Naming a file ------------------------------------------------------------------------------------------------- */

    /// <summary>What a page shows in readable words, and for whom: <c>null</c> — for everybody the page opens for; otherwise the area (0133).</summary>
    internal static async Task<List<(Guid? Audience, string? Text)>> StoredAsync(SqlConnection connection, Guid slug, CancellationToken ct)
    {
        var texts = new List<(Guid?, string?)>();
        await using var cmd = new SqlCommand(Texts("x.slug_id = @slug AND x.t LIKE N'%page-image:%'") + ";", connection);
        cmd.Parameters.AddWithValue("@slug", slug);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) texts.Add((reader.IsDBNull(2) ? null : reader.GetGuid(2), reader.GetString(1)));
        return texts;
    }

    /// <summary>
    /// MAY THIS ACCOUNT SAVE THIS? A file that is newly named and belongs to another page with limited access: only if that page opens for
    /// whoever saves, or if it was kept when its page went and they led that page (0169). What was named before (<paramref name="stored"/>) stays as it is and is not asked about, except where it would now go
    /// to more people than the area it was meant for. <c>null</c>: yes; otherwise the words of the refusal.
    /// </summary>
    internal static async Task<string?> RefusalAsync(
        SqlConnection connection, Guid account, Guid? page, IEnumerable<(Guid? Audience, string? Text)> written, IEnumerable<(Guid? Audience, string? Text)> stored, CancellationToken ct)
    {
        var had = stored.SelectMany((one) => IdsIn(one.Text).Select((id) => (one.Audience, id))).ToHashSet();
        var fresh = written.SelectMany((one) => IdsIn(one.Text).Select((id) => (one.Audience, id)))
            .Where((one) => !had.Contains(one) && !had.Contains((null, one.id))).Select((one) => one.id).Distinct().ToList();

        var homes = new HashSet<Guid>();
        foreach (var some in fresh.Chunk(500))
        {
            await using var cmd = new SqlCommand(
                $"SELECT DISTINCT i.slug_id FROM app.page_image i WHERE i.id IN ({string.Join(", ", some.Select((_, i) => $"@f{i}"))}) AND {Limited("i.slug_id")};", connection);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@f{i}", some[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) if (reader.GetGuid(0) != page) homes.Add(reader.GetGuid(0));
        }
        foreach (var home in homes)
            if (await Page.OpensAsync(connection, home, new Reader(ReaderKind.Account, account), ct) is null && !await LedKeptAsync(connection, home, account, ct))
                return "Nie zapisano: jest tu plik ze strony, do której nie masz dostępu. Wybierz inny plik albo dodaj własny.";
        return null;
    }

    /// <summary>0169 — files that were kept when their page went (<see cref="PageBin.Kept"/>): does this account hold the role that led the page?</summary>
    private static async Task<bool> LedKeptAsync(SqlConnection connection, Guid home, Guid account, CancellationToken ct) =>
        await PageBin.KeptPathAsync(connection, home, ct) is { } kept && (await Access.OfAsync(connection, account, kept, ct)).MayWrite;

    /// <summary>The name of a file, as the texts of pages carry it.</summary>
    internal static string NameOf(Guid file) => $"page-image:{file:D}";

    /// <summary>The files this page itself shows, as far as the service can read it.</summary>
    internal static async Task<HashSet<Guid>> ShownOnAsync(SqlConnection connection, Guid slug, CancellationToken ct) =>
        (await StoredAsync(connection, slug, ct)).SelectMany((one) => IdsIn(one.Text)).ToHashSet();

    /* -- Before a page goes (0169) --------------------------------------------------------------------------------------- */

    /// <summary>Where files of some pages are shown besides: on other pages, on cards of groups, in modules that stay when the page goes.</summary>
    internal sealed class Shown
    {
        /// <summary>The files, and the page each belongs to. Sealed files are only readable with the key of their page, so they are not here.</summary>
        public Dictionary<Guid, Guid> Home { get; } = [];
        /// <summary>Those of <see cref="Home"/> that were kept when their page went, and no page any more.</summary>
        public HashSet<Guid> KeptHomes { get; } = [];
        /// <summary>Pages for everybody first (0), then those with limited access (1), those in the bin last (2).</summary>
        public Dictionary<Guid, List<(Guid Page, int Rank)>> Pages { get; } = [];
        public Dictionary<Guid, List<(Guid Area, Guid? Main)>> Cards { get; } = [];
        /// <summary>Modules, by the group they belong to; <c>null</c>: to none, and they stand on no page, or it is a form of the page itself.</summary>
        public Dictionary<Guid, List<Guid?>> Modules { get; } = [];
    }

    internal static async Task<Shown> ShownAsync(SqlConnection connection, IReadOnlyCollection<Guid> homes, CancellationToken ct)
    {
        var shown = new Shown();
        foreach (var some in homes.Chunk(500))
        {
            await using var cmd = new SqlCommand($"""
                SELECT i.id, i.slug_id, CASE WHEN {PageBin.IsKept("s.path")} THEN 1 ELSE 0 END FROM app.page_image i JOIN app.slug s ON s.id = i.slug_id
                WHERE i.sealed_meta IS NULL AND i.slug_id IN ({string.Join(", ", some.Select((_, i) => $"@s{i}"))});
                """, connection);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@s{i}", some[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                shown.Home[reader.GetGuid(0)] = reader.GetGuid(1);
                if (reader.GetInt32(2) == 1) shown.KeptHomes.Add(reader.GetGuid(1));
            }
        }
        if (shown.Home.Count == 0) return shown;

        static void Add<T>(Dictionary<Guid, List<T>> to, Guid file, T one)
        {
            if (!to.TryGetValue(file, out var list)) to[file] = list = [];
            if (!list.Contains(one)) list.Add(one);
        }

        var named = new List<(Guid Module, Guid? Area, bool Form, HashSet<Guid> Files)>();
        var standing = new Dictionary<Guid, HashSet<Guid>>();
        await using (var cmd = new SqlCommand($"""
            SELECT y.slug_id, y.t, CASE WHEN {PageBin.Out("y.slug_id")} THEN 2 WHEN {Bound("y.slug_id")} THEN 1 ELSE 0 END AS rank_
            FROM ({Texts("x.t LIKE N'%page-image:%'")}) y ORDER BY rank_, y.slug_id;
            SELECT p.area_id, p.image_id, p.slug_id FROM app.area_profile p WHERE p.image_id IS NOT NULL ORDER BY p.area_id;
            SELECT m.id, m.area_id, m.kind, m.config FROM app.module m WHERE m.config LIKE N'%page-image:%';
            SELECT p.module_id, p.slug_id FROM app.slug_part p JOIN app.module m ON m.id = p.module_id WHERE m.config LIKE N'%page-image:%';
            """, connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                foreach (var file in IdsIn(reader.GetString(1)))
                    if (shown.Home.TryGetValue(file, out var home) && home != reader.GetGuid(0)) Add(shown.Pages, file, (reader.GetGuid(0), reader.GetInt32(2)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct))
                if (shown.Home.ContainsKey(reader.GetGuid(1))) Add(shown.Cards, reader.GetGuid(1), (reader.GetGuid(0), reader.IsDBNull(2) ? (Guid?)null : reader.GetGuid(2)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct))
                if (IdsIn(reader.GetString(3)).Where(shown.Home.ContainsKey).ToHashSet() is { Count: > 0 } files)
                    named.Add((reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetGuid(1), reader.GetString(2) == "form", files));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                if (!standing.TryGetValue(reader.GetGuid(0), out var at)) standing[reader.GetGuid(0)] = at = [];
                at.Add(reader.GetGuid(1));
            }
        }

        /* A module of no group lives on its pages: on others it counts there, and one that stood only here goes with the page — a form does not. */
        foreach (var (module, area, form, files) in named)
            foreach (var file in files)
            {
                var at = standing.GetValueOrDefault(module);
                if (area is not null || at is null || shown.KeptHomes.Contains(shown.Home[file]) || (form && at.All((one) => one == shown.Home[file]))) Add(shown.Modules, file, area);
            }
        return shown;
    }

    /// <summary>
    /// What becomes of the files of a page when it is removed for good. <c>Heirs</c>: the page that takes a file over. <c>Kept</c>: no page
    /// takes it, but a module or a card does show it. <c>LostOn</c>, <c>LostGroups</c>: where somebody else shows one, and it will be missing.
    /// </summary>
    internal sealed record Fate(Dictionary<Guid, Guid> Heirs, HashSet<Guid> Kept, HashSet<Guid> LostOn, HashSet<Guid> LostGroups);

    /// <summary>
    /// A file passes only to a page led by the same role; a page of somebody else inherits nothing. For a module or a card it is kept if the
    /// group is led by the same role or by the same people. That is asked once, when the page goes: a file that was kept then stays as long as
    /// any module or card shows it, whoever leads the group by now.
    /// </summary>
    internal static async Task<Dictionary<Guid, Fate>> FatesAsync(SqlConnection connection, IReadOnlyCollection<Guid> homes, CancellationToken ct)
    {
        var fates = homes.Distinct().ToDictionary((one) => one, (_) => new Fate([], [], [], []));
        var shown = await ShownAsync(connection, homes, ct);
        var vouching = new Vouching(connection, ct);
        foreach (var (file, home) in shown.Home)
        {
            var fate = fates[home];
            var leader = await vouching.LeaderAsync(home);
            var open = false;
            var kept = shown.KeptHomes.Contains(home);
            async Task<bool> SameAsync(Guid page) => leader is not null && await vouching.LeaderAsync(page) == leader;

            var pages = shown.Pages.GetValueOrDefault(file) ?? [];
            foreach (var (page, rank) in pages)
                if (await SameAsync(page)) { fate.Heirs[file] = page; open = rank == 0; break; }

            foreach (var (area, main) in shown.Cards.GetValueOrDefault(file) ?? [])
            {
                if (!kept && !await vouching.OwnAsync(area, home)) { if (!open) fate.LostGroups.Add(area); }
                else if (fate.Heirs.ContainsKey(file)) continue;
                else if (main is { } its && its != home && await SameAsync(its)) fate.Heirs[file] = its;
                else if (kept || leader is not null) fate.Kept.Add(file);
            }
            foreach (var area in shown.Modules.GetValueOrDefault(file) ?? [])
            {
                if (!kept && area is { } group && !await vouching.OwnAsync(group, home)) { if (!open) fate.LostGroups.Add(group); }
                else if ((kept || leader is not null) && !fate.Heirs.ContainsKey(file)) fate.Kept.Add(file);
            }
            if (fate.Heirs.ContainsKey(file)) fate.Kept.Remove(file);

            if (!open)
                foreach (var (page, _) in pages)
                    if (!await SameAsync(page)) fate.LostOn.Add(page);
        }
        return fates;
    }

    /* -- Before a file goes ------------------------------------------------------------------------------------------------ */

    /// <summary>Where else a file is shown: the pages by their addresses, the groups whose card shows it, and how many modules that stand on no page.</summary>
    internal sealed record Uses(List<(Guid Id, string Path, bool Limited)> Pages, int Cards, int Modules)
    {
        public bool Any => Pages.Count > 0 || Cards > 0 || Modules > 0;
    }

    internal static async Task<Uses> UsesAsync(SqlConnection connection, Guid file, Guid home, CancellationToken ct)
    {
        var pages = new List<(Guid, string, bool)>();
        await using var cmd = new SqlCommand($"""
            SELECT s.id, s.path, CASE WHEN {Limited("s.id")} THEN 1 ELSE 0 END FROM app.slug s
            WHERE s.id <> @home AND s.id IN (SELECT y.slug_id FROM ({Texts("x.t LIKE @named")}) y)
            ORDER BY s.path;
            SELECT COUNT(*) FROM app.area_profile WHERE image_id = @id;
            SELECT COUNT(*) FROM app.module m WHERE m.config LIKE @named AND NOT EXISTS (SELECT 1 FROM app.slug_part p WHERE p.module_id = m.id);
            """, connection);
        cmd.Parameters.AddWithValue("@home", home);
        cmd.Parameters.AddWithValue("@id", file);
        cmd.Parameters.AddWithValue("@named", $"%page-image:{file:D}%");
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) pages.Add((reader.GetGuid(0), reader.GetString(1), reader.GetInt32(2) == 1));
        await reader.NextResultAsync(ct);
        await reader.ReadAsync(ct);
        var cards = reader.GetInt32(0);
        await reader.NextResultAsync(ct);
        await reader.ReadAsync(ct);
        return new Uses(pages, cards, reader.GetInt32(0));
    }
}
