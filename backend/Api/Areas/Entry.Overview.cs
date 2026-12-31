using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WHO SEES WHAT, before one enters and at any time after (0170; GROUP-RULES.md, section 3).
///
/// <para>
/// <b>It is counted, not claimed.</b> Who can open a group is worked out from what really opens it, for the group and each of its protected
/// parts: every live certificate, every key that was handed out and not taken back, every envelope of the intake — each followed upwards
/// through the roles that are held by others, to the people — and every personal link that reads there. Having ONE of them is enough to be
/// counted: better one person too many than one who is not named.
/// </para>
///
/// <para>
/// <b>One human being is one.</b> Somebody who comes through three roles, or as a person and with their personal link as well, is counted
/// once, in the strongest of their ways:
/// </para>
/// <code>
///   administrators  leads the group
///   leaders         adds and changes things in the group: whoever leads it with others, or helps
///   members         reads the group, or came to more only through a role that one gets by entering
///   others          reads this part, but does not read the group: always said, never hidden
///   links           not people but doors: links nobody has to answer anything for
///   everybody       the group is open to everybody
///   ai              an assistant of somebody reads collections of this group
///   classes         people who only learn: a class of theirs was given the key of this group for one of its worlds, before the group asked
///                   anything (Library.OrbisGate.cs). The service hands them that world and nothing else, but they do hold the key: always said
///   live            a live lesson runs, and whoever has its link or code joins it without being asked anything. They see that lesson and
///                   nothing else, so they are not counted; it is said as long as the code works
/// </code>
///
/// <para>
/// <b>Leading comes from a right in the group itself</b>, never from being able to read the part of the leaders: else a mistake in the rights
/// of that part would turn everybody who takes part into a leader, and nobody would be told. And what one gets by entering does not make a
/// leader (<see cref="EntryRoles"/>): gets that role into the hands of more, they are named as people of the group who read there too.
/// </para>
///
/// <para>
/// <b>Who gets it.</b> Whoever reads the group, whoever holds a valid link to it, whoever has a personal link of it. At the bare address only
/// if the group takes requests, and then without its name, without a number, and of each part only whether somebody more reads it than the
/// sentence says. Who answers for the data is told to them too: the page has to say it before somebody writes the first answer. Everybody else
/// gets the 404 of a group that does not exist.
/// </para>
/// </summary>
public static partial class Entry
{
    /// <summary>Who can open one group or part.</summary>
    internal sealed record Seen(Guid AreaId, int Administrators, int Leaders, int Members, int Others, int Links, bool Everybody, bool Ai, int Classes = 0, bool KeyAlone = false, bool Live = false)
    {
        internal int People => Administrators + Leaders + Members + Others;
    }

    /// <summary>
    /// SQL: the roles one gets by entering the group — the ones its descriptions give or gave (<c>@e0</c> …), and each role that itself only
    /// reads the group. The second also holds for a group that has no description yet. A person or
    /// an account is never such a role: whoever was given the right to read themselves and leads through a role does lead.
    /// </summary>
    private static string EntryRoles(int given) => $"""
        SELECT r.id FROM app.role r
         WHERE r.id IN ({string.Join(", ", Enumerable.Range(0, given).Select(i => $"@e{i}").Prepend("NULL"))})
            OR (r.kind NOT IN (N'account', N'person')
                AND EXISTS (SELECT 1 FROM app.certificate c WHERE c.subject_role_id = r.id AND c.scope_kind = N'area' AND c.scope_id = @a0
                               AND c.capability = N'read' AND c.revoked_at IS NULL AND c.expires_at > @now)
                AND NOT EXISTS (SELECT 1 FROM app.certificate c WHERE c.subject_role_id = r.id AND c.scope_kind = N'area' AND c.scope_id = @a0
                               AND c.capability IN (N'write', N'admin') AND c.revoked_at IS NULL AND c.expires_at > @now))
        """;

