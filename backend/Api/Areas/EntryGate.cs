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
/// entering itself (<c>Entry.Enter.cs</c>). GroupEnterChecks tries each of them, and pairs of them at the same moment.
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

    /// <summary>A role that opens a protected part goes to persons only: behind another role stand people the description says nothing about.</summary>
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
    private readonly Dictionary<Guid, HashSet<(Guid Part, Guid Role)>> _behindParts = [];

    /// <summary>
    /// Who is in a group at one moment. <c>Who</c>: everybody without an entry. <c>Persons</c>: every person who takes part, with an entry or
    /// without; <c>Accounts</c>: whose accounts they are.
    /// </summary>
    private sealed record There(HashSet<(string Kind, Guid Id)> Who, HashSet<Guid> Persons, HashSet<(Guid Person, Guid Account)> Accounts);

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
            if ((await PartRolesAsync(_connection, _tx, group, ct)).Any(r => !_behindParts[group].Contains(r))) { RefusedBy = group; return PartStays; }
            var after = await ThereAsync(_connection, _tx, group, DateTimeOffset.UtcNow, ct);
            /* A person who was there already, now in one more account: that is one more human being. */
            if (after.Accounts.Any(a => before.Persons.Contains(a.Person) && !before.Accounts.Contains(a))) { RefusedBy = group; return Needs; }
            foreach (var who in after.Who)
            {
                if (before.Who.Contains(who)) continue;
                RefusedBy = group;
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
    /// them: whoever takes the link is a person, and the overview counts the link itself. Also asked when a whole group enters: with a role that
    /// opens a part it does not (Entry.Group.cs).
    /// </summary>
    private static async Task<HashSet<(Guid Part, Guid Role)>> PartRolesAsync(SqlConnection connection, SqlTransaction tx, Guid group, CancellationToken ct)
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
            SELECT o.part, o.id FROM #opens o JOIN app.role r ON r.id = o.id
             WHERE r.kind NOT IN (N'person', N'account') AND NOT EXISTS (SELECT 1 FROM app.invitation i WHERE i.role_id = r.id AND i.purpose = N'area-link');
            DROP TABLE #opens;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var open = new HashSet<(Guid Part, Guid Role)>();
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
            while (await reader.ReadAsync(ct)) open.Add((reader.GetGuid(0), reader.GetGuid(1)));
        if (open.Count > 0 && await Entry.NewestAsync(connection, group, ct, tx) is { } doc)
            open.RemoveWhere(o => doc.Parts.FirstOrDefault(p => p.AreaId == o.Part)?.Readers.Contains(o.Role) == true);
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
                SELECT id FROM #part;
                DROP TABLE #part; DROP TABLE #free;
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
            DROP TABLE #part; DROP TABLE #free;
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
            DROP TABLE #part; DROP TABLE #free;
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

    /* -- Who takes part -------------------------------------------------------------------------------------------- */

    /// <summary>The roles the descriptions name, every version: whoever enters gets one of them, also if it may write.</summary>
    private static Task<IReadOnlyList<Guid>> NamedAsync(SqlConnection connection, SqlTransaction? tx, Guid group, CancellationToken ct) =>
        Entry.NamedRolesAsync(connection, group, ct, tx);

    private static string Live(string e) => $"{e}.area_id = @group AND {e}.ended_at IS NULL AND {e}.through_id IS NULL";

    /// <summary>
    /// The work tables. <c>#free</c>: every role that may write, lead or let people in otherwise than through a named role, and everybody who
    /// holds one. <c>#part</c>: every role that takes part and is not free, upwards from the ones with the certificate. <c>stop</c>: it has an
    /// entry itself. Above a person the walk goes on all the same: whoever holds a person reads everything that person reads, and is somebody
    /// else. Above a group with an entry it ends. The account of a person is that person and not counted again (but see <see cref="There"/>).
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

            CREATE TABLE #part (id uniqueidentifier NOT NULL PRIMARY KEY, kind nvarchar(16) NOT NULL, stop bit NOT NULL);
            INSERT INTO #part (id, kind, stop)
            SELECT DISTINCT r.id, r.kind, CASE WHEN EXISTS (SELECT 1 FROM app.group_person g WHERE g.role_id = r.id AND {Live("g")}) THEN 1 ELSE 0 END
              FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
             WHERE c.scope_kind = N'area' AND c.scope_id = @group AND c.revoked_at IS NULL AND c.expires_at > @now
               AND NOT EXISTS (SELECT 1 FROM #free f WHERE f.id = r.id);
            WHILE 1 = 1
            BEGIN
                INSERT INTO #part (id, kind, stop)
                SELECT DISTINCT r.id, r.kind, CASE WHEN EXISTS (SELECT 1 FROM app.group_person g WHERE g.role_id = r.id AND {Live("g")}) THEN 1 ELSE 0 END
                  FROM #part u
                  JOIN app.role_edge e ON e.to_role_id = u.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
                 WHERE (u.stop = 0 OR u.kind = N'person') AND NOT (u.kind = N'person' AND r.kind = N'account')
                   AND NOT EXISTS (SELECT 1 FROM #free f WHERE f.id = r.id)
                   AND NOT EXISTS (SELECT 1 FROM #part h WHERE h.id = r.id);
                IF @@ROWCOUNT = 0 BREAK;
            END

            """;
    }

    private static void Bind(SqlCommand cmd, Guid group, IReadOnlyList<Guid> named)
    {
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < named.Count; i++) cmd.Parameters.AddWithValue($"@n{i}", named[i]);
    }

    /// <summary>SQL: a role of <c>#part</c> that somebody else may have been given: a person with an entry as well, and no group with one.</summary>
    private const string Open = "(p.stop = 0 OR p.kind = N'person')";

    /// <summary>SQL: the place has this role now — given to it, or by a form whose answers still stand.</summary>
    private const string Stands = """
        (ar.module_id IS NULL OR EXISTS (SELECT 1 FROM app.registration g WHERE g.access_id = ar.access_id AND g.part_id = ar.module_id
                                            AND g.withdrawn_at IS NULL AND g.is_hidden = 0))
        """;

    /// <summary>SQL: the personal links that read the group through a role of <c>#part</c>, or by the key of the group itself.</summary>
    private static readonly string Places = $"""
        SELECT ar.access_id FROM app.access_role ar JOIN #part p ON p.id = ar.role_id AND {Open} WHERE {Stands}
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
            SELECT N'person' AS kind, p.id FROM #part p WHERE p.stop = 0 AND p.kind IN (N'person', N'account')
            UNION ALL
            SELECT N'place', s.id
              FROM ({Places}) x JOIN app.access s ON s.id = x.access_id
             WHERE {Audience.LiveSeat("s")}
               AND NOT EXISTS (SELECT 1 FROM app.group_person g WHERE g.access_id = s.id AND {Live("g")})
               AND NOT EXISTS (SELECT 1 FROM app.access_role a JOIN #free f ON f.id = a.role_id WHERE a.access_id = s.id)
               AND NOT EXISTS (SELECT 1 FROM app.access_holder h WHERE h.access_id = s.id AND h.until IS NULL
                                  AND (EXISTS (SELECT 1 FROM #free f WHERE f.id = h.role_id)
                                       OR EXISTS (SELECT 1 FROM app.group_person g WHERE g.role_id = h.role_id AND {Live("g")})))
            UNION ALL
            SELECT N'link', i.id
              FROM app.invitation i JOIN #part p ON p.id = i.role_id AND {Open}
             WHERE i.purpose = N'area-link' AND i.asks_at IS NULL AND {HeldLinks.Valid};
            SELECT p.id, a.id
              FROM #part p
              LEFT JOIN (app.role_edge e JOIN app.role a ON a.id = e.from_role_id AND a.kind = N'account' AND a.revoked_at IS NULL)
                ON e.to_role_id = p.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
             WHERE p.kind = N'person';
            DROP TABLE #part; DROP TABLE #free;
            """, connection, tx);
        Bind(cmd, group, named);
        var there = new There([], [], []);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) there.Who.Add((reader.GetString(0), reader.GetGuid(1)));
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
            SELECT id FROM #free UNION SELECT id FROM #part
            UNION
            SELECT s.id FROM app.access s
             WHERE {Audience.LiveSeat("s")}
               AND (s.id IN ({Places}) OR EXISTS (SELECT 1 FROM app.access_role ar JOIN #free f ON f.id = ar.role_id WHERE ar.access_id = s.id AND {Stands}));
            DROP TABLE #part; DROP TABLE #free;
            """, connection, tx);
        Bind(cmd, group, named);
        var inside = new HashSet<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) inside.Add(reader.GetGuid(0));
        return inside;
    }
}
