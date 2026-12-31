using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WHO IS IN A DESCRIBED GROUP (0170): the name after agreeing, letting somebody in who asked, and leaving.
///
/// <para>
/// <b>The name.</b> In a described group nobody's name is written down for the others before that person said yes
/// (<see cref="NameRefusalAsync"/>). Saying yes and taking it back stand in the log <c>app.group_agreement</c>; taking it back removes the name
/// at the same moment. Whoever leads or helps to lead came without the questions, so only they themselves can put their name there.
/// </para>
///
/// <para>
/// <b>Leaving.</b> The entry ends and so does everything it gave, in one step. The answers stay with the administrators until they are deleted
/// there; what somebody read before stays with them, no service can take that back.
/// </para>
/// </summary>
public static partial class Entry
{
    /* -- The name ------------------------------------------------------------- */

    private static readonly Refusal NotAgreed = new("agree", "Tę osobę widać tu z imienia dopiero wtedy, gdy sama się na to zgodzi.");

    /// <summary>
    /// May this name be written down in the group? <c>null</c>: yes. In the transaction that writes it: whoever takes the agreement back at the
    /// same moment comes before or after, never in between.
    /// </summary>
    internal static async Task<Refusal?> NameRefusalAsync(SqlConnection connection, SqlTransaction tx, Guid group, Guid role, Guid byRole, CancellationToken ct)
    {
        if (!await DescribedAsync(connection, group, ct, tx)) return null;
        await using (var cmd = new SqlCommand("SELECT kind FROM app.role WHERE id = @role;", connection, tx))
        {
            cmd.Parameters.AddWithValue("@role", role);
            /* The name of a role ("Members") is nobody's name — but the role by which a whole group entered stands for that group. */
            var person = await cmd.ExecuteScalarAsync(ct) is "person";
            if (await LiveEntryAsync(connection, tx, group, role, ct) is { } entry) return (await NameAgreedAsync(connection, group, ct, tx))(entry.AgreedVersion, entry.Comes) ? null : NotAgreed;
            return !person || role == byRole ? null : NotAgreed;
        }
    }

    /// <summary>Do the others see the name of whoever says yes to this?</summary>
    internal static bool ShowsName(Doc doc, Comes comes) => doc.AskedOf(comes).Any(e => IsName(e, comes));

    /// <summary>A part of the name of a person, or the name of the group that comes.</summary>
    private static bool IsName(DocEntry e, Comes comes) => e.Shown && (comes == Comes.Group ? e.About == AboutName : NameParts.Contains(e.Identity));

    /// <summary>
    /// Whoever said yes to version n, did they say yes to their name? Only if that text showed a part of it which the newest still shows: a yes
    /// to "Instrument" says nothing about the name.
    /// </summary>
    internal static async Task<Func<int?, Comes, bool>> NameAgreedAsync(SqlConnection connection, Guid group, CancellationToken ct, SqlTransaction? tx = null)
    {
        var docs = (await VersionsAsync(connection, group, ct, tx)).Select(v => (v.Version, Doc: Stored(v.Doc))).ToList();
        if (docs.Count == 0) return (_, _) => false;
        HashSet<int> Said(Comes comes)
        {
            var now = docs.MaxBy(d => d.Version).Doc.AskedOf(comes).Where(e => IsName(e, comes)).Select(e => e.Id).ToHashSet();
            return docs.Where(d => d.Doc.Entries.Any(e => e.Shown && now.Contains(e.Id))).Select(d => d.Version).ToHashSet();
        }
        var (person, whole) = (Said(Comes.Person), Said(Comes.Group));
        return (version, comes) => version is { } v && (comes == Comes.Group ? whole : person).Contains(v);
    }

    /// <summary>
    /// SQL: how the place <paramref name="seat"/> is called in the group <paramref name="area"/>, as (area_id, name_sealed, name_epoch) — the name
    /// it agreed to show there, sealed for the group; otherwise the one for the office, which only the office can open.
    /// </summary>
    internal static async Task<string> SeatNameAsync(SqlConnection connection, string seat, string area, CancellationToken ct) =>
        await Schema.EntriesAsync(connection, ct)
            ? $"""
                SELECT TOP 1 n.name_sealed, n.name_epoch, n.area_id FROM (
                    SELECT 0 AS o, g.name_sealed, g.shown_epoch AS name_epoch, g.area_id FROM app.group_person g
                     WHERE g.access_id = {seat} AND g.area_id = {area} AND g.ended_at IS NULL AND g.through_id IS NULL AND g.name_sealed IS NOT NULL
                    UNION ALL
                    SELECT 1, x.name_sealed, x.name_epoch, x.area_id FROM app.access x WHERE x.id = {seat}) n
                ORDER BY n.o
                """
            : $"SELECT x.name_sealed, x.name_epoch, x.area_id FROM app.access x WHERE x.id = {seat}";