    /// <summary>
    /// The work tables: <c>#up</c> holds, for each group and part, every role that opens it — the ones named directly and everybody above them.
    /// Two more marks belong to the group itself: <c>a</c> for whoever is an administrator, <c>l</c> for whoever may change something there.
    /// These two never walk through a role one gets by entering. <c>#place</c> holds the personal links that read there. All only grow and never
    /// hold a row twice, so a ring of roles ends.
    /// <c>v</c>, <c>w</c> and <c>x</c> are the same three marks for personal links, by the rule of the view <c>app.access_role_area</c>. The view
    /// itself is not asked: it walks through every personal link there is, and through each way to a role once more.
    /// </summary>
    private static string Work(string areas, int given) => $"""
        SET NOCOUNT ON;
        CREATE TABLE #entry (role_id uniqueidentifier NOT NULL PRIMARY KEY);
        INSERT INTO #entry (role_id) {EntryRoles(given)};
        CREATE TABLE #up (area_id uniqueidentifier NOT NULL, mark nchar(1) NOT NULL, role_id uniqueidentifier NOT NULL, PRIMARY KEY (area_id, mark, role_id));
        INSERT INTO #up (area_id, mark, role_id) SELECT DISTINCT x.area_id, N'r', x.role_id FROM ({DirectReaders(areas)}) x;
        INSERT INTO #up (area_id, mark, role_id)
        SELECT DISTINCT g.key_ref, N'k', r.id FROM app.key_grant g JOIN app.role r ON r.id = g.role_id AND r.revoked_at IS NULL
         WHERE g.key_kind = N'{Library.GuestKind}' AND g.key_ref IN ({areas}) AND g.destroyed_at IS NULL;
        INSERT INTO #up (area_id, mark, role_id)
        SELECT DISTINCT c.scope_id, m.mark, c.subject_role_id
          FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
          JOIN (VALUES (N'v'), (N'a'), (N'w'), (N'l'), (N'x')) m (mark)
            ON m.mark = N'v'
            OR (c.scope_id = @a0 AND c.capability IN (N'admin', CASE WHEN m.mark IN (N'l', N'x') THEN N'write' ELSE N'admin' END)
                AND c.subject_role_id NOT IN (SELECT role_id FROM #entry))
         WHERE c.scope_kind = N'area' AND c.scope_id IN ({areas}) AND c.capability IN (N'read', N'write', N'admin')
           AND c.revoked_at IS NULL AND c.expires_at > @now;
        WHILE 1 = 1
        BEGIN
            INSERT INTO #up (area_id, mark, role_id)
            SELECT DISTINCT u.area_id, u.mark, e.from_role_id
              FROM #up u
              JOIN app.role_edge e ON e.to_role_id = u.role_id AND e.edge_kind = N'holds' AND e.revoked_at IS NULL AND (u.mark IN (N'v', N'w', N'x') OR {RoleEdges.Live("e")})
              JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
             WHERE NOT EXISTS (SELECT 1 FROM #up h WHERE h.area_id = u.area_id AND h.mark = u.mark AND h.role_id = e.from_role_id)
               AND (u.mark IN (N'r', N'v', N'k') OR e.from_role_id NOT IN (SELECT role_id FROM #entry));
            IF @@ROWCOUNT = 0 BREAK;
        END

        CREATE TABLE #place (area_id uniqueidentifier NOT NULL, mark nchar(1) NOT NULL, access_id uniqueidentifier NOT NULL, PRIMARY KEY (area_id, mark, access_id));
        INSERT INTO #place (area_id, mark, access_id)
        SELECT x.area_id, x.mark, x.access_id
          FROM (SELECT u.area_id, CASE WHEN u.mark IN (N'a', N'w') THEN N'a' WHEN u.mark IN (N'l', N'x') THEN N'l' WHEN u.mark = N'k' THEN N'k' ELSE N'r' END AS mark, ar.access_id
                  FROM app.access_role ar JOIN #up u ON u.role_id = ar.role_id
                 WHERE ar.module_id IS NULL
                    OR EXISTS (SELECT 1 FROM app.registration g WHERE g.access_id = ar.access_id AND g.part_id = ar.module_id
                                  AND g.withdrawn_at IS NULL AND g.is_hidden = 0)
                UNION
                SELECT g.area_id, N'r', g.access_id FROM app.access_grant g WHERE g.area_id IN ({areas})
                UNION
                /*
                 * c: a part of what is here, without the key of the group. By a form tied to its conversation; or because their own data lie in the
                 * group since before: its conversation, its live lessons with their keys, its sealed pages. So also where nobody talks.
                 */
                SELECT c.area_id, N'c', g.access_id
                  FROM app.chat c JOIN app.audience_form f ON f.subject_kind = N'chat' AND f.subject_id = c.id
                  JOIN app.registration g ON g.part_id = f.module_id AND g.access_id IS NOT NULL AND g.withdrawn_at IS NULL AND g.is_hidden = 0
                 WHERE c.kind IN (N'area', N'channel') AND c.area_id IN ({areas})
                UNION
                SELECT h.area_id, N'c', h.id FROM app.access h
                 WHERE h.area_id IN ({areas}) AND {Audience.AtHome("h", "h.area_id")}) x
          JOIN app.access s ON s.id = x.access_id
         WHERE {Audience.LiveSeat("s")};

        /* Whose personal link it is, if it belongs to an account or a person: the same human being, counted once. */
        CREATE TABLE #hold (access_id uniqueidentifier NOT NULL, role_id uniqueidentifier NOT NULL, PRIMARY KEY (access_id, role_id));
        INSERT INTO #hold (access_id, role_id)
        SELECT DISTINCT h.access_id, h.role_id
          FROM app.access_holder h JOIN app.role r ON r.id = h.role_id AND r.revoked_at IS NULL
         WHERE h.until IS NULL AND h.access_id IN (SELECT access_id FROM #place);
        WHILE 1 = 1
        BEGIN
            INSERT INTO #hold (access_id, role_id)
            SELECT DISTINCT u.access_id, e.from_role_id
              FROM #hold u
              JOIN app.role_edge e ON e.to_role_id = u.role_id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
              JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
             WHERE NOT EXISTS (SELECT 1 FROM #hold h WHERE h.access_id = u.access_id AND h.role_id = e.from_role_id);
            IF @@ROWCOUNT = 0 BREAK;
        END

        /* The people among them: an account, or a person no account holds. */
        SELECT u.area_id, u.mark, u.role_id FROM #up u JOIN app.role r ON r.id = u.role_id WHERE u.mark IN (N'r', N'a', N'l', N'k') AND {Human("r")};
        SELECT p.area_id, p.mark, p.access_id FROM #place p;
        SELECT h.access_id, h.role_id FROM #hold h JOIN app.role r ON r.id = h.role_id WHERE {Human("r")};

        /* Links that open the group or the part without asking anything first. */
        SELECT u.area_id, COUNT(DISTINCT i.id)
          FROM #up u JOIN app.invitation i ON i.role_id = u.role_id
         WHERE u.mark = N'r' AND i.purpose = N'area-link' AND i.asks_at IS NULL AND {HeldLinks.Valid}
         GROUP BY u.area_id;

        SELECT a.id,
               CASE WHEN a.public_level <> N'none' OR EXISTS (SELECT 1 FROM app.area_epoch ep WHERE ep.area_id = a.id AND ep.key_public IS NOT NULL) THEN 1 ELSE 0 END,
               CASE WHEN EXISTS (SELECT 1 FROM app.ai_access x WHERE x.area_id = a.id AND x.key_wrapped IS NOT NULL AND x.expires_at > @now) THEN 1 ELSE 0 END,
               CASE WHEN EXISTS (SELECT 1 FROM #up u WHERE u.area_id = a.id AND u.mark = N'k') THEN 1 ELSE 0 END,
               CASE WHEN EXISTS (SELECT 1 FROM app.cogita_session se WHERE se.area_id = a.id AND {Cogita.JoinableSql("se")}) THEN 1 ELSE 0 END
          FROM app.area a WHERE a.id IN ({areas});

        DROP TABLE #hold; DROP TABLE #place; DROP TABLE #up; DROP TABLE #entry;
        """;

