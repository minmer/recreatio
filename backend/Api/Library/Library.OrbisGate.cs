using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-30 — WHICH ORBIS WORLDS A LINK, A PLACE OR A PUPIL OPENS (documentation/orbis/DECISIONS.md, D91). A link, the place of somebody without
/// an account, and an account that is in a group only as a pupil of a class (or by a link) open only the worlds they were made for. Whoever belongs
/// to the group in any other way reads all of them, as before; every other collection follows its area.
///
/// <code>
///   the link of a group               the layers in the area of the group
///   the code of a class, a place      the layers the class remembers, wherever they lie, and nothing else of those areas
///   in it, a pupil with an account    (also not a layer in the class's own area that nobody attached)
///   the role of a class in another    what the class has attached there, no more
///   group
///   a role that writes in the area    every layer there
/// </code>
///
/// <para>
/// A class (or a course) remembers what was attached to it as an import key (<c>app.area_import_key</c>, kind <c>library</c>): a knowledge base as
/// <c>base-&lt;id&gt;</c>, a world as <c>world-&lt;id&gt;</c>. Which layers lie beneath a world stands only inside its seal, so whoever attaches it says so:
/// <c>layer-&lt;world&gt;-&lt;layer&gt;</c>. Both name the layer in the key alone, without a reference, so an app that does not know them takes them for
/// nothing. Taken off, a world leaves <c>was-…</c> behind (written by the service, <see cref="RememberDetachedAsync"/>): what somebody learned before
/// that and sends later is still taken.
/// </para>
///
/// <para>
/// THE KEY ALONE (<see cref="GuestKind"/>). A class whose world lies in another group does not become a member of that group: its role gets the key of
/// the group without a certificate. Without one every route of the group refuses it — members, setup, calendars, every other collection — and only
/// here the attached layers open. These lines never give anything by themselves: a named layer opens only where the role holds a key or a
/// certificate, or to everybody.
/// </para>
/// </summary>
public static partial class Library
{
    private const string WorldKey = "world-";
    private const string LayerKey = "layer-";
    private const string BaseKey = "base-";
    private const string WasKey = "was-";

    /// <summary>The kind of <c>app.key_grant</c> for the key alone: <c>key_ref</c> the area, no epoch (an area has only its first).</summary>
    internal const string GuestKind = "shared_view";

    /// <summary>One way a role (or, <c>Role</c> null, the place itself) reaches an area. <c>Guest</c>: with the key alone.</summary>
    internal readonly record struct Way(Guid? Role, Guid Area, bool Writes, bool Guest = false);

    /// <summary>What an area remembers of attached collections; <c>Beneath</c>: not attached itself, it lies beneath a world that is.</summary>
    internal readonly record struct Attached(Guid Area, Guid Library, bool Beneath = false);

    /// <summary>
    /// WHAT THE IMPORT KEYS OF KIND <c>library</c> NAME. A layer counts only as long as the world above it is attached, so taking a world off a
    /// class takes its layers off too.
    /// </summary>
    internal static List<Attached> ReadAttached(IEnumerable<(Guid Area, string Key, Guid? Ref)> keys)
    {
        var rows = keys.Where(k => !Starts(k.Key, WasKey)).ToList();
        var bases = new HashSet<(Guid, Guid)>();
        foreach (var (area, key, to) in rows)
            if (Starts(key, WorldKey)) { if (LayerNamed(key) is { } world) bases.Add((area, world)); }
            else if (!Starts(key, LayerKey) && to is { } library) bases.Add((area, library));
        var out_ = bases.Select(b => new Attached(b.Item1, b.Item2)).ToList();
        foreach (var (area, key, _) in rows)
            if (Starts(key, LayerKey) && LayerNamed(key) is { } layer && Guid.TryParse(key.AsSpan(LayerKey.Length, 36), out var above) && bases.Contains((area, above)))
                out_.Add(new Attached(area, layer, true));
        return out_;
    }