    /// <summary><c>Version</c>: the description the person has just read.</summary>
    public sealed record AgreeRequest(string? RegistrationId, int Version, bool Agreed);

    private static async Task AgreeAsync(HttpContext ctx, Db db, string? token, Guid id, AgreeRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await SelfAsync(ctx, db, connection, token) is not { } self) return;
        if (!Guid.TryParse(body.RegistrationId, out var registration)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator."); return; }
        var no = await AgreeOfAsync(connection, self, id, registration, body.Version, body.Agreed, ctx.RequestAborted);
        if (no is { } wrong) { await Fail(ctx, wrong.Status, wrong.Error!, wrong.Code); return; }
        await ctx.Response.WriteAsJsonAsync(new { registrationId = Ids.ToText(registration), agreed = body.Agreed });
    }

    /// <summary>The person themselves says whether the others see their name — also later, and as often as they like. <c>null</c>: done.</summary>
    internal static async Task<Entered?> AgreeOfAsync(
        SqlConnection connection, IReadOnlyCollection<Guid> self, Guid group, Guid registration, int version, bool agreed, CancellationToken ct)
    {
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (await OwnAsync(connection, tx, self, group, registration, ct) is not { } entry) return Not(StatusCodes.Status404NotFound, NoGroup);
        var state = await StateAsync(connection, group, ct, tx);
        /* Taking it back never depends on having read the newest text. */
        if (agreed && (state is null || state.Version != version)) return Not(StatusCodes.Status409Conflict, ChangedWords, "changed");
        if (await SayAsync(connection, tx, group, entry, state, agreed ? await DocAsync(connection, group, version, ct, tx) : null, version, agreed, DateTimeOffset.UtcNow, ct) is { } no) return no;
        await tx.CommitAsync(ct);
        return null;
    }

    /// <summary>The yes or no itself, in the transaction of the caller. <c>null</c>: written.</summary>
    private static async Task<Entered?> SayAsync(SqlConnection connection, SqlTransaction tx, Guid group, LiveEntry entry, State? state, Doc? doc, int version, bool agreed,
        DateTimeOffset now, CancellationToken ct)
    {
        if (agreed && doc?.AskedOf(entry.Comes).Any(e => e.Shown) != true)
            return Not(StatusCodes.Status409Conflict, "Ta grupa nikomu nie pokazuje danych uczestników.", "nothing");

        await using var cmd = new SqlCommand($"""
            UPDATE app.group_person SET agreed_version = @agreed, asked_version = CASE WHEN @version > asked_version THEN @version ELSE asked_version END
                   {(agreed ? "" : ", name_sealed = NULL, shown_sealed = NULL, shown_epoch = NULL")}
             WHERE registration_id = @id;
            {(agreed ? "" : "DELETE FROM app.area_member_name WHERE area_id = @group AND role_id = @role;")}
            INSERT INTO app.group_agreement (id, registration_id, version, agreed, at) VALUES (@log, @id, @version, @yes, @now);
            """, connection, tx);
        cmd.Parameters.AddWithValue("@id", entry.Registration);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.Add("@role", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)entry.Role ?? DBNull.Value;
        cmd.Parameters.Add("@agreed", System.Data.SqlDbType.Int).Value = agreed ? version : DBNull.Value;
        cmd.Parameters.AddWithValue("@version", agreed ? version : Math.Max(entry.AskedVersion, Math.Min(version, state?.Version ?? 0)));
        cmd.Parameters.AddWithValue("@yes", agreed);
        cmd.Parameters.AddWithValue("@log", Ids.NewId());
        cmd.Parameters.AddWithValue("@now", now);
        await cmd.ExecuteNonQueryAsync(ct);
        return null;
    }

    public sealed record ShownRequest(string? RegistrationId, string? NameSealed, int Epoch, string? ShownSealed = null);

