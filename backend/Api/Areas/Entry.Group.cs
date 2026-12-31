using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// A WHOLE GROUP ENTERS ANOTHER ONE (0170, GROUP-RULES.md, section 7): a small group goes to a retreat, the groups of a parish belong to it.
///
/// <para>
/// <b>Who comes in.</b> The role of those who lead the small group — nobody else. It enters like a person, through the description and
/// <c>EnterUnderLockAsync</c>, and answers what is asked about the group (<c>about</c>: its name, who leads it, the group). The entry says which
/// group it is (<c>group_id</c>). Members of the small group do not reach the large one by this, and are not told to it: no name, no number.
/// </para>
///
/// <para>
/// <b>What a member sends, they send themselves.</b> The description may ask something about each member (<c>members</c>). Then every member
/// reads at the entrance of their own group that it goes there, what is asked and who will see it, and sends it or not. What they send is an
/// entry of its own with a place of its own in the person part (<c>through_id</c>: the entry of their group), and it opens nothing. That they
/// have answered stands in <c>group_through</c>: whoever leads the small group sees who has not, and never what.
/// </para>
///
/// <para>
/// <b>Nobody answers for somebody else.</b> An account answers only for its own persons, a personal link only for itself; whoever leads the
/// small group has no way to do it here.
/// </para>
///
/// <para>
/// <b>It ends together.</b> With the entry of the group end the entries of its members (<c>CloseAsync</c>); whoever leaves the small group is
/// out of it too (<see cref="MembersGoneAsync"/>). The answers stay with the administrators until they delete them, as after leaving.
/// </para>
///
/// <code>
///   GET  /area/{small}/going                    where this group goes, what is asked of its members, what I have said to it
///   GET  /seat/{token}/going/{small}            the same for a personal link
///   POST /area/{small}/going/{entry}            my own answers, also later
///   POST /area/{small}/going/{entry}/nothing    I send nothing, or no longer
///   POST /area/{small}/going/{entry}/keep       I have read what is new; what I sent stays as it is
///   POST /seat/{token}/going/{small}/{entry}    both for a personal link; one of a blocked account may still take back, not send (Seat.Blocked.cs)
///   GET  /workspace/area/{small}/going          for whoever leads the small group: where it goes, who has not answered yet
/// </code>
/// </summary>
public static partial class Entry
{
    private const string AboutName = "name", AboutLead = "lead", AboutGroup = "group";

    /// <summary>Who answers: a person who enters, a group that enters, or a member of a group that has entered.</summary>
    internal enum Comes { Person, Group, Member }

    /// <summary>So long both sides read that a group has gone.</summary>
    private const int ToldDays = 30;

    /// <summary>So many entries of members one group can bring, with the ones that were replaced.</summary>
    private const int MaxThrough = 2000;

    private const string GroupIsIn = "Ta grupa już tu jest.";
    private static readonly Entered NotLeading = Not(StatusCodes.Status403Forbidden, "Grupę wprowadza ten, kto ją prowadzi.", "leads");

    private static void MapGroup(WebApplication app)
    {
        app.MapGet("/area/{id:guid}/going", (HttpContext ctx, Db db, Guid id) => GoingAsync(ctx, db, null, id));
        app.MapGet("/seat/{token}/going/{id:guid}", (HttpContext ctx, Db db, string token, Guid id) => GoingAsync(ctx, db, token, id));
        app.MapPost("/area/{id:guid}/going/{entry:guid}", (HttpContext ctx, Db db, Guid id, Guid entry, MemberRequest body) => MemberAsync(ctx, db, null, id, entry, body with { Sends = true }));
        app.MapPost("/area/{id:guid}/going/{entry:guid}/nothing", (HttpContext ctx, Db db, Guid id, Guid entry, MemberRequest body) => MemberAsync(ctx, db, null, id, entry, body));
        app.MapPost("/area/{id:guid}/going/{entry:guid}/keep", (HttpContext ctx, Db db, Guid id, Guid entry, MemberRequest body) => MemberAsync(ctx, db, null, id, entry, body with { Keeps = true }));
        app.MapPost("/seat/{token}/going/{id:guid}/{entry:guid}/keep", (HttpContext ctx, Db db, string token, Guid id, Guid entry, MemberRequest body) => MemberAsync(ctx, db, token, id, entry, body with { Keeps = true }));
        app.MapPost("/seat/{token}/going/{id:guid}/{entry:guid}", (HttpContext ctx, Db db, string token, Guid id, Guid entry, MemberRequest body) => MemberAsync(ctx, db, token, id, entry, body with { Sends = true }));
        app.MapPost("/seat/{token}/going/{id:guid}/{entry:guid}/nothing", (HttpContext ctx, Db db, string token, Guid id, Guid entry, MemberRequest body) => MemberAsync(ctx, db, token, id, entry, body));
        app.MapGet("/workspace/area/{id:guid}/going", OursAsync);
    }

    /* -- What the description says about it --------------------------------- */

    /// <summary>What is wrong with a description in what it asks of groups and of their members — <c>null</c>: nothing.</summary>
    internal static Refusal? GroupsRefusal(Doc doc)
    {
        var about = doc.AskedOf(Comes.Group);
        if (doc.Who == "persons")
        {
            return about.Count > 0 || doc.Members is not null
                ? new("about", "Do tej grupy wchodzą pojedyncze osoby — opis nie pyta o żadną grupę ani jej członków.")
                : null;
        }
        if (about.Count(e => e.About == AboutName) != 1 || about.First(e => e.About == AboutName) is not { Required: true, Kind: "line" })
            return new("about", "Gdy wchodzi cała grupa, opis pyta dokładnie raz o jej nazwę, i ta odpowiedź jest potrzebna.");
        if (about.Any(e => e.When is not null)) return new("about", "Pytanie o grupę nie zależy od wieku.");
        if (doc.AskedOf(Comes.Member).Any(e => e.About is not null)) return new("about", "O członka grupy pyta się tylko pytaniem o osobę.");

        if (doc.Who != "groups") return null;
        var persons = doc.AskedOf(Comes.Person);
        /* Nobody enters alone here: a question about a person that no member is asked would be asked of nobody. */
        if (persons.Any(e => doc.Members?.Contains(e.Id) != true)) return new("about", "Tu wchodzą tylko grupy — każde pytanie o osobę musi trafić do członków grupy.");
        return persons.Any(e => e.Shown) ? new("about", "Danych członków innej grupy nikt tu nie pokazuje pozostałym.") : null;
    }

    /// <summary>One person at a group that takes only groups, or the other way round. It holds for every way in, also by hand.</summary>
    private static Refusal? WhoRefusal(Doc doc, bool group) =>
        group && doc.Who == "persons" ? new("who", "Do tej grupy wchodzą pojedyncze osoby, a nie całe grupy.")
        : !group && doc.Who == "groups" ? new("who", "Do tej grupy wchodzą grupy, a nie pojedyncze osoby.")
        : null;

