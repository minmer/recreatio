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
/// WHO GETS A FILE OF A PAGE (2026-12-30) — whoever may open the page, or the part of it that shows the file.
///
/// <para>
/// <b>What a public page shows to everybody: everybody</b>, with nothing in the address. A file is just as public when another public page,
/// the menu of a public page or a public card shows it, although it belongs to a page with limited access (<see cref="Elsewhere"/>).
/// </para>
///
/// <para>
/// <b>What only a part for one group shows goes to this group</b> (0133), also when the page is public, and to whoever may change the page: the
/// page does not give it to everybody it opens for (<see cref="Front.Narrow"/>). A public place that names the file, too, makes it public,
/// whoever leads that place; what protects a file is the question when it is named (<see cref="RefusalAsync"/>). A file whose last place was a
/// part for a group stays with that group (<c>PageFiles.Places.cs</c>). One that stands nowhere on pages, uploaded and not used yet or shown in
/// something else than a page, is given out as its page is: of a public page to whoever knows the address.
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
/// <b>For what only a part for a group shows</b> the key of an account counts together with the session of this account only
/// (<see cref="Said"/>); that of a seat or a link counts alone, for one to two hours (<see cref="ShortWindow"/>).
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
    /// <param name="Through">Only for a part: its page opened through somebody else in the same browser (the page through a link, the part through a seat).</param>
    internal readonly record struct Place(PlaceKind Kind, Guid Id, Reader? Through = null)
    {
        internal static Place Page(Guid slug) => new(PlaceKind.Page, slug);
        internal static Place Area(Guid area) => new(PlaceKind.Area, area);
        internal static Place Part(Guid part, Reader? through = null) => new(PlaceKind.Part, part, through);
    }

    /// <summary>
    /// How long an answer about access is remembered: 30 pictures of one page are one question. Each answer that is remembered was asked
    /// afresh, never made from another remembered one, so that nothing is older than this.
    /// </summary>
    internal static readonly TimeSpan Remembered = TimeSpan.FromSeconds(30);

    /// <summary>A key is made for the running window and holds until the end of the next one.</summary>
    internal static readonly TimeSpan Window = TimeSpan.FromHours(12);

    internal const string QueryName = "k";

    /// <summary>
    /// For somebody without an account (a seat, a link) the address of a file that only a part for a group shows holds one to two hours; the open
    /// page asks for new ones (<c>pages/fileKeys.ts</c>). For a browser that says it does (<c>short=1</c>), and from <see cref="OlderUntil"/> on for
    /// every one: until then an older app counts with <see cref="Window"/> and would go on using an address that is over.
    /// </summary>
    internal static readonly TimeSpan ShortWindow = TimeSpan.FromHours(1);

    /// <summary>
    /// Until this day a browser that does not say <c>short=1</c> gets the long key, and an older app the one that counts alone for a document. By
    /// then the installed apps should have renewed themselves. From then on everybody gets the short one; an app that is still older must load its page
    /// again after an hour or two to see such a picture.
    /// </summary>
    internal static readonly DateTimeOffset OlderUntil = new(2027, 4, 1, 0, 0, 0, TimeSpan.Zero);

    /// <summary>The clock by which keys are made and read; the checks move it.</summary>
    internal static TimeProvider Clock { get; set; } = TimeProvider.System;

    /// <summary>For a document that another program opens (<see cref="OutsideAsync"/>): five to ten minutes.</summary>
    internal static readonly TimeSpan OutsideWindow = TimeSpan.FromMinutes(5);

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
    /// <summary>With the one through whom the page opened (<see cref="Place.Through"/>).</summary>
    private const int LongSize = SaidSize + 1 + 16;

    private static byte[] MarkOf(Secrets secrets, Guid file, long until, ReadOnlySpan<byte> said, char kind)
    {
        /* The kind of window is in the mark, except for the ordinary one: keys that were given before this went online go on. */
        Span<byte> text = stackalloc byte[16 + 8 + said.Length + (kind == Usual ? 0 : 1)];
        file.TryWriteBytes(text, bigEndian: true, out _);
        BinaryPrimitives.WriteInt64BigEndian(text[16..], until);
        said.CopyTo(text[24..]);
        if (kind != Usual) text[^1] = (byte)kind;
        return HMACSHA256.HashData(secrets.Mark, text)[..MarkSize];
    }

    /// <summary>Whom and through what is nobody's business: covered with a stream that follows from the mark.</summary>
    private static void Cover(Secrets secrets, ReadOnlySpan<byte> mark, Span<byte> said)
    {
        var stream = HMACSHA512.HashData(secrets.Cover, mark);
        for (var i = 0; i < said.Length; i++) said[i] ^= stream[i];
    }

    /// <summary>How long a key holds, as its first letter: none, <c>s</c> (<see cref="ShortWindow"/>), <c>o</c> (<see cref="OutsideWindow"/>).</summary>
    internal const char Usual = '\0', Short = 's', Outside = 'o';

    private static TimeSpan LengthOf(char kind) => kind switch { Short => ShortWindow, Outside => OutsideWindow, _ => Window };

    internal static long WindowOf(DateTimeOffset at, char kind = Usual) => at.ToUnixTimeSeconds() / (long)LengthOf(kind).TotalSeconds;

    /// <summary>In the first byte: the key counts without the session of its account (<see cref="Said.Free"/>).</summary>
    private const byte FreeBit = 0x80;

    /// <summary>
    /// <c>&lt;kind&gt;&lt;last window&gt;.&lt;mark and covered text&gt;</c>. The browser reads what stands before the point to know when to ask for new keys.
    /// </summary>
    internal static string Sign(IConfiguration config, Guid file, Place place, Reader reader, DateTimeOffset now, char kind = Usual, bool free = false)
    {
        var secrets = SecretsFor(config);
        var until = WindowOf(now, kind) + 1;
        var all = new byte[MarkSize + (place.Through is null ? SaidSize : LongSize)];
        var said = all.AsSpan(MarkSize);
        said[0] = (byte)((byte)reader.Kind | ((byte)place.Kind << 4) | (free ? FreeBit : 0));
        place.Id.TryWriteBytes(said[1..], bigEndian: true, out _);
        reader.Id.TryWriteBytes(said[17..], bigEndian: true, out _);
        if (place.Through is { } through)
        {
            said[SaidSize] = (byte)through.Kind;
            through.Id.TryWriteBytes(said[(SaidSize + 1)..], bigEndian: true, out _);
        }
        var mark = MarkOf(secrets, file, until, said, kind);
        mark.CopyTo(all, 0);
        Cover(secrets, mark, said);
        return $"{(kind == Usual ? "" : kind)}{until.ToString(CultureInfo.InvariantCulture)}.{Base64Url.Encode(all)}";
    }

    /// <summary>
    /// What a key says. For a file that only a part for a group shows, a key of an account counts only together with the session of this account:
    /// the address, passed on, opens nothing. <c>Free</c>: it counts alone, made for a program that has no session.
    /// </summary>
    internal readonly record struct Said(Place Place, Reader Reader, bool Free)
    {
        /// <summary>The accounts from which its right comes.</summary>
        public IEnumerable<Guid> Accounts
        {
            get
            {
                if (Reader.Kind == ReaderKind.Account) yield return Reader.Id;
                if (Place.Through is { Kind: ReaderKind.Account } through) yield return through.Id;
            }
        }
    }

    /// <summary>What a key says — or <c>null</c>: not made here, made for another file, or over.</summary>
    internal static Said? Read(IConfiguration config, Guid file, string? key, DateTimeOffset now)
    {
        if (key is null || key.Length is 0 or > 120) return null;
        var kind = key[0] is Short or Outside ? key[0] : Usual;
        if (kind != Usual) key = key[1..];
        var dot = key.IndexOf('.');
        if (dot is < 1 or > 12 || !long.TryParse(key.AsSpan(0, dot), NumberStyles.None, CultureInfo.InvariantCulture, out var until)) return null;
        if (WindowOf(now, kind) > until || !Base64Url.TryDecode(key[(dot + 1)..], out var all) || all.Length is not (MarkSize + SaidSize or MarkSize + LongSize)) return null;

        var secrets = SecretsFor(config);
        var mark = all.AsSpan(0, MarkSize);
        var said = all.AsSpan(MarkSize);
        Cover(secrets, mark, said);
        if (!CryptographicOperations.FixedTimeEquals(mark, MarkOf(secrets, file, until, said, kind))) return null;

        var reader = (ReaderKind)(said[0] & 0x0F);
        var shown = (PlaceKind)((said[0] & ~FreeBit) >> 4);
        if (reader > ReaderKind.Link || shown > PlaceKind.Part) return null;
        Reader? through = said.Length == LongSize ? new Reader((ReaderKind)said[SaidSize], new Guid(said[(SaidSize + 1)..], bigEndian: true)) : null;
        if (through is { Kind: > ReaderKind.Link } || (through is not null && shown != PlaceKind.Part)) return null;
        return new Said(new Place(shown, new Guid(said.Slice(1, 16), bigEndian: true), through), new Reader(reader, new Guid(said.Slice(17, 16), bigEndian: true)), (said[0] & FreeBit) != 0);
    }

    /* -- What is remembered for half a minute ------------------------------------------------------------------ */

    private readonly record struct Answer<T>(T Said, long Until);

    /// <summary>May the place show files of this page?</summary>
    private static readonly ConcurrentDictionary<(Place, Guid), Answer<bool>> Vouched = new();
    private static readonly ConcurrentDictionary<Guid, Answer<Front>> Fronts = new();
    private static readonly ConcurrentDictionary<Guid, Task<Front>> Asking = new();

    /// <summary>Counted up when something is forgotten: what was looked up before is not remembered after it.</summary>
    private static int round;

    /// <summary>Taken BEFORE the question is asked: an answer is as old as the moment it was looked up.</summary>
    private static long Later => Environment.TickCount64 + (long)Remembered.TotalMilliseconds;

    private static void Keep<TKey, T>(ConcurrentDictionary<TKey, Answer<T>> store, TKey key, T said, long until, int since) where TKey : notnull
    {
        if (since != Volatile.Read(ref round)) return;
        /* Nothing here is needed for longer than half a minute: too many at once, and all of them go. */
        if (store.Count > 20_000) store.Clear();
        store[key] = new Answer<T>(said, until);
    }

    /// <summary>As if half a minute had passed: after a module, a card or a right was changed, so that what holds now holds at once.</summary>
    internal static void Forget()
    {
        Interlocked.Increment(ref round);
        PageOpen.Clear();
        Reading.Clear();
        Changing.Clear();
        PageOfPart.Clear();
        Vouched.Clear();
        Fronts.Clear();
        Asking.Clear();
        Elsewhere.Forget();
        OnlyInBlocked.Forget();
    }

    /// <summary>
    /// Only what a page shows was changed: who may what stays known. All pages are read again, not only this one: its menu and its modules may
    /// stand on others, and a file that has left it may belong to another.
    /// </summary>
    internal static void ForgetShown()
    {
        Interlocked.Increment(ref round);
        Fronts.Clear();
        Asking.Clear();
        Elsewhere.Forget();
        OnlyInBlocked.Forget();
    }

    /// <summary>For the checks: as if the service had been started anew — the secret is read from its file again, and whether 0170 has run is asked again.</summary>
    internal static void Restart()
    {
        placesReady = false;
        Interlocked.Exchange(ref placesCheckedAt, 0);
        Forget();
        SecretsOf.Clear();
    }

    /// <summary>
    /// Does the place still open for this reader, and where does it stand? Put together each time from the simple answers that are remembered
    /// (<c>PageFiles.Places.cs</c>), never remembered itself: so nothing is older than <see cref="Remembered"/>.
    /// </summary>
    private static async Task<Place?> OpensAsync(SqlConnection connection, Place place, Reader reader, CancellationToken ct) => place.Kind switch
    {
        PlaceKind.Page => await PageOpensAsync(connection, place.Id, reader, ct) is { } slug ? Place.Page(slug) : null,
        PlaceKind.Part => await PartOpensAsync(connection, place.Id, reader, place.Through, ct),
        _ => await ReadsAsync(connection, place.Id, reader, ct) && !await Takedowns.IsBlockedAsync(connection, "event", place.Id, ct) ? place : null
    };

    /// <summary>
    /// A part for the people of an area: the reader belongs to them or may change the page, and the page opens (maybe through another reader of
    /// the same browser) — under its own address or under another one that leads to it: a seat may have been given the second address only.
    /// </summary>
    private static async Task<Place?> PartOpensAsync(SqlConnection connection, Guid part, Reader reader, Reader? through, CancellationToken ct)
    {
        if (await PageOfPartAsync(connection, part, ct) is not { } page) return null;
        var front = await FrontAsync(connection, page);
        if (!front.Parts.TryGetValue(part, out var said) || said.Blocked) return null;
        if (!await ReadsAsync(connection, said.Area, reader, ct) && !(reader.Kind == ReaderKind.Account && await ChangesAsync(connection, page, reader.Id, ct))) return null;
        foreach (var address in front.Addresses)
            if (await PageOpensAsync(connection, address, through ?? reader, ct) is not null) return Place.Page(page);
        return null;
    }

    /* -- What a page shows, and to whom ------------------------------------------------------------------------------- */

    /// <summary>A part for the people of one area: the files it names, and those it only leads to by an address that was copied into it, too.</summary>
    internal sealed class GroupPart(Guid area)
    {
        public Guid Area { get; } = area;
        /// <summary>Blocked after a report (0130).</summary>
        public bool Blocked { get; set; }
        public HashSet<Guid> Named { get; } = [];
        public HashSet<Guid> Files { get; } = [];
    }

    /// <summary>
    /// What a page shows. <c>Files</c>: to everybody it opens for — in its parts for all, behind it, in its map, subject and menu. <c>All</c>: the
    /// service cannot tell (<see cref="Untold"/>). <c>Limited</c>: it does not open for everybody. <c>Parts</c>: those for one group. <c>Left</c>: files
    /// of this page whose last place was a part for a group, with that group and the page where it stood. <c>Addresses</c>: the page and its aliases.
    /// </summary>
    internal sealed record Front(bool All, bool Limited, HashSet<Guid> Files, Dictionary<Guid, GroupPart> Parts, Dictionary<Guid, HashSet<(Guid Page, Guid Area)>> Left, List<Guid> Addresses)
    {
        public bool Has(Guid file) => All || Files.Contains(file);

        /// <summary>Not for everybody the page opens for: only a part for a group shows it here, or was the last to show it.</summary>
        public bool Narrow(Guid file) => !Has(file) && (Left.ContainsKey(file) || Parts.Values.Any((one) => one.Files.Contains(file)));
    }

    /// <summary>
    /// Asked for every file of a page and remembered for <see cref="Remembered"/>: thirty pictures of one page are one short question. Whoever
    /// comes while it is being asked waits for that answer; the one who asks has a connection already, so nobody waits for one.
    /// </summary>
    internal static async Task<Front> FrontAsync(SqlConnection connection, Guid page)
    {
        if (Fronts.TryGetValue(page, out var known) && known.Until > Environment.TickCount64) return known.Said;
        var (until, since) = (Later, Volatile.Read(ref round));
        var mine = new TaskCompletionSource<Front>(TaskCreationOptions.RunContinuationsAsynchronously);
        var asked = Asking.GetOrAdd(page, mine.Task);
        if (asked != mine.Task) return await asked;
        try
        {
            /* Whoever asked just before may have finished between the two looks above. */
            if (Fronts.TryGetValue(page, out known) && known.Until > Environment.TickCount64) { mine.SetResult(known.Said); return known.Said; }
            /* Others wait for it: finished also when the one who asked first has gone. */
            var front = await AskFrontAsync(connection, page, CancellationToken.None);
            Keep(Fronts, page, front, until, since);
            mine.SetResult(front);
            return front;
        }
        catch (Exception e)
        {
            mine.SetException(e);
            _ = mine.Task.Exception;
            throw;
        }
        finally
        {
            Asking.TryRemove(new KeyValuePair<Guid, Task<Front>>(page, mine.Task));
        }
    }

    private static async Task<Front> AskFrontAsync(SqlConnection connection, Guid page, CancellationToken ct)
    {
        var (until, since) = (Later, Volatile.Read(ref round));
        var ready = await PlacesReadyAsync(connection, ct);
        await using var cmd = new SqlCommand($"""
            SELECT CASE WHEN {Untold("s")} THEN 1 ELSE 0 END, CASE WHEN {Limited("s.id")} THEN 1 ELSE 0 END FROM app.slug s WHERE s.id = @slug;
            {Texts("x.slug_id = @slug AND (x.aud IS NOT NULL OR x.t LIKE N'%page-image_%')")};
            SELECT a.id FROM app.slug a JOIN app.slug s ON s.path = a.alias_of WHERE s.id = @slug;
            {(ready ? "SELECT g.file_id, g.slug_id, g.area_id FROM app.page_file_place g JOIN app.page_image i ON i.id = g.file_id WHERE i.slug_id = @slug AND g.place = N'gone';" : "")}
            """, connection);
        cmd.Parameters.AddWithValue("@slug", page);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        var (all, limited) = await reader.ReadAsync(ct) ? (reader.GetInt32(0) == 1, reader.GetInt32(1) == 1) : (false, true);
        var front = new Front(all, limited, [], [], [], [page]);
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var (text, blocked) = (reader.IsDBNull(1) ? null : reader.GetString(1), reader.GetInt32(3) == 1);
            if (reader.IsDBNull(2)) { if (!blocked) front.Files.UnionWith(LinkedIn(text)); continue; }
            /* A part comes several times: what it says, how it looks. */
            if (!front.Parts.TryGetValue(reader.GetGuid(4), out var part)) front.Parts[reader.GetGuid(4)] = part = new GroupPart(reader.GetGuid(2));
            part.Blocked |= blocked;
            part.Named.UnionWith(IdsIn(text));
            part.Files.UnionWith(LinkedIn(text));
        }
        foreach (var part in front.Parts.Keys) Keep(PageOfPart, part, page, until, since);
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) front.Addresses.Add(reader.GetGuid(0));
        if (await reader.NextResultAsync(ct))
            while (await reader.ReadAsync(ct))
            {
                if (!front.Left.TryGetValue(reader.GetGuid(0), out var at)) front.Left[reader.GetGuid(0)] = at = [];
                at.Add((reader.GetGuid(1), reader.GetGuid(2)));
            }
        return front;
    }

    /// <summary>
    /// DOES THIS PLACE SHOW THIS READER THIS FILE? For a file that only parts for groups show on pages. The place must open for the reader and
    /// name the file; on the page of the file itself (<paramref name="home"/>) only whoever may change it sees such a file besides the group.
    /// </summary>
    internal static async Task<bool> ShowsToAsync(SqlConnection connection, Place place, Reader reader, Guid file, Guid home, CancellationToken ct)
    {
        if (await OpensAsync(connection, place, reader, ct) is not { } where) return false;
        switch (place.Kind)
        {
            case PlaceKind.Part:
                if (!(await FrontAsync(connection, where.Id)).Parts[place.Id].Files.Contains(file)) return false;
                break;
            case PlaceKind.Page:
                if (where.Id == home) return reader.Kind == ReaderKind.Account && await ChangesAsync(connection, home, reader.Id, ct);
                if (!(await FrontAsync(connection, where.Id)).Has(file)) return false;
                break;
            default:
                await using (var cmd = new SqlCommand("SELECT TOP 1 1 FROM app.area_profile WHERE image_id = @file AND (area_id = @area OR card_area_id = @area);", connection))
                {
                    cmd.Parameters.AddWithValue("@file", file);
                    cmd.Parameters.AddWithValue("@area", place.Id);
                    if (await cmd.ExecuteScalarAsync(ct) is null) return false;
                }
                break;
        }
        return await MayShowAsync(connection, where, home, ct);
    }

    /// <summary>A place that shows a file: a part for a group (with its page and its area), a page with limited access, a card.</summary>
    internal readonly record struct At(Place Place, Guid Page, Guid Area)
    {
        internal static At Part(Guid part, Guid page, Guid area) => new(Place.Part(part), page, area);
    }

    /// <summary>
    /// The same for an account and all these places. Who reads the groups and who may change the pages is asked once for all of them; only
    /// where that says yes is looked closer.
    /// </summary>
    private static async Task<bool> SomeShowsToAsync(SqlConnection connection, IReadOnlyCollection<At> places, Reader me, Guid file, Guid home, CancellationToken ct)
    {
        var parts = places.Where((one) => one.Place.Kind == PlaceKind.Part).ToList();
        if (parts.Count > 0)
        {
            var reads = await ReadsSomeAsync(connection, parts.Select((one) => one.Area), me.Id, ct);
            var changes = await ChangesSomeAsync(connection, parts.Where((one) => !reads.Contains(one.Area)).Select((one) => one.Page), me.Id, ct);
            foreach (var one in parts)
                if ((reads.Contains(one.Area) || changes.Contains(one.Page)) && await ShowsToAsync(connection, one.Place, me, file, home, ct)) return true;
        }
        foreach (var one in places)
            if (one.Place.Kind != PlaceKind.Part && await ShowsToAsync(connection, one.Place, me, file, home, ct)) return true;
        return false;
    }

    /// <summary>
    /// A file whose last place was a part for a group: does this account belong to it, or may it change the page where that part stood? Only asked
    /// as long as no other part for a group names the file: moved to another group, it is that group's, whichever of the two was changed first.
    /// </summary>
    private static async Task<bool> LeftToAsync(SqlConnection connection, Front home, Guid file, Reader me, CancellationToken ct) =>
        home.Left.TryGetValue(file, out var at)
        && ((await ReadsSomeAsync(connection, at.Select((one) => one.Area), me.Id, ct)).Count > 0 || (await ChangesSomeAsync(connection, at.Select((one) => one.Page), me.Id, ct)).Count > 0);

    /// <summary>
    /// For a single question that has a connection already (a report): does another public page or a public card show this file of
    /// <paramref name="home"/>? Everything else asks <see cref="Elsewhere"/>.
    /// </summary>
    internal static async Task<bool> PublicElsewhereAsync(SqlConnection connection, Guid file, Guid home, CancellationToken ct)
    {
        var places = new HashSet<Place>();
        await using (var cmd = new SqlCommand($"""
            {Texts($"x.t LIKE @named AND x.aud IS NULL AND x.slug_id <> @home AND {GoesOut} AND NOT {Limited("x.slug_id")}")};
            SELECT p.area_id FROM app.area_profile p WHERE p.image_id = @file AND {CardGoesOut("p")};
            """, connection))
        {
            cmd.Parameters.AddWithValue("@named", $"%page-image_{file:D}%");
            cmd.Parameters.AddWithValue("@home", home);
            cmd.Parameters.AddWithValue("@file", file);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) places.Add(Place.Page(reader.GetGuid(0)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) places.Add(Place.Area(reader.GetGuid(0)));
        }
        foreach (var place in places)
            if (await MayShowAsync(connection, place, home, ct)) return true;
        return false;
    }

    /// <summary>SQL: the card goes out to everybody — its main page is public (/events) or its area is (/area/{id}/profile) — and is not blocked.</summary>
    private static string CardGoesOut(string p) => $"""
        (NOT {Takedowns.Exists("event", $"{p}.area_id")}
         AND (({p}.slug_id IS NOT NULL AND NOT {Limited($"{p}.slug_id")})
              OR EXISTS (SELECT 1 FROM app.area a JOIN app.area_epoch e ON e.area_id = a.id AND e.key_public IS NOT NULL
                          WHERE a.id = {p}.card_area_id AND a.public_level <> N'none')))
        """;

    /* -- A file shown somewhere else than on its own page ---------------------------------------------------------- */

    /// <summary>A place that names a file of a public page shows it, whoever leads the place; for a page with limited access see <see cref="VouchedAsync"/>.</summary>
    private static async Task<bool> MayShowAsync(SqlConnection connection, Place place, Guid home, CancellationToken ct) =>
        place == Place.Page(home) || !(await FrontAsync(connection, home)).Limited || await VouchedAsync(connection, place, home, ct);

    /// <summary>
    /// MAY THIS PLACE SHOW FILES OF THAT PAGE WITH LIMITED ACCESS? Writing the id of a file into a page of one's own gives nobody a right:
    /// somebody who leads the place must be able to open the page the file belongs to. The same role leading both is the ordinary case.
    /// </summary>
    private static async Task<bool> VouchedAsync(SqlConnection connection, Place place, Guid home, CancellationToken ct)
    {
        if (place == Place.Page(home)) return true;
        if (Vouched.TryGetValue((place, home), out var known) && known.Until > Environment.TickCount64) return known.Said;
        var (until, since) = (Later, Volatile.Read(ref round));
        var ok = await new Vouching(connection, ct).ForAsync(place, home);
        Keep(Vouched, (place, home), ok, until, since);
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

        private async Task<List<Guid>> LeadingAsync(Place place) =>
            place.Kind == PlaceKind.Area ? await AdminsAsync(place.Id) : await LeaderAsync(place.Id) is { } leads ? [leads] : [];

        public async Task<bool> ForAsync(Place place, Guid home)
        {
            var leading = await LeadingAsync(place);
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
            holders.TryGetValue(role, out var known) ? known : holders[role] = await AccountsAsync(role, null);

        /// <summary>The accounts that hold something that opens this page: its leading role, a certificate for one of its areas, a link.</summary>
        private async Task<HashSet<Guid>> OpenersAsync(Guid page)
        {
            if (openers.TryGetValue(page, out var known)) return known;
            /* In the bin it opens for nobody; asked is for whom it did (0169). */
            if (await Takedowns.IsReportedPageAsync(connection, page, ct)) return openers[page] = [];
            /* The page „po wydarzeniu" before the end: only for who may change it. */
            var leadersOnly = await Profiles.OfAfterPageAsync(connection, page, ct) is { } before && !before.Ended(DateTimeOffset.UtcNow);
            return openers[page] = await AccountsAsync(await LeaderAsync(page), leadersOnly ? null : page);
        }

        /// <summary>
        /// The accounts that hold <paramref name="leader"/> or something else that opens <paramref name="page"/>. In sets, one storey of roles
        /// after the other and no role twice, so it stays quick however many roles, ways between them and personal links there are. What a personal
        /// link opens by its roles goes by the rule of the view <c>app.access_role_area</c>, asked from the areas of the page upwards; the view
        /// itself walks through every link there is.
        /// </summary>
        private async Task<HashSet<Guid>> AccountsAsync(Guid? leader, Guid? page)
        {
            static string Upwards(string table, string live) => $"""
                WHILE 1 = 1
                BEGIN
                    INSERT INTO {table} (id)
                    SELECT DISTINCT e.from_role_id
                      FROM {table} u
                      JOIN app.role_edge e ON e.to_role_id = u.id AND e.edge_kind = N'holds' AND {live}
                      JOIN app.role r      ON r.id = e.from_role_id AND r.revoked_at IS NULL
                     WHERE NOT EXISTS (SELECT 1 FROM {table} h WHERE h.id = e.from_role_id);
                    IF @@ROWCOUNT = 0 BREAK;
                END;
                """;
            var found = new HashSet<Guid>();
            await using var cmd = new SqlCommand($"""
                SET NOCOUNT ON;
                CREATE TABLE #up (id uniqueidentifier NOT NULL PRIMARY KEY);
                INSERT INTO #up (id) SELECT r.id FROM app.role r WHERE r.id = @leader AND r.revoked_at IS NULL;
                {(page is null ? "" : $"""
                CREATE TABLE #reads (id uniqueidentifier NOT NULL PRIMARY KEY);
                CREATE TABLE #link (id uniqueidentifier NOT NULL PRIMARY KEY);
                INSERT INTO #reads (id)
                SELECT DISTINCT c.subject_role_id
                  FROM app.slug_area w
                  JOIN app.certificate c ON c.scope_kind = N'area' AND c.scope_id = w.area_id AND c.capability IN (N'read', N'write', N'admin')
                   AND c.revoked_at IS NULL AND c.expires_at > @now
                  JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
                 WHERE w.slug_id = @page;
                INSERT INTO #up (id) SELECT id FROM #reads WHERE id NOT IN (SELECT id FROM #up);
                {Upwards("#reads", "e.revoked_at IS NULL")}
                INSERT INTO #link (id)
                SELECT g.access_id FROM app.access_slug g WHERE g.slug_id = @page
                UNION SELECT a.id FROM app.slug_area w JOIN app.access a ON {Audience.AtHome("a", "w.area_id")} WHERE w.slug_id = @page
                UNION SELECT x.access_id FROM #reads u JOIN app.access_role x ON x.role_id = u.id
                       WHERE x.module_id IS NULL
                          OR EXISTS (SELECT 1 FROM app.registration g WHERE g.access_id = x.access_id AND g.part_id = x.module_id AND g.withdrawn_at IS NULL AND g.is_hidden = 0);
                INSERT INTO #up (id)
                SELECT DISTINCT r.id
                  FROM #link l
                  JOIN app.access a        ON a.id = l.id AND a.revoked_at IS NULL AND a.status = N'active'
                  JOIN app.access_holder h ON h.access_id = a.id AND h.until IS NULL
                  JOIN app.role r          ON r.id = h.role_id AND r.revoked_at IS NULL
                 WHERE r.id NOT IN (SELECT id FROM #up);
                """)}
                {Upwards("#up", RoleEdges.Live("e"))}
                SELECT a.id FROM app.account a JOIN #up u ON u.id = a.person_role_id WHERE a.disabled_at IS NULL;
                """, connection);
            cmd.Parameters.Add("@leader", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)leader ?? DBNull.Value;
            cmd.Parameters.Add("@page", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)page ?? DBNull.Value;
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
    /// <c>blocked</c>: the part is blocked after a report (0130). <c>part</c>: the part, if it is one.
    /// </summary>
    private static readonly (string Before, string After) TextsSql = ($$"""
        SELECT x.slug_id, x.t, x.aud, x.blocked, x.part FROM (
            SELECT p.slug_id, COALESCE(m.config, p.config) AS t, p.audience_area_id AS aud, CASE WHEN {{Takedowns.PartBlocked("p")}} THEN 1 ELSE 0 END AS blocked, p.id AS part
              FROM app.slug_part p LEFT JOIN app.module m ON m.id = p.module_id
            UNION ALL SELECT p.slug_id, p.layout, p.audience_area_id, 0, p.id FROM app.slug_part p
            UNION ALL SELECT s.id, s.page_theme, NULL, 0, NULL FROM app.slug s
            UNION ALL SELECT s.id, s.page_logic, NULL, 0, NULL FROM app.slug s
            UNION ALL SELECT s.id, s.page_subject, NULL, 0, NULL FROM app.slug s
            UNION ALL SELECT m.slug_id, m.menu, NULL, 0, NULL FROM app.slug_menu m
            UNION ALL SELECT u.slug_id, m.menu, NULL, 0, NULL FROM app.slug_menu u JOIN app.slug_menu m ON m.slug_id = u.uses_slug_id WHERE u.menu IS NULL
        """, """
        ) x
        WHERE {0}
        """);

    /// <summary>With what sealed pages told, once 0170 has run (<see cref="ToldSql"/>).</summary>
    private static string Texts(string condition) =>
        $"{TextsSql.Before}\n{(placesReady ? ToldSql : "")}\n{string.Format(CultureInfo.InvariantCulture, TextsSql.After, condition)}";

    /// <summary>SQL: the text goes out — neither its part nor its page is blocked after a report (0130).</summary>
    private static readonly string GoesOut = $"x.blocked = 0 AND NOT {Takedowns.Exists("page", "x.slug_id")}";

    [GeneratedRegex("page-image:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Named();

    /// <summary>The files a text names (<c>page-image:&lt;id&gt;</c>).</summary>
    internal static HashSet<Guid> IdsIn(string? text) =>
        text is null ? [] : Named().Matches(text).Select((one) => Guid.Parse(one.Groups[1].ValueSpan)).ToHashSet();

    [GeneratedRegex("page-image[:/]([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Linked();

    /// <summary>The files a text names or leads to by their address (<c>…/page-image/&lt;id&gt;</c>, copied out of a page): what somebody can click there is shown there.</summary>
    internal static HashSet<Guid> LinkedIn(string? text) =>
        text is null ? [] : Linked().Matches(text).Select((one) => Guid.Parse(one.Groups[1].ValueSpan)).ToHashSet();

    /// <summary>
    /// What was found in one look over all pages, remembered for half a minute. One look at a time, each kind in a line of its own; the
    /// look opens a connection for itself, and whoever waits for it holds none (<see cref="GetAsync"/> takes the <see cref="Db"/>, not a
    /// connection). A look that has begun is finished, also when the one who asked first has gone.
    /// </summary>
    internal sealed class Look<T>(Func<SqlConnection, CancellationToken, Task<T>> ask)
    {
        private sealed record Snapshot(T Said, long Until);

        private volatile Snapshot? last;

        /// <summary>The line of those who wait; for the checks from outside.</summary>
        internal SemaphoreSlim Line { get; } = new(1, 1);

        internal void Forget() => last = null;

        internal async Task<T> GetAsync(Db db, CancellationToken ct)
        {
            if (last is { } known && known.Until > Environment.TickCount64) return known.Said;
            await Line.WaitAsync(ct);
            try
            {
                if (last is { } fresh && fresh.Until > Environment.TickCount64) return fresh.Said;
                var (until, since) = (Later, Volatile.Read(ref round));
                await using var connection = await db.OpenAsync(ct);
                var said = await ask(connection, CancellationToken.None);
                if (since == Volatile.Read(ref round)) last = new Snapshot(said, until);
                return said;
            }
            finally
            {
                Line.Release();
            }
        }
    }

    /// <summary>
    /// For files that their own page does not give to everybody — it has limited access, or does not show them to all. <c>Public</c>: those that a
    /// public page, its menu or a public card shows. <c>Places</c>: where else each is shown: parts for a group, pages with limited access, cards.
    /// <c>OutOfSight</c>: those in a part for a group that shows them to nobody now, because the part or its page is blocked or in the bin. That is
    /// no place, but the file stays one for a group: it does not go to everybody because its part is gone for a while.
    /// </summary>
    internal sealed record Showing(HashSet<Guid> Public, Dictionary<Guid, HashSet<At>> Places, HashSet<Guid> OutOfSight)
    {
        public bool InGroupPart(Guid file) => OutOfSight.Contains(file) || (Places.TryGetValue(file, out var at) && at.Any((one) => one.Place.Kind == PlaceKind.Part));
    }

    internal static readonly Look<Showing> Elsewhere = new(LookAsync);

    /// <summary>
    /// The files that nothing but parts blocked after a report show (0130): they go to nobody, like the part. Asked for every file, so it is
    /// one short question as long as no part is blocked.
    /// </summary>
    internal static readonly Look<HashSet<Guid>> OnlyInBlocked = new(LookInBlockedAsync);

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

    internal static async Task<Showing> LookAsync(SqlConnection connection, CancellationToken ct)
    {
        var (open, places, hidden) = (new HashSet<Guid>(), new Dictionary<Guid, HashSet<At>>(), new HashSet<Guid>());
        await PlacesReadyAsync(connection, ct);

        /* The files, the pages they belong to, and what those pages show to everybody they open for (as in FrontAsync, all at once). */
        var homes = new Dictionary<Guid, (bool Limited, bool All)>();
        var home = new Dictionary<Guid, Guid>();
        await using (var cmd = new SqlCommand($"""
            SELECT s.id, CASE WHEN {Limited("s.id")} THEN 1 ELSE 0 END, CASE WHEN {Untold("s")} THEN 1 ELSE 0 END
            FROM app.slug s WHERE EXISTS (SELECT 1 FROM app.page_image i WHERE i.slug_id = s.id);
            SELECT i.id, i.slug_id FROM app.page_image i;
            """, connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) homes[reader.GetGuid(0)] = (reader.GetInt32(1) == 1, reader.GetInt32(2) == 1);
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) home[reader.GetGuid(0)] = reader.GetGuid(1);
        }
        if (home.Count == 0) return new Showing(open, places, hidden);

        var texts = new List<(Guid Page, Guid? Area, Guid? Part, bool Limited, bool GoesOut, HashSet<Guid> Named, HashSet<Guid> Linked)>();
        await using (var cmd = new SqlCommand($"""
            SELECT y.slug_id, y.t, y.aud, y.part, CASE WHEN {Limited("y.slug_id")} THEN 1 ELSE 0 END, CASE WHEN y.blocked = 1 OR {Takedowns.Exists("page", "y.slug_id")} THEN 1 ELSE 0 END
            FROM ({Texts("(x.blocked = 0 OR x.aud IS NOT NULL) AND x.t LIKE N'%page-image_%'")}) y;
            """, connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                texts.Add((reader.GetGuid(0), reader.IsDBNull(2) ? null : reader.GetGuid(2), reader.IsDBNull(3) ? null : reader.GetGuid(3),
                    reader.GetInt32(4) == 1, reader.GetInt32(5) == 0, IdsIn(reader.GetString(1)), LinkedIn(reader.GetString(1))));
        }

        var front = homes.Keys.ToDictionary((one) => one, (_) => new HashSet<Guid>());
        foreach (var one in texts)
            if (one.Area is null && front.TryGetValue(one.Page, out var files)) files.UnionWith(one.Linked);
        bool Wide(Guid file) => homes[home[file]].All || front[home[file]].Contains(file);

        void Add(Guid file, At at)
        {
            if (!places.TryGetValue(file, out var list)) places[file] = list = [];
            list.Add(at);
        }

        var shown = new HashSet<(Place Place, Guid File)>();
        foreach (var one in texts.Where((one) => !one.GoesOut && one.Area is not null)) hidden.UnionWith(one.Linked.Where((file) => home.ContainsKey(file) && !Wide(file)));
        foreach (var one in texts.Where((one) => one.GoesOut))
            /* An address copied into a text counts for files of public pages only; one of a page with limited access never opened by itself. */
            foreach (var file in one.Linked)
            {
                if (!home.TryGetValue(file, out var its)) continue;
                var wide = Wide(file);
                if (one.Area is { } area) { if (!wide) Add(file, At.Part(one.Part!.Value, one.Page, area)); }
                else if (one.Limited) { if (!wide && one.Page != its) Add(file, new At(Place.Page(one.Page), one.Page, Guid.Empty)); }
                else if (!homes[its].Limited) { if (!wide) open.Add(file); }
                else if (one.Named.Contains(file)) shown.Add((Place.Page(one.Page), file));
            }

        /* A card that does not go out to everybody goes to whoever reads its area. */
        await using (var cmd = new SqlCommand($"""
            SELECT p.area_id, p.image_id, p.card_area_id, CASE WHEN {CardGoesOut("p")} THEN 1 ELSE 0 END
            FROM app.area_profile p
            WHERE p.image_id IS NOT NULL AND NOT {Takedowns.Exists("event", "p.area_id")};
            """, connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var file = reader.GetGuid(1);
                if (!home.TryGetValue(file, out var its)) continue;
                var (wide, goesOut) = (Wide(file), reader.GetInt32(3) == 1);
                if (goesOut && homes[its].Limited) shown.Add((Place.Area(reader.GetGuid(0)), file));
                else if (goesOut && !wide) open.Add(file);
                if (wide) continue;
                Add(file, new At(Place.Area(reader.GetGuid(0)), Guid.Empty, reader.GetGuid(0)));
                if (!reader.IsDBNull(2)) Add(file, new At(Place.Area(reader.GetGuid(2)), Guid.Empty, reader.GetGuid(2)));
            }
        }

        var vouching = new Vouching(connection, ct);
        foreach (var pair in shown.GroupBy((one) => (one.Place, Home: home[one.File])))
        {
            var asked = pair.Where((one) => !open.Contains(one.File)).Select((one) => one.File).ToList();
            if (asked.Count > 0 && await vouching.ForAsync(pair.Key.Place, pair.Key.Home)) open.UnionWith(asked);
        }
        return new Showing(open, places, hidden);
    }

    /// <summary>Does only a part for a group show this file, or was it the last to show it? Asked about all pages only if its own page (<paramref name="front"/>) says nothing about it.</summary>
    internal static async Task<bool> NarrowAsync(Db db, Front front, Guid file, CancellationToken ct) =>
        front.Narrow(file) || (!front.Has(file) && (await Elsewhere.GetAsync(db, ct)).InGroupPart(file));

    /* -- Giving keys -------------------------------------------------------------------------------------------- */

    /// <summary>
    /// The keys for these files, for a reader who has just been let in at this place; <paramref name="allOf"/>: also for all files of this
    /// page (a sealed page may not have told the service which ones it shows) — of one that has told, a file that stands nowhere (uploaded and not
    /// saved yet, or of a draft) only for whoever may change it (<paramref name="editable"/>). <paramref name="opened"/>: the caller has just decided that the
    /// place opens, as this page. What a public page shows to everybody needs no key and is not in it. A file that a group part shows gets one
    /// here only for whoever may change the page; the group gets it with the part (<see cref="PartKeysAsync"/>).
    /// </summary>
    internal static async Task<Dictionary<string, string>?> KeysAsync(
        SqlConnection connection, IConfiguration config, Place place, Reader reader, IReadOnlyCollection<Guid> files, CancellationToken ct, Guid? allOf = null, Guid? opened = null, string? text = null, bool editable = false)
    {
        var (until, since) = (Later, Volatile.Read(ref round));
        var rows = await HomesAsync(connection, files.Union(LinkedIn(text)), allOf, ct);
        var named = files.ToHashSet();
        var found = new List<(Guid File, Guid Home, bool Narrow)>();
        foreach (var (file, home, limited, _) in rows)
        {
            var front = await FrontAsync(connection, home);
            var narrow = front.Narrow(file);
            if (!narrow && !editable && !front.Has(file) && !named.Contains(file)) continue;
            if (narrow || (limited && (home == allOf || named.Contains(file)))) found.Add((file, home, narrow));
        }
        if (found.Count == 0) return null;

        if (opened is { } slug && place.Kind == PlaceKind.Page) Keep(PageOpen, (place.Id, reader), slug, until, since);
        if (await OpensAsync(connection, place, reader, ct) is not { } from) return null;
        var now = Clock.GetUtcNow();
        var keys = new Dictionary<string, string>();
        foreach (var (file, home, narrow) in found)
            if (narrow ? await ShowsToAsync(connection, place, reader, file, home, ct) : await VouchedAsync(connection, from, home, ct))
                keys[Ids.ToText(file)] = Sign(config, file, place, reader, now);
        return keys.Count == 0 ? null : keys;
    }

    /// <summary>A part for a group that went out to somebody, and through whom of this browser.</summary>
    internal readonly record struct GivenPart(Guid Part, Guid Area, Reader Member);

    /// <summary>
    /// The keys for the files of the parts for groups that have just gone out with this page (<paramref name="asked"/>: under this address), all
    /// in one go: a page with a hundred such parts costs hardly more than one with one. <paramref name="everybody"/>: the page opened for
    /// everybody; otherwise for <paramref name="reads"/>. <paramref name="renews"/>: this browser asks for new keys in time.
    /// </summary>
    internal static async Task<Dictionary<string, string>?> PartKeysAsync(
        SqlConnection connection, IConfiguration config, Guid page, Guid asked, bool everybody, Reader? reads, bool editable, IReadOnlyCollection<GivenPart> parts,
        Dictionary<string, string>? have, bool renews, CancellationToken ct)
    {
        if (parts.Count == 0) return have;
        var front = await FrontAsync(connection, page);
        var said = parts.Where((one) => front.Parts.TryGetValue(one.Part, out var part) && !part.Blocked && part.Files.Count > 0).ToList();
        if (said.Count == 0) return have;

        /* What the caller has just found out need not be asked again. */
        var (until, since) = (Later, Volatile.Read(ref round));
        if (reads is { } reader) Keep(PageOpen, (asked, reader), page, until, since);
        foreach (var one in said)
        {
            if (everybody) Keep(PageOpen, (page, one.Member), page, until, since);
            if (!editable) Keep(Reading, (one.Area, one.Member), true, until, since);
            else Keep(Changing, (page, one.Member.Id), true, until, since);
        }

        var rows = (await HomesAsync(connection, said.SelectMany((one) => front.Parts[one.Part].Files).Distinct(), null, ct)).ToDictionary((one) => one.File);
        var now = Clock.GetUtcNow();
        renews |= now >= OlderUntil;
        foreach (var one in said)
        {
            var place = Place.Part(one.Part);
            if (await OpensAsync(connection, place, one.Member, ct) is null)
            {
                /* The page opened through one link and this part through another: the key names both. */
                if (reads is not { } through || through == one.Member) continue;
                place = Place.Part(one.Part, through);
                if (await OpensAsync(connection, place, one.Member, ct) is null) continue;
            }
            foreach (var file in front.Parts[one.Part].Files)
            {
                if (have?.ContainsKey(Ids.ToText(file)) == true || !rows.TryGetValue(file, out var row)) continue;
                var narrow = !(await FrontAsync(connection, row.Home)).Has(file);
                /* Everybody has it, or it is one of a page with limited access that is not named but only linked to. */
                if (!narrow && (!row.Limited || !front.Parts[one.Part].Named.Contains(file))) continue;
                if (!await MayShowAsync(connection, Place.Page(page), row.Home, ct)) continue;
                var bearer = one.Member.Kind != ReaderKind.Account && place.Through is not { Kind: ReaderKind.Account };
                /*
                 * An older app opens a document in another program with the very address it has, and that program has no session: there the address
                 * goes on counting alone (a sealed file the app fetches and opens itself), until
                 * OlderUntil. A present one asks for a key of a few minutes when the document is opened (OutsideAsync).
                 */
                var free = narrow && !bearer && !renews && !PageImage.IsImage(row.Type) && !PageImage.IsMedia(row.Type) && row.Type != PageImage.SealedType;
                (have ??= [])[Ids.ToText(file)] = Sign(config, file, place, one.Member, now, narrow && bearer && renews ? Short : Usual, free);
            }
        }
        return have;
    }

    /// <summary>The pages these files belong to, whether they have limited access, and what kind of file it is; <paramref name="allOf"/>: also every file of this page.</summary>
    private static async Task<List<(Guid File, Guid Home, bool Limited, string Type)>> HomesAsync(SqlConnection connection, IEnumerable<Guid> files, Guid? allOf, CancellationToken ct)
    {
        var found = new Dictionary<Guid, (Guid File, Guid Home, bool Limited, string Type)>();
        async Task AskAsync(string which, Action<SqlParameterCollection> with)
        {
            await using var cmd = new SqlCommand($"SELECT i.id, i.slug_id, CASE WHEN {Limited("i.slug_id")} THEN 1 ELSE 0 END, i.content_type FROM app.page_image i WHERE {which};", connection);
            with(cmd.Parameters);
            await using var rows = await cmd.ExecuteReaderAsync(ct);
            while (await rows.ReadAsync(ct)) found[rows.GetGuid(0)] = (rows.GetGuid(0), rows.GetGuid(1), rows.GetInt32(2) == 1, rows.GetString(3));
        }
        foreach (var some in files.Chunk(500))
            await AskAsync($"i.id IN ({string.Join(", ", some.Select((_, i) => $"@f{i}"))})", (all) => { for (var i = 0; i < some.Length; i++) all.AddWithValue($"@f{i}", some[i]); });
        if (allOf is { } page) await AskAsync("i.slug_id = @page", (all) => all.AddWithValue("@page", page));
        return [.. found.Values];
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

    /// <summary>
    /// MAY WHOEVER ASKS HAVE THIS FILE? Asked for a file of a page with limited access, and for one that only a part for a group shows
    /// (<paramref name="narrow"/>). No connection is held between the questions: one of them may take a while.
    /// </summary>
    internal static async Task<Given> GivenAsync(HttpContext ctx, Db db, IConfiguration config, Guid file, Guid home, bool narrow)
    {
        var ct = ctx.RequestAborted;
        var (account, asked) = ((Guid?)null, false);
        async Task<Guid?> AccountAsync()
        {
            if (!asked) { account = (await Auth.WhoAsync(ctx, db))?.AccountId; asked = true; }
            return account;
        }

        if (Read(config, file, ctx.Request.Query[QueryName].ToString(), Clock.GetUtcNow()) is { } said)
        {
            var counts = true;
            if (narrow && !said.Free)
                foreach (var one in said.Accounts) counts &= await AccountAsync() == one;
            if (counts)
            {
                await using var connection = await db.OpenAsync(ct);
                if (narrow ? await ShowsToAsync(connection, said.Place, said.Reader, file, home, ct)
                           : await OpensAsync(connection, said.Place, said.Reader, ct) is { } where && await VouchedAsync(connection, where, home, ct)) return Given.ByKey;
            }
        }
        else said = default;

        var elsewhere = await Elsewhere.GetAsync(db, ct);
        if (elsewhere.Public.Contains(file)) return Given.Everybody;

        /* A document that another program opens (OutsideAsync): as if the account asked itself that got the key a few minutes ago. */
        if (said is { Free: true, Reader.Kind: ReaderKind.Account })
        {
            await using var connection = await db.OpenAsync(ct);
            if (await GivenToAsync(connection, config, elsewhere, said.Reader, file, home, narrow, ct)) return Given.ByKey;
        }

        if (await AccountAsync() is not { } me) return Given.No;
        await using (var connection = await db.OpenAsync(ct))
            return await GivenToAsync(connection, config, elsewhere, new Reader(ReaderKind.Account, me), file, home, narrow, ct) ? Given.BySession : Given.No;
    }

    /// <summary>May this account have the file, whatever it has been shown so far?</summary>
    private static async Task<bool> GivenToAsync(SqlConnection connection, IConfiguration config, Showing elsewhere, Reader me, Guid file, Guid home, bool narrow, CancellationToken ct)
    {
        await using (var live = new SqlCommand("SELECT 1 FROM app.account WHERE id = @id AND disabled_at IS NULL;", connection))
        {
            live.Parameters.AddWithValue("@id", me.Id);
            if (await live.ExecuteScalarAsync(ct) is null) return false;
        }
        if (!narrow)
        {
            if (await PageOpensAsync(connection, home, me, ct) is not null) return true;
        }
        else
        {
            if (await ShowsToAsync(connection, Place.Page(home), me, file, home, ct)
                || (!elsewhere.InGroupPart(file) && await LeftToAsync(connection, await FrontAsync(connection, home), file, me, ct))
                || await SomeShowsToAsync(connection, elsewhere.Places.GetValueOrDefault(file) ?? [], me, file, home, ct)) return true;
        }
        /* 0169 — a file that was kept when its page went: whoever led the page goes on seeing it, e.g. in the editor of the module. */
        return await LedKeptAsync(connection, home, me.Id, ct) || await Reports.JudgesFileAsync(connection, config, me.Id, file, ct);
    }

    /// <summary>
    /// A KEY FOR ANOTHER PROGRAM (<c>GET /page-image/{id}/outside</c>). The phone app hands a document over to the browser or a reader of the phone,
    /// and that program has no session. So the app asks at the tap, with its session, for a key that holds five to ten minutes; within them the
    /// account is asked about as always. Nobody signed in: no key (a seat and a link have one in their address already).
    /// </summary>
    internal static async Task OutsideAsync(HttpContext ctx, Db db, IConfiguration config, Guid id)
    {
        ctx.Response.Headers.CacheControl = "no-store";
        if (await Auth.WhoAsync(ctx, db) is { } who)
        {
            var ct = ctx.RequestAborted;
            var elsewhere = await Elsewhere.GetAsync(db, ct);
            await using var connection = await db.OpenAsync(ct);
            if ((await HomesAsync(connection, [id], null, ct)) is [var row])
            {
                var front = await FrontAsync(connection, row.Home);
                var narrow = front.Narrow(id) || (!front.Has(id) && elsewhere.InGroupPart(id));
                var me = new Reader(ReaderKind.Account, who.AccountId);
                if (await GivenToAsync(connection, config, elsewhere, me, id, row.Home, narrow, ct))
                {
                    await ctx.Response.WriteAsJsonAsync(new { key = Sign(config, id, Place.Page(row.Home), me, Clock.GetUtcNow(), Outside, free: true) });
                    return;
                }
            }
        }
        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
    }

    /// <summary>
    /// A file that is not given out because its part for a group is blocked after a report (0130): does whoever asks belong to that group? Then
    /// they hear that it is blocked, like everybody does on a page for all; anybody else hears nothing.
    /// </summary>
    internal static async Task<bool> BlockedForAsync(HttpContext ctx, Db db, IConfiguration config, Guid file, Front front)
    {
        var areas = front.Parts.Values.Where((one) => one.Blocked && one.Files.Contains(file)).Select((one) => one.Area).ToHashSet();
        if (areas.Count == 0) return false;
        var account = (await Auth.WhoAsync(ctx, db))?.AccountId;
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (account is { } me && (await ReadsSomeAsync(connection, areas, me, ctx.RequestAborted)).Count > 0) return true;
        if (Read(config, file, ctx.Request.Query[QueryName].ToString(), Clock.GetUtcNow()) is { Reader.Kind: not ReaderKind.Account } said)
            foreach (var area in areas)
                if (await ReadsAsync(connection, area, said.Reader, ctx.RequestAborted)) return true;
        return false;
    }

    /* -- Naming a file ------------------------------------------------------------------------------------------------- */

    /// <summary>What a page shows in readable words, and for whom: <c>null</c> — for everybody the page opens for; otherwise the area (0133).</summary>
    internal static async Task<List<(Guid? Audience, string? Text)>> StoredAsync(SqlConnection connection, Guid slug, CancellationToken ct)
    {
        var texts = new List<(Guid?, string?)>();
        await using var cmd = new SqlCommand(Texts("x.slug_id = @slug AND x.t LIKE N'%page-image_%'") + ";", connection);
        cmd.Parameters.AddWithValue("@slug", slug);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) texts.Add((reader.IsDBNull(2) ? null : reader.GetGuid(2), reader.GetString(1)));
        return texts;
    }

    /// <summary>
    /// MAY THIS ACCOUNT SAVE THIS? A file that is newly named and belongs to another page: if only a part for a group shows it (or was the last
    /// to show it), only whoever may change its page or belongs to that group; and if its page has limited access, only if that page opens for them,
    /// or if it was kept when its page went and they led that page (0169). An address copied into a text is asked about like a name where a part
    /// for a group shows the file (<see cref="LinkedIn"/>). What was named before (<paramref name="stored"/>) stays as it is and is not asked
    /// about, except where it would now go to more people than the area it was meant for. <c>null</c>: yes; otherwise the words of the refusal.
    /// </summary>
    internal static async Task<string?> RefusalAsync(
        SqlConnection connection, Guid account, Guid? page, IEnumerable<(Guid? Audience, string? Text)> written, IEnumerable<(Guid? Audience, string? Text)> stored, CancellationToken ct)
    {
        var (before, now) = (stored.ToList(), written.ToList());
        HashSet<Guid> Fresh(Func<string?, HashSet<Guid>> idsIn)
        {
            var had = before.SelectMany((one) => idsIn(one.Text).Select((id) => (one.Audience, id))).ToHashSet();
            return now.SelectMany((one) => idsIn(one.Text).Select((id) => (one.Audience, id)))
                .Where((one) => !had.Contains(one) && !had.Contains((null, one.id))).Select((one) => one.id).ToHashSet();
        }
        var (named, linked) = (Fresh(IdsIn), Fresh(LinkedIn));

        const string refusal = "Nie zapisano: jest tu plik ze strony, do której nie masz dostępu. Wybierz inny plik albo dodaj własny.";
        var me = new Reader(ReaderKind.Account, account);
        var (homes, narrow, unsaid) = (new HashSet<Guid>(), new List<(Guid File, Guid Home)>(), new List<(Guid File, Guid Home)>());
        foreach (var (file, home, limited, _) in await HomesAsync(connection, named.Union(linked), null, ct))
        {
            if (home == page) continue;
            if (limited && named.Contains(file)) homes.Add(home);
            var front = await FrontAsync(connection, home);
            if (front.Narrow(file)) narrow.Add((file, home));
            else if (!front.Has(file)) unsaid.Add((file, home));
        }

        /* Its own page says nothing about it: a part for a group on another page may. */
        var elsewhere = await InGroupPartsAsync(connection, [.. narrow.Select((one) => one.File), .. unsaid.Select((one) => one.File)], ct);
        narrow.AddRange(unsaid.Where((one) => elsewhere.ContainsKey(one.File)));

        foreach (var (file, home) in narrow)
            if (!await ShowsToAsync(connection, Place.Page(home), me, file, home, ct)
                && (elsewhere.ContainsKey(file) || !await LeftToAsync(connection, await FrontAsync(connection, home), file, me, ct))
                && !await SomeShowsToAsync(connection, elsewhere.GetValueOrDefault(file) ?? [], me, file, home, ct)) return refusal;
        foreach (var home in homes)
            if (await Page.OpensAsync(connection, home, me, ct) is null && !await LedKeptAsync(connection, home, account, ct)) return refusal;
        return null;
    }

    /// <summary>The parts for groups, on whatever page, that name one of these files; whether a part shows it to somebody now is asked afterwards. One look over all pages, and only when somebody newly names such a file.</summary>
    private static async Task<Dictionary<Guid, HashSet<At>>> InGroupPartsAsync(SqlConnection connection, IReadOnlyCollection<Guid> files, CancellationToken ct)
    {
        var found = new Dictionary<Guid, HashSet<At>>();
        if (files.Count == 0) return found;
        var wanted = files.ToHashSet();
        await using var cmd = new SqlCommand(Texts("x.aud IS NOT NULL AND x.t LIKE N'%page-image_%'") + ";", connection);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            foreach (var file in LinkedIn(reader.GetString(1)).Where(wanted.Contains))
            {
                if (!found.TryGetValue(file, out var at)) found[file] = at = [];
                at.Add(At.Part(reader.GetGuid(4), reader.GetGuid(0), reader.GetGuid(2)));
            }
        return found;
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
        /// <summary>Pages that show it to everybody first (0), then those with limited access and parts for a group (1), those in the bin last (2).</summary>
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
            SELECT y.slug_id, y.t, CASE WHEN {PageBin.Out("y.slug_id")} THEN 2 WHEN {Bound("y.slug_id")} OR y.aud IS NOT NULL THEN 1 ELSE 0 END AS rank_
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
