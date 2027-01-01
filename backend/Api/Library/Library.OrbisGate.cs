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
/// that and sends within <see cref="LateDays"/> days is still taken. Nobody else writes these lines.
/// </para>
///
/// <para>
/// WHO LEARNS. The role of the pupils is remembered as <c>learning-role-&lt;role&gt;</c> (kind <c>role</c>): when the class is made, when its code is
/// opened, and by the service itself before anything it was known by goes (<see cref="RememberLearnersAsync"/>). So closing the joining, or renaming a
/// position, moves no line.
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
    private const string LearningKey = "learning-role-";
    /// <summary>How long after a world was taken off a class answers from before are still taken.</summary>
    internal const int LateDays = 30;

    /// <summary>The kind of <c>app.key_grant</c> for the key alone: <c>key_ref</c> the area, no epoch (an area has only its first).</summary>
    internal const string GuestKind = "shared_view";

    /// <summary>One way a role (or, <c>Role</c> null, the place itself) reaches an area. <c>Guest</c>: with the key alone.</summary>
    internal readonly record struct Way(Guid? Role, Guid Area, bool Writes, bool Guest = false);

    /// <summary>What an area remembers of attached collections; <c>Beneath</c>: not attached itself, it lies beneath a world that is.</summary>
    internal readonly record struct Attached(Guid Area, Guid Library, bool Beneath = false);

    /// <summary>
    /// WHAT THE IMPORT KEYS OF KIND <c>library</c> NAME. A layer counts only as long as the world above it is attached, so taking a world off a
    /// class takes its layers off too. A reference counts only where the key names the same collection: <see cref="MayNameLayersAsync"/> has looked at both.
    /// </summary>
    internal static List<Attached> ReadAttached(IEnumerable<(Guid Area, string Key, Guid? Ref)> keys)
    {
        var rows = keys.Where(k => !Starts(k.Key, WasKey)).ToList();
        var bases = new HashSet<(Guid, Guid)>();
        foreach (var (area, key, to) in rows)
            if (Starts(key, WorldKey)) { if (LayerNamed(key) is { } world) bases.Add((area, world)); }
            else if (to is { } library && BaseNamed(key) == library) bases.Add((area, library));
        var out_ = bases.Select(b => new Attached(b.Item1, b.Item2)).ToList();
        foreach (var (area, key, _) in rows)
            if (Starts(key, LayerKey) && LayerNamed(key) is { } layer && Guid.TryParse(key.AsSpan(LayerKey.Length, 36), out var above) && bases.Contains((area, above)))
                out_.Add(new Attached(area, layer, true));
        return out_;
    }

    /// <summary>The collection a line <c>base-…</c> names; <c>null</c>: another line, or a base under the word of a plan.</summary>
    private static Guid? BaseNamed(string key) => Starts(key, BaseKey) && Guid.TryParse(key.AsSpan(BaseKey.Length), out var library) ? library : null;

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
        private readonly List<(Guid Area, Guid Library, DateTimeOffset At)> before;
        private readonly HashSet<Guid> member;
        private OrbisReader(IReadOnlyList<Way> ways, List<Attached> attached, Dictionary<Guid, Guid> homes, HashSet<Guid> classes, HashSet<Guid> learning, List<(Guid, Guid, DateTimeOffset)> before, HashSet<Guid> member)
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

        public IReadOnlyList<Way> Ways => ways;

        /// <summary>The classes that had this layer until a short while ago, and when it was taken off: who was there then may still send what they had learned.</summary>
        public List<(Guid Area, DateTimeOffset At)> TakenOff(Guid library, DateTimeOffset now) =>
            [.. before.Where(b => b.Library == library && b.At >= now.AddDays(-LateDays)).Select(b => (b.Area, b.At))];

        /// <summary>The classes of <paramref name="role"/> with something attached that lies in <paramref name="home"/>.</summary>
        public List<Guid> ClassesOf(Guid role, Guid home) =>
            [.. attached.Where(a => homes.TryGetValue(a.Library, out var at) && at == home && ways.Any(w => w.Role == role && w.Area == a.Area && !w.Guest)).Select(a => a.Area).Distinct()];

        internal static async Task<OrbisReader> OfAsync(SqlConnection connection, IReadOnlyList<Way> ways, CancellationToken ct, HashSet<Guid>? member = null)
        {
            var keys = new List<(Guid Area, string Key, Guid? Ref)>();
            var classes = new HashSet<Guid>();
            var before = new List<(Guid, Guid, DateTimeOffset)>();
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
                    if (Starts(key, WasKey) && LayerNamed(key[WasKey.Length..]) is { } was) before.Add((reader.GetGuid(0), was, reader.GetDateTimeOffset(3)));
                }
                await reader.NextResultAsync(ct);
                while (await reader.ReadAsync(ct)) classes.Add(reader.GetGuid(0));
            }
            /* A base of its own (a group made from a plan names it by the plan's word) does not make a group a class. */
            foreach (var one in keys) if (Starts(one.Key, WorldKey) || Starts(one.Key, WasKey)) classes.Add(one.Area);
            var learning = new HashSet<Guid>(classes);
            foreach (var one in keys) if (BaseNamed(one.Key) is not null) learning.Add(one.Area);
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
    /// Which of these roles are the role of a link, or the pupils of a class they belong to: remembered as such, by the name of the position
    /// (<see cref="LearnerNames"/>), or because the code of the class gives them. Which position learns stands otherwise only inside the group's seal.
    /// </summary>
    private const string LearnerNames = "N'students', N'learners', N'candidates'";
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
                JOIN app.area_import_key k ON k.area_id = m.area_id AND k.item_kind = N'role'
                 AND ((k.item_key IN ({LearnerNames}) AND k.ref_id = m.role_id) OR k.item_key = N'{LearningKey}' + CONVERT(nvarchar(36), m.role_id))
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
    /// <param name="byId">0171 — asked for single entries by their ids: a code that is only for learning opens what a world cites, not the whole source.</param>
    internal static async Task<bool> CallerReadsAsync(SqlConnection connection, Caller caller, Guid id, Guid areaId, CancellationToken ct, bool byId = false)
    {
        var kind = await KindOfLibraryAsync(connection, id, ct);
        if (kind == OrbisKind) return (await OrbisOfAsync(connection, caller, ct)).Opens(id, areaId);
        return await Area.MayAsync(connection, caller.Whole is { } whole && !LearnsFrom(kind, byId) ? new Caller(null, whole) : caller, areaId, Capability.Read, ct);
    }

    /// <summary>
    /// May an account keep answers to this layer? One it opens, one everybody reads, and for a while one that its class had when it was there already
    /// (<see cref="WasThereAsync"/>). And what a place learns or learned with that was linked with <paramref name="person"/>: its answers come along
    /// (<c>POST /seat/{token}/bind</c>), whenever they say so.
    /// </summary>
    internal static async Task<bool> AccountLearnsAsync(SqlConnection connection, Caller caller, Guid person, Guid id, Guid areaId, CancellationToken ct)
    {
        if (await Area.MayAsync(connection, caller, areaId, Capability.Read, ct)) return true;
        if (await KindOfLibraryAsync(connection, id, ct) != OrbisKind) return false;
        if (await PublicLibraryAsync(connection, id, areaId, ct)) return true;
        var orbis = await OrbisOfAccountAsync(connection, caller.RoleIds, ct);
        if (orbis.Opens(id, areaId) || await WasThereAsync(connection, orbis, id, caller.RoleIds, null, ct)) return true;
        foreach (var place in await PlacesOfAsync(connection, person, ct))
            if (await SeatUsesAsync(connection, place, id, areaId, ct) || await LearnedAsync(connection, place, id, ct)) return true;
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
    /// <param name="byId">0171 — asked for single entries by their ids (Library.Learning.cs).</param>
    internal static async Task<bool> SeatOpensAsync(SqlConnection connection, Guid seatId, Guid id, Guid areaId, CancellationToken ct, bool byId = false)
    {
        var kind = await KindOfLibraryAsync(connection, id, ct);
        return kind == OrbisKind
            ? (await OrbisOfSeatAsync(connection, seatId, ct)).Opens(id, areaId)
            : await SeatReadsAsync(connection, seatId, areaId, ct) && await SeatMayHaveAsync(connection, seatId, kind, byId, ct);
    }

    /// <summary>
    /// May a place learn with this collection (<see cref="SeatUsesAsync(SqlConnection, Guid, Guid, CancellationToken)"/>)? With a layer of Orbis: one it
    /// opens, one that everybody reads, or for a while one that its class had when the place was already there.
    /// </summary>
    internal static async Task<bool> SeatUsesAsync(SqlConnection connection, Guid seatId, Guid id, Guid areaId, CancellationToken ct)
    {
        if (await KindOfLibraryAsync(connection, id, ct) is var kind && kind != OrbisKind)
            return await SeatUsesAsync(connection, seatId, areaId, ct) && await SeatMayHaveAsync(connection, seatId, kind, byId: false, ct);
        var orbis = await OrbisOfSeatAsync(connection, seatId, ct);
        return orbis.Opens(id, areaId) || await PublicLibraryAsync(connection, id, areaId, ct)
            || await WasThereAsync(connection, orbis, id, [], seatId, ct);
    }

    /// <summary>Did this place learn with the collection already? Its answers lie there.</summary>
    private static async Task<bool> LearnedAsync(SqlConnection connection, Guid seatId, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT CASE WHEN EXISTS (SELECT 1 FROM app.learn_batch WHERE holder_access_id = @seat AND library_id = @id) THEN 1 ELSE 0 END;", connection);
        cmd.Parameters.AddWithValue("@seat", seatId);
        cmd.Parameters.AddWithValue("@id", id);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    /// <summary>
    /// LEARNED BEFORE, SENT LATER: was somebody already in a class when this layer was taken off it, not more than <see cref="LateDays"/> days ago? They
    /// were in it since the last step of their way there: the role was given to them, and the role was let into the class (its first certificate, a
    /// renewed one is not a new beginning). An account begins at its own roles (<paramref name="roles"/>), a place at what was given to it.
    /// </summary>
    private static async Task<bool> WasThereAsync(SqlConnection connection, OrbisReader orbis, Guid library, IReadOnlyList<Guid> roles, Guid? seat, CancellationToken ct)
    {
        var off = orbis.TakenOff(library, DateTimeOffset.UtcNow);
        if (off.Count == 0) return false;
        var given = new Dictionary<Guid, DateTimeOffset>();
        if (seat is { } place)
        {
            await using var cmd = new SqlCommand("""
                SELECT role_id, granted_at, CAST(0 AS bit) FROM app.access_role WHERE access_id = @seat
                UNION ALL SELECT area_id, created_at, CAST(1 AS bit) FROM app.access_grant WHERE access_id = @seat;
                """, connection);
            cmd.Parameters.AddWithValue("@seat", place);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            var direct = false;
            while (await reader.ReadAsync(ct))
                if (!reader.GetBoolean(2)) given[reader.GetGuid(0)] = reader.GetDateTimeOffset(1);
                else direct |= off.Any(o => o.Area == reader.GetGuid(0) && reader.GetDateTimeOffset(1) <= o.At);
            if (direct) return true;
            await reader.CloseAsync();
            roles = [.. (await Workspace.ClosureAsync(connection, [.. given.Keys], ct)).Select(r => r.Id)];
        }
        var steps = new List<(Guid From, Guid To, DateTimeOffset At)>();
        var first = new List<(Guid Role, Guid Area, DateTimeOffset At)>();
        var known = roles.ToHashSet();
        foreach (var part in known.Chunk(1000))
        {
            await using var cmd = new SqlCommand($"""
                SELECT e.from_role_id, e.to_role_id, e.created_at FROM app.role_edge e WHERE {RoleEdges.Live("e")} AND e.edge_kind = N'holds' AND e.to_role_id IN ({Names(part, "r")});
                SELECT subject_role_id, scope_id, MIN(issued_at) FROM app.certificate WHERE scope_kind = N'area' AND subject_role_id IN ({Names(part, "r")}) GROUP BY subject_role_id, scope_id;
                """, connection);
            Bind(cmd, part, "r");
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) if (known.Contains(reader.GetGuid(0))) steps.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetDateTimeOffset(2)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) first.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetDateTimeOffset(2)));
        }
        if (seat is null) foreach (var role in known) if (!steps.Any(s => s.To == role)) given[role] = DateTimeOffset.MinValue;
        /* The earliest way counts; the longest one has as many steps as there are roles. */
        for (var more = true; more;)
        {
            more = false;
            foreach (var (from, to, at) in steps)
            {
                if (!given.TryGetValue(from, out var since)) continue;
                var when = since > at ? since : at;
                if (given.TryGetValue(to, out var had) && had <= when) continue;
                given[to] = when;
                more = true;
            }
        }
        return off.Any(o => orbis.Ways.Any(w => w.Area == o.Area && !w.Guest && w.Role is { } role && given.TryGetValue(role, out var since) && since <= o.At
            && first.Any(f => f.Role == role && f.Area == o.Area && f.At <= o.At)));
    }

    /// <summary>May a place put questions of this collection into a session of a page (Cogita.Temporary.cs)? Its own area counts, except for Orbis.</summary>
    internal static async Task<bool> SeatPlaysAsync(SqlConnection connection, (Guid Id, Guid AreaId) seat, Guid id, Guid areaId, CancellationToken ct) =>
        (seat.AreaId == areaId && await KindOfLibraryAsync(connection, id, ct) is var kind && kind != OrbisKind && await SeatMayHaveAsync(connection, seat.Id, kind, byId: false, ct))
        || await SeatOpensAsync(connection, seat.Id, id, areaId, ct);

    /* -- Attaching and taking off (Profiles.SetKeysAsync) ------------------------------------------------------------------ */

    /// <summary>
    /// LINES THAT ONLY THE SERVICE WRITES: what was attached earlier (<c>was-…</c>). And who learns is not forgotten as long as the role is in the group;
    /// to remember one may be asked for (<see cref="AsksToRemember"/>), the service looks itself whether it is one.
    /// </summary>
    internal static bool OnlyTheService(string kind, string key, bool remove) => kind == "library" ? Starts(key, WasKey) : kind == "role" && remove && Starts(key, LearningKey);
    internal static bool AsksToRemember(string kind, string key) => kind == "role" && Starts(key, LearningKey);
    /// <summary>The same for a spelling that only the database takes for such a line: does <c>@key</c> meet one that is there?</summary>
    internal const string MeetsLineOfTheService = $"""
        EXISTS (SELECT 1 FROM app.area_import_key WHERE area_id = @area AND item_kind = @kind AND item_key = @key
                 AND ((@kind = N'library' AND item_key LIKE N'{WasKey}%') OR (@kind = N'role' AND item_key LIKE N'{LearningKey}%')))
        """;

    /// <summary>
    /// WHO LEARNS HERE, REMEMBERED: every role by which the pupils are known now, and the ones in <paramref name="asked"/>. Only a role that reads this
    /// group and does nothing else in it: nobody who writes or leads here becomes a pupil by a line. The role stands in the key alone, without a reference,
    /// so that a program that finds roles by their reference still finds them under the name of their position.
    /// </summary>
    internal static async Task RememberLearnersAsync(SqlConnection connection, SqlTransaction tx, Guid area, IReadOnlyList<Guid> asked, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, ref_text, updated_at)
            SELECT @area, N'role', N'{LearningKey}' + LOWER(CONVERT(nvarchar(36), x.role_id)), NULL, NULL, @now
            FROM (SELECT k.ref_id AS role_id FROM app.area_import_key k WHERE k.area_id = @area AND k.item_kind = N'role' AND k.item_key IN ({LearnerNames}) AND k.ref_id IS NOT NULL
                  UNION
                  SELECT e.to_role_id FROM app.area_import_key k
                  JOIN app.invitation i ON i.id = k.ref_id
                  JOIN app.role_edge e ON e.from_role_id = i.role_id AND e.revoked_at IS NULL AND e.edge_kind = N'holds'
                  WHERE k.area_id = @area AND k.item_kind = N'link' AND k.item_key = N'class-join'
                  {string.Concat(asked.Select((_, i) => $"UNION SELECT @q{i} "))}) x
            WHERE EXISTS (SELECT 1 FROM app.certificate c WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.subject_role_id = x.role_id
                           AND c.revoked_at IS NULL AND c.expires_at > @now AND c.capability = N'read')
              AND NOT EXISTS (SELECT 1 FROM app.certificate c WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.subject_role_id = x.role_id
                               AND c.revoked_at IS NULL AND c.expires_at > @now AND c.capability <> N'read')
              AND NOT EXISTS (SELECT 1 FROM app.area_import_key k WHERE k.area_id = @area AND k.item_kind = N'role' AND k.item_key = N'{LearningKey}' + CONVERT(nvarchar(36), x.role_id));
            """, connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        Bind(cmd, asked, "q");
        await cmd.ExecuteNonQueryAsync(ct);
    }
    internal static Guid? LearnerNamed(string key) => Starts(key, LearningKey) && Guid.TryParse(key.AsSpan(LearningKey.Length), out var role) ? role : null;

    /// <summary>
    /// THE KEY GOES WITH THE LAST WORLD: after something was taken off the class <paramref name="area"/>, its roles lose the key they hold alone of the
    /// groups in which it lay (<paramref name="gone"/>), unless a class of theirs has something attached there still.
    /// </summary>
    internal static async Task LetKeysGoAsync(SqlConnection connection, Guid area, IReadOnlyCollection<Guid> gone, CancellationToken ct)
    {
        if (gone.Count == 0) return;
        var held = new List<(Guid Id, Guid Role, Guid Home)>();
        foreach (var part in gone.Distinct().Chunk(1000))
        {
            await using var cmd = new SqlCommand($"""
                SELECT DISTINCT g.id, g.role_id, g.key_ref FROM app.key_grant g
                JOIN app.library l ON l.area_id = g.key_ref AND l.id IN ({Names(part, "l")})
                WHERE g.key_kind = N'{GuestKind}' AND g.destroyed_at IS NULL
                  AND EXISTS (SELECT 1 FROM app.certificate c WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.subject_role_id = g.role_id);
                """, connection);
            cmd.Parameters.AddWithValue("@area", area);
            Bind(cmd, part, "l");
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) held.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2)));
        }
        if (held.Count == 0) return;
        var orbis = await OrbisReader.OfAsync(connection, await WaysAsync(connection, [.. held.Select(h => h.Role)], ct), ct);
        foreach (var (id, role, home) in held.DistinctBy(h => h.Id))
        {
            if (orbis.ClassesOf(role, home).Count > 0) continue;
            await using var cmd = new SqlCommand("UPDATE app.key_grant SET destroyed_at = @now WHERE id = @id AND destroyed_at IS NULL;", connection);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            cmd.Parameters.AddWithValue("@id", id);
            await cmd.ExecuteNonQueryAsync(ct);
        }
    }
    /// <summary>What a line of kind <c>library</c> names, a world, a layer or a base.</summary>
    internal static Guid? NamedBy(string key) => LayerNamed(key) ?? BaseNamed(key);

    /// <summary>Who holds the key of this group alone, and which classes open a world of it with this role (none: it stayed behind, and opens nothing).</summary>
    internal static async Task<List<(Guid Role, string Kind, List<Guid> Classes)>> GuestsOfAsync(SqlConnection connection, Guid home, CancellationToken ct)
    {
        var held = new List<(Guid Role, string Kind)>();
        await using (var cmd = new SqlCommand($"""
            SELECT DISTINCT r.id, r.kind FROM app.key_grant g JOIN app.role r ON r.id = g.role_id AND r.revoked_at IS NULL
            WHERE g.key_kind = N'{GuestKind}' AND g.key_ref = @area AND g.destroyed_at IS NULL
              AND NOT EXISTS (SELECT 1 FROM app.certificate c WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.subject_role_id = r.id AND c.revoked_at IS NULL AND c.expires_at > @now);
            """, connection))
        {
            cmd.Parameters.AddWithValue("@area", home);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) held.Add((reader.GetGuid(0), reader.GetString(1)));
        }
        if (held.Count == 0) return [];
        var orbis = await OrbisReader.OfAsync(connection, await WaysAsync(connection, [.. held.Select(h => h.Role)], ct), ct);
        return [.. held.Select(h => (h.Role, h.Kind, orbis.ClassesOf(h.Role, home)))];
    }

    /// <summary>
    /// WHO MAY NAME A LAYER FOR A CLASS that was not named there yet: whoever may let people into its area. A layer of the class's own area and one that
    /// everybody reads may be named by everybody who writes in the class. <c>false</c> also for one that does not exist. A layer may stand in the
    /// reference of a line as well, whatever the key says: the same right. Such a line may be written again as it is, but it counts for no other one.
    /// </summary>
    internal static async Task<bool> MayNameLayersAsync(SqlConnection connection, Guid accountId, Guid area, IReadOnlyCollection<(string Key, Guid? Ref)> rows, CancellationToken ct)
    {
        var wanted = rows.Select(r => LayerNamed(r.Key)).OfType<Guid>().ToHashSet();
        var named = new HashSet<Guid>();
        var same = new HashSet<(string, Guid)>();
        await using (var cmd = new SqlCommand("SELECT item_key, ref_id FROM app.area_import_key WHERE area_id = @area AND item_kind = N'library';", connection))
        {
            cmd.Parameters.AddWithValue("@area", area);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                if (LayerNamed(reader.GetString(0)) is { } there) named.Add(there);
                if (!reader.IsDBNull(1)) same.Add((reader.GetString(0).ToLowerInvariant(), reader.GetGuid(1)));
            }
        }
        wanted.ExceptWith(named);
        foreach (var (key, to) in rows)
            if (to is { } layer && !wanted.Contains(layer) && !named.Contains(layer) && !same.Contains((key.ToLowerInvariant(), layer)) && await KindOfLibraryAsync(connection, layer, ct) == OrbisKind)
                wanted.Add(layer);
        foreach (var layer in wanted)
        {
            if (await KindOfLibraryAsync(connection, layer, ct) != OrbisKind || await LibraryAsync(connection, layer, ct) is not var (home, _)) return false;
            if (home != area && !await PublicLibraryAsync(connection, layer, home, ct) && !await Area.MayAsync(connection, accountId, home, Capability.Certify, ct)) return false;
        }
        return true;
    }

    /// <summary>
    /// TAKEN OFF: the line goes and <c>was-…</c> stays, with the time (<c>updated_at</c>). Attached again, it goes. So answers that were learned before and
    /// come later still find their way (<see cref="WasThereAsync"/>), and the group stays one that learns with worlds.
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