    private static bool Starts(string key, string with) => key.StartsWith(with, StringComparison.OrdinalIgnoreCase);

    /// <summary>The layer that a line <c>world-…</c> or <c>layer-…</c> opens; <c>null</c>: another line.</summary>
    internal static Guid? LayerNamed(string key)
    {
        if (Starts(key, WorldKey)) return Guid.TryParse(key.AsSpan(WorldKey.Length), out var world) ? world : null;
        return Starts(key, LayerKey) && key.Length == LayerKey.Length + 36 + 1 + 36 && Guid.TryParse(key.AsSpan(LayerKey.Length, 36), out _)
            && Guid.TryParse(key.AsSpan(LayerKey.Length + 37, 36), out var layer) ? layer : null;
    }

    /// <summary>
    /// THE RULE, without a database: does somebody with these ways open the layer <paramref name="library"/>, which lies in <paramref name="home"/>?
    /// <paramref name="classes"/>: the areas that learn with worlds: a class or course, or any area to which a world is or was attached.
    /// <paramref name="learning"/>: these, and every area to which a knowledge base was attached: a role of theirs is only a guest elsewhere.
    /// <paramref name="open"/>: everybody reads the layer.
    /// </summary>
    internal static bool OpensLayer(IReadOnlyList<Way> ways, IReadOnlyList<Attached> attached, IReadOnlySet<Guid> classes, IReadOnlySet<Guid> learning, Guid library, Guid home, bool open)
    {
        /* Belonging to a class takes a certificate there; the key of its group alone names nothing. */
        var named = attached.Any(a => a.Library == library && ways.Any(w => w.Area == a.Area && !w.Guest));
        if (!ways.Any(w => w.Area == home)) return named && open;
        if (named || ways.Any(w => w.Area == home && w.Writes && !w.Guest)) return true;
        /* A class opens what was attached to it, also in its own area. */
        if (classes.Contains(home)) return false;
        /*
         * A role that also belongs to a class is only a guest here and reads what the class has attached: also after everything was taken off the class
         * again and the role stayed in this area. A role that is here by itself reads the area.
         */
        return ways.Any(w => w.Area == home && !w.Guest && !ways.Any(c => c.Area != home && c.Role == w.Role && !c.Guest && learning.Contains(c.Area)));
    }

    /// <summary>What somebody reaches, loaded once and asked for as many layers as needed.</summary>
    internal sealed class OrbisReader
    {
        private readonly IReadOnlyList<Way> ways;
        private readonly List<Attached> attached;
        private readonly Dictionary<Guid, Guid> homes;
        private readonly HashSet<Guid> classes;
        private readonly HashSet<Guid> learning;
        private readonly List<(Guid Library, DateTimeOffset At)> before;
        private readonly HashSet<Guid> member;
        private OrbisReader(IReadOnlyList<Way> ways, List<Attached> attached, Dictionary<Guid, Guid> homes, HashSet<Guid> classes, HashSet<Guid> learning, List<(Guid, DateTimeOffset)> before, HashSet<Guid> member)
        { this.ways = ways; this.attached = attached; this.homes = homes; this.classes = classes; this.learning = learning; this.before = before; this.member = member; }

        /// <summary>Attached collections in areas these ways reach not at all, or only with the key. The ones everybody reads belong to the place all the same.</summary>
        public List<Guid> Elsewhere => [.. attached.Where(a => homes.TryGetValue(a.Library, out var at) && !ways.Any(w => w.Area == at && !w.Guest)).Select(a => a.Library).Distinct()];

        /// <summary>… only those that open with the key alone.</summary>
        public List<Guid> AsGuest => [.. Elsewhere.Where(l => ways.Any(w => w.Area == homes[l]))];

        /// <summary>Only there because a world lies on it: a list of the worlds to learn leaves it out.</summary>
        public bool OnlyBeneath(Guid library) => attached.Any(a => a.Library == library) && attached.All(a => a.Library != library || a.Beneath);

