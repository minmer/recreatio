using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-30 — WHICH ORBIS WORLDS A LINK OR A PLACE OPENS (documentation/orbis/DECISIONS.md, D91). A link and the place of somebody without an
/// account open only the worlds they were made for. Every other collection follows its area as before, and so does every account.
///
/// <code>
///   the link of a group               the layers in the area of the group
///   the code of a class, a place      the layers the class remembers, wherever they lie, and nothing else of those areas
///   in it                             (also not a layer in the class's own area that nobody attached)
///   the role of a class in another    what the class has attached there, no more
///   group
///   a role that writes in the area    every layer there
/// </code>
///
/// <para>
/// A class (or a course) remembers what was attached to it as an import key (<c>app.area_import_key</c>, kind <c>library</c>): a knowledge base as
/// <c>base-&lt;id&gt;</c>, a world as <c>world-&lt;id&gt;</c>. Which layers lie beneath a world stands only inside its seal, so whoever attaches it says so:
/// <c>layer-&lt;world&gt;-&lt;layer&gt;</c>. Both name the layer in the key alone, without a reference, so an app that does not know them takes them for
/// nothing. These lines never give anything by themselves: a named layer opens only where the area is open to the role anyway, or to everybody.
/// </para>
/// </summary>
public static partial class Library
{
    private const string WorldKey = "world-";
    private const string LayerKey = "layer-";

    /// <summary>One way a role (or, <c>Role</c> null, the place itself) reaches an area.</summary>
    internal readonly record struct Way(Guid? Role, Guid Area, bool Writes);

    /// <summary>What an area remembers of attached collections; <c>Beneath</c>: not attached itself, it lies beneath a world that is.</summary>
    internal readonly record struct Attached(Guid Area, Guid Library, bool Beneath = false);

    /// <summary>
    /// WHAT THE IMPORT KEYS OF KIND <c>library</c> NAME. A layer counts only as long as the world above it is attached, so taking a world off a
    /// class takes its layers off too.
    /// </summary>
    internal static List<Attached> ReadAttached(IEnumerable<(Guid Area, string Key, Guid? Ref)> keys)
    {
        var rows = keys.ToList();
        var bases = new HashSet<(Guid, Guid)>();
        foreach (var (area, key, to) in rows)
            if (key.StartsWith(WorldKey, StringComparison.OrdinalIgnoreCase)) { if (Guid.TryParse(key.AsSpan(WorldKey.Length), out var world)) bases.Add((area, world)); }
            else if (!key.StartsWith(LayerKey, StringComparison.OrdinalIgnoreCase) && to is { } library) bases.Add((area, library));
        var out_ = bases.Select(b => new Attached(b.Item1, b.Item2)).ToList();
        foreach (var (area, key, _) in rows)
        {
            if (!key.StartsWith(LayerKey, StringComparison.OrdinalIgnoreCase) || key.Length != LayerKey.Length + 36 + 1 + 36) continue;
            if (Guid.TryParse(key.AsSpan(LayerKey.Length, 36), out var world) && Guid.TryParse(key.AsSpan(LayerKey.Length + 37, 36), out var layer) && bases.Contains((area, world)))
                out_.Add(new Attached(area, layer, true));
        }
        return out_;
    }

    /// <summary>
    /// THE RULE, without a database: does somebody with these ways open the layer <paramref name="library"/>, which lies in <paramref name="home"/>?
    /// <paramref name="classes"/>: the areas that learn with what is attached to them: a class or course, or any area that remembers a collection.
    /// <paramref name="open"/>: everybody reads the layer.
    /// </summary>
    internal static bool OpensLayer(IReadOnlyList<Way> ways, IReadOnlyList<Attached> attached, IReadOnlySet<Guid> classes, Guid library, Guid home, bool open)
    {
        var named = attached.Any(a => a.Library == library && ways.Any(w => w.Area == a.Area));
        if (!ways.Any(w => w.Area == home)) return named && open;
        if (named || ways.Any(w => w.Area == home && w.Writes)) return true;
        /* A class opens what was attached to it, also in its own area. */
        if (classes.Contains(home)) return false;
        /*
         * A role that also belongs to a class is only a guest here and reads what the class has attached: also after everything was taken off the class
         * again and the role stayed in this area. A role that is here by itself reads the area.
         */
        return ways.Any(w => w.Area == home && !ways.Any(c => c.Area != home && c.Role == w.Role && classes.Contains(c.Area)));
    }