    /// <summary>Whose answers are these? A person's, unless the entry says something else.</summary>
    internal static async Task<Comes> ComesAsync(SqlConnection connection, Guid registration, CancellationToken ct)
    {
        if (!await Schema.EntriesAsync(connection, ct)) return Comes.Person;
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN through_id IS NOT NULL THEN 2 WHEN group_id IS NOT NULL THEN 1 ELSE 0 END FROM app.group_person WHERE registration_id = @id;
            """, connection);
        cmd.Parameters.AddWithValue("@id", registration);
        return await cmd.ExecuteScalarAsync(ct) is int who ? (Comes)who : Comes.Person;
    }

    /* -- Who leads a group --------------------------------------------------- */

    /// <summary>SQL: this role leads this group at the moment, by a right of its own in it.</summary>
    internal static string LeadsSql(string role, string area) => $"""
        EXISTS (SELECT 1 FROM app.certificate lc JOIN app.role lr ON lr.id = lc.subject_role_id AND lr.revoked_at IS NULL
                 WHERE lc.scope_kind = N'area' AND lc.scope_id = {area} AND lc.subject_role_id = {role} AND lc.capability = N'admin'
                   AND lc.revoked_at IS NULL AND lc.expires_at > @now)
        """;

    /// <summary>
    /// MAY THIS GROUP ENTER THROUGH THIS ROLE? The caller holds the role (asked before); here: does the role lead the group, is it a group at
    /// all, and is it not in already through another role. The role of a link is none: whoever gets that link would come along unseen.
    /// </summary>
    private static async Task<Entered?> GroupRefusalAsync(SqlConnection connection, SqlTransaction tx, Guid group, Guid small, Guid role, CancellationToken ct)
    {
        if (small == group) return Not(StatusCodes.Status409Conflict, "Grupa nie może wejść do samej siebie.", "itself");
        await using (var cmd = new SqlCommand($"""
            SELECT CASE WHEN {LeadsSql("@role", "@small")} AND NOT EXISTS (SELECT 1 FROM app.invitation WHERE role_id = @role) THEN 1 ELSE 0 END,
                   CASE WHEN EXISTS (SELECT 1 FROM app.group_part WHERE area_id = @small)
                          OR EXISTS (SELECT 1 FROM app.area_profile WHERE area_id = @small AND kind = N'class') THEN 1 ELSE 0 END;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@role", role);
            cmd.Parameters.AddWithValue("@small", small);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            await reader.ReadAsync(ct);
            if (reader.GetInt32(0) == 0) return NotLeading;
            if (reader.GetInt32(1) == 1) return Not(StatusCodes.Status409Conflict, "Klasa ani część grupy nie wchodzi do innej grupy.", "class");
        }
        /* Only persons come along who lead the group: no link that anybody can open, no personal link, no other role with whoever holds it. */
        if (await EntryGate.LedByAsync(connection, tx, role, ct) is null)
            return Not(StatusCodes.Status409Conflict, "Do roli prowadzących prowadzi link albo inna rola. Weszłoby z nią więcej osób, niż prowadzi grupę.", "behindGroup");

        /* The role leads there too: whoever leads the one would lead the other without anybody having asked, and neither side could part them. */
        if (await EntryGate.StandsAsync(connection, tx, role, group, ct) == EntryGate.Standing.Leads)
            return Not(StatusCodes.Status409Conflict, "Ta rola prowadzi już obie grupy. Daj prowadzącym swojej grupy osobną rolę, tylko do tej grupy, i wejdź z nią.", "leadsBoth");