        /// <summary>Opened as somebody of the group: the entries and files as its members get them.</summary>
        public bool Opens(Guid library, Guid home) => member.Contains(home) || OpensLayer(ways, attached, classes, learning, library, home, false);
        /// <summary>
        /// … or made for it all the same, although the place does not belong to its area: a world everybody reads, attached to a class. Its content
        /// comes by the way for everybody, which leaves out what is for members only.
        /// </summary>
        public async Task<bool> MadeForAsync(SqlConnection connection, Guid library, Guid home, CancellationToken ct) =>
            Opens(library, home) || (OpensLayer(ways, attached, classes, learning, library, home, true) && await PublicLibraryAsync(connection, library, home, ct));

        /// <summary>Taken off the class since, but not before <paramref name="there"/>: who was there then may still send what they had learned.</summary>
        public bool OpenedSince(Guid library, DateTimeOffset there) => before.Any(b => b.Library == library && b.At >= there);

        internal static async Task<OrbisReader> OfAsync(SqlConnection connection, IReadOnlyList<Way> ways, CancellationToken ct, HashSet<Guid>? member = null)
        {
            var keys = new List<(Guid Area, string Key, Guid? Ref)>();
            var classes = new HashSet<Guid>();
            var before = new List<(Guid, DateTimeOffset)>();
            var areas = ways.Where(w => !w.Guest).Select(w => w.Area).Distinct().ToList();
            /* In parts: one question takes at most 2,100 values. */
            foreach (var part in areas.Chunk(1000))
            {
                await using var cmd = new SqlCommand($"""
                    SELECT area_id, item_key, ref_id, updated_at FROM app.area_import_key WHERE item_kind = N'library' AND area_id IN ({Names(part, "a")});
                    SELECT area_id FROM app.area_profile WHERE kind IN (N'class', N'course') AND area_id IN ({Names(part, "a")});
                    """, connection);
                Bind(cmd, part, "a");
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct))
                {
                    var key = reader.GetString(1);
                    keys.Add((reader.GetGuid(0), key, reader.IsDBNull(2) ? null : reader.GetGuid(2)));
                    if (Starts(key, WasKey) && LayerNamed(key[WasKey.Length..]) is { } was) before.Add((was, reader.GetDateTimeOffset(3)));
                }
                await reader.NextResultAsync(ct);
                while (await reader.ReadAsync(ct)) classes.Add(reader.GetGuid(0));
            }
            /* A base of its own (a group made from a plan names it by the plan's word) does not make a group a class. */
            foreach (var one in keys) if (Starts(one.Key, WorldKey) || Starts(one.Key, WasKey)) classes.Add(one.Area);
            var learning = new HashSet<Guid>(classes);
            foreach (var one in keys) if (Starts(one.Key, BaseKey) && Guid.TryParse(one.Key.AsSpan(BaseKey.Length), out _)) learning.Add(one.Area);
            var attached = ReadAttached(keys);
            var homes = new Dictionary<Guid, Guid>();
            foreach (var part in attached.Select(a => a.Library).Distinct().Chunk(1000))
            {
                await using var cmd = new SqlCommand($"SELECT id, area_id FROM app.library WHERE id IN ({Names(part, "l")});", connection);
                Bind(cmd, part, "l");
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct)) homes[reader.GetGuid(0)] = reader.GetGuid(1);
            }
            return new OrbisReader(ways, attached, homes, classes, learning, before, member ?? []);
        }
    }

    private static string Names(IReadOnlyCollection<Guid> ids, string prefix) => string.Join(", ", ids.Select((_, i) => $"@{prefix}{i}"));
    private static void Bind(SqlCommand cmd, IReadOnlyList<Guid> ids, string prefix) { for (var i = 0; i < ids.Count; i++) cmd.Parameters.AddWithValue($"@{prefix}{i}", ids[i]); }

    /// <summary>What a role holds, as the two queries below give it: its certificates, and the keys it holds alone (<c>guest</c>).</summary>
    private static Way WayOf(Guid? role, Guid area, string capability) => new(role, area, capability is "write" or "admin", capability is "guest");

    /// <summary>The ways of these roles.</summary>
    private static async Task<List<Way>> WaysAsync(SqlConnection connection, IReadOnlyList<Guid> roles, CancellationToken ct)
    {
        var ways = new List<Way>();
        foreach (var part in roles.Distinct().Chunk(1000))
        {
            await using var cmd = new SqlCommand($"""
                SELECT DISTINCT subject_role_id, scope_id, capability FROM app.certificate
                WHERE scope_kind = N'area' AND revoked_at IS NULL AND expires_at > @now AND capability IN (N'read', N'write', N'admin') AND subject_role_id IN ({Names(part, "r")})
                UNION ALL
                SELECT role_id, key_ref, N'guest' FROM app.key_grant WHERE key_kind = N'{GuestKind}' AND destroyed_at IS NULL AND role_id IN ({Names(part, "r")});
                """, connection);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            Bind(cmd, part, "r");
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) ways.Add(WayOf(reader.GetGuid(0), reader.GetGuid(1), reader.GetString(2)));
        }
        return ways;
    }

    /// <summary>The links a browser holds: their roles and everything these hold.</summary>
    internal static async Task<OrbisReader> OrbisOfLinksAsync(SqlConnection connection, IReadOnlyList<Guid> roles, CancellationToken ct) =>
        await OrbisReader.OfAsync(connection, await WaysAsync(connection, roles, ct), ct);

    /// <summary>
    /// An account. Where it is only as a pupil of a class or by a link, the line of the places holds for it too; where any other role of it reads, it is a
    /// member as ever.
    /// </summary>
    internal static async Task<OrbisReader> OrbisOfAccountAsync(SqlConnection connection, IReadOnlyList<Guid> roles, CancellationToken ct)
    {
        var ways = await WaysAsync(connection, roles, ct);
        var only = await PupilsAndLinksAsync(connection, [.. ways.Where(w => !w.Guest).Select(w => w.Role!.Value).Distinct()], ct);
        return await OrbisReader.OfAsync(connection, ways, ct, [.. ways.Where(w => !w.Guest && !only.Contains(w.Role!.Value)).Select(w => w.Area)]);
    }

    /// <summary>
    /// Which of these roles are the role of a link, or the pupils of a class they belong to: by the name of the position (<c>students</c>, in a course
    /// <c>learners</c>), or because the code of the class gives them. Which position learns stands otherwise only inside the group's seal.
    /// </summary>
    private static async Task<HashSet<Guid>> PupilsAndLinksAsync(SqlConnection connection, IReadOnlyList<Guid> roles, CancellationToken ct)
    {
        var out_ = new HashSet<Guid>();
        foreach (var part in roles.Chunk(1000))
        {
            await using var cmd = new SqlCommand($"""
                WITH mine AS (
                    SELECT DISTINCT subject_role_id AS role_id, scope_id AS area_id FROM app.certificate
                    WHERE scope_kind = N'area' AND revoked_at IS NULL AND expires_at > @now AND subject_role_id IN ({Names(part, "r")}))
                SELECT role_id FROM app.invitation WHERE purpose = N'area-link' AND role_id IN ({Names(part, "r")})
                UNION
                SELECT m.role_id FROM mine m
                JOIN app.area_import_key k ON k.area_id = m.area_id AND k.item_kind = N'role' AND k.item_key IN (N'students', N'learners') AND k.ref_id = m.role_id
                UNION
                SELECT m.role_id FROM mine m
                JOIN app.area_import_key k ON k.area_id = m.area_id AND k.item_kind = N'link' AND k.item_key = N'class-join'
                JOIN app.invitation i ON i.id = k.ref_id
                JOIN app.role_edge e ON e.from_role_id = i.role_id AND e.to_role_id = m.role_id AND e.revoked_at IS NULL AND e.edge_kind = N'holds';
                """, connection);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            Bind(cmd, part, "r");
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) out_.Add(reader.GetGuid(0));
        }
        return out_;
    }

    /// <summary>A place: what was given to it (0035) and its roles, reached as in the view <c>access_role_area</c> (0091), only with the role named.</summary>
    internal static async Task<OrbisReader> OrbisOfSeatAsync(SqlConnection connection, Guid seatId, CancellationToken ct)
    {
        var ways = new List<Way>();
        await using (var cmd = new SqlCommand($"""
            WITH reach (role_id, depth) AS (
                SELECT ar.role_id, 0
                FROM app.access_role ar
                JOIN app.role r ON r.id = ar.role_id AND r.revoked_at IS NULL
                WHERE ar.access_id = @seat
                  AND (ar.module_id IS NULL
                       OR EXISTS (SELECT 1 FROM app.registration g
                                   WHERE g.access_id = ar.access_id AND g.part_id = ar.module_id
                                     AND g.withdrawn_at IS NULL AND g.is_hidden = 0))
                UNION ALL
                SELECT e.to_role_id, h.depth + 1
                FROM reach h
                JOIN app.role_edge e ON e.from_role_id = h.role_id AND e.revoked_at IS NULL AND e.edge_kind = N'holds'
                JOIN app.role r      ON r.id = e.to_role_id AND r.revoked_at IS NULL
                WHERE h.depth < 32
            )
            SELECT h.role_id, g.key_ref AS scope_id, N'guest' AS capability
            FROM reach h
            JOIN app.key_grant g ON g.role_id = h.role_id AND g.key_kind = N'{GuestKind}' AND g.destroyed_at IS NULL
            UNION ALL
            SELECT DISTINCT h.role_id, c.scope_id, c.capability
            FROM reach h
            JOIN app.certificate c ON c.subject_role_id = h.role_id
            WHERE c.scope_kind = N'area' AND c.revoked_at IS NULL AND c.expires_at > SYSDATETIMEOFFSET() AND c.capability IN (N'read', N'write', N'admin')
            UNION ALL
            SELECT NULL, g.area_id, N'read' FROM app.access_grant g WHERE g.access_id = @seat;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@seat", seatId);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) ways.Add(WayOf(reader.IsDBNull(0) ? null : reader.GetGuid(0), reader.GetGuid(1), reader.GetString(2)));
        }
        return await OrbisReader.OfAsync(connection, ways, ct);
    }

    /* -- Asked by the routes ------------------------------------------------------------------------------------------- */

    /// <summary>What this caller reaches of Orbis: an account or the links of a browser.</summary>
    internal static Task<OrbisReader> OrbisOfAsync(SqlConnection connection, Caller caller, CancellationToken ct) =>
        caller.ByLinks ? OrbisOfLinksAsync(connection, caller.RoleIds, ct) : OrbisOfAccountAsync(connection, caller.RoleIds, ct);

    /// <summary>May this caller read the collection? The layers of Orbis they were made for or belong to, everything else by its area.</summary>
    internal static async Task<bool> CallerReadsAsync(SqlConnection connection, Caller caller, Guid id, Guid areaId, CancellationToken ct) =>
        await KindOfLibraryAsync(connection, id, ct) == OrbisKind
            ? (await OrbisOfAsync(connection, caller, ct)).Opens(id, areaId)
            : await Area.MayAsync(connection, caller, areaId, Capability.Read, ct);

    /// <summary>
    /// May an account keep answers to this layer? One it opens, one everybody reads, and one it read before: what was learned must not be lost because a
    /// world was taken off a class (<paramref name="person"/> was there then), or because a pupil opens only the worlds of the class now. And what a place
    /// learns with that was linked with this person: its answers come along (<c>POST /seat/{token}/bind</c>).
    /// </summary>
    internal static async Task<bool> AccountLearnsAsync(SqlConnection connection, Caller caller, Guid person, Guid id, Guid areaId, CancellationToken ct)
    {
        if (await Area.MayAsync(connection, caller, areaId, Capability.Read, ct)) return true;
        if (await KindOfLibraryAsync(connection, id, ct) != OrbisKind) return false;
        if (await PublicLibraryAsync(connection, id, areaId, ct)) return true;
        var orbis = await OrbisOfAccountAsync(connection, caller.RoleIds, ct);
        if (orbis.Opens(id, areaId) || (await MadeAtAsync(connection, "app.role", person, ct) is { } made && orbis.OpenedSince(id, made))) return true;
        foreach (var place in await PlacesOfAsync(connection, person, ct)) if (await SeatUsesAsync(connection, place, id, areaId, ct)) return true;
        return false;
    }

    /// <summary>The living places that were linked with this person.</summary>
    private static async Task<List<Guid>> PlacesOfAsync(SqlConnection connection, Guid person, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT h.access_id FROM app.access_holder h JOIN app.access a ON a.id = h.access_id
            WHERE h.role_id = @person AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL
              AND a.revoked_at IS NULL AND a.status = N'active' AND (a.expires_at IS NULL OR a.expires_at > SYSDATETIMEOFFSET());
            """, connection);
        cmd.Parameters.AddWithValue("@person", person);
        var places = new List<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) places.Add(reader.GetGuid(0));
        return places;
    }

    /// <summary>
    /// WHAT THE CLASS OF A CODE LEARNS WITH, for the words of the consent before somebody joins: with a world only they see their answers themselves, with a
    /// knowledge base the teacher does. Any other collection counts as a base, so nothing is ever promised that is not so. <c>null</c>: no class.
    /// </summary>
    internal static async Task<object?> LearnsWithAsync(SqlConnection connection, Guid role, string? aim, CancellationToken ct)
    {
        const string start = "workspace/klasa/";
        if (aim is null || !aim.StartsWith(start, StringComparison.OrdinalIgnoreCase) || aim.Length < start.Length + 36 || !Guid.TryParse(aim.AsSpan(start.Length, 36), out var area)) return null;
        if (!await Area.MayAsync(connection, new Caller(null, await Workspace.ClosureAsync(connection, [role], ct)), area, Capability.Read, ct)) return null;
        await using var cmd = new SqlCommand($"""
            SELECT CAST(CASE WHEN EXISTS (SELECT 1 FROM app.area_import_key WHERE area_id = @area AND item_kind = N'library' AND item_key LIKE N'{WorldKey}%') THEN 1 ELSE 0 END AS bit),
                   CAST(CASE WHEN EXISTS (SELECT 1 FROM app.area_import_key WHERE area_id = @area AND item_kind = N'library' AND item_key LIKE N'base%')
                               OR EXISTS (SELECT 1 FROM app.library WHERE area_id = @area AND kind <> N'{OrbisKind}') THEN 1 ELSE 0 END AS bit);
            """, connection);
        cmd.Parameters.AddWithValue("@area", area);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        return new { worlds = reader.GetBoolean(0), bases = reader.GetBoolean(1) };
    }

    /// <summary>The same for a place (<see cref="SeatReadsAsync"/> for everything but Orbis).</summary>
    internal static async Task<bool> SeatOpensAsync(SqlConnection connection, Guid seatId, Guid id, Guid areaId, CancellationToken ct) =>
        await KindOfLibraryAsync(connection, id, ct) == OrbisKind
            ? (await OrbisOfSeatAsync(connection, seatId, ct)).Opens(id, areaId)
            : await SeatReadsAsync(connection, seatId, areaId, ct);

    /// <summary>
    /// May a place learn with this collection (<see cref="SeatUsesAsync(SqlConnection, Guid, Guid, CancellationToken)"/>)? With a layer of Orbis: one it
    /// opens, one that everybody reads, or one that its class had when the place was already there.
    /// </summary>
    internal static async Task<bool> SeatUsesAsync(SqlConnection connection, Guid seatId, Guid id, Guid areaId, CancellationToken ct)
    {
        if (await KindOfLibraryAsync(connection, id, ct) != OrbisKind) return await SeatUsesAsync(connection, seatId, areaId, ct);
        var orbis = await OrbisOfSeatAsync(connection, seatId, ct);
        return orbis.Opens(id, areaId) || await PublicLibraryAsync(connection, id, areaId, ct)
            || (await MadeAtAsync(connection, "app.access", seatId, ct) is { } made && orbis.OpenedSince(id, made));
    }

    private static async Task<DateTimeOffset?> MadeAtAsync(SqlConnection connection, string table, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"SELECT created_at FROM {table} WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", id);
        return await cmd.ExecuteScalarAsync(ct) as DateTimeOffset?;
    }

    /// <summary>May a place put questions of this collection into a session of a page (Cogita.Temporary.cs)? Its own area counts, except for Orbis.</summary>
    internal static async Task<bool> SeatPlaysAsync(SqlConnection connection, (Guid Id, Guid AreaId) seat, Guid id, Guid areaId, CancellationToken ct) =>
        (seat.AreaId == areaId && await KindOfLibraryAsync(connection, id, ct) != OrbisKind) || await SeatOpensAsync(connection, seat.Id, id, areaId, ct);

    /* -- Attaching and taking off (Profiles.SetKeysAsync) ------------------------------------------------------------------ */

    /// <summary>
    /// WHO MAY NAME A LAYER FOR A CLASS that was not named there yet: whoever may let people into its area. A layer of the class's own area and one that
    /// everybody reads may be named by everybody who writes in the class. <c>false</c> also for one that does not exist.
    /// </summary>
    internal static async Task<bool> MayNameLayersAsync(SqlConnection connection, Guid accountId, Guid area, IEnumerable<string> keys, CancellationToken ct)
    {
        var wanted = keys.Select(LayerNamed).OfType<Guid>().ToHashSet();
        if (wanted.Count == 0) return true;
        await using (var cmd = new SqlCommand("SELECT item_key FROM app.area_import_key WHERE area_id = @area AND item_kind = N'library';", connection))
        {
            cmd.Parameters.AddWithValue("@area", area);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) if (LayerNamed(reader.GetString(0)) is { } there) wanted.Remove(there);
        }
        foreach (var layer in wanted)
        {
            if (await KindOfLibraryAsync(connection, layer, ct) != OrbisKind || await LibraryAsync(connection, layer, ct) is not var (home, _)) return false;
            if (home != area && !await PublicLibraryAsync(connection, layer, home, ct) && !await Area.MayAsync(connection, accountId, home, Capability.Certify, ct)) return false;
        }
        return true;
    }

    /// <summary>
    /// TAKEN OFF: the line goes and <c>was-…</c> stays, with the time (<c>updated_at</c>). Attached again, it goes. So answers that were learned before and
    /// come later still find their way (<see cref="OrbisReader.OpenedSince"/>), and the group stays one that learns with worlds.
    /// </summary>
    internal static async Task RememberDetachedAsync(SqlConnection connection, SqlTransaction tx, Guid area, string key, bool removed, CancellationToken ct)
    {
        if (LayerNamed(key) is null) return;
        await using var cmd = new SqlCommand(removed
            ? """
              IF EXISTS (SELECT 1 FROM app.area_import_key WHERE area_id = @area AND item_kind = N'library' AND item_key = @key)
              BEGIN
                  DELETE FROM app.area_import_key WHERE area_id = @area AND item_kind = N'library' AND item_key = @was;
                  INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, ref_text, updated_at) VALUES (@area, N'library', @was, NULL, NULL, @now);
              END
              """
            : "DELETE FROM app.area_import_key WHERE area_id = @area AND item_kind = N'library' AND item_key = @was;", connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        cmd.Parameters.AddWithValue("@key", key);
        cmd.Parameters.AddWithValue("@was", WasKey + key);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