    /// <summary>What somebody without an account reaches, loaded once and asked for as many layers as needed.</summary>
    internal sealed class OrbisReader
    {
        private readonly IReadOnlyList<Way> ways;
        private readonly List<Attached> attached;
        private readonly Dictionary<Guid, Guid> homes;
        private readonly HashSet<Guid> classes;
        private OrbisReader(IReadOnlyList<Way> ways, List<Attached> attached, Dictionary<Guid, Guid> homes, HashSet<Guid> classes) { this.ways = ways; this.attached = attached; this.homes = homes; this.classes = classes; }

        /// <summary>Attached collections in areas these ways do not reach. The ones everybody reads belong to the place all the same.</summary>
        public List<Guid> Elsewhere => [.. attached.Where(a => homes.TryGetValue(a.Library, out var at) && !ways.Any(w => w.Area == at)).Select(a => a.Library).Distinct()];

        /// <summary>Only there because a world lies on it: a list of the worlds to learn leaves it out.</summary>
        public bool OnlyBeneath(Guid library) => attached.Any(a => a.Library == library) && attached.All(a => a.Library != library || a.Beneath);

        /// <summary>Opened as somebody of the group: the entries and files as its members get them.</summary>
        public bool Opens(Guid library, Guid home) => OpensLayer(ways, attached, classes, library, home, false);
        /// <summary>
        /// … or made for it all the same, although the place does not belong to its area: a world everybody reads, attached to a class. Its content
        /// comes by the way for everybody, which leaves out what is for members only.
        /// </summary>
        public async Task<bool> MadeForAsync(SqlConnection connection, Guid library, Guid home, CancellationToken ct) =>
            Opens(library, home) || (OpensLayer(ways, attached, classes, library, home, true) && await PublicLibraryAsync(connection, library, home, ct));

