using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// NOBODY GETS INTO A DESCRIBED GROUP WITHOUT GOING THROUGH THE DESCRIPTION (0170, GROUP-RULES.md, section 1). One rule, asked at every
/// place where somebody gets access.
///
/// <para>
/// <b>The rule.</b> Whoever takes part in a group that has published a description has an entry in it (<c>app.group_person</c>, not ended).
/// Taking part is: reading it, or writing in it only through a role the description names. Whoever leads or helps to lead — may write, lead
/// or let people in through any other role — is not asked, and is told so in the settings of the group. Whoever took part before the first
/// description was published stays.
/// </para>
///
/// <para>
/// <b>How it is asked.</b> Not "may this step be done", but "who takes part afterwards that did not before". So a step that only leads there
/// in two moves is seen as well: the role in between first, the group for the role afterwards, or the other way round.
/// </para>
/// <code>
///   var gate = await EntryGate.WatchAsync(connection, tx, area, roles, ct);     // first in the transaction, before anything is written
///   … the rows …
///   if (await EntryGate.RefusedAsync(ctx, gate, tx)) return;                    // last, before the commit
/// </code>
///
/// <para>
/// <b>One after another.</b> Two halves of one way that are written at the same moment would not see each other. While there is a described
/// group, all these transactions therefore wait for one lock, always taken first (<see cref="LockAsync"/>); publishing takes it too. Without
/// a described group nothing of this file does anything.
/// </para>
///
/// <para>
/// The places: a certificate (<c>Area.GrantAsync</c>, <c>Area.LevelOfAsync</c>), a holder of a role (<c>Roles.AddHolderAsync</c>), a link put
/// into an account (<c>Roles.RedeemInviteAsync</c>), a new link (<c>Roles.CreateInviteAsync</c>), somebody who introduces themselves through
/// a link (<c>Chat.LinkPersonAsync</c>), the roles a form gives (<c>Form.Members</c>), a submission brought back (<c>Form.HideAsync</c>), and
/// entering itself, also of a whole group (<c>Entry.Enter.cs</c>, <c>Entry.Group.cs</c>). GroupEnterChecks tries each of them, and pairs of them at the same moment.
/// </para>
/// </summary>
internal sealed class EntryGate
{
    /// <summary>What an app that does not know descriptions shows as it is: a sentence, no code word.</summary>
    internal const string Sentence = "Ta grupa najpierw zadaje kilka pytań. Otwórz link w przeglądarce albo zaktualizuj aplikację.";
    internal const string Code = "needsEntry";

    internal static readonly Entry.Refusal Needs = new(Code, Sentence);

    private static readonly Entry.Refusal OldLink = new("oldLink",
        "Do tej roli prowadzi link, który nikogo o nic nie pyta. Najpierw go wycofaj i zrób nowy.");

    /// <summary>With this role a whole group is in another one. It can be given to a person with an account, and in no other way.</summary>
    internal static readonly Entry.Refusal Behind = new("behindGroup",
        "Z tą rolą grupa weszła do innej grupy. Można ją dać tylko osobie z kontem: nie linkiem i nie innej roli.");

    /// <summary>
    /// A role that opens a protected part goes to persons only: behind another role stand people the description says nothing about, and behind
    /// the role of a whole group all who lead that group, now and later.
    /// </summary>
    internal static readonly Entry.Refusal PartStays = new("partStays",
        "Ta rola otwiera chronioną część grupy. Można ją dać osobie, ale nie innej roli ani grupie — opis wejścia mówi, kto czyta tę część.");

    /// <summary>To whoever wants to give the key alone (<c>Area.GuestAsync</c>) of a group that asks, or of a protected part.</summary>
    internal static readonly Entry.Refusal KeepsKey = new("keepsKey",
        "Ta grupa mówi każdemu, kto ją czyta, dlatego nie daje swojego klucza klasie. Przenieś świat do innej grupy.");