    /// <summary>SQL: this role stands for one human being — an account, or a person that no account holds (somebody entered by the office).</summary>
    private static string Human(string r) => $"""
        ({r}.kind = N'account' OR ({r}.kind = N'person' AND NOT EXISTS (
            SELECT 1 FROM app.role_edge oe JOIN app.role o ON o.id = oe.from_role_id AND o.kind = N'account' AND o.revoked_at IS NULL
             WHERE oe.to_role_id = {r}.id AND oe.edge_kind = N'holds' AND {RoleEdges.Live("oe")})))
        """;

    /// <summary>WHO CAN OPEN THE GROUP AND EACH OF ITS PARTS, at this moment. The group itself comes first.</summary>
    internal static async Task<List<Seen>> SeenAsync(
        SqlConnection connection, Guid group, IReadOnlyList<PartRow> parts, DateTimeOffset now, CancellationToken ct, SqlTransaction? tx = null)
    {
        var areas = parts.Select(p => p.AreaId).Prepend(group).ToList();
        var given = await NamedRolesAsync(connection, group, ct, tx);
        await using var cmd = new SqlCommand(Work(string.Join(", ", areas.Select((_, i) => $"@a{i}")), given.Count), connection, tx) { CommandTimeout = 60 };
        for (var i = 0; i < areas.Count; i++) cmd.Parameters.AddWithValue($"@a{i}", areas[i]);
        for (var i = 0; i < given.Count; i++) cmd.Parameters.AddWithValue($"@e{i}", given[i]);
        cmd.Parameters.AddWithValue("@now", now);

        var up = new List<(Guid Area, char Mark, Guid Who)>();
        var places = new List<(Guid Area, char Mark, Guid Access)>();
        var holders = new List<(Guid Access, Guid Who)>();
        var links = new Dictionary<Guid, int>();
        var flags = new Dictionary<Guid, (bool Everybody, bool Ai, bool KeyAlone, bool Live)>();
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct)) up.Add((reader.GetGuid(0), reader.GetString(1)[0], reader.GetGuid(2)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) places.Add((reader.GetGuid(0), reader.GetString(1)[0], reader.GetGuid(2)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) holders.Add((reader.GetGuid(0), reader.GetGuid(1)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) links[reader.GetGuid(0)] = reader.GetInt32(1);
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) flags[reader.GetGuid(0)] = (reader.GetInt32(1) == 1, reader.GetInt32(2) == 1, reader.GetInt32(3) == 1, reader.GetInt32(4) == 1);
        }

        /* A personal link that belongs to nobody known is a human being of its own. */
        var owner = holders.ToLookup(h => h.Access, h => h.Who);
        foreach (var place in places)
        {
            var humans = owner[place.Access].DefaultIfEmpty(place.Access);
            up.AddRange(humans.Select(who => (place.Area, place.Mark, who)));
        }

        HashSet<Guid> Of(Guid area, char mark) => up.Where(u => u.Mark == mark && u.Area == area).Select(u => u.Who).ToHashSet();
        var (admins, leads, reads) = (Of(group, 'a'), Of(group, 'l'), Of(group, 'r'));

        return areas.Select(area =>
        {
            int administrators = 0, leaders = 0, members = 0, others = 0;
            /* Whoever reads only the conversation or the lessons does not belong to the group: one of the others. */
            foreach (var who in Of(area, 'r').Union(Of(area, 'c')))
            {
                if (admins.Contains(who)) administrators++;
                else if (leads.Contains(who)) leaders++;
                else if (reads.Contains(who)) members++;
                else others++;
            }
            var (everybody, ai, alone, live) = flags.GetValueOrDefault(area);
            /* Whoever reads here anyway is counted as that. */
            var classes = Of(area, 'k').Except(Of(area, 'r')).Count();
            return new Seen(area, administrators, leaders, members, others, links.GetValueOrDefault(area), everybody, ai, classes, alone, live);
        }).ToList();
    }

    /// <summary>People of the group read a part that is not meant for them. A part of its own is meant for some of them: its sentence says so.</summary>
    private static bool WideOf(Seen s, string key) => key == Person ? s.Members + s.Leaders > 0 : key == Leaders && s.Members > 0;

    /// <summary>Somebody reads it whom the sentence does not name.</summary>
    private static bool MoreOf(Seen s, string key) => s.Others > 0 || WideOf(s, key) || s.Links > 0 || s.Everybody || s.Ai || s.KeyAlone;

    /// <summary>
    /// For the browser: the group is <c>group</c>, a part is named by its key and never by its id. Without <paramref name="numbers"/> it is
    /// only <c>more</c>: somebody reads it whom the sentence does not name — a person, a link, everybody or an assistant, but not which.
    /// </summary>
    private static object PlacesJson(IReadOnlyList<Seen> seen, IReadOnlyDictionary<Guid, string> keys, bool numbers) =>
        seen.Select((s, i) =>
        {
            var key = i == 0 ? "group" : keys.GetValueOrDefault(s.AreaId) ?? "extra";
            var (outside, wide, more) = (s.Others > 0, WideOf(s, key), MoreOf(s, key));
            return numbers
                ? new { key, more, administrators = s.Administrators, leaders = s.Leaders, members = s.Members, others = s.Others, links = s.Links, outside, wide, everybody = s.Everybody, ai = s.Ai, classes = s.KeyAlone ? s.Classes : (int?)null, live = s.Live }
                : (object)new { key, more };
        }).ToList();

    /* -- The endpoints ------------------------------------------------------ */

    /// <summary>How somebody stands to the group when they ask.</summary>
    internal enum Asker { Nobody, Link, Seat, Member }

    private static async Task OverviewAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var asker = Asker.Nobody;
        IReadOnlyCollection<Guid> self = [];
        if (await OnAsync(connection, ctx.RequestAborted))
        {
            var caller = await Callers.OfAsync(ctx, db, connection);
            if (caller?.AccountId is { } account) self = await SpeaksForAsync(connection, account, ctx.RequestAborted);
            if (caller is { ByLinks: false } && await Area.MayAsync(connection, caller, id, Capability.Read, ctx.RequestAborted)) asker = Asker.Member;
            /* Also with an account: somebody signed in opens a link to look before they decide. */
            else if (await LinkLeadsAsync(connection, ctx.Request.Headers[Callers.Header].ToString(), id, ctx.RequestAborted)) asker = Asker.Link;
        }
        await AnswerAsync(ctx, connection, id, asker, self);
    }

    private static async Task SeatOverviewAsync(HttpContext ctx, Db db, string token, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var asker = Asker.Nobody;
        IReadOnlyCollection<Guid> self = [];
        if (await OnAsync(connection, ctx.RequestAborted)
            && await Seat.LiveSeatAsync(connection, token, gated: true, ctx.RequestAborted) is { } seat
            && await SeatBelongsAsync(connection, seat.Id, seat.AreaId, id, ctx.RequestAborted)) (asker, self) = (Asker.Seat, [seat.Id]);
        await AnswerAsync(ctx, connection, id, asker, self);
    }

    /// <summary>
    /// Does one of these links lead to the group? Asked here and not at <see cref="HeldLinks.ValidAsync"/>: a link that leads to the
    /// description first opens nothing yet, but whoever has it may read what the group asks.
    /// </summary>
    internal static async Task<bool> LinkLeadsAsync(SqlConnection connection, string? proofs, Guid group, CancellationToken ct)
    {
        var lookups = HeldLinks.Proofs(proofs).Select(SHA256.HashData).ToList();
        if (lookups.Count == 0) return false;
        await using var cmd = new SqlCommand($"""
            SELECT DISTINCT i.role_id FROM app.invitation i
            WHERE i.purpose = N'area-link' AND i.token_sha256 IN ({string.Join(", ", lookups.Select((_, i) => $"@t{i}"))}) AND {HeldLinks.Valid};
            """, connection);
        for (var i = 0; i < lookups.Count; i++) cmd.Parameters.Add($"@t{i}", System.Data.SqlDbType.VarBinary, 32).Value = lookups[i];
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var roles = new List<Guid>();
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
            while (await reader.ReadAsync(ct)) roles.Add(reader.GetGuid(0));

        /* A link that makes somebody lead a group which is here says nothing about this one: it is no way in. */
        roles.RemoveAll((await EntryGate.NeedAccountAsync(connection, null, roles, ct)).Contains);
        var reach = await Workspace.ClosureAsync(connection, roles, ct);
        return reach.Count > 0 && await Area.MayAsync(connection, new Caller(null, reach), group, Capability.Read, ct);
    }

    /// <summary>A personal link belongs to the group if it was made by entering it, or if it reads the group.</summary>
    private static async Task<bool> SeatBelongsAsync(SqlConnection connection, Guid seat, Guid seatArea, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            /* Whoever only sent something for their own group (Entry.Group.cs) has a place there and does not belong to it. */
            SELECT CASE WHEN EXISTS (SELECT 1 FROM app.group_part WHERE group_id = @group AND area_id = @area
                                        AND NOT EXISTS (SELECT 1 FROM app.group_person WHERE access_id = @seat AND area_id = @group AND through_id IS NOT NULL))
                          OR EXISTS (SELECT 1 FROM app.access_role_area WHERE access_id = @seat AND area_id = @group)
                          OR EXISTS (SELECT 1 FROM app.access_grant WHERE access_id = @seat AND area_id = @group)
                        THEN 1 ELSE 0 END;
            """, connection);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@area", seatArea);
        cmd.Parameters.AddWithValue("@seat", seat);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    private static async Task AnswerAsync(HttpContext ctx, SqlConnection connection, Guid id, Asker asker, IReadOnlyCollection<Guid> self)
    {
        var ct = ctx.RequestAborted;
        var answer = await OnAsync(connection, ct) ? await AnswerOfAsync(connection, id, asker, ct, self) : null;
        if (answer is null) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(answer);
    }

    /// <summary>What this asker is told — <c>null</c>: nothing, as if there were no such group.</summary>
    internal static async Task<object?> AnswerOfAsync(SqlConnection connection, Guid id, Asker asker, CancellationToken ct, IReadOnlyCollection<Guid>? self = null)
    {
        if (await StateAsync(connection, id, ct) is not { Version: > 0 } state) return null;
        /* Whoever is waiting to be let in still reads it when nobody else is taken any more. */
        var mine = self is { Count: > 0 } ? await OwnEntriesAsync(connection, id, self, ct) : [];
        if (asker == Asker.Nobody && state.Asking == "no" && mine.Count == 0) return null;
        if (await DocAsync(connection, id, state.Version, ct) is not { } doc) return null;

        var known = asker != Asker.Nobody;
        var rows = await PartsAsync(connection, id, ct);
        var keys = doc.Parts.ToDictionary(p => p.AreaId, p => p.Key);
        var seen = await SeenAsync(connection, id, rows, DateTimeOffset.UtcNow, ct);

        /*
         * Where an answer lies is read from the question as it stands today, not from what the description says: should the two ever differ,
         * the text tells the truth.
         */
        var kept = new Dictionary<Guid, Guid>();
        if (state.FormId is { } form && rows.FirstOrDefault(p => p.Part == Person) is { } person)
            foreach (var field in await DescribedFieldsAsync(connection, form, person.AreaId, doc, ct)) kept[field.Id] = field.AreaId;

        string? name = null;
        if (known)
        {
            await using var cmd = new SqlCommand("SELECT name FROM app.area WHERE id = @id;", connection);
            cmd.Parameters.AddWithValue("@id", id);
            name = await cmd.ExecuteScalarAsync(ct) as string;
        }

        var controller = await Controllers.OfAreaAsync(connection, id, ct);
        var open = await OpenAsync(connection, state, controller, ct);
        return new
        {
            areaId = Ids.ToText(id),
            name,
            version = state.Version,
            /* For entering (Entry.Enter.cs): whether anybody is taken now, what this answer promised, and the keys the answers are sealed for. */
            open,
            stamp = StampOf(state.Version, seen, keys, kept, controller, numbers: known),
            /* Whoever is in goes on answering and correcting, also while nobody new is taken. */
            keys = open || mine.Count > 0 ? await IntakeKeysAsync(connection, doc, ct) : null,
            mine,
            asking = state.Asking,
            who = doc.Who,
            /* What one gets by entering: only for whoever has a way in already. */
            roles = known ? doc.Roles.Select(Ids.ToText) : null,
            entries = doc.Entries.Select(e => new
            {
                id = Ids.ToText(e.Id), kind = e.Kind, identity = e.Identity, label = e.Label, help = e.Help, options = e.Options, purpose = e.Purpose,
                required = e.Required, when = e.When,
                kept = kept.TryGetValue(e.Id, out var area) && area != e.Kept
                    ? area == id ? "group" : keys.GetValueOrDefault(area) ?? "elsewhere"
                    : keys[e.Kept],
                shown = e.Shown, until = UntilJson(e.Until), replaces = e.Replaces is { } r ? Ids.ToText(r) : null,
                about = e.About
            }),
            members = doc.Members?.Select(Ids.ToText),
            parts = doc.Parts.Select(p => new { key = p.Key, part = p.Part }),
            places = PlacesJson(seen, keys, numbers: known),
            controller = Controllers.Json(controller)
        };
    }
}