        internal static async Task<OrbisReader> OfAsync(SqlConnection connection, IReadOnlyList<Way> ways, CancellationToken ct)
        {
            var keys = new List<(Guid Area, string, Guid?)>();
            var classes = new HashSet<Guid>();
            var areas = ways.Select(w => w.Area).Distinct().ToList();
            /* In parts: one question takes at most 2,100 values. */
            foreach (var part in areas.Chunk(1000))
            {
                await using var cmd = new SqlCommand($"""
                    SELECT area_id, item_key, ref_id FROM app.area_import_key WHERE item_kind = N'library' AND area_id IN ({Names(part, "a")});
                    SELECT area_id FROM app.area_profile WHERE kind IN (N'class', N'course') AND area_id IN ({Names(part, "a")});
                    """, connection);
                Bind(cmd, part, "a");
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct)) keys.Add((reader.GetGuid(0), reader.GetString(1), reader.IsDBNull(2) ? null : reader.GetGuid(2)));
                await reader.NextResultAsync(ct);
                while (await reader.ReadAsync(ct)) classes.Add(reader.GetGuid(0));
            }
            foreach (var (area, _, _) in keys) classes.Add(area);
            var attached = ReadAttached(keys);
            var homes = new Dictionary<Guid, Guid>();
            foreach (var part in attached.Select(a => a.Library).Distinct().Chunk(1000))
            {
                await using var cmd = new SqlCommand($"SELECT id, area_id FROM app.library WHERE id IN ({Names(part, "l")});", connection);
                Bind(cmd, part, "l");
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct)) homes[reader.GetGuid(0)] = reader.GetGuid(1);
            }
            return new OrbisReader(ways, attached, homes, classes);
        }
    }

    private static string Names(IReadOnlyCollection<Guid> ids, string prefix) => string.Join(", ", ids.Select((_, i) => $"@{prefix}{i}"));
    private static void Bind(SqlCommand cmd, IReadOnlyList<Guid> ids, string prefix) { for (var i = 0; i < ids.Count; i++) cmd.Parameters.AddWithValue($"@{prefix}{i}", ids[i]); }

    private static Way WayOf(Guid? role, Guid area, string capability) => new(role, area, capability is "write" or "admin");

    /// <summary>The links a browser holds: their roles and everything these hold.</summary>
    internal static async Task<OrbisReader> OrbisOfLinksAsync(SqlConnection connection, IReadOnlyList<Guid> roles, CancellationToken ct)
    {
        var ways = new List<Way>();
        foreach (var part in roles.Distinct().Chunk(1000))
        {
            await using var cmd = new SqlCommand($"""
                SELECT DISTINCT subject_role_id, scope_id, capability FROM app.certificate
                WHERE scope_kind = N'area' AND revoked_at IS NULL AND expires_at > @now AND capability IN (N'read', N'write', N'admin') AND subject_role_id IN ({Names(part, "r")});
                """, connection);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            Bind(cmd, part, "r");
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) ways.Add(WayOf(reader.GetGuid(0), reader.GetGuid(1), reader.GetString(2)));
        }
        return await OrbisReader.OfAsync(connection, ways, ct);
    }

    /// <summary>A place: what was given to it (0035) and its roles, reached as in the view <c>access_role_area</c> (0091), only with the role named.</summary>
    internal static async Task<OrbisReader> OrbisOfSeatAsync(SqlConnection connection, Guid seatId, CancellationToken ct)
    {
        var ways = new List<Way>();
        await using (var cmd = new SqlCommand("""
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

    /// <summary>May this caller read the collection? An account by its area; a link the layers of Orbis it was made for, everything else by its area.</summary>
    internal static async Task<bool> CallerReadsAsync(SqlConnection connection, Caller caller, Guid id, Guid areaId, CancellationToken ct) =>
        caller.ByLinks && await KindOfLibraryAsync(connection, id, ct) == OrbisKind
            ? (await OrbisOfLinksAsync(connection, caller.RoleIds, ct)).Opens(id, areaId)
            : await Area.MayAsync(connection, caller, areaId, Capability.Read, ct);

    /// <summary>The same for a place (<see cref="SeatReadsAsync"/> for everything but Orbis).</summary>
    internal static async Task<bool> SeatOpensAsync(SqlConnection connection, Guid seatId, Guid id, Guid areaId, CancellationToken ct) =>
        await KindOfLibraryAsync(connection, id, ct) == OrbisKind
            ? (await OrbisOfSeatAsync(connection, seatId, ct)).Opens(id, areaId)
            : await SeatReadsAsync(connection, seatId, areaId, ct);

    /// <summary>
    /// May a place learn with this collection (<see cref="SeatUsesAsync(SqlConnection, Guid, Guid, CancellationToken)"/>)? With a layer of Orbis: one it
    /// opens, or one that everybody reads.
    /// </summary>
    internal static async Task<bool> SeatUsesAsync(SqlConnection connection, Guid seatId, Guid id, Guid areaId, CancellationToken ct) =>
        await KindOfLibraryAsync(connection, id, ct) == OrbisKind
            ? (await OrbisOfSeatAsync(connection, seatId, ct)).Opens(id, areaId) || await PublicLibraryAsync(connection, id, areaId, ct)
            : await SeatUsesAsync(connection, seatId, areaId, ct);

    /// <summary>May a place put questions of this collection into a session of a page (Cogita.Temporary.cs)? Its own area counts, except for Orbis.</summary>
    internal static async Task<bool> SeatPlaysAsync(SqlConnection connection, (Guid Id, Guid AreaId) seat, Guid id, Guid areaId, CancellationToken ct) =>
        (seat.AreaId == areaId && await KindOfLibraryAsync(connection, id, ct) != OrbisKind) || await SeatOpensAsync(connection, seat.Id, id, areaId, ct);
}
