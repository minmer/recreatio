using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// THE PROTECTED PARTS OF A GROUP, for whoever reads them (0170, GROUP-RULES.md, sections 3, 10 and 11): who is in and what is still missing,
/// what is not needed any more, and giving an older group its parts.
///
/// <code>
///   GET  /workspace/area/{id}/entry/inside     { formId, notesId, parts, people, overdue … } for whoever reads at least one part
///   POST /workspace/area/{id}/entry/clear      { fieldId }: delete the answers to a question whose day is over
///   POST /workspace/area/{id}/entry/parts      { parts }: an older group gets its protected parts; nothing in it is moved or changed
/// </code>
///
/// <para>
/// <b>Nothing happens by itself.</b> A day that is over is only told to the administrators; one of them deletes. An answer that was deleted
/// this way is noted in <c>app.group_cleared</c>, so that nobody is asked for it once more.
/// </para>
/// </summary>
public static partial class Entry
{
    private static void MapInside(WebApplication app)
    {
        app.MapGet("/workspace/area/{id:guid}/entry/inside", InsideAsync);
        app.MapPost("/workspace/area/{id:guid}/entry/clear", ClearAsync);
        app.MapPost("/workspace/area/{id:guid}/entry/parts", PartsMadeAsync);
    }

    private static async Task InsideAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var answer = await OnAsync(connection, ctx.RequestAborted) ? await InsideOfAsync(connection, who.Value.AccountId, id, ctx.RequestAborted) : null;
        if (answer is null) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(answer);
    }

    /// <summary>
    /// <c>null</c>: this account reads none of the parts (or there are none), which is the same answer as for a group that does not exist.
    /// The answers themselves are read where they lie (<c>/workspace/part/{id}/registrations</c>), each by whoever reads its part.
    /// </summary>
    internal static async Task<object?> InsideOfAsync(SqlConnection connection, Guid account, Guid group, CancellationToken ct)
    {
        var mine = new Caller(account, await Workspace.RolesOfAsync(connection, account, ct));
        var parts = new List<(PartRow Part, bool Leads)>();
        foreach (var part in await PartsAsync(connection, group, ct))
            if (await Area.MayAsync(connection, mine, part.AreaId, Capability.Read, ct))
                parts.Add((part, await Area.MayAsync(connection, mine, part.AreaId, Capability.Admin, ct)));
        if (parts.Count == 0 || await StateAsync(connection, group, ct) is not { } state) return null;

        var docs = (await VersionsAsync(connection, group, ct)).Select(v => Stored(v.Doc)).ToList();
        var doc = docs.LastOrDefault();
        var reads = parts.Select(p => p.Part.AreaId).ToHashSet();

        var rows = new List<(LiveEntry Entry, DateTimeOffset At, bool ByOffice)>();
        await using (var cmd = new SqlCommand($"""
            SELECT {LiveEntryColumns}, created_at, by_role_id FROM app.group_person WHERE area_id = @group AND ended_at IS NULL AND through_id IS NULL ORDER BY created_at;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@group", group);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) rows.Add((LiveEntryOf(reader), reader.GetDateTimeOffset(8), !reader.IsDBNull(9)));
        }
        var answered = await PairsAsync(connection, "SELECT v.registration_id, v.field_id FROM app.registration_value v JOIN app.group_person e ON e.registration_id = v.registration_id WHERE e.area_id = @group AND e.ended_at IS NULL;", group, ct);
        var cleared = await PairsAsync(connection, "SELECT c.registration_id, c.field_id FROM app.group_cleared c JOIN app.group_person e ON e.registration_id = c.registration_id WHERE e.area_id = @group AND e.ended_at IS NULL;", group, ct);
        var positions = await PositionsAsync(connection, group, doc?.Roles ?? [], ct);

        return new
        {
            areaId = Ids.ToText(group), version = state.Version,
            /* The form is named to whoever reads one of its parts: it gives them the answers that lie there and no others. */
            formId = state.FormId is { } form ? Ids.ToText(form) : null,
            notesId = state.FormId is { } asked && parts.FirstOrDefault(p => p.Part.Part == Leaders).Part is { } leaders && await NotesAsync(connection, asked, leaders.AreaId, ct) is { } notes ? Ids.ToText(notes) : null,
            parts = parts.Select(p => new { areaId = Ids.ToText(p.Part.AreaId), part = p.Part.Part, key = doc?.Parts.FirstOrDefault(d => d.AreaId == p.Part.AreaId)?.Key ?? p.Part.Part, leads = p.Leads }),
            roles = doc?.Roles.Select(Ids.ToText) ?? [],
            people = rows.Select(r =>
            {
                var asked = doc?.AskedOf(r.Entry.Comes) ?? [];
                var (has, gone) = (answered[r.Entry.Registration].ToHashSet(), cleared[r.Entry.Registration].ToHashSet());
                bool Open(DocEntry e) => !has.Contains(e.Id) && !gone.Contains(e.Id) && !(e.Replaces is { } old && has.Contains(old));
                return new
                {
                    registrationId = Ids.ToText(r.Entry.Registration), seatId = Ids.ToText(r.Entry.Seat), roleId = r.Entry.Role is { } role ? Ids.ToText(role) : null, letIn = r.Entry.LetIn,
                    at = r.At, byOffice = r.ByOffice, @group = r.Entry.Group is not null, askedVersion = r.Entry.AskedVersion, agreed = r.Entry.AgreedVersion is not null,
                    positions = positions[r.Entry.Role ?? r.Entry.Seat].Select(Ids.ToText),
                    /* Needed from everybody and not there: told to all who read a part, whoever it is kept for. */
                    missing = asked.Where(e => e.Required && e.When is null && Open(e)).Select(e => Ids.ToText(e.Id)),
                    /* Needed only from some: the service cannot tell whom. Only for whoever reads that part anyway. */
                    maybe = asked.Where(e => e.Required && e.When is not null && reads.Contains(e.Kept) && Open(e)).Select(e => Ids.ToText(e.Id)),
                    cleared = gone.Select(Ids.ToText)
                };
            }),
            before = state.Version == 0 ? null : await BeforeAsync(connection, group, ct),
            overdue = await OverdueAsync(connection, state, docs, parts.Where(p => p.Leads).Select(p => p.Part.AreaId).ToHashSet(), ct)
        };
    }

    private static async Task<ILookup<Guid, Guid>> PairsAsync(SqlConnection connection, string sql, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(sql, connection);
        cmd.Parameters.AddWithValue("@group", group);
        var pairs = new List<(Guid Of, Guid Id)>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) pairs.Add((reader.GetGuid(0), reader.GetGuid(1)));
        return pairs.ToLookup(p => p.Of, p => p.Id);
    }

    /// <summary>
    /// Which of the roles the description gives each person and each place has. Whoever asked with an account and was let in has none: a role is
    /// taken only with the signature of whoever takes it.
    /// </summary>
    private static async Task<ILookup<Guid, Guid>> PositionsAsync(SqlConnection connection, Guid group, IReadOnlyList<Guid> roles, CancellationToken ct)
    {
        if (roles.Count == 0) return Array.Empty<(Guid, Guid)>().ToLookup(p => p.Item1, p => p.Item2);
        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            CREATE TABLE #above (root uniqueidentifier NOT NULL, id uniqueidentifier NOT NULL, PRIMARY KEY (root, id));
            INSERT INTO #above (root, id) SELECT r.id, r.id FROM app.role r WHERE r.revoked_at IS NULL AND r.id IN ({string.Join(", ", roles.Select((_, i) => $"@r{i}"))});
            WHILE 1 = 1
            BEGIN
                INSERT INTO #above (root, id)
                SELECT DISTINCT a.root, e.from_role_id
                  FROM #above a
                  JOIN app.role x ON x.id = a.id AND x.kind <> N'person'
                  JOIN app.role_edge e ON e.to_role_id = a.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                 WHERE NOT EXISTS (SELECT 1 FROM #above h WHERE h.root = a.root AND h.id = e.from_role_id);
                IF @@ROWCOUNT = 0 BREAK;
            END
            SELECT g.role_id, a.root FROM app.group_person g JOIN #above a ON a.id = g.role_id WHERE g.area_id = @group AND g.ended_at IS NULL
            UNION
            SELECT g.access_id, a.root FROM app.group_person g JOIN app.access_role ar ON ar.access_id = g.access_id JOIN #above a ON a.id = ar.role_id
             WHERE g.area_id = @group AND g.ended_at IS NULL AND g.role_id IS NULL;
            DROP TABLE #above;
            """, connection);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < roles.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", roles[i]);
        var pairs = new List<(Guid Of, Guid Id)>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) pairs.Add((reader.GetGuid(0), reader.GetGuid(1)));
        return pairs.ToLookup(p => p.Of, p => p.Id);
    }

    /// <summary>
    /// The notes of whoever leads: an addition to the form of the entry that only the office fills in and that lies in the leaders' part. It is
    /// an ordinary form, so what is written about somebody goes with their answers when those are deleted.
    /// </summary>
    private static async Task<Guid?> NotesAsync(SqlConnection connection, Guid form, Guid leaders, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT TOP 1 id FROM app.module WHERE extends_id = @form AND area_id = @leaders AND audience = N'office' AND repeat_kind = N'once' AND closed_at IS NULL ORDER BY created_at, id;
            """, connection);
        cmd.Parameters.AddWithValue("@form", form);
        cmd.Parameters.AddWithValue("@leaders", leaders);
        return await cmd.ExecuteScalarAsync(ct) as Guid?;
    }

    /// <summary>Whoever was in before there were questions: they stay, and nobody has an answer from them.</summary>
    private static async Task<object> BeforeAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        var there = await EntryGate.TakingPartAsync(connection, null, group, null, ct);
        return new { persons = there.Where(w => w.Kind == "person").Select(w => Ids.ToText(w.Id)), places = there.Count(w => w.Kind == "place"), links = there.Where(w => w.Kind == "link").Select(w => Ids.ToText(w.Id)) };
    }

    /// <summary>
    /// What still leads into the group past its questions, so that whoever describes it sees it beforehand and can end it: forms that give a
    /// role of the group or make small groups (of the form that is to ask the questions: any role), forms that open its conversation to whoever
    /// filled them in, and links that were sent out before.
    /// </summary>
    private static async Task<object> PastAsync(SqlConnection connection, Caller mine, Guid group, Guid? asked, CancellationToken ct)
    {
        var forms = new List<(Guid Form, Guid Area, Guid Role, bool Leads)>();
        var small = new List<(Guid Form, Guid Area, bool Used)>();
        var old = new List<(Guid Id, Guid Role, string? Label)>();
        var lists = await Schema.VirtualAreasAsync(connection, ct);
        await using (var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            CREATE TABLE #in (id uniqueidentifier NOT NULL PRIMARY KEY);
            INSERT INTO #in (id)
            SELECT DISTINCT c.subject_role_id FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
             WHERE c.scope_kind = N'area' AND c.scope_id = @group AND c.revoked_at IS NULL AND c.expires_at > @now;
            WHILE 1 = 1
            BEGIN
                INSERT INTO #in (id)
                SELECT DISTINCT e.from_role_id FROM #in i JOIN app.role_edge e ON e.to_role_id = i.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
                 WHERE NOT EXISTS (SELECT 1 FROM #in h WHERE h.id = e.from_role_id);
                IF @@ROWCOUNT = 0 BREAK;
            END
            SELECT m.id, m.area_id, mr.role_id, CASE WHEN EXISTS (SELECT 1 FROM #in i WHERE i.id = mr.role_id) THEN 1 ELSE 0 END
              FROM {(lists ? "app.module_role mr JOIN app.module m ON m.id = mr.module_id" : "(SELECT id AS module_id, member_role_id AS role_id FROM app.module WHERE member_role_id IS NOT NULL) mr JOIN app.module m ON m.id = mr.module_id")}
             WHERE m.closed_at IS NULL AND m.area_id IS NOT NULL
               AND (m.id = @asked OR EXISTS (SELECT 1 FROM {(lists ? "app.module_role x" : "(SELECT id AS module_id, member_role_id AS role_id FROM app.module) x")} JOIN #in i ON i.id = x.role_id WHERE x.module_id = m.id));
            SELECT i.id, i.role_id, i.label FROM app.invitation i JOIN #in x ON x.id = i.role_id
             WHERE i.purpose = N'area-link' AND i.asks_at IS NULL AND {HeldLinks.Valid} ORDER BY i.created_at DESC;
            DROP TABLE #in;
            {(lists ? "SELECT v.module_id, v.area_id, CASE WHEN EXISTS (SELECT 1 FROM app.area_instance a WHERE a.virtual_area_id = v.area_id) THEN 1 ELSE 0 END FROM app.virtual_area v WHERE v.module_id = @asked;" : "")}
            """, connection))
        {
            cmd.Parameters.AddWithValue("@group", group);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            cmd.Parameters.Add("@asked", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)asked ?? DBNull.Value;
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) forms.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2), reader.GetInt32(3) == 1));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) old.Add((reader.GetGuid(0), reader.GetGuid(1), reader.IsDBNull(2) ? null : reader.GetString(2)));
            if (await reader.NextResultAsync(ct))
                while (await reader.ReadAsync(ct)) small.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetInt32(2) == 1));
        }

        /* A link to a role that leads is made without questions on purpose: only those that let somebody take part. Into several described groups none can ask. */
        var roles = old.Select(l => l.Role).ToList();
        var asking = await EntryGate.AskingAsync(connection, null, roles, soon: true, ct);
        var described = await EntryGate.AskingAsync(connection, null, roles, soon: false, ct);
        var links = old.Where(l => asking.GetValueOrDefault(l.Role)?.Contains(group) == true)
            .Select(l => new { invitationId = Ids.ToText(l.Id), label = l.Label, mayAsk = (described.GetValueOrDefault(l.Role)?.Count ?? 0) <= 1 }).ToList();

        var found = new List<object>();
        foreach (var form in forms.GroupBy(f => (f.Form, f.Area)))
            found.Add(new
            {
                formId = Ids.ToText(form.Key.Form), asks = form.Key.Form == asked, mayChange = await Area.MayAsync(connection, mine, form.Key.Area, Capability.Write, ct),
                /* What it may go on giving: roles that lead elsewhere. The form that asks the questions gives none at all. */
                keeps = form.Where(f => form.Key.Form != asked && !f.Leads).Select(f => Ids.ToText(f.Role))
            });
        var ties = new List<object>();
        foreach (var tie in await TiesAsync(connection, null, group, ct))
            ties.Add(new { chatId = Ids.ToText(tie.Chat), formId = Ids.ToText(tie.Form), mayEnd = await Area.MayAsync(connection, mine, tie.Area, Audience.DetachNeeds, ct) });
        return new { forms = found, small = small.Select(s => new { areaId = Ids.ToText(s.Area), used = s.Used }), links, ties };
    }

    /* -- What is not needed any more -------------------------------------------- */

    /// <summary>The questions whose day is over and that still have answers, in the parts this account leads. The last description that asked one counts.</summary>
    private static async Task<List<object>> OverdueAsync(SqlConnection connection, State state, IReadOnlyList<Doc> docs, IReadOnlySet<Guid> leads, CancellationToken ct)
    {
        var found = new List<object>();
        if (state.FormId is not { } form || leads.Count == 0) return found;
        foreach (var entry in LastAsked(docs).Where(e => e.Until is not null && leads.Contains(e.Kept)))
        {
            if (!await OverAsync(connection, null, entry.Until!, ct)) continue;
            await using var cmd = new SqlCommand("SELECT COUNT(*) FROM app.registration_value v JOIN app.registration r ON r.id = v.registration_id WHERE r.part_id = @form AND v.field_id = @field;", connection);
            cmd.Parameters.AddWithValue("@form", form);
            cmd.Parameters.AddWithValue("@field", entry.Id);
            if ((int)(await cmd.ExecuteScalarAsync(ct))! is > 0 and var count)
                found.Add(new { fieldId = Ids.ToText(entry.Id), label = entry.Label, count, until = UntilJson(entry.Until) });
        }
        return found;
    }

    private static IEnumerable<DocEntry> LastAsked(IReadOnlyList<Doc> docs) => docs.SelectMany(d => d.Entries).GroupBy(e => e.Id).Select(g => g.Last());

    /// <summary>
    /// Is it over? A day counts to its end everywhere on earth; an appointment when it has ended, or when it is not there any more. One that is
    /// repeated is never over by itself.
    /// </summary>
    private static async Task<bool> OverAsync(SqlConnection connection, SqlTransaction? tx, DocUntil until, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        if (until.Day is { } day) return DateOnly.TryParse(day, System.Globalization.CultureInfo.InvariantCulture, out var last) && DateOnly.FromDateTime(now.UtcDateTime.AddHours(-12)) > last;
        await using var cmd = new SqlCommand("SELECT CASE WHEN EXISTS (SELECT 1 FROM app.calendar_item WHERE id = @id AND (ends_at >= @now OR repeat_kind <> N'none')) THEN 0 ELSE 1 END;", connection, tx);
        cmd.Parameters.AddWithValue("@id", until.After!.Value);
        cmd.Parameters.AddWithValue("@now", now);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    public sealed record ClearRequest(string? FieldId);

    private static async Task ClearAsync(HttpContext ctx, Db db, Guid id, ClearRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OnAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        if (!Guid.TryParse(body.FieldId, out var field)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator."); return; }
        var (wrong, count) = await ClearOfAsync(connection, who.Value.AccountId, id, field, ctx.RequestAborted);
        if (wrong is not null) { await Fail(ctx, wrong.Status, wrong.Error!, wrong.Code); return; }
        await ctx.Response.WriteAsJsonAsync(new { fieldId = Ids.ToText(field), deleted = count });
    }

    /// <summary>
    /// Delete every answer to one question, also of those who have left. Only whoever leads the part it lies in, and only when its day is over:
    /// before that the group said it needs it. What the others saw of it goes at the same moment.
    /// </summary>
    internal static async Task<(Entered? Wrong, int Count)> ClearOfAsync(SqlConnection connection, Guid account, Guid group, Guid field, CancellationToken ct)
    {
        var leads = new HashSet<Guid>();
        foreach (var part in await PartsAsync(connection, group, ct))
            if (await Area.MayAsync(connection, account, part.AreaId, Capability.Admin, ct)) leads.Add(part.AreaId);

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        /* Nobody publishes a later day and nobody answers at the same moment. */
        await EntryGate.LockAsync(connection, tx, ct, always: true);
        if (await StateAsync(connection, group, ct, tx) is not { FormId: { } form }) return (Not(StatusCodes.Status404NotFound, NoGroup), 0);
        var docs = (await VersionsAsync(connection, group, ct, tx)).Select(v => Stored(v.Doc)).ToList();
        if (LastAsked(docs).FirstOrDefault(e => e.Id == field) is not { } entry || !leads.Contains(entry.Kept))
            return (Not(StatusCodes.Status404NotFound, NoGroup), 0);
        if (entry.Until is null || !await OverAsync(connection, tx, entry.Until, ct))
            return (Not(StatusCodes.Status409Conflict, "Ta odpowiedź jest jeszcze potrzebna — tak mówi opis grupy.", "needed"), 0);

        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            CREATE TABLE #of (id uniqueidentifier NOT NULL PRIMARY KEY);
            INSERT INTO #of (id) SELECT v.registration_id FROM app.registration_value v JOIN app.registration r ON r.id = v.registration_id WHERE r.part_id = @form AND v.field_id = @field;
            INSERT INTO app.group_cleared (registration_id, field_id, cleared_at)
            SELECT o.id, @field, @now FROM #of o WHERE NOT EXISTS (SELECT 1 FROM app.group_cleared c WHERE c.registration_id = o.id AND c.field_id = @field);
            DELETE v FROM app.value_check v JOIN #of o ON o.id = v.registration_id WHERE v.field_id = @field;
            DELETE v FROM app.registration_value v JOIN #of o ON o.id = v.registration_id WHERE v.field_id = @field;
            {(docs.Any(d => d.Entries.Any(e => e.Id == field && e.Shown)) ? HideSql([entry], "e.registration_id IN (SELECT id FROM #of)") : "")}
            SELECT COUNT(*) FROM #of;
            DROP TABLE #of;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@form", form);
        cmd.Parameters.AddWithValue("@field", field);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var count = (int)(await cmd.ExecuteScalarAsync(ct))!;
        await tx.CommitAsync(ct);
        return (null, count);
    }

    /// <summary>
    /// What the others see of these entries goes. The name goes only with an answer it is made of: of a person their own names, of a whole group
    /// the name of the group. What a member sent for their group (`through_id`) never gave a name, so the one they have here themselves stays.
    /// </summary>
    private static string HideSql(IReadOnlyCollection<DocEntry> gone, string which)
    {
        var (person, group) = (gone.Any(e => e.About is null && NameParts.Contains(e.Identity)), gone.Any(e => e.About == AboutName));
        var named = person && group ? "e.through_id IS NULL" : person ? "e.through_id IS NULL AND e.group_id IS NULL" : group ? "e.group_id IS NOT NULL" : null;
        return (named is null ? "" : $"""
            DELETE n FROM app.area_member_name n JOIN app.group_person e ON e.area_id = n.area_id AND e.role_id = n.role_id WHERE {which} AND e.ended_at IS NULL AND {named};
            UPDATE e SET name_sealed = NULL FROM app.group_person e WHERE {which} AND {named};
            """) + $"""

            UPDATE e SET shown_sealed = NULL, shown_epoch = CASE WHEN name_sealed IS NULL THEN NULL ELSE shown_epoch END FROM app.group_person e WHERE {which};
            """;
    }

    /// <summary>
    /// All answers of one entry are deleted, and what the others see of them; the entry itself goes on. Noted as deleted, so that nobody is
    /// asked for them as if they were missing. In the transaction of the caller, behind the lock. Returns how many there were.
    /// </summary>
    internal static async Task<int> ClearOneAsync(SqlConnection connection, SqlTransaction tx, Guid registration, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            INSERT INTO app.group_cleared (registration_id, field_id, cleared_at)
            SELECT v.registration_id, v.field_id, @now FROM app.registration_value v
             WHERE v.registration_id = @id AND NOT EXISTS (SELECT 1 FROM app.group_cleared c WHERE c.registration_id = v.registration_id AND c.field_id = v.field_id);
            DELETE n FROM app.area_member_name n JOIN app.group_person e ON e.area_id = n.area_id AND e.role_id = n.role_id WHERE e.registration_id = @id AND e.ended_at IS NULL AND e.through_id IS NULL;
            UPDATE app.group_person SET name_sealed = NULL, shown_sealed = NULL, shown_epoch = NULL WHERE registration_id = @id;
            DELETE FROM app.value_check WHERE registration_id = @id OR registration_id IN (SELECT id FROM app.registration WHERE base_id = @id);
            DELETE FROM app.registration_value WHERE registration_id = @id OR registration_id IN (SELECT id FROM app.registration WHERE base_id = @id);
            SELECT @@ROWCOUNT;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@id", registration);
        cmd.Parameters.AddWithValue("@now", now);
        return (int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    /* -- An older group gets its parts ------------------------------------------- */

    public sealed record PartsRequest(IReadOnlyList<Groups.PartItem>? Parts);

    private static async Task PartsMadeAsync(HttpContext ctx, Db db, Guid id, PartsRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OnAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        var (wrong, made) = await PartsMadeOfAsync(connection, who.Value.AccountId, id, body.Parts ?? [], ctx.RequestAborted);
        if (wrong is not null) { await Fail(ctx, wrong.Status, wrong.Error!, wrong.Code); return; }
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), partIds = made.Select(Ids.ToText) });
    }

    /// <summary>
    /// The two parts and an empty description, in one step, as a new group gets them (<see cref="Groups.CheckPart"/>). Nobody gets or loses a
    /// right in the group itself, and no answer is moved. The readers are roles the group has already: for the personal data one that leads it,
    /// for the leaders' part one that may change something in it.
    /// </summary>
    internal static async Task<(Entered? Wrong, List<Guid> Made)> PartsMadeOfAsync(SqlConnection connection, Guid account, Guid group, IReadOnlyList<Groups.PartItem> items, CancellationToken ct)
    {
        static (Entered?, List<Guid>) No(int status, string error, string? code = null) => (Not(status, error, code), []);

        if (!await Area.MayAsync(connection, account, group, Capability.Admin, ct)) return No(StatusCodes.Status404NotFound, NoGroup);
        if (await PartOfAsync(connection, group, ct) is not null) return No(StatusCodes.Status409Conflict, "To już jest chroniona część grupy.", "part");
        if (await KindAsync(connection, group, ct) == "class") return No(StatusCodes.Status409Conflict, "Klasa nie ma chronionych części.", "class");
        if (items.Count != 2 || items.Any(p => p is null) || !items.Select(p => p.Part).ToHashSet().SetEquals([Person, Leaders]))
            return No(StatusCodes.Status400BadRequest, "Grupa dostaje dwie chronione części: na dane osób i dla prowadzących.");
        if (items[0].Area is not { RoleId: { } asRole } || !Guid.TryParse(asRole, out var issuer)) return No(StatusCodes.Status400BadRequest, "Nieczytelny identyfikator.");

        var (status, refused, key) = await Area.CreatorAsync(connection, account, issuer, group, ct);
        if (refused is not null) return No(status, refused);

        var now = DateTimeOffset.UtcNow;
        var (leads, writes) = (new HashSet<Guid>(), new HashSet<Guid>());
        foreach (var role in items.SelectMany(p => p.Grants ?? []).Select(g => Guid.TryParse(g?.RoleId, out var r) ? r : Guid.Empty).Distinct())
        {
            var reach = await Workspace.ClosureAsync(connection, [role], ct);
            if (reach.Count == 0) continue;
            if (await Area.MayAsync(connection, new Caller(null, reach), group, Capability.Admin, ct)) leads.Add(role);
            if (await Area.MayAsync(connection, new Caller(null, reach), group, Capability.Write, ct)) writes.Add(role);
        }
        var steps = new List<Groups.PartStep>();
        foreach (var item in items)
        {
            var fits = item.Part == Person ? leads : writes;
            if (Groups.CheckPart(item, group, issuer, key!, fits.Contains, now, out var step) is { } wrong) return No(wrong.Status, wrong.Error);
            steps.Add(step!);
        }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        try
        {
            /* Two leaders press at the same moment: the second one finds the parts of the first. */
            await EntryGate.LockAsync(connection, tx, ct, always: true);
            if ((await PartsAsync(connection, group, ct, tx)).Count > 0) return No(StatusCodes.Status409Conflict, "Ta grupa ma już chronione części.", "parts");
            foreach (var step in steps) await Groups.WritePartAsync(connection, tx, step, group, issuer, now, ct);
            await InsertStateAsync(connection, tx, group, issuer, now, ct);
            await tx.CommitAsync(ct);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            return No(StatusCodes.Status409Conflict, "Taka grupa już istnieje.");
        }
        return (null, steps.Select(s => s.AreaId).ToList());
    }
}