    /// <summary>
    /// What the others of the group see of somebody, sealed with the key of the group: their own browser writes it when they are in. An account
    /// writes its name as in every group (<c>Chat.NameAsync</c>, under the same rule) and here only the rest; a personal link writes both here.
    /// Both always together: they lie under one epoch of the key.
    /// </summary>
    private static async Task ShownAsync(HttpContext ctx, Db db, string? token, Guid id, ShownRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await SelfAsync(ctx, db, connection, token) is not { } self) return;
        byte[]? name = null, shown = null;
        if (!Guid.TryParse(body.RegistrationId, out var registration)
            || (!string.IsNullOrWhiteSpace(body.NameSealed) && (name = Names.Blob(body.NameSealed)) is null)
            || (!string.IsNullOrWhiteSpace(body.ShownSealed) && (shown = Seat.Envelope(body.ShownSealed)) is null))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna zapieczętowana nazwa.");
            return;
        }
        if (await ShownOfAsync(connection, self, id, registration, name, shown, body.Epoch, ctx.RequestAborted) is { } wrong)
        {
            await Fail(ctx, wrong.Status, wrong.Error!, wrong.Code);
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { registrationId = Ids.ToText(registration), named = true });
    }

    internal static async Task<Entered?> ShownOfAsync(SqlConnection connection, IReadOnlyCollection<Guid> self, Guid group, Guid registration,
        byte[]? name, byte[]? shown, int epoch, CancellationToken ct)
    {
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (await OwnAsync(connection, tx, self, group, registration, ct) is not { } entry) return Not(StatusCodes.Status404NotFound, NoGroup);
        if (entry.AgreedVersion is null || !entry.LetIn || (name is not null && !(await NameAgreedAsync(connection, group, ct, tx))(entry.AgreedVersion, entry.Comes)))
            return Not(StatusCodes.Status409Conflict, NotAgreed.Error, NotAgreed.Code);
        if (await Names.EpochProblemAsync(connection, tx, group, epoch, person: true, ct) is { } problem) return Not(StatusCodes.Status409Conflict, problem);
        await using var cmd = new SqlCommand("""
            UPDATE app.group_person SET name_sealed = @name, shown_sealed = @shown, shown_epoch = CASE WHEN @name IS NULL AND @shown IS NULL THEN NULL ELSE @epoch END WHERE registration_id = @id;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@id", registration);
        cmd.Parameters.AddBlob("@name", entry.Role is null ? name : null);
        cmd.Parameters.AddBlob("@shown", shown);
        cmd.Parameters.AddWithValue("@epoch", epoch);
        await cmd.ExecuteNonQueryAsync(ct);
        await tx.CommitAsync(ct);
        return null;
    }

    /* -- Whose entry it is ---------------------------------------------------- */

    /// <summary>Who asks about their own entry: the persons of the account, or the place behind a personal link. <c>null</c>: answered.</summary>
    private static async Task<IReadOnlyCollection<Guid>?> SelfAsync(HttpContext ctx, Db db, SqlConnection connection, string? token)
    {
        if (await OnAsync(connection, ctx.RequestAborted))
        {
            if (token is not null)
            {
                if (await Seat.LiveSeatAsync(connection, token, gated: true, ctx.RequestAborted) is { } seat) return [seat.Id];
            }
            else if (await Auth.WhoAsync(ctx, db) is { } who)
            {
                return await SpeaksForAsync(connection, who.AccountId, ctx.RequestAborted);
            }
            else
            {
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return null;
            }
        }
        await Fail(ctx, StatusCodes.Status404NotFound, NoGroup);
        return null;
    }

    /// <summary>The persons of an account with the roles they hold: whoever leads a group speaks for its entry in another one (<c>Entry.Group.cs</c>).</summary>
    internal static async Task<List<Guid>> SpeaksForAsync(SqlConnection connection, Guid account, CancellationToken ct) =>
        (await Workspace.RolesOfAsync(connection, account, ct)).Where(r => r.Kind != "account").Select(r => r.Id).ToList();

    internal static async Task<List<Guid>> PersonsAsync(SqlConnection connection, Guid account, CancellationToken ct) =>
        (await Workspace.RolesOfAsync(connection, account, ct)).Where(r => r.Kind == "person").Select(r => r.Id).ToList();

    private static async Task<LiveEntry?> OwnAsync(SqlConnection connection, SqlTransaction tx, IReadOnlyCollection<Guid> self, Guid group, Guid registration, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT {LiveEntryColumns} FROM app.group_person WITH (UPDLOCK) WHERE registration_id = @id AND area_id = @group AND ended_at IS NULL AND through_id IS NULL;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@id", registration);
        cmd.Parameters.AddWithValue("@group", group);
        LiveEntry? entry;
        await using (var reader = await cmd.ExecuteReaderAsync(ct)) entry = await reader.ReadAsync(ct) ? LiveEntryOf(reader) : null;
        return entry is not null && ((entry.Role is { } role && self.Contains(role)) || self.Contains(entry.Seat)) ? entry : null;
    }

    /* -- Leaving -------------------------------------------------------------- */

    public sealed record LeaveRequest(string? RegistrationId);

    private static readonly Refusal AlsoElsewhere = new("elsewhere",
        "Do tej grupy prowadzi też rola, która daje jeszcze coś innego albo pomaga ją prowadzić. Najpierw trzeba wyjąć tę osobę z tej roli — robią to prowadzący.");

    /// <summary>The one thing that keeps a group in: it would leave the other one with nobody who leads it.</summary>
    private static readonly Refusal LastThere = new("last", "Ta grupa prowadzi tamtą jako ostatnia. Najpierw daj jej prowadzenie komuś innemu.");

    private static async Task LeaveAsync(HttpContext ctx, Db db, string? token, Guid id, LeaveRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await SelfAsync(ctx, db, connection, token) is not { } self) return;
        if (!Guid.TryParse(body.RegistrationId, out var registration)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator."); return; }
        if (await LeaveOfAsync(connection, self, id, registration, ctx.RequestAborted) is { } wrong)
        {
            await Fail(ctx, wrong.Status, wrong.Error!, wrong.Code);
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), registrationId = Ids.ToText(registration), left = true });
    }

    /// <summary>Whoever entered goes, by themselves. <c>null</c>: gone.</summary>
    internal static async Task<Entered?> LeaveOfAsync(SqlConnection connection, IReadOnlyCollection<Guid> self, Guid group, Guid registration, CancellationToken ct)
    {
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        await EntryGate.LockAsync(connection, tx, ct);
        if (await OwnAsync(connection, tx, self, group, registration, ct) is null) return Not(StatusCodes.Status404NotFound, NoGroup);
        if (await EndAsync(connection, tx, registration, DateTimeOffset.UtcNow, ct) is { } no) return Not(StatusCodes.Status409Conflict, no.Error, no.Code);
        await tx.CommitAsync(ct);
        return null;
    }

    /// <summary>
    /// THE ENTRY ENDS, AND THE ACCESS WITH IT. A place loses its role. An account loses what leads the person into this group and nowhere else:
    /// the role of the link, their own certificate and key. What is left leads somewhere else too, or leads the group: that is not taken away
    /// in passing, and the answer says so. The caller holds the lock (<see cref="EntryGate.LockAsync"/>) and rolls back on a refusal.
    /// <c>null</c>: ended, or there was nothing to end.
    /// </summary>
    internal static async Task<Refusal?> EndAsync(SqlConnection connection, SqlTransaction tx, Guid registration, DateTimeOffset now, CancellationToken ct)
    {
        if (!await Schema.EntriesAsync(connection, ct, tx)) return null;
        Guid group, seat;
        Guid? person;
        bool through;
        int whole;
        await using (var cmd = new SqlCommand("""
            SELECT area_id, role_id, access_id, CASE WHEN through_id IS NULL THEN 0 ELSE 1 END, CASE WHEN group_id IS NULL THEN 0 WHEN let_in_at IS NULL THEN 1 ELSE 2 END
              FROM app.group_person WITH (UPDLOCK) WHERE registration_id = @id AND ended_at IS NULL;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@id", registration);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return null;
            (group, person, seat, through, whole) = (reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetGuid(1), reader.GetGuid(2), reader.GetInt32(3) == 1, reader.GetInt32(4));
        }

        /* What a member sent for their own group gives nothing: nothing is taken either, also not what the same person has here themselves. */
        if (whole > 0 && person is { } leaders)
        {
            /*
             * A group always gets out, and keeps every other role it has, also one it reads this group through: the page has said so. Its people
             * keep what is theirs alone. A request that only waits has given nothing, so nothing is taken.
             */
            if (whole == 2)
            {
                if (!await EntryGate.EndWaysAsync(connection, tx, leaders, group, now, ct)) return LastThere;
                await LeadersUnnamedAsync(connection, tx, leaders, group, now, ct);
            }
        }
        else if (!through && person is { } who && await EntryGate.StandsAsync(connection, tx, who, group, ct) is var stands and not EntryGate.Standing.Out)
        {
            if (stands == EntryGate.Standing.Leads) return AlsoElsewhere;
            foreach (var role in await EntryGate.OnlyWaysAsync(connection, tx, who, group, ct))
                await EntryGate.DropHeldAsync(connection, tx, who, role, now, ct);
            await using (var own = new SqlCommand("""
                UPDATE app.certificate SET revoked_at = @now WHERE scope_kind = N'area' AND scope_id = @group AND subject_role_id = @who AND revoked_at IS NULL;
                UPDATE app.key_grant SET destroyed_at = @now WHERE key_kind = N'epoch' AND key_ref = @group AND role_id = @who AND destroyed_at IS NULL;
                """, connection, tx))
            {
                own.Parameters.AddWithValue("@who", who);
                own.Parameters.AddWithValue("@group", group);
                own.Parameters.AddWithValue("@now", now);
                await own.ExecuteNonQueryAsync(ct);
            }
            if (await EntryGate.ReachesAsync(connection, tx, who, group, ct)) return AlsoElsewhere;
        }

        await CloseAsync(connection, tx, [registration], now, ct);
        /* Whoever was in only through this person or group goes with them. */
        if (!through) await EndGoneAsync(connection, tx, person is { } gone ? [gone, seat] : [seat], now, ct);
        return null;
    }

    /// <summary>
    /// The entries themselves: ended, their names gone, their places without the group. The answers and the log stay. With the entry of a group
    /// end the entries of its members: they were sent because the group goes there.
    /// </summary>
    private static async Task CloseAsync(SqlConnection connection, SqlTransaction tx, IReadOnlyCollection<Guid> registrations, DateTimeOffset now, CancellationToken ct)
    {
        foreach (var chunk in registrations.Chunk(500))
        {
            var ids = string.Join(", ", chunk.Select((_, i) => $"@i{i}"));
            await using var cmd = new SqlCommand($"""
                INSERT INTO app.group_agreement (id, registration_id, version, agreed, at)
                SELECT NEWID(), registration_id, COALESCE(agreed_version, version), 0, @now FROM app.group_person
                 WHERE (registration_id IN ({ids}) OR through_id IN ({ids})) AND ended_at IS NULL AND (agreed_version IS NOT NULL OR through_id IS NOT NULL);
                DELETE n FROM app.area_member_name n JOIN app.group_person e ON e.area_id = n.area_id AND e.role_id = n.role_id
                 WHERE e.registration_id IN ({ids}) AND e.ended_at IS NULL AND e.through_id IS NULL;
                DELETE r FROM app.access_role r JOIN app.group_person e ON e.access_id = r.access_id
                 WHERE e.registration_id IN ({ids}) AND e.ended_at IS NULL AND r.module_id IS NULL;
                UPDATE r SET withdrawn_at = COALESCE(r.withdrawn_at, @now) FROM app.registration r JOIN app.group_person e ON e.registration_id = r.id
                 WHERE e.registration_id IN ({ids}) OR (e.through_id IN ({ids}) AND e.ended_at IS NULL);
                UPDATE app.group_person SET ended_at = @now, agreed_version = NULL, name_sealed = NULL, shown_sealed = NULL, shown_epoch = NULL
                 WHERE (registration_id IN ({ids}) OR through_id IN ({ids})) AND ended_at IS NULL;
                """, connection, tx);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@i{i}", chunk[i]);
            cmd.Parameters.AddWithValue("@now", now);
            await cmd.ExecuteNonQueryAsync(ct);
        }
    }

    /// <summary>
    /// The persons with an entry whom the others see only as a number: they did not agree to show their name (or were not asked yet).
    /// </summary>
    internal static async Task<HashSet<Guid>> UnnamedAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        var persons = new HashSet<Guid>();
        foreach (var (who, person) in await QuietAsync(connection, group, ct))
            if (person) persons.Add(who);
        persons.UnionWith(await UnaskedLeadersAsync(connection, group, ct));
        return persons;
    }

    /// <summary>The same for the personal links of the group: neither their name nor the words on the link they came by are for the others.</summary>
    internal static async Task<HashSet<Guid>> UnnamedPlacesAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        var places = new HashSet<Guid>();
        foreach (var (who, person) in await QuietAsync(connection, group, ct))
            if (!person) places.Add(who);
        return places;
    }

    private static async Task<List<(Guid Who, bool Person)>> QuietAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        var rows = new List<(Guid Who, bool Person, int? Agreed, Comes Comes)>();
        if (!await Schema.EntriesAsync(connection, ct)) return [];
        await using (var cmd = new SqlCommand("SELECT COALESCE(role_id, access_id), CASE WHEN role_id IS NULL THEN 0 ELSE 1 END, agreed_version, group_id FROM app.group_person WHERE area_id = @group AND ended_at IS NULL AND through_id IS NULL;", connection))
        {
            cmd.Parameters.AddWithValue("@group", group);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) rows.Add((reader.GetGuid(0), reader.GetInt32(1) == 1, reader.IsDBNull(2) ? null : reader.GetInt32(2), reader.IsDBNull(3) ? Comes.Person : Comes.Group));
        }
        if (rows.Count == 0) return [];
        var agreed = await NameAgreedAsync(connection, group, ct);
        return rows.Where(r => !agreed(r.Agreed, r.Comes)).Select(r => (r.Who, r.Person)).ToList();
    }

    /// <summary>The same for a personal link: in which groups the others do not see its name.</summary>
    internal static async Task<HashSet<Guid>> UnnamedInAsync(SqlConnection connection, Guid seat, CancellationToken ct)
    {
        var groups = new HashSet<Guid>();
        if (!await Schema.EntriesAsync(connection, ct)) return groups;
        var rows = new List<(Guid Group, int? Agreed)>();
        await using (var cmd = new SqlCommand("SELECT area_id, agreed_version FROM app.group_person WHERE access_id = @seat AND ended_at IS NULL AND through_id IS NULL;", connection))
        {
            cmd.Parameters.AddWithValue("@seat", seat);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) rows.Add((reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetInt32(1)));
        }
        foreach (var (group, agreed) in rows)
            if (!(await NameAgreedAsync(connection, group, ct))(agreed, Comes.Person)) groups.Add(group);
        return groups;
    }

    /// <summary>
    /// Somebody was taken out in another way (a role, a certificate, a link that was taken back with everybody who came through it): the entries
    /// that lead nowhere any more end as well. So whoever comes back is asked again, and no name stays behind.
    /// <paramref name="rolesOrPlaces"/>: what lost something. Everybody who holds such a role, directly or through others, is looked at.
    /// </summary>
    internal static async Task EndGoneAsync(SqlConnection connection, SqlTransaction tx, IReadOnlyCollection<Guid> rolesOrPlaces, DateTimeOffset now, CancellationToken ct)
    {
        if (rolesOrPlaces.Count == 0 || !await Schema.EntriesAsync(connection, ct, tx)) return;
        var rows = new HashSet<(Guid Registration, Guid Group, Guid Who, bool Leads)>();
        var lost = new HashSet<Guid>();
        foreach (var chunk in rolesOrPlaces.Distinct().Chunk(500))
        {
            await using var cmd = new SqlCommand($"""
                SET NOCOUNT ON;
                CREATE TABLE #lost (id uniqueidentifier NOT NULL PRIMARY KEY);
                INSERT INTO #lost (id) SELECT x.id FROM (VALUES {string.Join(", ", chunk.Select((_, i) => $"(@w{i})"))}) x (id);
                WHILE 1 = 1
                BEGIN
                    INSERT INTO #lost (id)
                    SELECT DISTINCT e.from_role_id FROM #lost l JOIN app.role_edge e ON e.to_role_id = l.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                     WHERE NOT EXISTS (SELECT 1 FROM #lost h WHERE h.id = e.from_role_id);
                    IF @@ROWCOUNT = 0 BREAK;
                END
                SELECT g.registration_id, g.area_id, COALESCE(g.role_id, g.access_id), g.leads
                  FROM (SELECT p.*, CASE WHEN p.group_id IS NULL OR {LeadsSql("p.role_id", "p.group_id")} THEN 1 ELSE 0 END AS leads FROM app.group_person p) g
                 WHERE g.ended_at IS NULL AND g.through_id IS NULL AND (g.let_in_at IS NOT NULL OR g.leads = 0)
                   AND (g.role_id IN (SELECT id FROM #lost)
                        OR (g.role_id IS NULL AND (g.access_id IN (SELECT id FROM #lost)
                            OR EXISTS (SELECT 1 FROM app.access_role ar JOIN #lost l ON l.id = ar.role_id WHERE ar.access_id = g.access_id))));
                SELECT id FROM #lost UNION SELECT ar.access_id FROM app.access_role ar JOIN #lost l ON l.id = ar.role_id;
                DROP TABLE #lost;
                """, connection, tx);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@w{i}", chunk[i]);
            cmd.Parameters.AddWithValue("@now", now);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) rows.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2), reader.GetInt32(3) == 1));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) lost.Add(reader.GetGuid(0));
        }
        /* The role of a whole group that leads it no longer: out, also where it would still read. */
        foreach (var row in rows.Where(r => !r.Leads)) await EndGroupAsync(connection, tx, row.Registration, now, ct);
        foreach (var group in rows.Where(r => r.Leads).GroupBy(r => r.Group))
        {
            var inside = await EntryGate.InsideAsync(connection, tx, group.Key, ct);
            await CloseAsync(connection, tx, [.. group.Where(r => !inside.Contains(r.Who)).Select(r => r.Registration)], now, ct);
        }
        await NamesGoneAsync(connection, tx, lost, ct);
        await MembersGoneAsync(connection, tx, lost, now, ct);
    }

    /// <summary>
    /// The names that persons have put down themselves in a described group they do not reach any more: also of whoever was there without an
    /// entry of their own, because their group was, or because they led it.
    /// </summary>
    private static async Task NamesGoneAsync(SqlConnection connection, SqlTransaction tx, IReadOnlyCollection<Guid> lost, CancellationToken ct)
    {
        var named = new List<(Guid Group, Guid Person)>();
        foreach (var chunk in lost.Chunk(500))
        {
            await using var cmd = new SqlCommand($"""
                SELECT n.area_id, n.role_id FROM app.area_member_name n JOIN app.group_entry g ON g.area_id = n.area_id AND g.version > 0
                  JOIN app.role r ON r.id = n.role_id AND r.kind = N'person'
                 WHERE n.role_id IN ({string.Join(", ", chunk.Select((_, i) => $"@p{i}"))});
                """, connection, tx);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@p{i}", chunk[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) named.Add((reader.GetGuid(0), reader.GetGuid(1)));
        }
        foreach (var group in named.GroupBy(n => n.Group))
        {
            var inside = await EntryGate.InsideAsync(connection, tx, group.Key, ct);
            foreach (var (_, person) in group.Where(n => !inside.Contains(n.Person)))
            {
                await using var drop = new SqlCommand("DELETE FROM app.area_member_name WHERE area_id = @group AND role_id = @person;", connection, tx);
                drop.Parameters.AddWithValue("@group", group.Key);
                drop.Parameters.AddWithValue("@person", person);
                await drop.ExecuteNonQueryAsync(ct);
            }
        }
    }

    /* -- Letting in ----------------------------------------------------------- */

    /// <summary>
    /// Everybody with an entry, for whoever lets people in: who waits, who is in. No answers and no names — those are read where the answers
    /// lie, by whoever may.
    /// </summary>
    private static async Task PeopleAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var ct = ctx.RequestAborted;
        if (!await OnAsync(connection, ct) || !await Area.MayAsync(connection, who.Value.AccountId, id, Capability.Certify, ct)
            || await StateAsync(connection, id, ct) is not { } state)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, NoGroup);
            return;
        }

        var person = (await PartsAsync(connection, id, ct)).FirstOrDefault(p => p.Part == Person);
        var reads = person is not null && await Area.MayAsync(connection, who.Value.AccountId, person.AreaId, Capability.Read, ct);

        var leading = await LeadingHereAsync(connection, id, ct);
        var leaving = await EntryGate.LeavingAsync(connection, null, leading.Keys, id, ct);
        var people = new List<object>();
        await using (var cmd = new SqlCommand($"""
            SELECT {LiveEntryColumns}, created_at, by_role_id,
                   CASE WHEN @reads = 1 AND role_id IS NULL AND let_in_at IS NULL THEN (SELECT s.seat_key_for_intake FROM app.access s WHERE s.id = access_id) END
              FROM app.group_person WHERE area_id = @group AND ended_at IS NULL AND through_id IS NULL ORDER BY created_at DESC;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@group", id);
            cmd.Parameters.AddWithValue("@reads", reads);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var e = LiveEntryOf(reader);
                people.Add(new
                {
                    registrationId = Ids.ToText(e.Registration), seatId = Ids.ToText(e.Seat), roleId = e.Role is { } r ? Ids.ToText(r) : null, letIn = e.LetIn,
                    version = e.Version, askedVersion = e.AskedVersion, agreed = e.AgreedVersion is not null, at = reader.GetDateTimeOffset(8), byOffice = !reader.IsDBNull(9),
                    /* A whole group: its name lies in its answers. Which group it is on this service is not said. */
                    group = e.Group is not null,
                    /* How many lead it now: they are all in, also whoever leads it since yesterday. */
                    leading = e.Group is not null && e.Role is { } with && leading.TryGetValue(with, out var many) ? many : (int?)null,
                    /* Its role may do more here than the others: that ends with it, and whoever takes it out reads so before. */
                    more = e.Group is not null && e.Role is { } its && leaving.GetValueOrDefault(its)?.More == true,
                    /* It has another role that opens this group. That stays. */
                    stays = e.Group is not null && e.Role is { } also && leaving.GetValueOrDefault(also)?.Stays == true,
                    /* To let in somebody with a personal link: the key of their place, sealed for the part with the answers. */
                    seatKeyForIntake = reader.IsDBNull(10) ? null : Base64Url.Encode((byte[])reader[10])
                });
            }
        }
        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id), version = state.Version, asking = state.Asking,
            /* Where the answers are: only for whoever opens them. */
            formId = reads && state.FormId is { } form ? Ids.ToText(form) : null,
            personAreaId = reads ? Ids.ToText(person!.AreaId) : null,
            roles = (await DocAsync(connection, id, state.Version, ct))?.Roles.Select(Ids.ToText),
            people,
            through = await ThroughAsync(connection, id, ct)
        });
    }

    /// <summary>For somebody with a personal link: which role they get, and its key sealed for their place. An account gets a certificate as always.</summary>
    public sealed record LetInRequest(string? RegistrationId, string? ByRoleId, string? RoleId, string? RoleKeySealed);

    private static async Task LetInAsync(HttpContext ctx, Db db, Guid id, LetInRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OnAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        if (await LetInOfAsync(connection, who.Value.AccountId, id, body, ctx.RequestAborted) is { } wrong)
        {
            await Fail(ctx, wrong.Status, wrong.Error!, wrong.Code);
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { registrationId = body.RegistrationId, letIn = true });
    }

    internal static async Task<Entered?> LetInOfAsync(SqlConnection connection, Guid account, Guid group, LetInRequest body, CancellationToken ct)
    {
        if (!Guid.TryParse(body.RegistrationId, out var registration) || !Guid.TryParse(body.ByRoleId, out var by) || !Guid.TryParse(body.RoleId, out var role)
            || Seat.Envelope(body.RoleKeySealed) is not { } key) return Not(StatusCodes.Status400BadRequest, "Nieczytelny klucz miejsca.");
        var mine = await Workspace.RolesOfAsync(connection, account, ct);
        if (!await Area.MayAsync(connection, new Caller(account, mine), group, Capability.Certify, ct)) return Not(StatusCodes.Status404NotFound, NoGroup);
        /* Nobody gives a role they do not have themselves. */
        if (mine.All(r => r.Id != by) || mine.All(r => r.Id != role)) return Not(StatusCodes.Status403Forbidden, "Możesz dać tylko rolę, którą sam masz.");

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        var gate = await EntryGate.WatchAsync(connection, tx, group, [role], ct);
        if (gate is null || await StateAsync(connection, group, ct, tx) is not { Version: > 0 } state || await DocAsync(connection, group, state.Version, ct, tx) is not { } doc)
            return Not(StatusCodes.Status404NotFound, NoGroup);
        if (!doc.Roles.Contains(role)) return Not(StatusCodes.Status409Conflict, "Kto wchodzi przez opis, dostaje jedną z ról, które opis wymienia.", "role");

        await using var cmd = new SqlCommand("""
            INSERT INTO app.access_role (access_id, role_id, module_id, key_sealed, granted_at, sealed_at, sealed_by_role_id)
            SELECT e.access_id, @role, NULL, @key, @now, @now, @by
              FROM app.group_person e WITH (UPDLOCK) JOIN app.access s ON s.id = e.access_id AND s.revoked_at IS NULL
             WHERE e.registration_id = @id AND e.area_id = @group AND e.ended_at IS NULL AND e.let_in_at IS NULL AND e.role_id IS NULL;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@id", registration);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@role", role);
        cmd.Parameters.AddWithValue("@by", by);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        cmd.Parameters.AddBlob("@key", key);
        if (await cmd.ExecuteNonQueryAsync(ct) != 1) return Not(StatusCodes.Status409Conflict, "Ta prośba już nie czeka.", "gone");
        if (await gate.RefusalAsync(ct) is { } no) return Not(StatusCodes.Status409Conflict, no.Code == EntryGate.Code ? OtherGroup : no.Error, "other");
        await tx.CommitAsync(ct);
        return null;
    }

    /* -- Links ---------------------------------------------------------------- */

    /// <summary>Which of these links lead to the questions first.</summary>
    internal static async Task<HashSet<Guid>> LinksThatAskAsync(SqlConnection connection, IReadOnlyCollection<Guid> invitations, CancellationToken ct, SqlTransaction? tx = null)
    {
        var asking = new HashSet<Guid>();
        if (invitations.Count == 0 || !await Schema.EntriesAsync(connection, ct, tx)) return asking;
        foreach (var chunk in invitations.Chunk(500))
        {
            await using var cmd = new SqlCommand(
                $"SELECT id FROM app.invitation WHERE asks_at IS NOT NULL AND id IN ({string.Join(", ", chunk.Select((_, i) => $"@i{i}"))});", connection, tx);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@i{i}", chunk[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) asking.Add(reader.GetGuid(0));
        }
        return asking;
    }

    /// <summary>
    /// A link that was sent out before the group had questions: from now on it leads to them. Whoever made the link decides, or whoever leads
    /// the group. There is no way back; who shall come in without questions gets a link that leads.
    /// </summary>
    private static async Task LinkAsksFromNowAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OnAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        var ok = await LinkAsksOfAsync(connection, who.Value.AccountId, id, ctx.RequestAborted);
        if (!ok) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiego linku nie ma."); return; }
        await ctx.Response.WriteAsJsonAsync(new { invitationId = Ids.ToText(id), asks = true });
    }

    internal static async Task<bool> LinkAsksOfAsync(SqlConnection connection, Guid account, Guid invitation, CancellationToken ct)
    {
        Guid role, by;
        await using (var cmd = new SqlCommand("SELECT role_id, created_by_role_id FROM app.invitation WHERE id = @id AND purpose = N'area-link';", connection))
        {
            cmd.Parameters.AddWithValue("@id", invitation);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return false;
            (role, by) = (reader.GetGuid(0), reader.GetGuid(1));
        }
        var groups = await EntryGate.AskingAsync(connection, null, role, soon: false, ct);
        if (groups.Count != 1) return false;
        var mine = await Workspace.RolesOfAsync(connection, account, ct);
        if (mine.All(r => r.Id != by) && !await Area.MayAsync(connection, new Caller(account, mine), groups[0], Capability.Admin, ct)) return false;

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        await LinkAsksAsync(connection, tx, invitation, DateTimeOffset.UtcNow, ct);
        await tx.CommitAsync(ct);
        return true;
    }

    /// <summary>Is this the form whose questions a described group asks? Then its answers arrive only by entering.</summary>
    internal static async Task<bool> IsEntryFormAsync(SqlConnection connection, Guid form, CancellationToken ct)
    {
        if (!await Schema.EntriesAsync(connection, ct)) return false;
        await using var cmd = new SqlCommand("SELECT TOP 1 1 FROM app.group_entry WHERE form_id = @form AND version > 0;", connection);
        cmd.Parameters.AddWithValue("@form", form);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }
}