        await using var there = new SqlCommand("""
            SELECT TOP 1 let_in_at FROM app.group_person WITH (UPDLOCK)
             WHERE area_id = @group AND ended_at IS NULL AND through_id IS NULL AND role_id <> @role AND group_id = @small ORDER BY let_in_at DESC;
            SELECT TOP 1 1 FROM app.group_person WHERE area_id = @group AND ended_at IS NULL AND through_id IS NULL AND role_id = @role AND group_id <> @small;
            """, connection, tx);
        there.Parameters.AddWithValue("@group", group);
        there.Parameters.AddWithValue("@small", small);
        there.Parameters.AddWithValue("@role", role);
        await using var found = await there.ExecuteReaderAsync(ct);
        if (await found.ReadAsync(ct))
            return found.IsDBNull(0) ? Not(StatusCodes.Status409Conflict, "Ta prośba już czeka na odpowiedź.", "waiting") : Not(StatusCodes.Status409Conflict, GroupIsIn, "already");
        await found.NextResultAsync(ct);
        /* One role that leads two groups: it stands for one of them here already. */
        return await found.ReadAsync(ct) ? Not(StatusCodes.Status409Conflict, "Ta sama rola wprowadziła tu już inną grupę.", "brought") : null;
    }

    /// <summary>
    /// The persons who are here only because their group entered through a role they hold, and have not put their name down themselves: nobody
    /// asked them yet, so the others see a number. Whoever leads this group as well is no such person.
    /// </summary>
    private static async Task<HashSet<Guid>> UnaskedLeadersAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        var persons = new HashSet<Guid>();
        await using (var cmd = new SqlCommand($"""
            WITH up (id, depth) AS (
                SELECT g.role_id, 1 FROM app.group_person g
                 WHERE g.area_id = @group AND g.group_id IS NOT NULL AND g.role_id IS NOT NULL AND g.ended_at IS NULL AND g.let_in_at IS NOT NULL
                UNION ALL
                SELECT e.from_role_id, u.depth + 1 FROM up u
                  JOIN app.role_edge e ON e.to_role_id = u.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                 WHERE u.depth <= {RoleGraph.MaxDepth})
            SELECT DISTINCT r.id FROM up u JOIN app.role r ON r.id = u.id AND r.kind = N'person' AND r.revoked_at IS NULL
             WHERE NOT EXISTS (SELECT 1 FROM app.area_member_name n WHERE n.area_id = @group AND n.role_id = r.id)
               AND NOT EXISTS (SELECT 1 FROM app.group_person o WHERE o.area_id = @group AND o.role_id = r.id AND o.through_id IS NULL AND o.ended_at IS NULL)
            OPTION (MAXRECURSION {RoleGraph.MaxDepth + 2});
            """, connection))
        {
            cmd.Parameters.AddWithValue("@group", group);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) persons.Add(reader.GetGuid(0));
        }
        if (persons.Count > 0) persons.ExceptWith(await EntryGate.LeadingAsync(connection, group, ct));
        return persons;
    }

    /* -- Members of the small group ------------------------------------------ */

    /// <summary>Does this person, or this personal link, belong to the group: do they read it, by what they hold now?</summary>
    private static async Task<bool> ReadsAsync(SqlConnection connection, SqlTransaction? tx, Guid member, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            WITH held (id, depth) AS (
                SELECT r.id, 1 FROM app.role r
                 WHERE r.revoked_at IS NULL
                   AND (r.id = @member
                        OR r.id IN (SELECT ar.role_id FROM app.access_role ar JOIN app.access s ON s.id = ar.access_id
                                     WHERE ar.access_id = @member AND {Audience.LiveSeat("s")}
                                       AND (ar.module_id IS NULL OR EXISTS (SELECT 1 FROM app.registration g WHERE g.access_id = ar.access_id AND g.part_id = ar.module_id
                                                                               AND g.withdrawn_at IS NULL AND g.is_hidden = 0))))
                UNION ALL
                SELECT e.to_role_id, h.depth + 1 FROM held h
                  JOIN app.role_edge e ON e.from_role_id = h.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
                 WHERE h.depth <= {RoleGraph.MaxDepth})
            SELECT TOP 1 1 FROM (
                SELECT 1 AS one FROM held h JOIN app.certificate c ON c.subject_role_id = h.id
                 WHERE c.scope_kind = N'area' AND c.scope_id = @group AND c.capability IN (N'read', N'write', N'admin') AND c.revoked_at IS NULL AND c.expires_at > @now
                UNION ALL
                SELECT 1 FROM app.access_grant k JOIN app.access s ON s.id = k.access_id WHERE k.area_id = @group AND k.access_id = @member AND {Audience.LiveSeat("s")}) x
            OPTION (MAXRECURSION {RoleGraph.MaxDepth + 2});
            """, connection, tx);
        cmd.Parameters.AddWithValue("@member", member);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>
    /// Everybody who belongs to a group, as those who lead it know them: persons, and personal links nobody holds with an account. Only ids;
    /// the name of a place comes sealed, as in the conversation of the group.
    /// </summary>
    private static async Task<List<(Guid Id, bool Place, byte[]? Name, int? Epoch, Guid? NameArea)>> MembersOfAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            CREATE TABLE #who (id uniqueidentifier NOT NULL PRIMARY KEY, kind nvarchar(16) NOT NULL);
            INSERT INTO #who (id, kind)
            SELECT DISTINCT r.id, r.kind FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
             WHERE c.scope_kind = N'area' AND c.scope_id = @group AND c.capability IN (N'read', N'write', N'admin') AND c.revoked_at IS NULL AND c.expires_at > @now;
            WHILE 1 = 1
            BEGIN
                INSERT INTO #who (id, kind)
                SELECT DISTINCT r.id, r.kind FROM #who u
                  JOIN app.role_edge e ON e.to_role_id = u.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL AND r.kind <> N'account'
                 WHERE u.kind <> N'person' AND NOT EXISTS (SELECT 1 FROM #who h WHERE h.id = r.id);
                IF @@ROWCOUNT = 0 BREAK;
            END

            SELECT w.id, 0 AS place, CAST(NULL AS varbinary(max)) AS name_sealed, CAST(NULL AS int) AS name_epoch, CAST(NULL AS uniqueidentifier) AS area_id
              FROM #who w WHERE w.kind = N'person'
            UNION ALL
            SELECT s.id, 1, n.name_sealed, n.name_epoch, n.area_id
              FROM (SELECT ar.access_id FROM app.access_role ar JOIN #who w ON w.id = ar.role_id
                     WHERE ar.module_id IS NULL OR EXISTS (SELECT 1 FROM app.registration g WHERE g.access_id = ar.access_id AND g.part_id = ar.module_id
                                                              AND g.withdrawn_at IS NULL AND g.is_hidden = 0)
                    UNION SELECT k.access_id FROM app.access_grant k WHERE k.area_id = @group) x
              JOIN app.access s ON s.id = x.access_id
             OUTER APPLY ({await SeatNameAsync(connection, "s.id", "@group", ct)}) n
             WHERE {Audience.LiveSeat("s")}
               AND NOT EXISTS (SELECT 1 FROM app.access_holder h JOIN #who w ON w.id = h.role_id AND w.kind = N'person' WHERE h.access_id = s.id AND h.until IS NULL);
            DROP TABLE #who;
            """, connection);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var members = new List<(Guid, bool, byte[]?, int?, Guid?)>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            members.Add((reader.GetGuid(0), reader.GetInt32(1) == 1, reader.IsDBNull(2) ? null : (byte[])reader[2], reader.IsDBNull(3) ? null : reader.GetInt32(3), reader.IsDBNull(4) ? null : reader.GetGuid(4)));
        return members;
    }

    /// <summary>
    /// Somebody was taken out of something: whoever among them does not belong to their small group any more has nothing in the groups it goes
    /// to either. In the transaction that takes them out, after its rows are written.
    /// </summary>
    private static async Task MembersGoneAsync(SqlConnection connection, SqlTransaction tx, IReadOnlyCollection<Guid> gone, DateTimeOffset now, CancellationToken ct)
    {
        foreach (var chunk in gone.Distinct().Chunk(500))
        {
            var rows = new List<(Guid Through, Guid Member, Guid? Registration, Guid Small)>();
            await using (var cmd = new SqlCommand($"""
                SELECT t.through_id, t.member_id, t.registration_id, g.group_id
                  FROM app.group_through t JOIN app.group_person g ON g.registration_id = t.through_id AND g.group_id IS NOT NULL AND g.ended_at IS NULL
                 WHERE t.member_id IN ({string.Join(", ", chunk.Select((_, i) => $"@g{i}"))});
                """, connection, tx))
            {
                for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@g{i}", chunk[i]);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct)) rows.Add((reader.GetGuid(0), reader.GetGuid(1), reader.IsDBNull(2) ? null : reader.GetGuid(2), reader.GetGuid(3)));
            }
            foreach (var row in rows)
            {
                if (await ReadsAsync(connection, tx, row.Member, row.Small, ct)) continue;
                if (row.Registration is { } sent) await CloseAsync(connection, tx, [sent], now, ct);
                await using var drop = new SqlCommand("DELETE FROM app.group_through WHERE through_id = @through AND member_id = @member;", connection, tx);
                drop.Parameters.AddWithValue("@through", row.Through);
                drop.Parameters.AddWithValue("@member", row.Member);
                await drop.ExecuteNonQueryAsync(ct);
            }
        }
    }

    /// <summary>The entry of a group whose role leads it no longer: the access goes, and where the role stays in for another reason, the entry at least.</summary>
    private static async Task EndGroupAsync(SqlConnection connection, SqlTransaction tx, Guid registration, DateTimeOffset now, CancellationToken ct)
    {
        await tx.SaveAsync("group", ct);
        if (await EndAsync(connection, tx, registration, now, ct) is null) return;
        await tx.RollbackAsync("group", ct);
        await CloseAsync(connection, tx, [registration], now, ct);
    }

    /// <summary>
    /// The names the leaders of a group put down in the large one go with its entry, also where they still read it through another role. Whoever is
    /// there in a way of their own keeps their name.
    /// </summary>
    private static async Task LeadersUnnamedAsync(SqlConnection connection, SqlTransaction tx, Guid role, Guid group, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            CREATE TABLE #up (id uniqueidentifier NOT NULL, own bit NOT NULL, PRIMARY KEY (own, id));
            INSERT INTO #up (id, own) VALUES (@role, 0);
            INSERT INTO #up (id, own)
            SELECT DISTINCT r.id, 1 FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
             WHERE c.scope_kind = N'area' AND c.scope_id = @group AND c.revoked_at IS NULL AND c.expires_at > @now AND r.id <> @role;
            WHILE 1 = 1
            BEGIN
                INSERT INTO #up (id, own)
                SELECT DISTINCT e.from_role_id, u.own
                  FROM #up u JOIN app.role_edge e ON e.to_role_id = u.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                 WHERE NOT (u.own = 1 AND e.from_role_id = @role) AND NOT EXISTS (SELECT 1 FROM #up h WHERE h.own = u.own AND h.id = e.from_role_id);
                IF @@ROWCOUNT = 0 BREAK;
            END
            DELETE n FROM app.area_member_name n
             WHERE n.area_id = @group AND n.role_id IN (SELECT id FROM #up WHERE own = 0) AND n.role_id NOT IN (SELECT id FROM #up WHERE own = 1);
            DROP TABLE #up;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@role", role);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@now", now);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>
    /// The right to lead the small group can also simply run out, and nobody presses anything then. Every hour (<c>ProfileSweep</c>): such an
    /// entry ends like one whose role was given less.
    /// </summary>
    internal static async Task RunOutAsync(SqlConnection connection, CancellationToken ct)
    {
        if (!await Schema.EntriesAsync(connection, ct)) return;
        var now = DateTimeOffset.UtcNow;
        var over = $"""
            SELECT g.registration_id FROM app.group_person g
             WHERE g.group_id IS NOT NULL AND g.through_id IS NULL AND g.ended_at IS NULL AND NOT {LeadsSql("g.role_id", "g.group_id")}
            """;
        var entries = new List<Guid>();
        await using (var cmd = new SqlCommand(over + ";", connection))
        {
            cmd.Parameters.AddWithValue("@now", now);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) entries.Add(reader.GetGuid(0));
        }
        foreach (var entry in entries)
        {
            await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
            await EntryGate.LockAsync(connection, tx, ct);
            /* Behind the lock once more: it may lead again by now. */
            await using var still = new SqlCommand(over + " AND g.registration_id = @id;", connection, tx);
            still.Parameters.AddWithValue("@now", now);
            still.Parameters.AddWithValue("@id", entry);
            if (await still.ExecuteScalarAsync(ct) is not null) await EndGroupAsync(connection, tx, entry, now, ct);
            await tx.CommitAsync(ct);
        }
    }

    /// <summary>The groups in <c>#dead</c> are deleted (AreaPurge): they go out of the groups they had entered.</summary>
    internal static async Task GroupsGoAsync(SqlConnection connection, SqlTransaction tx, DateTimeOffset now, CancellationToken ct)
    {
        if (!await Schema.EntriesAsync(connection, ct, tx)) return;
        var entries = new List<Guid>();
        await using (var cmd = new SqlCommand("""
            SELECT registration_id FROM app.group_person
             WHERE ended_at IS NULL AND group_id IN (SELECT id FROM #dead) AND area_id NOT IN (SELECT id FROM #dead);
            """, connection, tx))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) entries.Add(reader.GetGuid(0));
        }
        foreach (var entry in entries) await EndGroupAsync(connection, tx, entry, now, ct);
    }

    /* -- What a member is told ------------------------------------------------ */

    /// <summary>One entry of this group in another one.</summary>
    private sealed record Goes(Guid Registration, Guid Group, string Name, Guid? Role, bool LetIn, DateTimeOffset At, DateTimeOffset? Ended);

    private static async Task<List<Goes>> GoesAsync(SqlConnection connection, Guid small, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT e.registration_id, e.area_id, a.name, e.role_id, e.let_in_at, e.created_at, e.ended_at
              FROM app.group_person e JOIN app.area a ON a.id = e.area_id
             WHERE e.group_id = @small AND e.through_id IS NULL AND (e.ended_at IS NULL OR (e.ended_at > @since AND e.let_in_at IS NOT NULL))
             ORDER BY CASE WHEN e.ended_at IS NULL THEN 0 ELSE 1 END, e.created_at DESC;
            """, connection);
        cmd.Parameters.AddWithValue("@small", small);
        cmd.Parameters.AddWithValue("@since", DateTimeOffset.UtcNow.AddDays(-ToldDays));
        var goes = new List<Goes>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            goes.Add(new Goes(reader.GetGuid(0), reader.GetGuid(1), reader.GetString(2), reader.IsDBNull(3) ? null : reader.GetGuid(3), !reader.IsDBNull(4),
                reader.GetDateTimeOffset(5), reader.IsDBNull(6) ? null : reader.GetDateTimeOffset(6)));
        /* It went out and is in again: what is over does not have to be told. */
        return goes.Where((g, i) => g.Ended is null || !goes.Take(i).Any(o => o.Group == g.Group)).ToList();
    }

    /// <summary>What somebody has said to it; <c>Live</c>: what they sent is still there.</summary>
    private sealed record Said(Guid Member, int Version, Guid? Registration, Guid? Seat, bool Live, DateTimeOffset At, string? Told);

    private static async Task<List<Said>> SaidAsync(SqlConnection connection, Guid through, CancellationToken ct, SqlTransaction? tx = null, Guid? member = null)
    {
        await using var cmd = new SqlCommand($"""
            SELECT t.member_id, t.version, t.registration_id, e.access_id, CASE WHEN e.registration_id IS NOT NULL AND e.ended_at IS NULL THEN 1 ELSE 0 END, t.at, t.told_controller
              FROM app.group_through t {(tx is null ? "" : "WITH (UPDLOCK)")} LEFT JOIN app.group_person e ON e.registration_id = t.registration_id
             WHERE t.through_id = @through AND (@member IS NULL OR t.member_id = @member);
            """, connection, tx);
        cmd.Parameters.AddWithValue("@through", through);
        cmd.Parameters.Add("@member", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)member ?? DBNull.Value;
        var said = new List<Said>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            said.Add(new Said(reader.GetGuid(0), reader.GetInt32(1), reader.IsDBNull(2) ? null : reader.GetGuid(2), reader.IsDBNull(3) ? null : reader.GetGuid(3), reader.GetInt32(4) == 1, reader.GetDateTimeOffset(5),
                reader.IsDBNull(6) ? null : reader.GetString(6)));
        return said;
    }

    /// <summary>
    /// What these members have sent and what still lies there, each answer in the copy that was sealed for them, under the words they answered to.
    /// Only for themselves: the key of the place is sealed for the person, or for the link that their browser kept.
    /// </summary>
    private static async Task<Dictionary<Guid, object>> SentAsync(SqlConnection connection, Guid group, IEnumerable<Said> said, CancellationToken ct)
    {
        var sent = new Dictionary<Guid, object>();
        Dictionary<int, Doc>? docs = null;
        foreach (var one in said)
        {
            if (one is not { Live: true, Registration: { } registration, Seat: { } seat }) continue;
            docs ??= (await VersionsAsync(connection, group, ct)).ToDictionary(v => v.Version, v => Stored(v.Doc));
            await using var cmd = new SqlCommand("""
                SELECT g.version, (SELECT TOP 1 h.seat_key_sealed FROM app.access_holder h WHERE h.access_id = g.access_id AND h.role_id = g.role_id AND h.until IS NULL),
                       CASE WHEN g.role_id IS NULL THEN s.seat_key_sealed END
                  FROM app.group_person g JOIN app.access s ON s.id = g.access_id WHERE g.registration_id = @id;
                SELECT field_id, value_sealed, seat_key_sealed FROM app.registration_value WHERE registration_id = @id;
                """, connection);
            cmd.Parameters.AddWithValue("@id", registration);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) continue;
            var read = docs.GetValueOrDefault(reader.GetInt32(0));
            var (forPerson, forLink) = (reader.IsDBNull(1) ? null : (byte[])reader[1], reader.IsDBNull(2) ? null : (byte[])reader[2]);
            var values = new List<object>();
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var field = reader.GetGuid(0);
                var words = read?.Entries.FirstOrDefault(e => e.Id == field);
                values.Add(new
                {
                    fieldId = Ids.ToText(field), label = words?.Label, kind = words?.Kind, identity = words?.Identity,
                    @sealed = Base64Url.Encode((byte[])reader[1]), seatKeySealed = reader.IsDBNull(2) ? null : Base64Url.Encode((byte[])reader[2])
                });
            }
            sent[one.Member] = new { seatId = Ids.ToText(seat), forPerson = forPerson is null ? null : Base64Url.Encode(forPerson), forLink = forLink is null ? null : Base64Url.Encode(forLink), values };
        }
        return sent;
    }

    /// <summary>
    /// What is new for a member who has said something (<see cref="NewsOf"/>, as for a person inside), and who answers for the data now. The same
    /// for whoever sent something and whoever did not: otherwise those who lead the small group could tell the two apart by who has to answer
    /// once more. So it is never looked at which questions somebody answered.
    /// </summary>
    private static async Task<Func<Said, News>> SinceAsync(SqlConnection connection, Guid group, Doc newest, Controllers.Info? controller, CancellationToken ct)
    {
        /* The others there do not see members of a group: that somebody else's answer is shown is nothing new for them. */
        static Doc Asked(Doc doc) => doc with { Entries = [.. doc.AskedOf(Comes.Member).Select(e => e with { Shown = false })] };
        var (asked, now, none) = (Asked(newest), ControllerMark(controller), new HashSet<Guid>());
        var since = (await VersionsAsync(connection, group, ct)).ToDictionary(v => v.Version, v => NewsOf(Asked(Stored(v.Doc)), asked, none, none));
        var all = NewsOf(null, asked, none, none);
        return said => since.GetValueOrDefault(said.Version, all) with { Controller = now is not null && said.Told != now };
    }

    private static readonly News NothingNew = new([], [], [], [], [], [], [], false);

    private static async Task GoingAsync(HttpContext ctx, Db db, string? token, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var ct = ctx.RequestAborted;
        IReadOnlyCollection<Guid>? self = null;
        if (await OnAsync(connection, ct))
        {
            if (token is not null)
            {
                if (await Seat.LiveSeatAsync(connection, token, gated: true, ct) is { } seat && await ReadsAsync(connection, null, seat.Id, id, ct)) self = [seat.Id];
            }
            else if (await Callers.OfAsync(ctx, db, connection) is { } caller && await Area.MayAsync(connection, caller, id, Capability.Read, ct))
            {
                /* A link that everybody of the group has is nobody: it is told what is asked, and says who it is before it answers. */
                self = caller.AccountId is { } account ? await PersonsAsync(connection, account, ct) : [];
            }
        }
        if (self is null) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(await GoingOfAsync(connection, id, self, ct));
    }

    /// <summary>Where this group goes, for its members; <paramref name="self"/>: the persons of an account or one personal link.</summary>
    internal static async Task<object> GoingOfAsync(SqlConnection connection, Guid small, IReadOnlyCollection<Guid> self, CancellationToken ct)
    {
        var going = new List<object>();
        var ended = new List<object>();
        var members = new List<Guid>();
        var goes = (await GoesAsync(connection, small, ct)).Where(g => g.LetIn).ToList();
        if (goes.Count > 0)
            foreach (var one in self)
                if (await ReadsAsync(connection, null, one, small, ct)) members.Add(one);

        foreach (var to in goes)
        {
            var said = (await SaidAsync(connection, to.Registration, ct)).Where(s => members.Contains(s.Member)).ToList();
            if (to.Ended is { } end)
            {
                ended.Add(new { entryId = Ids.ToText(to.Registration), name = to.Name, endedAt = end, sent = said.Any(s => s.Registration is not null) });
                continue;
            }
            var sent = await SentAsync(connection, to.Group, said, ct);
            if (await StateAsync(connection, to.Group, ct) is not { Version: > 0 } state || await DocAsync(connection, to.Group, state.Version, ct) is not { } doc)
            {
                /* It describes nothing (any more). Whoever has sent something still reads that, and can take it back. */
                if (sent.Count > 0)
                    going.Add(new
                    {
                        entryId = Ids.ToText(to.Registration), areaId = Ids.ToText(to.Group), name = to.Name, since = to.At, version = 0, open = false, stamp = "", keys = (object?)null,
                        entries = Array.Empty<object>(), parts = Array.Empty<object>(), places = Array.Empty<object>(), controller = Controllers.Json(await Controllers.OfAreaAsync(connection, to.Group, ct)),
                        mine = said.Where(s => s.Live).Select(s => new { memberId = Ids.ToText(s.Member), at = s.At, state = "sent", again = false, news = NothingNew, sent = sent.GetValueOrDefault(s.Member) })
                    });
                continue;
            }

            var asked = doc.AskedOf(Comes.Member);
            var rows = await PartsAsync(connection, to.Group, ct);
            var keys = doc.Parts.ToDictionary(p => p.AreaId, p => p.Key);
            var seen = await SeenAsync(connection, to.Group, rows, DateTimeOffset.UtcNow, ct);
            var kept = new Dictionary<Guid, Guid>();
            if (state.FormId is { } form && rows.FirstOrDefault(p => p.Part == Person) is { } person)
                foreach (var field in await DescribedFieldsAsync(connection, form, person.AreaId, doc, ct)) kept[field.Id] = field.AreaId;
            var controller = await Controllers.OfAreaAsync(connection, to.Group, ct);
            var open = await OpenAsync(connection, state, controller, ct);
            var since = await SinceAsync(connection, to.Group, doc, controller, ct);

            going.Add(new
            {
                entryId = Ids.ToText(to.Registration), areaId = Ids.ToText(to.Group), name = to.Name, since = to.At,
                version = state.Version, open, stamp = StampOf(state.Version, seen, keys, kept, controller, numbers: false),
                keys = open && asked.Count > 0 ? await IntakeKeysAsync(connection, doc, ct) : null,
                /* Empty: it asks nothing about the members, and the page says exactly that. */
                entries = asked.Select(e => new
                {
                    id = Ids.ToText(e.Id), kind = e.Kind, identity = e.Identity, label = e.Label, help = e.Help, options = e.Options, purpose = e.Purpose,
                    required = e.Required, when = e.When,
                    kept = kept.TryGetValue(e.Id, out var area) && area != e.Kept ? area == to.Group ? "group" : keys.GetValueOrDefault(area) ?? "elsewhere" : keys[e.Kept],
                    /* Nobody but those it is kept for: the others there do not see members of a group. */
                    shown = false, until = UntilJson(e.Until), replaces = e.Replaces is { } r ? Ids.ToText(r) : null
                }),
                parts = doc.Parts.Select(p => new { key = p.Key, part = p.Part }),
                places = PlacesJson(seen, keys, numbers: false),
                controller = Controllers.Json(controller),
                mine = said.Select(s => (Said: s, News: since(s))).Select(x => new
                {
                    memberId = Ids.ToText(x.Said.Member), at = x.Said.At,
                    state = x.Said.Registration is null ? "nothing" : x.Said.Live ? "sent" : "gone",
                    /* The large group asks or says something new since: it comes once more. */
                    again = x.News.Any, news = x.News,
                    seatId = x.Said is { Live: true, Seat: { } seat } ? Ids.ToText(seat) : null,
                    sent = sent.GetValueOrDefault(x.Said.Member)
                })
            });
        }
        return new { areaId = Ids.ToText(small), members = members.Select(Ids.ToText), going, ended };
    }

    /* -- What a member sends --------------------------------------------------- */

    /// <summary><c>RoleId</c>: with an account and nothing to send, which person says it. <c>Controller</c>: with nothing to send, who answers for the data
    /// on the page that was read (<see cref="ControllerMark"/>); left out or not true any more, this member is told again.
    /// </summary>
    public sealed record MemberRequest(int Version, string? Stamp = null, IReadOnlyList<Form.ValueIn>? Values = null, EnterSeat? Seat = null,
        EnterHolder? Holder = null, string? RoleId = null, string? Controller = null)
    {
        /// <summary>By the address, not by the request: false is nothing, or no longer.</summary>
        internal bool Sends { get; init; }
        /// <summary>What was sent stays, and the newest text has been read.</summary>
        internal bool Keeps { get; init; }
    }

    private static async Task MemberAsync(HttpContext ctx, Db db, string? token, Guid id, Guid entry, MemberRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var ct = ctx.RequestAborted;
        if (!await OnAsync(connection, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }

        Guid member;
        if (token is not null)
        {
            if (await Seat.LiveSeatAsync(connection, token, gated: true, ct) is not { } seat) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
            member = seat.Id;
        }
        else
        {
            if (await Auth.WhoAsync(ctx, db) is not { } who) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
            /* Only one's own person. A role one holds is somebody else's, or everybody's. */
            if (!Guid.TryParse(body.Sends ? body.Holder?.RoleId : body.RoleId, out member) || !(await PersonsAsync(connection, who.AccountId, ct)).Contains(member))
            {
                await Fail(ctx, StatusCodes.Status403Forbidden, "To nie jest Twoja osoba.");
                return;
            }
        }

        var done = await MemberOfAsync(connection, member, token is not null, id, entry, body, ct);
        if (done.Error is not null) { await Fail(ctx, done.Status, done.Error, done.Code); return; }
        await ctx.Response.WriteAsJsonAsync(new { entryId = Ids.ToText(entry), sent = body.Sends || body.Keeps, seatId = body.Sends ? Ids.ToText(done.Seat) : null });
    }

    /// <summary>The core, without HTTP. <paramref name="member"/> is proven by the caller: a person of the account, or the personal link itself.</summary>
    internal static async Task<Entered> MemberOfAsync(SqlConnection connection, Guid member, bool place, Guid small, Guid through, MemberRequest body, CancellationToken ct)
    {
        Wanted? wanted = null;
        if (body.Sends)
        {
            if (ReadEnter(new EnterRequest(body.Version, body.Stamp, body.Values, body.Seat, body.Holder), out wanted) is { } wrong) return Not(StatusCodes.Status400BadRequest, wrong);
            if (place != wanted!.Holder is null) return Not(StatusCodes.Status400BadRequest, "Nieczytelne dane wejścia.");
        }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        try
        {
            var done = await MemberUnderLockAsync(connection, tx, member, small, through, body, wanted, ct);
            if (done.Error is null) await tx.CommitAsync(ct); else await tx.RollbackAsync(ct);
            return done;
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            if (tx.Connection is not null) await tx.RollbackAsync(ct);
            return Not(StatusCodes.Status409Conflict, "To już zostało wysłane.", "already");
        }
    }

    private static async Task<Entered> MemberUnderLockAsync(SqlConnection connection, SqlTransaction tx, Guid member, Guid small, Guid through,
        MemberRequest body, Wanted? wanted, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        await EntryGate.LockAsync(connection, tx, ct);

        /* Before anything else: whoever does not belong here is told the same about an entry that exists and one that does not. */
        if (!await ReadsAsync(connection, tx, member, small, ct)) return Not(StatusCodes.Status404NotFound, NoGroup);
        Guid group;
        await using (var cmd = new SqlCommand("""
            SELECT area_id FROM app.group_person WITH (UPDLOCK)
             WHERE registration_id = @through AND group_id = @small AND through_id IS NULL AND ended_at IS NULL AND let_in_at IS NOT NULL;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@through", through);
            cmd.Parameters.AddWithValue("@small", small);
            if (await cmd.ExecuteScalarAsync(ct) is not Guid found) return Not(StatusCodes.Status404NotFound, "Twoja grupa tam nie idzie.", "ended");
            group = found;
        }
        var had = (await SaidAsync(connection, through, ct, tx, member)).FirstOrDefault();
        var state = await StateAsync(connection, group, ct, tx);
        var doc = state is { Version: > 0 } ? await DocAsync(connection, group, state.Version, ct, tx) : null;
        if (body.Keeps && had is not { Live: true }) return Not(StatusCodes.Status409Conflict, "Nic od Ciebie już tam nie leży.", "gone");
        if (wanted is null && !body.Keeps)
        {
            /* Taking it back never depends on having read the newest text, nor on whether the large group asks or describes anything today. */
            if (had?.Registration is { } sent) await CloseAsync(connection, tx, [sent], now, ct);
            var told = ControllerMark(await Controllers.OfAreaAsync(connection, group, ct, tx: tx));
            await SayAsync(connection, tx, through, member, Math.Clamp(body.Version, 1, Math.Max(state?.Version ?? 1, 1)), null, string.Equals(told, body.Controller, StringComparison.OrdinalIgnoreCase) ? told : null, now, ct);
            return new Entered(StatusCodes.Status200OK);
        }

        if (state is null || doc is null) return Not(StatusCodes.Status404NotFound, NoGroup);
        if (wanted is not null && had is { Live: true } && had.Seat == wanted.Seat) return Not(StatusCodes.Status409Conflict, "To już zostało wysłane.", "already");
        var asked = doc.AskedOf(Comes.Member);
        if (asked.Count == 0) return Not(StatusCodes.Status409Conflict, "Ta grupa o nic nie pyta członków Twojej grupy.", "nothing");

        /* What was read is still what is true — as at entering. */
        var controller = await Controllers.OfAreaAsync(connection, group, ct, tx: tx);
        if (wanted is not null && !await OpenAsync(connection, state, controller, ct, tx)) return Not(StatusCodes.Status409Conflict, ClosedWords, "closed");
        var parts = await PartsAsync(connection, group, ct, tx);
        var personPart = parts.First(p => p.Part == Person).AreaId;
        var fields = await DescribedFieldsAsync(connection, state.FormId!.Value, personPart, doc, ct, tx);
        var seen = await SeenAsync(connection, group, parts, now, ct, tx);
        if (body.Version != state.Version || body.Stamp != StampOf(state.Version, seen, doc.Parts.ToDictionary(p => p.AreaId, p => p.Key),
                fields.ToDictionary(f => f.Id, f => f.AreaId), controller, false))
            return Not(StatusCodes.Status409Conflict, ChangedWords, "changed");

        if (wanted is null)
        {
            /* The day it was sent stays: only what has been read is newer. */
            await using var cmd = new SqlCommand("""
                UPDATE app.group_through SET version = @version, told_controller = @told WHERE through_id = @through AND member_id = @member;
                UPDATE app.group_person SET asked_version = @version WHERE registration_id = @registration;
                """, connection, tx);
            cmd.Parameters.AddWithValue("@version", state.Version);
            cmd.Parameters.AddWithValue("@through", through);
            cmd.Parameters.AddWithValue("@member", member);
            cmd.Parameters.AddWithValue("@registration", had!.Registration!.Value);
            cmd.Parameters.Add("@told", System.Data.SqlDbType.NVarChar, 60).Value = (object?)ControllerMark(controller) ?? DBNull.Value;
            await cmd.ExecuteNonQueryAsync(ct);
            return new Entered(StatusCodes.Status200OK, Registration: had.Registration.Value, Seat: had.Seat!.Value);
        }

        if (wanted.Values.Any(v => asked.All(e => e.Id != v.Field) || fields.All(f => f.Id != v.Field)))
            return Not(StatusCodes.Status400BadRequest, "Odpowiedź na pole, którego tu nie ma.");
        if (asked.FirstOrDefault(e => e.Required && e.When is null && fields.Any(f => f.Id == e.Id) && wanted.Values.All(v => v.Field != e.Id)) is { } missing)
            return Not(StatusCodes.Status400BadRequest, $"Brakuje odpowiedzi: {missing.Label}.", "missing");

        await using (var many = new SqlCommand("SELECT COUNT(*) FROM app.group_person WHERE through_id = @through;", connection, tx))
        {
            many.Parameters.AddWithValue("@through", through);
            if ((int)(await many.ExecuteScalarAsync(ct))! >= MaxThrough) return Not(StatusCodes.Status429TooManyRequests, "Z tej grupy przyszło już bardzo wiele odpowiedzi.", "full");
        }

        if (had?.Registration is { } before) await CloseAsync(connection, tx, [before], now, ct);
        var registration = Ids.NewId();
        await WriteEntryAsync(connection, tx, group, personPart, state, wanted, registration, null, null, false, false, now, ct, through);
        await SayAsync(connection, tx, through, member, state.Version, registration, ControllerMark(controller), now, ct);
        return new Entered(StatusCodes.Status200OK, Registration: registration, Seat: wanted.Seat);
    }

    /// <summary><paramref name="told"/>: who answers for the data, as this member has just read it; <c>null</c>: it stays what they were told before.</summary>
    private static async Task SayAsync(SqlConnection connection, SqlTransaction tx, Guid through, Guid member, int version, Guid? registration, string? told, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            UPDATE app.group_through SET version = @version, registration_id = @registration, told_controller = COALESCE(@told, told_controller), at = @now WHERE through_id = @through AND member_id = @member;
            IF @@ROWCOUNT = 0
                INSERT INTO app.group_through (through_id, member_id, version, registration_id, told_controller, at) VALUES (@through, @member, @version, @registration, @told, @now);
            """, connection, tx);
        cmd.Parameters.Add("@told", System.Data.SqlDbType.NVarChar, 60).Value = (object?)told ?? DBNull.Value;
        cmd.Parameters.AddWithValue("@through", through);
        cmd.Parameters.AddWithValue("@member", member);
        cmd.Parameters.AddWithValue("@version", version);
        cmd.Parameters.Add("@registration", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)registration ?? DBNull.Value;
        cmd.Parameters.AddWithValue("@now", now);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /* -- For whoever leads the small group ------------------------------------- */

    /// <summary>
    /// Where the group goes, who of its people has answered — not what, and not whether they sent something — and through which role it can
    /// enter another group.
    /// </summary>
    private static async Task OursAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var ct = ctx.RequestAborted;
        if (!await OnAsync(connection, ct) || !await Area.MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ct))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, NoGroup);
            return;
        }

        var held = (await Workspace.RolesOfAsync(connection, who.Value.AccountId, ct)).Select(r => r.Id).ToHashSet();
        var members = await MembersOfAsync(connection, id, ct);
        var going = new List<object>();
        foreach (var to in await GoesAsync(connection, id, ct))
        {
            var leaving = to.LetIn && to.Role is { } having && held.Contains(having) ? (await EntryGate.LeavingAsync(connection, null, [having], to.Group, ct))[having] : null;
            var doc = await NewestAsync(connection, to.Group, ct);
            var asked = doc?.AskedOf(Comes.Member) ?? [];
            List<Guid> answered = [];
            if (doc is not null && to.Ended is null && asked.Count > 0)
            {
                var since = await SinceAsync(connection, to.Group, doc, await Controllers.OfAreaAsync(connection, to.Group, ct), ct);
                answered = [.. (await SaidAsync(connection, to.Registration, ct)).Where(s => !since(s).Any).Select(s => s.Member)];
            }
            going.Add(new
            {
                entryId = Ids.ToText(to.Registration), areaId = Ids.ToText(to.Group),
                /* Who asks to be let in learns nothing by asking: not even the full name, with the groups it lies in. */
                name = to.LetIn ? to.Name : null, letIn = to.LetIn, since = to.At, endedAt = to.Ended,
                /* May I take it out: do I hold the role it entered through? */
                mine = to.Role is { } role && held.Contains(role),
                /* What else ends when it goes. */
                more = to.Ended is null && leaving?.More == true,
                /* Through another role its leaders go on reading that group; once it has gone: they still do. */
                stays = to.Ended is null ? leaving?.Stays == true : leaving?.Reads == true,
                /* The role it is there with, and how many have it: all of them are there. */
                roleId = to.Role is { } at && held.Contains(at) ? Ids.ToText(at) : null, people = to.Role is { } its && to.Ended is null ? await EntryGate.LedByAsync(connection, null, its, ct) : null,
                asks = asked.Select(e => e.Label),
                answered = answered.Select(Ids.ToText)
            });
        }
        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id), going,
            people = members.Select(m => new
            {
                memberId = Ids.ToText(m.Id), place = m.Place, nameSealed = m.Name is null ? null : Base64Url.Encode(m.Name), nameEpoch = m.Epoch,
                nameAreaId = m.NameArea is { } area ? Ids.ToText(area) : null
            }),
            roles = await LeadingRolesAsync(connection, id, held, ct)
        });
    }

    /// <summary>The roles that lead this group and that the caller holds, each with how many people hold it: they all come along.</summary>
    private static async Task<List<object>> LeadingRolesAsync(SqlConnection connection, Guid group, HashSet<Guid> held, CancellationToken ct)
    {
        var roles = new List<(Guid Id, bool Others)>();
        await using (var cmd = new SqlCommand("""
            SELECT DISTINCT r.id, CASE WHEN EXISTS (SELECT 1 FROM app.certificate o WHERE o.scope_kind = N'area' AND o.scope_id <> @group AND o.subject_role_id = r.id
                                                       AND o.revoked_at IS NULL AND o.expires_at > @now
                                                       AND NOT EXISTS (SELECT 1 FROM app.group_part p WHERE p.area_id = o.scope_id AND p.group_id = @group)) THEN 1 ELSE 0 END
              FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL AND r.kind NOT IN (N'account', N'person')
             WHERE c.scope_kind = N'area' AND c.scope_id = @group AND c.capability = N'admin' AND c.revoked_at IS NULL AND c.expires_at > @now
               AND NOT EXISTS (SELECT 1 FROM app.invitation i WHERE i.role_id = r.id);
            """, connection))
        {
            cmd.Parameters.AddWithValue("@group", group);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) roles.Add((reader.GetGuid(0), reader.GetInt32(1) == 1));
        }

        var found = new List<object>();
        foreach (var (role, others) in roles.Where(r => held.Contains(r.Id)))
        {
            var people = await EntryGate.LedByAsync(connection, null, role, ct);
            /* elsewhere: it leads or reads other groups too. open: a link or another role leads to it, so the group does not enter with it. */
            found.Add(new { roleId = Ids.ToText(role), people = people ?? 0, elsewhere = others, open = people is null });
        }
        return found;
    }

    /* -- For whoever lets people into the large group --------------------------- */

    /// <summary>For the role each group is here with: how many persons lead that group now.</summary>
    private static async Task<Dictionary<Guid, int>> LeadingHereAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        var roles = new List<Guid>();
        await using (var cmd = new SqlCommand("""
            SELECT DISTINCT role_id FROM app.group_person WHERE area_id = @group AND group_id IS NOT NULL AND role_id IS NOT NULL AND through_id IS NULL AND ended_at IS NULL;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@group", group);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) roles.Add(reader.GetGuid(0));
        }
        var many = new Dictionary<Guid, int>();
        foreach (var role in roles) if (await EntryGate.LedByAsync(connection, null, role, ct) is { } people) many[role] = people;
        return many;
    }

    /// <summary>
    /// Where groups are with one of these roles: those areas and their parts. Whoever only holds a link that would make them lead one of these
    /// groups is not told where it goes; it stands at its entrance once they are in it.
    /// </summary>
    internal static async Task<HashSet<Guid>> WhereTheyAreAsync(SqlConnection connection, IReadOnlyCollection<Guid> roles, CancellationToken ct)
    {
        var there = new HashSet<Guid>();
        if (roles.Count == 0 || !await Schema.EntriesAsync(connection, ct)) return there;
        await using (var cmd = new SqlCommand($"""
            SELECT area_id FROM app.group_person
             WHERE role_id IN ({string.Join(", ", roles.Select((_, i) => $"@r{i}"))}) AND group_id IS NOT NULL AND through_id IS NULL AND ended_at IS NULL;
            """, connection))
        {
            foreach (var (role, i) in roles.Select((r, i) => (r, i))) cmd.Parameters.AddWithValue($"@r{i}", role);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) there.Add(reader.GetGuid(0));
        }
        foreach (var group in there.ToList()) there.UnionWith((await PartsAsync(connection, group, ct)).Select(p => p.AreaId));
        return there;
    }

    /// <summary>
    /// What members of groups have sent, each with the entry of their group, and the groups that went out lately. How many members a group has
    /// is not known here and not said: only who sent something.
    /// </summary>
    private static async Task<object> ThroughAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        var (entries, back) = (new List<object>(), new List<object>());
        var left = new List<(Guid Registration, DateTimeOffset At, Guid? Role)>();
        await using var cmd = new SqlCommand("""
            SELECT registration_id, access_id, through_id, version, created_at FROM app.group_person
             WHERE area_id = @group AND through_id IS NOT NULL AND ended_at IS NULL ORDER BY created_at;
            SELECT e.registration_id, e.ended_at, CASE WHEN EXISTS (SELECT 1 FROM app.group_person n WHERE n.area_id = @group AND n.role_id = e.role_id AND n.let_in_at IS NOT NULL AND n.ended_at IS NULL) THEN NULL ELSE e.role_id END
              FROM app.group_person e
             WHERE e.area_id = @group AND e.through_id IS NULL AND e.group_id IS NOT NULL AND e.let_in_at IS NOT NULL AND e.ended_at > @since ORDER BY e.ended_at DESC;
            /* Taken back, put aside, or over with their group: as long as the answers are here, somebody can read and delete them. */
            SELECT e.registration_id, e.ended_at FROM app.group_person e
             WHERE e.area_id = @group AND (e.through_id IS NOT NULL OR e.group_id IS NOT NULL) AND e.ended_at IS NOT NULL
               AND EXISTS (SELECT 1 FROM app.registration_value v WHERE v.registration_id = e.registration_id) ORDER BY e.ended_at DESC;
            """, connection);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@since", DateTimeOffset.UtcNow.AddDays(-ToldDays));
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct))
                entries.Add(new { registrationId = Ids.ToText(reader.GetGuid(0)), seatId = Ids.ToText(reader.GetGuid(1)), entryId = Ids.ToText(reader.GetGuid(2)), version = reader.GetInt32(3), at = reader.GetDateTimeOffset(4) });
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) left.Add((reader.GetGuid(0), reader.GetDateTimeOffset(1), reader.IsDBNull(2) ? null : reader.GetGuid(2)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) back.Add(new { registrationId = Ids.ToText(reader.GetGuid(0)), at = reader.GetDateTimeOffset(1) });
        }

        /* It has gone, and its leaders still read here through another role: only an administrator can end that. */
        var now = await EntryGate.LeavingAsync(connection, null, [.. left.Where(l => l.Role is not null).Select(l => l.Role!.Value)], group, ct);
        return new
        {
            entries, back,
            left = left.Select(l => new { registrationId = Ids.ToText(l.Registration), at = l.At, stays = l.Role is { } role && now.GetValueOrDefault(role)?.Reads == true })
        };
    }
}