    /// <summary>A group with a published description, or a protected part of any group: its key goes to nobody who does not belong there.</summary>
    internal static async Task<bool> KeepsItsKeyAsync(SqlConnection connection, SqlTransaction tx, Guid area, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN EXISTS (SELECT 1 FROM app.group_entry WHERE area_id = @area AND version > 0)
                          OR EXISTS (SELECT 1 FROM app.group_part WHERE area_id = @area) THEN 1 ELSE 0 END;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    private readonly SqlConnection _connection;
    private readonly SqlTransaction _tx;
    private readonly Dictionary<Guid, There> _before = [];
    private readonly Dictionary<Guid, HashSet<(Guid Part, Guid Role, bool Brought)>> _behindParts = [];

    /// <summary>
    /// Who is in a group at one moment. <c>Who</c>: everybody without an entry. <c>Persons</c>: every person who takes part, with an entry or
    /// without; <c>Accounts</c>: whose accounts they are. <c>Behind</c>: those of <c>Who</c> who are there only behind the role of a group.
    /// </summary>
    private sealed record There(HashSet<(string Kind, Guid Id)> Who, HashSet<Guid> Persons, HashSet<(Guid Person, Guid Account)> Accounts, HashSet<Guid> Behind);

    /// <summary>The group a refusal of <see cref="RefusalAsync"/> is about.</summary>
    internal Guid? RefusedBy { get; private set; }

    private EntryGate(SqlConnection connection, SqlTransaction tx) { _connection = connection; _tx = tx; }

    /// <summary>From here to the end of the transaction nobody else gives access to anything. <c>false</c>: no group describes its entry.</summary>
    internal static async Task<bool> LockAsync(SqlConnection connection, SqlTransaction tx, CancellationToken ct, bool always = false)
    {
        if (!await Schema.EntriesAsync(connection, ct, tx)) return false;
        await using var cmd = new SqlCommand($"""
            IF {(always ? "1 = 1" : "EXISTS (SELECT 1 FROM app.group_entry WHERE version > 0)")}
            BEGIN
                DECLARE @got int;
                EXEC @got = sp_getapplock @Resource = N'group-entry', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 20000;
                IF @got < 0 THROW 51701, N'Somebody else is changing who belongs to the groups.', 1;
                SELECT 1;
            END
            """, connection, tx);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>
    /// Who takes part now in the described groups this step can touch: <paramref name="area"/>, and every group the
    /// <paramref name="roles"/> reach. <c>null</c>: none, and nothing has to be asked afterwards.
    /// </summary>
    internal static async Task<EntryGate?> WatchAsync(
        SqlConnection connection, SqlTransaction tx, Guid? area, IReadOnlyCollection<Guid> roles, CancellationToken ct)
    {
        if (!await LockAsync(connection, tx, ct)) return null;
        var groups = await DescribedAsync(connection, tx, area, roles, ct);
        if (groups.Count == 0) return null;
        var gate = new EntryGate(connection, tx);
        foreach (var group in groups)
        {
            gate._before[group] = await ThereAsync(connection, tx, group, null, ct);
            gate._behindParts[group] = await PartRolesAsync(connection, tx, group, ct);
        }
        return gate;
    }

    /// <summary>What stands in the way of the rows just written — <c>null</c>: nothing. Entries that waited to be let in are let in by this.</summary>
    internal async Task<Entry.Refusal?> RefusalAsync(CancellationToken ct)
    {
        Entry.Refusal? link = null;
        foreach (var (group, before) in _before)
        {
            /* First: it lets in whoever waited, and a group that is let in must not open a part either. */
            var after = await ThereAsync(_connection, _tx, group, DateTimeOffset.UtcNow, ct);
            if ((await PartRolesAsync(_connection, _tx, group, ct)).Any(r => !_behindParts[group].Contains(r))) { RefusedBy = group; return PartStays; }
            /* A person who was there already, now in one more account: that is one more human being. */
            if (after.Accounts.Any(a => before.Persons.Contains(a.Person) && !before.Accounts.Contains(a))) { RefusedBy = group; return Needs; }
            foreach (var who in after.Who)
            {
                if (before.Who.Contains(who)) continue;
                RefusedBy = group;
                if (after.Behind.Contains(who.Id)) return Behind;
                if (who.Kind != "link") return Needs;
                link = OldLink;
            }
        }
        return link;
    }

    /// <summary>Rolled back and answered, if somebody would get in past the description.</summary>
    internal static async Task<bool> RefusedAsync(HttpContext ctx, EntryGate? gate, SqlTransaction tx)
    {
        if (gate is null || await gate.RefusalAsync(ctx.RequestAborted) is not { } no) return false;
        await tx.RollbackAsync(ctx.RequestAborted);
        await no.WriteAsync(ctx);
        return true;
    }

    /// <summary>
    /// The roles that open a protected part of the group and are no persons, without those the description names. The role of a link is none of
    /// them: whoever takes the link is a person, and the overview counts the link itself. <c>Brought</c>: with this role a whole group is in; then
    /// it opens no part whatever the description names, neither when the group comes in (Entry.Group.cs) nor afterwards. A person who leads that
    /// group may still read a part, by a right of their own.
    /// </summary>
    private static async Task<HashSet<(Guid Part, Guid Role, bool Brought)>> PartRolesAsync(SqlConnection connection, SqlTransaction tx, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            CREATE TABLE #opens (part uniqueidentifier NOT NULL, id uniqueidentifier NOT NULL, PRIMARY KEY (part, id));
            INSERT INTO #opens (part, id) SELECT DISTINCT x.area_id, x.role_id FROM ({Entry.DirectReaders("SELECT area_id FROM app.group_part WHERE group_id = @group")}) x;
            WHILE 1 = 1
            BEGIN
                INSERT INTO #opens (part, id)
                SELECT DISTINCT o.part, e.from_role_id
                  FROM #opens o
                  JOIN app.role_edge e ON e.to_role_id = o.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
                 WHERE NOT EXISTS (SELECT 1 FROM #opens h WHERE h.part = o.part AND h.id = e.from_role_id);
                IF @@ROWCOUNT = 0 BREAK;
            END
            SELECT o.part, o.id, 0 FROM #opens o JOIN app.role r ON r.id = o.id
             WHERE r.kind NOT IN (N'person', N'account') AND NOT EXISTS (SELECT 1 FROM app.invitation i WHERE i.role_id = r.id AND i.purpose = N'area-link')
            UNION ALL
            SELECT DISTINCT o.part, o.id, 1 FROM #opens o JOIN app.group_person g ON g.role_id = o.id
             WHERE g.area_id = @group AND g.group_id IS NOT NULL AND g.through_id IS NULL AND g.ended_at IS NULL AND g.let_in_at IS NOT NULL;
            DROP TABLE #opens;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var open = new HashSet<(Guid Part, Guid Role, bool Brought)>();
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
            while (await reader.ReadAsync(ct)) open.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetInt32(2) == 1));
        if (open.Count > 0 && await Entry.NewestAsync(connection, group, ct, tx) is { } doc)
            open.RemoveWhere(o => !o.Brought && doc.Parts.FirstOrDefault(p => p.AreaId == o.Part)?.Readers.Contains(o.Role) == true);
        return open;
    }

    /* -- Which groups --------------------------------------------------------------------------------------------- */

    /// <summary>The described groups among <paramref name="area"/> and what the roles reach, themselves or through roles they hold. A protected part leads to its group.</summary>
    private static async Task<List<Guid>> DescribedAsync(
        SqlConnection connection, SqlTransaction? tx, Guid? area, IReadOnlyCollection<Guid> roles, CancellationToken ct) =>
        await ReachedAsync(connection, tx, area, roles, "EXISTS (SELECT 1 FROM app.group_entry g WHERE g.area_id = x.id AND g.version > 0)", ct);

    private static async Task<List<Guid>> ReachedAsync(
        SqlConnection connection, SqlTransaction? tx, Guid? area, IReadOnlyCollection<Guid> roles, string which, CancellationToken ct)
    {
        var seeds = roles.Distinct().ToList();
        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            CREATE TABLE #down (id uniqueidentifier NOT NULL PRIMARY KEY);
            {(seeds.Count == 0 ? "" : $"INSERT INTO #down (id) SELECT r.id FROM app.role r WHERE r.revoked_at IS NULL AND r.id IN ({string.Join(", ", seeds.Select((_, i) => $"@r{i}"))});")}
            WHILE 1 = 1
            BEGIN
                INSERT INTO #down (id)
                SELECT DISTINCT e.to_role_id
                  FROM #down d
                  JOIN app.role_edge e ON e.from_role_id = d.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
                 WHERE NOT EXISTS (SELECT 1 FROM #down h WHERE h.id = e.to_role_id);
                IF @@ROWCOUNT = 0 BREAK;
            END
            CREATE TABLE #at (id uniqueidentifier NOT NULL PRIMARY KEY);
            INSERT INTO #at (id)
            SELECT @area WHERE @area IS NOT NULL
            UNION
            SELECT c.scope_id FROM app.certificate c JOIN #down d ON d.id = c.subject_role_id
             WHERE c.scope_kind = N'area' AND c.revoked_at IS NULL AND c.expires_at > @now;
            SELECT x.id FROM (SELECT id FROM #at UNION SELECT p.group_id FROM app.group_part p JOIN #at a ON a.id = p.area_id) x
             WHERE {which};
            DROP TABLE #at; DROP TABLE #down;
            """, connection, tx);
        cmd.Parameters.Add("@area", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)area ?? DBNull.Value;
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < seeds.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", seeds[i]);
        var found = new List<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
        return found;
    }

    /// <summary>
    /// The groups whose questions come first for whoever gets this role: described ones, and with <paramref name="soon"/> also the ones that
    /// have protected parts and are not described yet. Only where the role takes part; a role that leads is not asked.
    /// </summary>
    internal static async Task<List<Guid>> AskingAsync(SqlConnection connection, SqlTransaction? tx, Guid role, bool soon, CancellationToken ct)
    {
        return (await AskingAsync(connection, tx, [role], soon, ct)).GetValueOrDefault(role) ?? [];
    }

    /// <summary>The same for many roles at once: each group is looked at one time, however many of them lead there. Without an entry: none.</summary>
    internal static async Task<Dictionary<Guid, List<Guid>>> AskingAsync(
        SqlConnection connection, SqlTransaction? tx, IReadOnlyCollection<Guid> roles, bool soon, CancellationToken ct)
    {
        var asking = new Dictionary<Guid, List<Guid>>();
        if (roles.Count == 0 || !await Schema.EntriesAsync(connection, ct, tx)) return asking;
        await using (var any = new SqlCommand($"SELECT TOP 1 1 FROM app.group_entry {(soon ? "" : "WHERE version > 0")};", connection, tx))
            if (await any.ExecuteScalarAsync(ct) is null) return asking;
        var groups = new HashSet<Guid>();
        foreach (var chunk in roles.Distinct().Chunk(500))
            groups.UnionWith(await ReachedAsync(connection, tx, null, chunk,
                soon ? "EXISTS (SELECT 1 FROM app.group_entry g WHERE g.area_id = x.id)" : "EXISTS (SELECT 1 FROM app.group_entry g WHERE g.area_id = x.id AND g.version > 0)", ct));
        var wanted = roles.ToHashSet();
        foreach (var group in groups)
        {
            await using var cmd = new SqlCommand(Walk(await NamedAsync(connection, tx, group, ct), out var named) + """
                SELECT id FROM #part WHERE led = 0;
                DROP TABLE #part; DROP TABLE #free; DROP TABLE #led;
                """, connection, tx);
            Bind(cmd, group, named);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var role = reader.GetGuid(0);
                if (!wanted.Contains(role)) continue;
                if (!asking.TryGetValue(role, out var list)) asking[role] = list = [];
                list.Add(group);
            }
        }
        return asking;
    }

    /// <summary>What whoever is not an administrator is told who would let somebody in without the questions.</summary>
    internal static readonly Entry.Refusal AdminOnly = new("adminOnly",
        "Do tej grupy wchodzi się przez pytania. Bez nich może tu kogoś wpuścić tylko administrator grupy.");

    /// <summary>
    /// Does this role lead a described group, or help to, where none of <paramref name="mine"/> is an administrator? Whoever gets it is not
    /// asked anything (<c>#free</c>), so only an administrator gives it: to a further holder, by a link or by a form.
    /// </summary>
    internal static async Task<bool> PastQuestionsAsync(SqlConnection connection, SqlTransaction? tx, IReadOnlySet<Guid> mine, Guid role, CancellationToken ct)
    {
        if (!await Schema.EntriesAsync(connection, ct, tx)) return false;
        foreach (var group in await DescribedAsync(connection, tx, null, [role], ct))
        {
            if (await StandsAsync(connection, tx, role, group, ct) != Standing.Leads) continue;
            await using var cmd = new SqlCommand("""
                SELECT subject_role_id FROM app.certificate
                 WHERE scope_kind = N'area' AND scope_id = @group AND capability = N'admin' AND revoked_at IS NULL AND expires_at > @now;
                """, connection, tx);
            cmd.Parameters.AddWithValue("@group", group);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            var leads = false;
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) leads |= mine.Contains(reader.GetGuid(0));
            if (!leads) return true;
        }
        return false;
    }

    /// <summary>How a role stands to a group now.</summary>
    internal enum Standing { Out, Takes, Leads }

    internal static async Task<Standing> StandsAsync(SqlConnection connection, SqlTransaction? tx, Guid role, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(Walk(await NamedAsync(connection, tx, group, ct), out var named) + """
            SELECT CASE WHEN EXISTS (SELECT 1 FROM #free WHERE id = @role) THEN 2 WHEN EXISTS (SELECT 1 FROM #part WHERE id = @role) THEN 1 ELSE 0 END;
            DROP TABLE #part; DROP TABLE #free; DROP TABLE #led;
            """, connection, tx);
        Bind(cmd, group, named);
        cmd.Parameters.AddWithValue("@role", role);
        return (Standing)(int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    /// <summary>The persons who lead the group or help to, by a role the description does not give. They came without the questions.</summary>
    internal static async Task<HashSet<Guid>> LeadingAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(Walk(await NamedAsync(connection, null, group, ct), out var named) + """
            SELECT f.id FROM #free f JOIN app.role r ON r.id = f.id AND r.kind = N'person';
            DROP TABLE #part; DROP TABLE #free; DROP TABLE #led;
            """, connection);
        Bind(cmd, group, named);
        var persons = new HashSet<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) persons.Add(reader.GetGuid(0));
        return persons;
    }

    internal static async Task<bool> ReachesAsync(SqlConnection connection, SqlTransaction? tx, Guid role, Guid group, CancellationToken ct) =>
        await StandsAsync(connection, tx, role, group, ct) != Standing.Out;

    /// <summary>The roles this person holds that lead into the group and nowhere else, and that somebody else holds as well.</summary>
    internal static async Task<List<Guid>> OnlyWaysAsync(SqlConnection connection, SqlTransaction tx, Guid person, Guid group, CancellationToken ct)
    {
        var held = new List<Guid>();
        await using (var cmd = new SqlCommand($"""
            SELECT DISTINCT e.to_role_id FROM app.role_edge e JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
             WHERE e.from_role_id = @person AND {RoleEdges.Live("e")}
               AND EXISTS (SELECT 1 FROM app.role_edge o WHERE o.to_role_id = e.to_role_id AND o.from_role_id <> @person AND o.edge_kind = N'holds' AND {RoleEdges.Live("o")});
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@person", person);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) held.Add(reader.GetGuid(0));
        }
        var ways = new List<Guid>();
        foreach (var role in held)
        {
            var reached = await ReachedAsync(connection, tx, null, [role], "1 = 1", ct);
            var parts = (await Entry.PartsAsync(connection, group, ct, tx)).Select(p => p.AreaId).ToHashSet();
            if (reached.Contains(group) && reached.All(a => a == group || parts.Contains(a))) ways.Add(role);
        }
        return ways;
    }

    /* -- What a group has in another one ----------------------------------------------------------------------------- */

    /// <summary>
    /// What happens in the group when the role leaves it with which another group is there. <c>Entries</c>: the roles of links it holds because it
    /// entered by them: that is the entry itself. <c>Ends</c>: roles nobody else has, whose right in the group ends. <c>More</c>: something ends
    /// that the others who take part do not have. <c>Stays</c>: it goes on reading the group through one of its other roles.
    /// <c>Reads</c>: it reads the group now, by whatever way.
    /// </summary>
    internal sealed record Leaving(IReadOnlyList<Guid> Entries, IReadOnlyList<Guid> Ends, bool More, bool Stays, bool Reads);

    /// <summary>
    /// NO OTHER ROLE IS EVER TAKEN AWAY FROM A GROUP THAT LEAVES. What its role holds besides may open something else that is none of this group's
    /// business, so only the right in this group can end, and only that of a role which nobody else has: no person, no other role, no valid link,
    /// no personal link; and not of a role the description names. Everything else stays as it is and is said, before and after, on both sides.
    ///
    /// <para>
    /// The one role that is let go is that of the link the group came by, for it is nothing but the way in. If it opens something else as well, it
    /// is a role like any other. All roles are looked at in one go, however many groups are there.
    /// </para>
    /// </summary>
    internal static async Task<Dictionary<Guid, Leaving>> LeavingAsync(
        SqlConnection connection, SqlTransaction? tx, IReadOnlyCollection<Guid> roles, Guid group, CancellationToken ct)
    {
        var found = new Dictionary<Guid, Leaving>();
        if (roles.Count == 0) return found;
        var named = await NamedAsync(connection, tx, group, ct);
        foreach (var chunk in roles.Distinct().Chunk(500))
        {
            var asked = string.Join(", ", chunk.Select((_, i) => $"@r{i}"));
            var direct = new List<(Guid Holder, Guid Role, bool Person, bool Entry, bool Shared)>();
            var behind = new List<(Guid First, Guid Role)>();
            var opens = new List<(Guid Role, bool Here, bool More)>();
            await using var cmd = new SqlCommand($"""
                SET NOCOUNT ON;
                CREATE TABLE #first (holder uniqueidentifier NOT NULL, id uniqueidentifier NOT NULL, kind nvarchar(16) NOT NULL, PRIMARY KEY (holder, id));
                INSERT INTO #first (holder, id, kind)
                SELECT DISTINCT e.from_role_id, r.id, r.kind FROM app.role_edge e JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
                 WHERE e.from_role_id IN ({asked}) AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")};
                CREATE TABLE #way (first uniqueidentifier NOT NULL, id uniqueidentifier NOT NULL, PRIMARY KEY (first, id));
                INSERT INTO #way (first, id) SELECT DISTINCT id, id FROM #first;
                WHILE 1 = 1
                BEGIN
                    INSERT INTO #way (first, id)
                    SELECT DISTINCT w.first, e.to_role_id
                      FROM #way w
                      JOIN app.role_edge e ON e.from_role_id = w.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                      JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
                     WHERE NOT EXISTS (SELECT 1 FROM #way h WHERE h.first = w.first AND h.id = e.to_role_id);
                    IF @@ROWCOUNT = 0 BREAK;
                END

                SELECT f.holder, f.id, CASE WHEN f.kind IN (N'person', N'account') THEN 1 ELSE 0 END,
                       CASE WHEN EXISTS (SELECT 1 FROM app.invitation i JOIN app.invitation_redemption d ON d.invitation_id = i.id AND d.role_id = f.holder
                                          WHERE i.role_id = f.id AND i.purpose = N'area-link') THEN 1 ELSE 0 END,
                       CASE WHEN EXISTS (SELECT 1 FROM app.role_edge o JOIN app.role w ON w.id = o.from_role_id AND w.revoked_at IS NULL
                                          WHERE o.to_role_id = f.id AND o.from_role_id <> f.holder AND o.edge_kind = N'holds' AND {RoleEdges.Live("o")}
                                            /* The role of a link that is over and that nobody ever took is nobody. */
                                            AND NOT (EXISTS (SELECT 1 FROM app.invitation i WHERE i.role_id = w.id AND i.purpose = N'area-link')
                                                     AND NOT EXISTS (SELECT 1 FROM app.invitation i WHERE i.role_id = w.id AND i.purpose = N'area-link' AND {HeldLinks.Valid})
                                                     AND NOT EXISTS (SELECT 1 FROM app.role_edge u WHERE u.to_role_id = w.id AND u.edge_kind = N'holds' AND {RoleEdges.Live("u")})))
                              OR EXISTS (SELECT 1 FROM app.invitation i WHERE i.role_id = f.id AND i.purpose = N'area-link' AND {HeldLinks.Valid})
                              OR EXISTS (SELECT 1 FROM app.access_role ar JOIN app.access s ON s.id = ar.access_id WHERE ar.role_id = f.id AND {Stands} AND {Audience.LiveSeat("s")})
                            THEN 1 ELSE 0 END
                  FROM #first f;
                SELECT first, id FROM #way;
                SELECT c.subject_role_id, CASE WHEN c.scope_id = @group OR p.area_id IS NOT NULL THEN 1 ELSE 0 END, CASE WHEN c.capability <> N'read' THEN 1 ELSE 0 END
                  FROM app.certificate c LEFT JOIN app.group_part p ON p.area_id = c.scope_id AND p.group_id = @group
                 WHERE c.scope_kind = N'area' AND c.revoked_at IS NULL AND c.expires_at > @now
                   AND (c.subject_role_id IN ({asked}) OR c.subject_role_id IN (SELECT id FROM #way));
                DROP TABLE #way; DROP TABLE #first;
                """, connection, tx);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@r{i}", chunk[i]);
            cmd.Parameters.AddWithValue("@group", group);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using (var reader = await cmd.ExecuteReaderAsync(ct))
            {
                while (await reader.ReadAsync(ct)) direct.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetInt32(2) == 1, reader.GetInt32(3) == 1, reader.GetInt32(4) == 1));
                await reader.NextResultAsync(ct);
                while (await reader.ReadAsync(ct)) behind.Add((reader.GetGuid(0), reader.GetGuid(1)));
                await reader.NextResultAsync(ct);
                while (await reader.ReadAsync(ct)) opens.Add((reader.GetGuid(0), reader.GetInt32(1) == 1, reader.GetInt32(2) == 1));
            }

            var way = behind.ToLookup(b => b.First, b => b.Role);
            var here = opens.Where(o => o.Here).Select(o => o.Role).ToHashSet();
            var strong = opens.Where(o => o is { Here: true, More: true }).Select(o => o.Role).ToHashSet();
            var elsewhere = opens.Where(o => !o.Here).Select(o => o.Role).ToHashSet();
            foreach (var role in chunk)
            {
                var held = direct.Where(d => d.Holder == role).ToList();
                /* Nothing behind the link but this group: letting it go takes nothing else away. */
                var entries = held.Where(d => d is { Entry: true, Person: false } && way[d.Role].All(r => !elsewhere.Contains(r) && (r == d.Role || here.Contains(r)))).Select(d => d.Role).ToList();
                var rest = held.Where(d => !entries.Contains(d.Role)).ToList();
                var ends = rest.Where(d => d is { Person: false, Shared: false } && here.Contains(d.Role) && !named.Contains(d.Role)).Select(d => d.Role).ToList();
                found[role] = new(entries, ends,
                    More: strong.Contains(role) || ends.Count > 0,
                    Stays: rest.SelectMany(d => way[d.Role]).Any(r => r != role && here.Contains(r) && !ends.Contains(r)),
                    Reads: here.Contains(role) || held.SelectMany(d => way[d.Role]).Any(here.Contains));
            }
        }
        return found;
    }

    /// <summary>
    /// A group leaves (<see cref="LeavingAsync"/>): the link it came by, the certificates and keys of its role in the group and its parts, and those
    /// of the roles nobody else has. So leaving never waits for somebody else. One thing stops it (<c>false</c>): nobody would be left who leads the
    /// group it leaves.
    /// </summary>
    internal static async Task<bool> EndWaysAsync(SqlConnection connection, SqlTransaction tx, Guid role, Guid group, DateTimeOffset now, CancellationToken ct)
    {
        async Task<bool> LedAsync() => (await Area.LeadingAsync(connection, tx, group, now, ct)).ContainsValue(true);
        var led = await LedAsync();
        var leaving = (await LeavingAsync(connection, tx, [role], group, ct))[role];
        foreach (var link in leaving.Entries) await DropHeldAsync(connection, tx, role, link, now, ct);
        var places = (await Entry.PartsAsync(connection, group, ct, tx)).Select(p => p.AreaId).Prepend(group).ToList();
        foreach (var one in leaving.Ends.Prepend(role))
            foreach (var place in places)
            {
                await using var own = new SqlCommand("""
                    UPDATE app.certificate SET revoked_at = @now WHERE scope_kind = N'area' AND scope_id = @place AND subject_role_id = @role AND revoked_at IS NULL;
                    UPDATE app.key_grant SET destroyed_at = @now WHERE key_kind = N'epoch' AND key_ref = @place AND role_id = @role AND destroyed_at IS NULL;
                    """, connection, tx);
                own.Parameters.AddWithValue("@role", one);
                own.Parameters.AddWithValue("@place", place);
                own.Parameters.AddWithValue("@now", now);
                await own.ExecuteNonQueryAsync(ct);
            }
        return !led || await LedAsync();
    }

    /// <summary>One role no longer holds the other, and has its keys no more.</summary>
    internal static async Task DropHeldAsync(SqlConnection connection, SqlTransaction tx, Guid holder, Guid role, DateTimeOffset now, CancellationToken ct)
    {
        await using var drop = new SqlCommand("""
            UPDATE app.role_edge SET revoked_at = @now WHERE from_role_id = @who AND to_role_id = @role AND revoked_at IS NULL;
            UPDATE app.key_grant SET destroyed_at = @now
             WHERE role_id = @who AND key_ref = @role AND key_kind IN (N'role', N'role_sign') AND destroyed_at IS NULL;
            """, connection, tx);
        drop.Parameters.AddWithValue("@who", holder);
        drop.Parameters.AddWithValue("@role", role);
        drop.Parameters.AddWithValue("@now", now);
        await drop.ExecuteNonQueryAsync(ct);
    }

    /* -- Who takes part -------------------------------------------------------------------------------------------- */

    /// <summary>The roles the descriptions name, every version: whoever enters gets one of them, also if it may write.</summary>
    private static Task<IReadOnlyList<Guid>> NamedAsync(SqlConnection connection, SqlTransaction? tx, Guid group, CancellationToken ct) =>
        Entry.NamedRolesAsync(connection, group, ct, tx);

    private static string Live(string e) => $"{e}.area_id = @group AND {e}.ended_at IS NULL AND {e}.through_id IS NULL";

    /// <summary>
    /// SQL: whoever holds this role is not looked for behind it. The entry of a whole group stands only for those who lead that group: as soon
    /// as the role does not lead it any more, whoever holds it is somebody who takes part without an entry. So nobody brings their members in
    /// by lowering the role they entered with.
    /// </summary>
    private static string Stops(string r) => $"""
        CASE WHEN EXISTS (SELECT 1 FROM app.group_person g WHERE g.role_id = {r}.id AND {Live("g")}
                             AND (g.group_id IS NULL OR {Entry.LeadsSql("g.role_id", "g.group_id")})) THEN 1 ELSE 0 END
        """;

    /// <summary>
    /// SQL: somebody who comes in with a group (<c>#led</c>). <c>step</c> 0: the role the group entered with; 1: a role that belongs to a link and
    /// holds it, because somebody took that link into their account; 2: a person who holds one of these. Nobody else is one of those who lead
    /// the group: not another role with all who hold it, not a personal link, not whoever finds a link.
    /// </summary>
    private static string Led() => $"""
        INSERT INTO #led (id, kind, step)
        SELECT DISTINCT r.id, r.kind, 1 FROM #led l
          JOIN app.role_edge e ON e.to_role_id = l.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
          JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
         WHERE l.step = 0 AND r.kind NOT IN (N'person', N'account') AND EXISTS (SELECT 1 FROM app.invitation i WHERE i.role_id = r.id AND i.purpose = N'area-link')
           AND NOT EXISTS (SELECT 1 FROM #led h WHERE h.id = r.id);
        INSERT INTO #led (id, kind, step)
        SELECT DISTINCT r.id, r.kind, 2 FROM #led l
          JOIN app.role_edge e ON e.to_role_id = l.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
          JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL AND r.kind = N'person'
         WHERE l.step < 2 AND NOT EXISTS (SELECT 1 FROM #led h WHERE h.id = r.id);
        """;

    private const string LedTable = "CREATE TABLE #led (id uniqueidentifier NOT NULL PRIMARY KEY, kind nvarchar(16) NOT NULL, step int NOT NULL);";

    /// <summary>
    /// How many persons would come in with this role if a group entered with it now — <c>null</c>: not only persons would. A link that nobody has
    /// to answer anything for leads to it, a personal link has it, or another role.
    /// </summary>
    internal static async Task<int?> LedByAsync(SqlConnection connection, SqlTransaction? tx, Guid role, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            {LedTable}
            INSERT INTO #led (id, kind, step) SELECT r.id, r.kind, 0 FROM app.role r WHERE r.id = @role AND r.revoked_at IS NULL;
            {Led()}
            SELECT CASE WHEN EXISTS (SELECT 1 FROM #led l JOIN app.role_edge e ON e.to_role_id = l.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                                       JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
                                      WHERE NOT (l.kind = N'person' AND r.kind = N'account') AND NOT EXISTS (SELECT 1 FROM #led h WHERE h.id = r.id))
                          OR EXISTS (SELECT 1 FROM app.invitation i JOIN #led l ON l.id = i.role_id
                                      WHERE i.purpose = N'area-link' AND i.asks_at IS NULL AND {HeldLinks.Valid})
                          OR EXISTS (SELECT 1 FROM app.access_role ar JOIN #led l ON l.id = ar.role_id JOIN app.access s ON s.id = ar.access_id WHERE {Audience.LiveSeat("s")})
                        THEN NULL ELSE (SELECT COUNT(*) FROM #led WHERE step = 2) END;
            DROP TABLE #led;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@role", role);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        return await cmd.ExecuteScalarAsync(ct) as int?;
    }

    /// <summary>
    /// Which of these roles, each of a link, hold a role with which a group is in another one. Such a link makes somebody lead the group, and so
    /// be there too: only a person with an account can take it, and by itself it opens nothing. <paramref name="there"/>: not while that group waits.
    /// </summary>
    internal static async Task<HashSet<Guid>> NeedAccountAsync(SqlConnection connection, SqlTransaction? tx, IReadOnlyCollection<Guid> linkRoles, CancellationToken ct, bool there = false)
    {
        var found = new HashSet<Guid>();
        if (linkRoles.Count == 0 || !await Schema.EntriesAsync(connection, ct, tx)) return found;
        foreach (var chunk in linkRoles.Distinct().Chunk(500))
        {
            await using var cmd = new SqlCommand($"""
                SELECT DISTINCT e.from_role_id FROM app.role_edge e JOIN app.group_person g ON g.role_id = e.to_role_id
                 WHERE e.from_role_id IN ({string.Join(", ", chunk.Select((_, i) => $"@r{i}"))}) AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                   AND g.group_id IS NOT NULL AND g.through_id IS NULL AND g.ended_at IS NULL{(there ? " AND g.let_in_at IS NOT NULL" : "")};
                """, connection, tx);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@r{i}", chunk[i]);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
        }
        return found;
    }

    /// <summary>
    /// The work tables. <c>#free</c>: every role that may write, lead or let people in otherwise than through a named role, and everybody who
    /// holds one. <c>#part</c>: every role that takes part and is not free, upwards from the ones with the certificate. <c>stop</c>: it has an
    /// entry itself. Above a person the walk goes on all the same: whoever holds a person reads everything that person reads, and is somebody
    /// else. The account of a person is that person and not counted again (but see <see cref="There"/>). Behind the role of a group with an
    /// entry (<c>#led</c>) the persons who lead it are in with their group; whatever else is behind it takes part without an entry (<c>led</c>).
    /// </summary>
    private static string Walk(IReadOnlyList<Guid> roles, out IReadOnlyList<Guid> named)
    {
        named = roles;
        var names = roles.Count == 0 ? "NULL" : string.Join(", ", roles.Select((_, i) => $"@n{i}"));
        return $"""
            SET NOCOUNT ON;
            CREATE TABLE #free (id uniqueidentifier NOT NULL PRIMARY KEY);
            INSERT INTO #free (id)
            SELECT DISTINCT c.subject_role_id FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
             WHERE c.scope_kind = N'area' AND c.scope_id = @group AND c.revoked_at IS NULL AND c.expires_at > @now
               AND c.capability IN (N'write', N'admin', N'certify') {(roles.Count == 0 ? "" : $"AND c.subject_role_id NOT IN ({names})")};
            WHILE 1 = 1
            BEGIN
                INSERT INTO #free (id)
                SELECT DISTINCT e.from_role_id
                  FROM #free u
                  JOIN app.role_edge e ON e.to_role_id = u.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
                 WHERE NOT EXISTS (SELECT 1 FROM #free h WHERE h.id = e.from_role_id);
                IF @@ROWCOUNT = 0 BREAK;
            END

            CREATE TABLE #part (id uniqueidentifier NOT NULL PRIMARY KEY, kind nvarchar(16) NOT NULL, stop bit NOT NULL, led bit NOT NULL);
            {LedTable}
            INSERT INTO #part (id, kind, stop, led)
            SELECT DISTINCT r.id, r.kind, {Stops("r")}, 0
              FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
             WHERE c.scope_kind = N'area' AND c.scope_id = @group AND c.revoked_at IS NULL AND c.expires_at > @now
               AND NOT EXISTS (SELECT 1 FROM #free f WHERE f.id = r.id);
            WHILE 1 = 1
            BEGIN
                INSERT INTO #part (id, kind, stop, led)
                SELECT x.id, x.kind, {Stops("x")}, x.led FROM (
                SELECT r.id, r.kind, MIN(CAST(u.led AS int)) AS led
                  FROM #part u
                  JOIN app.role_edge e ON e.to_role_id = u.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
                 WHERE (u.stop = 0 OR u.kind = N'person') AND NOT (u.kind = N'person' AND r.kind = N'account')
                   AND NOT EXISTS (SELECT 1 FROM #free f WHERE f.id = r.id)
                   AND NOT EXISTS (SELECT 1 FROM #part h WHERE h.id = r.id)
                 GROUP BY r.id, r.kind) x;
                IF @@ROWCOUNT > 0 CONTINUE;

                INSERT INTO #led (id, kind, step)
                SELECT p.id, p.kind, 0 FROM #part p
                 WHERE p.stop = 1 AND EXISTS (SELECT 1 FROM app.group_person g WHERE g.role_id = p.id AND g.group_id IS NOT NULL AND {Live("g")})
                   AND NOT EXISTS (SELECT 1 FROM #led h WHERE h.id = p.id);
                IF @@ROWCOUNT = 0 BREAK;
                {Led()}
                INSERT INTO #part (id, kind, stop, led)
                SELECT DISTINCT r.id, r.kind, {Stops("r")}, 1
                  FROM #led l
                  JOIN app.role_edge e ON e.to_role_id = l.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
                 WHERE NOT (l.kind = N'person' AND r.kind = N'account')
                   AND NOT EXISTS (SELECT 1 FROM #led h WHERE h.id = r.id)
                   AND NOT EXISTS (SELECT 1 FROM #free f WHERE f.id = r.id)
                   AND NOT EXISTS (SELECT 1 FROM #part h WHERE h.id = r.id);
            END

            """;
    }

    private static void Bind(SqlCommand cmd, Guid group, IReadOnlyList<Guid> named)
    {
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < named.Count; i++) cmd.Parameters.AddWithValue($"@n{i}", named[i]);
    }

    /// <summary>
    /// SQL: the roles that a personal link or a link may not have: whatever takes part without an entry, a person also with one, and everybody
    /// who is in with a group, its role first (<c>led</c>: behind a group).
    /// </summary>
    private const string Open = """
        (SELECT id, CAST(led AS int) AS led FROM #part WHERE stop = 0 OR kind = N'person'
         UNION ALL
         SELECT l.id, 1 FROM #led l WHERE NOT EXISTS (SELECT 1 FROM #part p WHERE p.id = l.id AND (p.stop = 0 OR p.kind = N'person')))
        """;

    /// <summary>SQL: the place has this role now — given to it, or by a form whose answers still stand.</summary>
    private const string Stands = """
        (ar.module_id IS NULL OR EXISTS (SELECT 1 FROM app.registration g WHERE g.access_id = ar.access_id AND g.part_id = ar.module_id
                                            AND g.withdrawn_at IS NULL AND g.is_hidden = 0))
        """;

    /// <summary>SQL: the personal links that read the group through a role of <c>#part</c>, or by the key of the group itself.</summary>
    private static readonly string Places = $"""
        SELECT ar.access_id FROM app.access_role ar JOIN {Open} p ON p.id = ar.role_id WHERE {Stands}
        UNION
        SELECT k.access_id FROM app.access_grant k WHERE k.area_id = @group
        """;

    /// <summary>
    /// Everybody who takes part and has NO entry: persons, personal links, and links that open the group without asking. With
    /// <paramref name="letIn"/> the entries of whoever reaches the group now are marked as let in.
    /// </summary>
    internal static async Task<HashSet<(string Kind, Guid Id)>> TakingPartAsync(
        SqlConnection connection, SqlTransaction? tx, Guid group, DateTimeOffset? letIn, CancellationToken ct) =>
        (await ThereAsync(connection, tx, group, letIn, ct)).Who;

    private static async Task<There> ThereAsync(SqlConnection connection, SqlTransaction? tx, Guid group, DateTimeOffset? letIn, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(Walk(await NamedAsync(connection, tx, group, ct), out var named) + $"""
            {(letIn is null ? "" : $"""
            UPDATE e SET let_in_at = @now
              FROM app.group_person e
             WHERE {Live("e")} AND e.let_in_at IS NULL
               AND (EXISTS (SELECT 1 FROM #part p WHERE p.id = e.role_id) OR EXISTS (SELECT 1 FROM #free f WHERE f.id = e.role_id)
                    OR e.access_id IN ({Places}));
            """)}
            SELECT N'person' AS kind, p.id, CAST(p.led AS int) AS led FROM #part p WHERE p.stop = 0 AND p.kind IN (N'person', N'account')
               AND NOT (p.led = 1 AND EXISTS (SELECT 1 FROM #led l WHERE l.id = p.id))
            UNION ALL
            SELECT N'place', s.id, CASE WHEN EXISTS (SELECT 1 FROM app.access_role a JOIN #led l ON l.id = a.role_id WHERE a.access_id = s.id)
                                          OR EXISTS (SELECT 1 FROM app.access_role a JOIN #part p ON p.id = a.role_id AND p.led = 1 WHERE a.access_id = s.id) THEN 1 ELSE 0 END
              FROM ({Places}) x JOIN app.access s ON s.id = x.access_id
             WHERE {Audience.LiveSeat("s")}
               AND NOT EXISTS (SELECT 1 FROM app.group_person g WHERE g.access_id = s.id AND {Live("g")})
               AND NOT EXISTS (SELECT 1 FROM app.access_role a JOIN #free f ON f.id = a.role_id WHERE a.access_id = s.id)
               AND NOT EXISTS (SELECT 1 FROM app.access_holder h WHERE h.access_id = s.id AND h.until IS NULL
                                  AND (EXISTS (SELECT 1 FROM #free f WHERE f.id = h.role_id)
                                       OR EXISTS (SELECT 1 FROM app.group_person g WHERE g.role_id = h.role_id AND {Live("g")})))
            UNION ALL
            SELECT N'link', i.id, p.led
              FROM app.invitation i JOIN {Open} p ON p.id = i.role_id
             WHERE i.purpose = N'area-link' AND i.asks_at IS NULL AND {HeldLinks.Valid};
            SELECT p.id, a.id
              FROM #part p
              LEFT JOIN (app.role_edge e JOIN app.role a ON a.id = e.from_role_id AND a.kind = N'account' AND a.revoked_at IS NULL)
                ON e.to_role_id = p.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
             WHERE p.kind = N'person';
            DROP TABLE #part; DROP TABLE #free; DROP TABLE #led;
            """, connection, tx);
        Bind(cmd, group, named);
        var there = new There([], [], [], []);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            there.Who.Add((reader.GetString(0), reader.GetGuid(1)));
            if (reader.GetInt32(2) == 1) there.Behind.Add(reader.GetGuid(1));
        }
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            there.Persons.Add(reader.GetGuid(0));
            if (!reader.IsDBNull(1)) there.Accounts.Add((reader.GetGuid(0), reader.GetGuid(1)));
        }
        return there;
    }

    /// <summary>Every role and every personal link the group is open for now, whether it leads or takes part.</summary>
    internal static async Task<HashSet<Guid>> InsideAsync(SqlConnection connection, SqlTransaction tx, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(Walk(await NamedAsync(connection, tx, group, ct), out var named) + $"""
            SELECT id FROM #free UNION SELECT id FROM #part UNION SELECT id FROM #led
            UNION
            SELECT s.id FROM app.access s
             WHERE {Audience.LiveSeat("s")}
               AND (s.id IN ({Places}) OR EXISTS (SELECT 1 FROM app.access_role ar JOIN #free f ON f.id = ar.role_id WHERE ar.access_id = s.id AND {Stands}));
            DROP TABLE #part; DROP TABLE #free; DROP TABLE #led;
            """, connection, tx);
        Bind(cmd, group, named);
        var inside = new HashSet<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) inside.Add(reader.GetGuid(0));
        return inside;
    }
}
