using System.Globalization;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0170 — "NO NEW CONVERSATION WITH THIS PERSON" (documentation/recreatio/AGES-AND-PROTECTION.md, point 12;
/// documentation/PEOPLE-AND-GROUPS.md §24). The one check of the service; every way to a conversation asks here.
///
/// <para>
/// <b>Between accounts, not between roles.</b> A person has several roles and personal links. Which of them belong together is
/// looked up at the moment of the check: a link to the accounts that hold its person, an account to its persons and their links.
/// So a rule made against one of them holds for all, and a rule against a link that nobody holds yet follows to the account once
/// it is bound. A role that SEVERAL accounts hold (an office) is not a person: there is nobody to refuse, and nobody is reached
/// through it - not from one of its members to its links, and not from its links to its members (<see cref="PersonBehindAsync"/>). A personal
/// link that lies in several hands (two parents) belongs to each of them: a rule against it meets whoever uses it.
/// </para>
///
/// <para>
/// <b>Both directions.</b> Whoever made the rule is refused too, and told so plainly (<see cref="MineSaid"/>). The other one gets
/// one answer for every reason (<see cref="Undelivered"/>), after the checks of rights and signature, so that neither the text nor
/// the order of the answers says that there is a rule. The same query runs whether there is one or not.
/// </para>
///
/// <para>
/// <b>Read inside the writing transaction</b> (<c>hold: true</c>): a rule made in the same moment waits for the message, or the
/// message sees the rule. Whoever makes a rule inserts it FIRST and touches the conversation afterwards, the same order as here.
/// </para>
/// </summary>
internal static partial class ContactRules
{
    /// <summary>What the other one hears: always this, whatever the reason.</summary>
    public const string Undelivered = "Wiadomości nie udało się dostarczyć.";
    public const string UndeliveredCode = "undelivered";

    /// <summary>What I hear myself while my own rule stands.</summary>
    public const string MineSaid = "Nie chcesz nowej rozmowy z tą osobą, dlatego to się nie uda. Najpierw cofnij to w ustawieniach konta: „Bez nowych rozmów”.";
    public const string MineCode = "contact-rule";

    public enum Verdict { None, Mine, Theirs }

    /// <summary>What stands between me and one other: my rule, theirs, and since when.</summary>
    public readonly record struct Standing(bool Mine, bool Theirs, DateTimeOffset? Since)
    {
        public bool Any => Mine || Theirs;
        /// <summary>My own rule is named first: it is mine to lift.</summary>
        public Verdict Verdict => Mine ? Verdict.Mine : Theirs ? Verdict.Theirs : Verdict.None;
    }

    /* -- The one question ------------------------------------------------------------------------------------- */

    /// <summary>
    /// SQL: from <c>@party (k, id)</c> - accounts and personal links - everything that belongs to the same human:
    /// <c>@reach (k, id)</c>. A link leads to the accounts that hold it, an account to all links bound to one of its roles. An office is
    /// left out both ways: a role that several accounts hold, unless it is itself a person (one person in two accounts stays one person).
    /// No <c>SET NOCOUNT ON</c> here: it would stay on for the connection, and the caller counts the rows of what it writes next.
    /// </summary>
    private static readonly string Reach = $"""
        DECLARE @reach TABLE (k int NOT NULL, id uniqueidentifier NOT NULL, PRIMARY KEY (k, id) WITH (IGNORE_DUP_KEY = ON));
        INSERT INTO @reach (k, id) SELECT DISTINCT k, id FROM @party;

        DECLARE @hands TABLE (role_id uniqueidentifier NOT NULL, account_id uniqueidentifier NOT NULL, PRIMARY KEY (role_id, account_id) WITH (IGNORE_DUP_KEY = ON));
        DECLARE @bound TABLE (k int NOT NULL, role_id uniqueidentifier NOT NULL, access_id uniqueidentifier NOT NULL, PRIMARY KEY (k, role_id, access_id) WITH (IGNORE_DUP_KEY = ON));

        INSERT INTO @bound (k, role_id, access_id)
        SELECT p.k, h.role_id, p.id FROM @party p JOIN app.access_holder h ON h.access_id = p.id
         WHERE h.until IS NULL OR h.until > SYSDATETIMEOFFSET()
        UNION
        SELECT p.k, g.role_id, p.id FROM @party p JOIN app.registration g ON g.access_id = p.id WHERE g.role_id IS NOT NULL;

        {Hands}
        INSERT INTO @reach (k, id)
        SELECT DISTINCT b.k, x.account_id FROM @bound b JOIN @hands x ON x.role_id = b.role_id WHERE {NoOffice};

        DECLARE @held TABLE (k int NOT NULL, id uniqueidentifier NOT NULL, PRIMARY KEY (k, id));
        WITH down (k, id, depth) AS (
            SELECT x.k, a.person_role_id, 0 FROM @reach x JOIN app.account a ON a.id = x.id WHERE a.person_role_id IS NOT NULL
            UNION ALL
            SELECT d.k, e.to_role_id, d.depth + 1
              FROM down d JOIN app.role_edge e ON e.from_role_id = d.id AND {RoleEdges.Live("e")} AND e.edge_kind = N'holds'
             WHERE d.depth < {RoleGraph.MaxDepth}
        )
        INSERT INTO @held (k, id) SELECT DISTINCT k, id FROM down
        OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});

        INSERT INTO @bound (k, role_id, access_id)
        SELECT h.k, h.id, b.access_id FROM @held h JOIN app.access_holder b ON b.role_id = h.id
         WHERE b.until IS NULL OR b.until > SYSDATETIMEOFFSET()
        UNION
        SELECT h.k, h.id, g.access_id FROM @held h JOIN app.registration g ON g.role_id = h.id WHERE g.access_id IS NOT NULL;

        {Hands}
        INSERT INTO @reach (k, id)
        SELECT DISTINCT b.k, b.access_id FROM @bound b JOIN @held h ON h.k = b.k AND h.id = b.role_id WHERE {NoOffice};
        """;

    /// <summary>SQL: in whose hands the roles of <c>@bound</c> are - only those that hold a link, not everything an account holds.</summary>
    private static string Hands => $"""
        WITH up (seed, id, depth) AS (
            SELECT s.role_id, s.role_id, 0 FROM (SELECT DISTINCT role_id FROM @bound) s
            UNION ALL
            SELECT u.seed, e.from_role_id, u.depth + 1
              FROM up u JOIN app.role_edge e ON e.to_role_id = u.id AND {RoleEdges.Live("e")} AND e.edge_kind = N'holds'
             WHERE u.depth < {RoleGraph.MaxDepth}
        )
        INSERT INTO @hands (role_id, account_id)
        SELECT DISTINCT u.seed, a.id FROM up u JOIN app.account a ON a.person_role_id = u.id
        OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});
        """;

    /// <summary>SQL: the role <c>b.role_id</c> is a person, or in one hand.</summary>
    private const string NoOffice = """
        (EXISTS (SELECT 1 FROM app.role o WHERE o.id = b.role_id AND o.kind IN (N'person', N'account'))
              OR (SELECT COUNT(*) FROM @hands o WHERE o.role_id = b.role_id) = 1)
        """;

    /// <summary>
    /// WHAT STANDS BETWEEN <paramref name="me"/> AND EACH OF <paramref name="others"/> (accounts and links; several ids of one entry
    /// are the same human). An entry that turns out to be me has no rule. Empty before 0170.
    /// </summary>
    public static async Task<Standing[]> StandsAsync(SqlConnection connection, SqlTransaction? tx, IReadOnlyCollection<Guid> me,
        IReadOnlyList<IReadOnlyCollection<Guid>> others, CancellationToken ct, bool hold = false)
    {
        var found = new Standing[others.Count];
        if (me.Count == 0 || others.Count == 0 || !await Schema.ContactRulesAsync(connection, ct, tx)) return found;

        /* Ids are GUIDs and are written as such: no parameter limit for a large group, and nothing foreign in the text. */
        for (var from = 0; from < others.Count; from += 500)
        {
            var rows = new List<string>();
            rows.AddRange(me.Select(id => Row(0, id)));
            var to = Math.Min(from + 500, others.Count);
            for (var i = from; i < to; i++) rows.AddRange(others[i].Select(id => Row(i - from + 1, id)));

            var sql = new System.Text.StringBuilder("DECLARE @party TABLE (k int NOT NULL, id uniqueidentifier NOT NULL);\n");
            foreach (var chunk in rows.Chunk(900)) sql.Append("INSERT INTO @party (k, id) VALUES ").AppendJoin(", ", chunk).Append(";\n");
            var held = hold && tx is not null ? "WITH (HOLDLOCK)" : "";
            sql.Append(Reach).Append($"""

                SELECT y.k, MAX(y.mine), MAX(1 - y.mine), MIN(y.at) FROM (
                    SELECT t.k, 1 AS mine, r.created_at AS at
                      FROM @reach m JOIN app.contact_rule r {held} ON r.account_id = m.id JOIN @reach t ON t.id = r.against_account_id OR t.id = r.against_access_id
                     WHERE m.k = 0 AND t.k > 0
                    UNION ALL
                    SELECT t.k, 1, r.created_at
                      FROM @reach m JOIN app.contact_rule r {held} ON r.access_id = m.id JOIN @reach t ON t.id = r.against_account_id OR t.id = r.against_access_id
                     WHERE m.k = 0 AND t.k > 0
                    UNION ALL
                    SELECT t.k, 0, r.created_at
                      FROM @reach m JOIN app.contact_rule r {held} ON r.against_account_id = m.id JOIN @reach t ON t.id = r.account_id OR t.id = r.access_id
                     WHERE m.k = 0 AND t.k > 0
                    UNION ALL
                    SELECT t.k, 0, r.created_at
                      FROM @reach m JOIN app.contact_rule r {held} ON r.against_access_id = m.id JOIN @reach t ON t.id = r.account_id OR t.id = r.access_id
                     WHERE m.k = 0 AND t.k > 0
                ) y
                /* Myself under another name: a link of mine, a person I share with somebody. */
                WHERE NOT EXISTS (SELECT 1 FROM @reach a JOIN @reach b ON b.id = a.id JOIN app.account c ON c.id = a.id WHERE a.k = 0 AND b.k = y.k)
                GROUP BY y.k;
                """);

            await using var cmd = new SqlCommand(sql.ToString(), connection, tx);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                found[from + reader.GetInt32(0) - 1] = new Standing(reader.GetInt32(1) == 1, reader.GetInt32(2) == 1, reader.GetDateTimeOffset(3));
        }
        return found;

        static string Row(int k, Guid id) => $"({k.ToString(CultureInfo.InvariantCulture)}, '{id:D}')";
    }

    /// <summary>The same for one other.</summary>
    public static async Task<Standing> StandsAsync(SqlConnection connection, SqlTransaction? tx, Guid me, Guid other, CancellationToken ct, bool hold = false) =>
        (await StandsAsync(connection, tx, [me], [[other]], ct, hold))[0];

    /* -- Who is behind it --------------------------------------------------------------------------------------- */

    /// <summary>The accounts that can act as each of these roles (up over <c>holds</c>, as <c>Workspace.RolesOfAsync</c> goes down).</summary>
    public static async Task<Dictionary<Guid, HashSet<Guid>>> AccountsOfRolesAsync(SqlConnection connection, SqlTransaction? tx, IReadOnlyCollection<Guid> roles, CancellationToken ct)
    {
        var found = roles.Distinct().ToDictionary(r => r, _ => new HashSet<Guid>());
        foreach (var chunk in found.Keys.Chunk(900))
        {
            await using var cmd = new SqlCommand($"""
                WITH up (seed, id, depth) AS (
                    SELECT r.id, r.id, 0 FROM app.role r WHERE r.revoked_at IS NULL AND r.id IN ({string.Join(", ", chunk.Select(id => $"'{id:D}'"))})
                    UNION ALL
                    SELECT u.seed, e.from_role_id, u.depth + 1
                      FROM up u JOIN app.role_edge e ON e.to_role_id = u.id AND {RoleEdges.Live("e")} AND e.edge_kind = N'holds'
                      JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
                     WHERE u.depth < {RoleGraph.MaxDepth}
                )
                SELECT DISTINCT u.seed, a.id FROM up u JOIN app.account a ON a.person_role_id = u.id
                OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});
                """, connection, tx);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) found[reader.GetGuid(0)].Add(reader.GetGuid(1));
        }
        return found;
    }

    /// <summary>
    /// Whom a role means: the account behind it. Several hold it: all of them when it is a person, nobody when it is an office.
    /// <paramref name="me"/> does not count: a role that the two of us hold leads to the other one.
    /// </summary>
    public static async Task<IReadOnlyCollection<Guid>> PersonBehindAsync(SqlConnection connection, SqlTransaction? tx, Guid role, Guid? me, CancellationToken ct) =>
        await PersonAsync(connection, tx, role, (await AccountsOfRolesAsync(connection, tx, [role], ct))[role], me, ct);

    private static async Task<IReadOnlyCollection<Guid>> PersonAsync(SqlConnection connection, SqlTransaction? tx, Guid role, HashSet<Guid> accounts, Guid? me, CancellationToken ct)
    {
        var others = accounts.Where(a => a != me).ToList();
        if (others.Count < 2) return others;
        await using var cmd = new SqlCommand("SELECT kind FROM app.role WHERE id = @role;", connection, tx);
        cmd.Parameters.AddWithValue("@role", role);
        return await cmd.ExecuteScalarAsync(ct) is "person" ? others : [];
    }

    /// <summary>The accounts behind a personal link: none, one, or several (two parents).</summary>
    public static async Task<HashSet<Guid>> AccountsOfSeatAsync(SqlConnection connection, SqlTransaction? tx, Guid seat, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            DECLARE @party TABLE (k int NOT NULL, id uniqueidentifier NOT NULL);
            INSERT INTO @party (k, id) VALUES (1, @seat);
            {Reach}
            SELECT a.id FROM @reach x JOIN app.account a ON a.id = x.id;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@seat", seat);
        var found = new HashSet<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
        return found;
    }

    /// <summary>The accounts that read an area now.</summary>
    public static async Task<HashSet<Guid>> ReadersAsync(SqlConnection connection, SqlTransaction? tx, Guid areaId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"{ChatHidden.Readers} SELECT account_id FROM @readers;", connection, tx);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var found = new HashSet<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
        return found;
    }

    /// <summary>
    /// The other one of a conversation between two people (more than one account only when several hold that person) - or empty: the other
    /// side is an office, or nobody, or it is not my conversation. My own side only has to contain me: that somebody else comes to hold my
    /// role as well changes nothing between the two.
    /// </summary>
    public static async Task<IReadOnlyCollection<Guid>> OtherOfPairAsync(SqlConnection connection, SqlTransaction? tx, string? pairKey, Guid account, CancellationToken ct)
    {
        var sides = (pairKey ?? "").Split('|');
        if (sides.Length != 2 || !Guid.TryParse(sides[0], out var a) || !Guid.TryParse(sides[1], out var b)) return [];
        var accounts = await AccountsOfRolesAsync(connection, tx, [a, b], ct);
        var there = accounts[a].Contains(account) ? await PersonAsync(connection, tx, b, accounts[b], account, ct) : [];
        var here = accounts[b].Contains(account) ? await PersonAsync(connection, tx, a, accounts[a], account, ct) : [];
        /* I am on both sides, and each has somebody else: nobody can say who the other one is. */
        return there.Count == 0 ? here : here.Count == 0 || here.ToHashSet().SetEquals(there) ? there : [];
    }

    /* -- The ways, each with its question ----------------------------------------------------------------------- */

    /// <summary>A conversation between two people: writing, changing, topics, files, presence.</summary>
    public static async Task<Standing> PairAsync(SqlConnection connection, SqlTransaction? tx, string? pairKey, Guid account, CancellationToken ct, bool hold = false)
    {
        if (!await Schema.ContactRulesAsync(connection, ct, tx)) return default;
        return await OtherOfPairAsync(connection, tx, pairKey, account, ct) is { Count: > 0 } other
            ? (await StandsAsync(connection, tx, [account], [other], ct, hold))[0] : default;
    }

    /// <summary>
    /// A NEW CONVERSATION at an area, already written in this transaction: is there exactly one other in it, and a rule between us?
    /// Several others: a group, it goes on. Links count where they read along (area, channel).
    /// </summary>
    public static async Task<Standing> NewChatAsync(SqlConnection connection, SqlTransaction tx, Guid chatId, Guid areaId, Guid account, CancellationToken ct)
    {
        if (!await Schema.ContactRulesAsync(connection, ct, tx)) return default;
        var others = (await ReadersAsync(connection, tx, areaId, ct)).Where(a => a != account).ToHashSet();
        if (others.Count > 1) return default;
        await using (var cmd = new SqlCommand($"""
            SELECT DISTINCT s.id FROM app.chat c JOIN app.access s ON {ChatRules.SeatOfChat}
             WHERE c.id = @chat AND c.kind IN (N'area', N'channel') AND {Audience.LiveSeat("s")};
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@chat", chatId);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (others.Count <= 1000 && await reader.ReadAsync(ct)) others.Add(reader.GetGuid(0));
        }
        if (others.Count == 0) return default;
        /* A link and the account that holds it are one human: count humans, not ids. */
        var humans = await HumansAsync(connection, tx, account, others, ct);
        return humans.Count == 1 ? (await StandsAsync(connection, tx, [account], [humans[0]], ct, hold: true))[0] : default;
    }

    /// <summary>
    /// A CONVERSATION HAS JUST BEEN WRITTEN, in this transaction - every kind, from every endpoint (<c>Chat.CreateAsync</c>,
    /// <c>Groups.WriteAsync</c>): may it stay?
    /// </summary>
    public static async Task<Standing> CreatedAsync(SqlConnection connection, SqlTransaction tx, string kind, Guid chatId, Guid areaId,
        string? pairKey, Guid? seat, Guid account, CancellationToken ct) => kind switch
    {
        "self" => default,
        "direct" => await PairAsync(connection, tx, pairKey, account, ct, hold: true),
        "seat" => seat is { } person ? await LeaderAsync(connection, tx, account, person, ct, hold: true) : default,
        _ => await NewChatAsync(connection, tx, chatId, areaId, account, ct)
    };

    /// <summary>
    /// AN INVITATION BY LINK: who made it - the person who signed for THIS link, else the role that is written down - and whoever takes it.
    /// </summary>
    public static async Task<Standing> LinkAsync(SqlConnection connection, SqlTransaction? tx, Guid invitationId, Guid account, CancellationToken ct, bool hold = false)
    {
        if (!await Schema.ContactRulesAsync(connection, ct, tx)) return default;
        Guid? signed = null, written = null;
        await using (var cmd = new SqlCommand("""
            SELECT (SELECT TOP 1 c.by_role_id FROM app.change c
                     WHERE c.thing_kind = N'role' AND c.thing_id = i.role_id AND c.act = N'make-link'
                       /* One role can have links of several people; what was signed names the link. */
                       AND CHARINDEX(CONVERT(varbinary(100), @subject), c.record) > 0
                     ORDER BY c.seq DESC),
                   i.created_by_role_id
              FROM app.invitation i WHERE i.id = @id;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@id", invitationId);
            cmd.Parameters.Add("@subject", System.Data.SqlDbType.VarChar, 100).Value = Roles.ActSubject.Invite(invitationId);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct)) (signed, written) = (reader.IsDBNull(0) ? null : reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetGuid(1));
        }
        foreach (var role in new[] { signed, written })
            if (role is { } r && await PersonBehindAsync(connection, tx, r, account, ct) is { Count: > 0 } maker)
                return (await StandsAsync(connection, tx, [account], [maker], ct, hold))[0];
        return default;
    }

    /// <summary>These accounts and links, gathered by human - without me.</summary>
    private static async Task<List<HashSet<Guid>>> HumansAsync(SqlConnection connection, SqlTransaction? tx, Guid me, IReadOnlyCollection<Guid> ids, CancellationToken ct)
    {
        var sql = new System.Text.StringBuilder("DECLARE @party TABLE (k int NOT NULL, id uniqueidentifier NOT NULL);\n");
        var list = ids.ToList();
        foreach (var chunk in list.Select((id, i) => $"({i}, '{id:D}')").Chunk(900)) sql.Append("INSERT INTO @party (k, id) VALUES ").AppendJoin(", ", chunk).Append(";\n");
        sql.Append(Reach).Append("\nSELECT x.k, x.id FROM @reach x JOIN app.account a ON a.id = x.id;");
        var accounts = list.ToDictionary(id => id, _ => new HashSet<Guid>());
        await using (var cmd = new SqlCommand(sql.ToString(), connection, tx))
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
            while (await reader.ReadAsync(ct)) accounts[list[reader.GetInt32(0)]].Add(reader.GetGuid(1));

        var humans = new List<HashSet<Guid>>();
        foreach (var (id, behind) in accounts)
        {
            if (behind.Contains(me)) continue;
            var same = humans.FirstOrDefault(h => h.Overlaps(behind));
            if (same is null) humans.Add([.. behind, id]);
            else same.UnionWith([.. behind, id]);
        }
        return humans;
    }

    /// <summary>
    /// SOMEBODY IS LET INTO AN AREA (<c>Area.GrantAsync</c>): only a single person behind the role counts, next to me, and only while they are
    /// not in it - renewing somebody who is there, and giving them a further key, goes on.
    /// </summary>
    public static async Task<Standing> GrantAsync(SqlConnection connection, SqlTransaction tx, Guid account, Guid subjectRole, Guid areaId, CancellationToken ct)
    {
        if (!await Schema.ContactRulesAsync(connection, ct, tx)) return default;
        if (await PersonBehindAsync(connection, tx, subjectRole, account, ct) is not { Count: > 0 } other) return default;
        var standing = (await StandsAsync(connection, tx, [account], [other], ct, hold: true))[0];
        return standing.Any && !(await ReadersAsync(connection, tx, areaId, ct)).Overlaps(other) ? standing : default;
    }

    /// <summary>A leader and somebody with a personal link.</summary>
    public static Task<Standing> LeaderAsync(SqlConnection connection, SqlTransaction? tx, Guid account, Guid seat, CancellationToken ct, bool hold = false) =>
        StandsAsync(connection, tx, account, seat, ct, hold);

    /// <summary>
    /// SOMEBODY WITH A LINK WRITES TO A GROUP that answers through its leaders. Refused only when nobody would be left to read it:
    /// every account that reads the area has a rule with this person. Otherwise it goes out, and is only hidden from a leader who
    /// made such a rule (<see cref="HiddenSeatsAsync"/>).
    /// </summary>
    /// <param name="alsoMe">The signed-in account, when the browser that shows the link is signed in.</param>
    public static async Task<Standing> SeatAsync(SqlConnection connection, SqlTransaction? tx, Guid seat, Guid? alsoMe, Guid areaId, CancellationToken ct, bool hold = false)
    {
        if (!await Schema.ContactRulesAsync(connection, ct, tx)) return default;
        var standing = await EveryReaderAsync(connection, tx, alsoMe is { } me ? [seat, me] : [seat], alsoMe, areaId, ct, hold);
        if (!standing.Any) return standing;
        /* The link may lie in more than one hand: "you made a rule" is said only to the signed-in account that made it. */
        var own = alsoMe is { } i && (await EveryReaderAsync(connection, tx, [i], i, areaId, ct, hold)).Mine;
        return standing with { Mine = own, Theirs = true };
    }

    /// <summary>An account writes to whoever leads an area (a request to be let in): refused only when nobody would be left to read it.</summary>
    public static async Task<Standing> LeadersAsync(SqlConnection connection, SqlTransaction? tx, Guid account, Guid areaId, CancellationToken ct, bool hold = false)
    {
        if (!await Schema.ContactRulesAsync(connection, ct, tx)) return default;
        return await EveryReaderAsync(connection, tx, [account], account, areaId, ct, hold);
    }

    private static async Task<Standing> EveryReaderAsync(SqlConnection connection, SqlTransaction? tx, IReadOnlyCollection<Guid> me, Guid? account,
        Guid areaId, CancellationToken ct, bool hold)
    {
        var readers = (await ReadersAsync(connection, tx, areaId, ct)).Where(a => a != account).Select(a => (IReadOnlyCollection<Guid>)[a]).ToList();
        if (readers.Count == 0) return default;
        var stands = await StandsAsync(connection, tx, me, readers, ct, hold);
        if (!stands.All(s => s.Any)) return default;
        return new Standing(stands.Any(s => s.Mine), stands.Any(s => s.Theirs), stands.Min(s => s.Since));
    }

    /// <summary>A message that waits until somebody is online: does a rule stand between its writer and that one, in a conversation of two?</summary>
    public static async Task<bool> StandsWithSenderAsync(SqlConnection connection, Guid message, Guid principal, CancellationToken ct)
    {
        if (!await Schema.ContactRulesAsync(connection, ct)) return false;
        await using var cmd = new SqlCommand("""
            SELECT m.wait_online_from FROM app.chat_message m JOIN app.chat c ON c.id = m.chat_id
             WHERE m.id = @id AND c.kind IN (N'direct', N'seat') AND m.wait_online_from IS NOT NULL;
            """, connection);
        cmd.Parameters.AddWithValue("@id", message);
        return await cmd.ExecuteScalarAsync(ct) is Guid writer && (await StandsAsync(connection, null, writer, principal, ct)).Any;
    }

    /* -- Hidden from me, while others answer --------------------------------------------------------------------- */

    /// <summary>
    /// The personal links whose conversations I do not want to see, because I made a rule against that person. Empty for nearly everybody.
    /// </summary>
    public static async Task<List<Guid>> HiddenSeatsAsync(SqlConnection connection, Guid account, CancellationToken ct)
    {
        var seats = new List<Guid>();
        if (!await Schema.ContactRulesAsync(connection, ct)) return seats;
        await using var cmd = new SqlCommand($"""
            DECLARE @party TABLE (k int NOT NULL, id uniqueidentifier NOT NULL);
            INSERT INTO @party (k, id)
            SELECT 1, COALESCE(against_account_id, against_access_id) FROM app.contact_rule WHERE account_id = @account;
            IF @@ROWCOUNT > 0
            BEGIN
                {Reach}
                SELECT DISTINCT s.id FROM @reach x JOIN app.access s ON s.id = x.id;
            END
            """, connection);
        cmd.Parameters.AddWithValue("@account", account);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) seats.Add(reader.GetGuid(0));
        return seats;
    }

    /// <summary>SQL: the conversation <paramref name="c"/> is not one with a person I made a rule against.</summary>
    public static string SeatShown(string c, IReadOnlyCollection<Guid> hidden) =>
        hidden.Count == 0 ? "1 = 1" : $"({c}.seat_id IS NULL OR {c}.seat_id NOT IN ({string.Join(", ", hidden.Select(id => $"'{id:D}'"))}))";

    /// <summary>Which accounts made a rule against the person behind this link: their devices stay quiet.</summary>
    public static async Task<HashSet<Guid>> QuietForAsync(SqlConnection connection, Guid seat, CancellationToken ct)
    {
        var accounts = new HashSet<Guid>();
        if (!await Schema.ContactRulesAsync(connection, ct)) return accounts;
        await using var cmd = new SqlCommand($"""
            DECLARE @party TABLE (k int NOT NULL, id uniqueidentifier NOT NULL);
            INSERT INTO @party (k, id) VALUES (1, @seat);
            {Reach}
            SELECT DISTINCT r.account_id FROM @reach x JOIN app.contact_rule r ON r.against_account_id = x.id OR r.against_access_id = x.id
             WHERE r.account_id IS NOT NULL;
            """, connection);
        cmd.Parameters.AddWithValue("@seat", seat);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) accounts.Add(reader.GetGuid(0));
        return accounts;
    }

    /// <summary>
    /// SQL: <paramref name="x"/> and <paramref name="y"/> are one entry of the list. A rule against a link of two people becomes two rows when
    /// the link goes (<see cref="LinksGoAsync"/>); they keep moment and label, and are shown and lifted as the one they were.
    /// </summary>
    public static string OneEntry(string x, string y) =>
        $"({x}.account_id = {y}.account_id AND {x}.created_at = {y}.created_at AND {x}.against_account_id IS NOT NULL AND {y}.against_account_id IS NOT NULL"
        + $" AND ({x}.label_sealed = {y}.label_sealed OR ({x}.label_sealed IS NULL AND {y}.label_sealed IS NULL)))";

    /// <summary>
    /// Lift one rule of mine, and only this one. Another of my rules may mean the same person; that is not said here, because which links
    /// and persons belong together is nobody's business (<c>Chat.MakeRuleAsync</c>).
    /// </summary>
    public static async Task<bool> LiftAsync(SqlConnection connection, Guid account, Guid rule, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            DELETE r FROM app.contact_rule r JOIN app.contact_rule one ON one.id = @rule AND one.account_id = @account
             WHERE r.account_id = @account AND (r.id = one.id OR {OneEntry("r", "one")});
            SELECT @@ROWCOUNT;
            """, connection);
        cmd.Parameters.AddWithValue("@account", account);
        cmd.Parameters.AddWithValue("@rule", rule);
        return (int)(await cmd.ExecuteScalarAsync(ct))! > 0;
    }

    /// <summary>
    /// The groups in <c>#dead</c> go, and their personal links with them (<see cref="AreaPurge"/>): a rule against such a link moves on to the
    /// accounts that hold it, so that it does not end with a group. Where nobody holds it there is nobody left to refuse.
    /// </summary>
    public static async Task LinksGoAsync(SqlConnection connection, SqlTransaction tx, CancellationToken ct)
    {
        if (!await Schema.ContactRulesAsync(connection, ct, tx)) return;
        var against = new List<Guid>();
        await using (var cmd = new SqlCommand("""
            SELECT DISTINCT r.against_access_id FROM app.contact_rule r JOIN app.access s ON s.id = r.against_access_id
             WHERE s.area_id IN (SELECT id FROM #dead);
            """, connection, tx))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) against.Add(reader.GetGuid(0));
        }
        foreach (var seat in against)
        {
            foreach (var account in await AccountsOfSeatAsync(connection, tx, seat, ct))
            {
                await using var move = new SqlCommand("""
                    INSERT INTO app.contact_rule (id, account_id, access_id, against_account_id, label_sealed, created_at)
                    SELECT NEWID(), r.account_id, r.access_id, @account, r.label_sealed, r.created_at FROM app.contact_rule r
                     WHERE r.against_access_id = @seat AND (r.account_id IS NULL OR r.account_id <> @account);
                    """, connection, tx);
                move.Parameters.AddWithValue("@seat", seat);
                move.Parameters.AddWithValue("@account", account);
                await move.ExecuteNonQueryAsync(ct);
            }
            await using var gone = new SqlCommand("DELETE FROM app.contact_rule WHERE against_access_id = @seat;", connection, tx);
            gone.Parameters.AddWithValue("@seat", seat);
            await gone.ExecuteNonQueryAsync(ct);
        }
    }

    /* -- What lies in the area of a conversation between two ------------------------------------------------------ */

    /// <summary>
    /// The conversation between two people whose area this is, also after both deleted it (<c>app.pair_area</c>): appointments, tasks,
    /// entries, names there are ways to the other one as well. Null: an ordinary group.
    /// </summary>
    public static async Task<string?> PairOfAreaAsync(SqlConnection connection, SqlTransaction? tx, Guid areaId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT COALESCE((SELECT TOP 1 pair_key FROM app.chat WHERE area_id = @area AND kind = N'direct'),
                            (SELECT pair_key FROM app.pair_area WHERE area_id = @area));
            """, connection, tx);
        cmd.Parameters.AddWithValue("@area", areaId);
        return await cmd.ExecuteScalarAsync(ct) as string;
    }

    /// <summary>One request that writes: the areas already asked about.</summary>
    private sealed class Writing { public HashSet<Guid> Asked { get; } = []; }
    private static readonly AsyncLocal<Writing?> Now = new();

    /// <summary>
    /// Endings of addresses that only take something away, or keep up what is there. They stay open: whoever made a rule may clear up.
    /// </summary>
    private static readonly string[] Open = ["/delete", "/remove", "/revoke", "/drop", "/archive", "/withdraw", "/forget", "/end", "/close", "/release",
        "/hide", "/read", "/seen", "/renew", "/keys", "/move-check", "/done", "/undone", "/skip"];

    /// <summary>Does this request write into an area in a way the other one would notice? (Conversations have their own checks.)</summary>
    internal static bool Writes(string method, string path)
    {
        if (method is not ("POST" or "PUT" or "PATCH")) return false;
        path = path.TrimEnd('/').ToLowerInvariant();
        /* What somebody learns is theirs alone - but a note about a question is read by whoever writes there. */
        if (path.StartsWith("/workspace/learn/", StringComparison.Ordinal)) return path.EndsWith("/report", StringComparison.Ordinal);
        return !path.StartsWith("/workspace/contact-rules", StringComparison.Ordinal)
            && !path.StartsWith("/workspace/chat", StringComparison.Ordinal) && !path.StartsWith("/workspace/grants", StringComparison.Ordinal)
            && !Open.Any(e => path.EndsWith(e, StringComparison.Ordinal));
    }

    /// <summary>At the start of a request (<see cref="ApiErrorMiddleware"/>).</summary>
    internal static void Begin(string method, string path) => Now.Value = Writes(method, path) ? new Writing() : null;

    /// <summary>
    /// <c>Area.MayAsync</c> has just said that this account may write here. In the area of a conversation between two people with a rule
    /// between them it may not: <see cref="ContactRefused"/>, which the middleware answers. One place instead of one in each of the many
    /// endpoints of the calendar, the tasks, the library and the settings.
    /// </summary>
    internal static async Task GuardAsync(SqlConnection connection, Guid? account, Guid areaId, CancellationToken ct)
    {
        if (account is not { } me || Now.Value is not { } writing || !writing.Asked.Add(areaId)) return;
        if (!await Schema.ContactRulesAsync(connection, ct)) return;
        if (await PairOfAreaAsync(connection, null, areaId, ct) is not { } pair) return;
        var verdict = (await PairAsync(connection, null, pair, me, ct)).Verdict;
        if (verdict != Verdict.None) throw new ContactRefused(verdict);
    }

    /* -- The answer ---------------------------------------------------------------------------------------------- */

    /// <summary>Refused? Then the answer is written (409) and the caller leaves; its transaction goes with it.</summary>
    public static async Task<bool> RefusedAsync(HttpContext ctx, Standing standing)
    {
        if (!standing.Any) return false;
        await SayAsync(ctx, standing.Verdict);
        return true;
    }

    internal static Task SayAsync(HttpContext ctx, Verdict verdict)
    {
        ctx.Response.StatusCode = StatusCodes.Status409Conflict;
        return ctx.Response.WriteAsJsonAsync(new { error = Said(verdict), code = Code(verdict) });
    }

    public static string Said(Verdict verdict) => verdict == Verdict.Mine ? MineSaid : Undelivered;
    public static string Code(Verdict verdict) => verdict == Verdict.Mine ? MineCode : UndeliveredCode;
}

/// <summary>A rule stands between two people (<see cref="ContactRules.GuardAsync"/>).</summary>
internal sealed class ContactRefused(ContactRules.Verdict verdict) : Exception("Refused by a contact rule.")
{
    public ContactRules.Verdict Verdict { get; } = verdict;
}
