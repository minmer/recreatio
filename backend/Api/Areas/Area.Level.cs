using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WHAT EACH ROLE MAY DO IN A GROUP, and changing it in one move (2026-12-30; GROUP-RULES.md).
///
/// <code>
///   GET  /workspace/area/{id}/rights   the group and its protected parts, every role in them with its level
///   POST /workspace/area/{id}/level    one role gets another level: read, write or admin
///   GET  /workspace/areas/wide         the groups I lead in which somebody who does not lead may add and change things
/// </code>
///
/// <para>
/// <b>Why one move.</b> Until now another level meant taking the role out and letting it in again: with a moment without access, and with a
/// new key each time. Here the new certificate goes in and the older ones go out in one transaction; the keys are not touched, because
/// every level reads the same.
/// </para>
///
/// <para>
/// <b>Who may.</b> Whoever leads the group, signed by a role of theirs that leads it. <c>certify</c> lets people in, it gives no levels here.
/// The last one who leads keeps the lead, and a role that nobody with an account holds does not count as another one.
/// </para>
///
/// <para>
/// <b>Nothing changes by itself.</b> No level of an existing group is changed by the service or by looking at the table.
/// </para>
/// </summary>
public static partial class Area
{
    private static void MapLevel(WebApplication app)
    {
        app.MapGet("/workspace/area/{id:guid}/rights", RightsAsync);
        app.MapPost("/workspace/area/{id:guid}/level", LevelAsync);
        app.MapGet("/workspace/areas/wide", WideAsync);
    }

    public sealed record LevelRequest(string RoleId, string IssuerRoleId, Proof Certificate);

    /// <summary><c>Status</c> 200, or the refusal as the answer carries it. <c>Changed</c>: false, if the role had exactly this level already.</summary>
    internal sealed record LevelOutcome(int Status, string? Error = null, string? Code = null, bool Changed = false);

    /// <summary>
    /// The group's own rights are set elsewhere, if they are set at all: the one of a person ("only me"), an own conversation, a small area
    /// of a form and the ones made from it.
    /// </summary>
    private static async Task<bool> SetElsewhereAsync(SqlConnection connection, SqlTransaction? tx, Guid area, CancellationToken ct)
    {
        var small = await Schema.VirtualAreasAsync(connection, ct, tx)
            ? "OR EXISTS (SELECT 1 FROM app.virtual_area v WHERE v.area_id = a.id) OR EXISTS (SELECT 1 FROM app.area_instance i WHERE i.area_id = a.id)"
            : "";
        await using var cmd = new SqlCommand($"""
            SELECT COUNT(*) FROM app.area a
             WHERE a.id = @area AND (a.personal_role_id IS NOT NULL
                OR EXISTS (SELECT 1 FROM app.chat c WHERE c.area_id = a.id AND c.kind IN (N'group', N'direct')) {small});
            """, connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        return (int)(await cmd.ExecuteScalarAsync(ct))! > 0;
    }

    /// <summary>
    /// The roles that lead this group now, each with the answer whether somebody with an account holds it. Behind the lock of the group's
    /// row: two leaders who take each other's lead at the same moment are counted one after the other (as in <see cref="DropOfAsync"/>).
    /// </summary>
    internal static async Task<Dictionary<Guid, bool>> LeadingAsync(SqlConnection connection, SqlTransaction tx, Guid area, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT id FROM app.area WITH (UPDLOCK, ROWLOCK) WHERE id = @area;

            WITH up (admin, id, depth) AS (
                SELECT c.subject_role_id, c.subject_role_id, 0
                  FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
                 WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.capability = N'admin' AND c.revoked_at IS NULL AND c.expires_at > @now
                UNION ALL
                SELECT u.admin, e.from_role_id, u.depth + 1
                  FROM up u
                  JOIN app.role_edge e ON e.to_role_id = u.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                  JOIN app.role r      ON r.id = e.from_role_id AND r.revoked_at IS NULL
                 WHERE u.depth < {RoleGraph.MaxDepth}
            )
            SELECT u.admin, MAX(CASE WHEN r.kind = N'account' THEN 1 ELSE 0 END)
              FROM up u JOIN app.role r ON r.id = u.id GROUP BY u.admin
            OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});
            """, connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        cmd.Parameters.AddWithValue("@now", now);
        var leading = new Dictionary<Guid, bool>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) { /* the lock */ }
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) leading[reader.GetGuid(0)] = reader.GetInt32(1) == 1;
        return leading;
    }

    /// <summary>The core of <see cref="LevelAsync"/>, without HTTP — for the checks as well (Api.Tests GroupRightsChecks).</summary>
    internal static async Task<LevelOutcome> LevelOfAsync(SqlConnection connection, Guid accountId, Guid area, LevelRequest body, CancellationToken ct)
    {
        /* Read and proven like a grant; no key travels with a level, one byte stands in its place and goes nowhere. */
        var grant = new GrantRequest(body.RoleId, 1, "AA", body.IssuerRoleId, body.Certificate);
        if (ReadGrant(grant, out var subjectId, out var issuerId, out var certificateId, out var capability, out _, out var signature) is { } unreadable)
            return new(StatusCodes.Status400BadRequest, unreadable);
        if (capability == Capability.Certify) return new(StatusCodes.Status400BadRequest, "Stopień: read, write albo admin.");

        const string notYours = "Prawa zmienia ten, kto prowadzi grupę.";
        if ((await Workspace.RolesOfAsync(connection, accountId, ct)).All(r => r.Id != issuerId)) return new(StatusCodes.Status403Forbidden, notYours);

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        var gate = await EntryGate.WatchAsync(connection, tx, area, [], ct);
        var now = DateTimeOffset.UtcNow;

        /* The signing role itself leads here, at this moment: whether the group exists is not said to anybody else. */
        var leading = await LeadingAsync(connection, tx, area, now, ct);
        if (!leading.ContainsKey(issuerId)) return new(StatusCodes.Status403Forbidden, notYours);

        if (await SetElsewhereAsync(connection, tx, area, ct))
            return new(StatusCodes.Status409Conflict, "Tu praw nie ustawia się w ten sposób.", "elsewhere");

        /* 0170: where only the administrators look, nobody works without leading; another level would only look like less. */
        if (capability != Capability.Admin && await Entry.PartOfAsync(connection, area, ct, tx) is { Part: Entry.Person })
            return new(StatusCodes.Status409Conflict, "Dane osób widzą tylko administratorzy grupy — tu nie ma innego stopnia.", "part");

        /* Only for who is in, with a key: this gives no access, it changes one. */
        var held = new HashSet<string>();
        await using (var cmd = new SqlCommand($"SELECT m.capability FROM ({LiveMemberships("@area")}) m WHERE m.subject_role_id = @role;", connection, tx))
        {
            cmd.Parameters.AddWithValue("@area", area);
            cmd.Parameters.AddWithValue("@role", subjectId);
            cmd.Parameters.AddWithValue("@now", now);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) held.Add(reader.GetString(0));
        }
        if (held.Count == 0) return new(StatusCodes.Status409Conflict, "Ta rola nie ma dostępu do tej grupy — najpierw ją wpuść.", "outside");

        byte[]? issuerKey;
        await using (var cmd = new SqlCommand("SELECT sign_public_key FROM app.role WHERE id = @id AND revoked_at IS NULL;", connection, tx))
        {
            cmd.Parameters.AddWithValue("@id", issuerId);
            issuerKey = await cmd.ExecuteScalarAsync(ct) as byte[];
        }
        if (issuerKey is null) return new(StatusCodes.Status403Forbidden, notYours);
        if (CheckGrantCertificate(grant, area, subjectId, issuerId, certificateId, capability, issuerKey, signature, now, out var record) is { } unproven)
            return new(StatusCodes.Status400BadRequest, unproven);

        var text = Capabilities.ToText(capability);
        if (held.SetEquals([text])) return new(StatusCodes.Status200OK);

        if (capability != Capability.Admin)
        {
            var others = leading.Count(l => l.Key != subjectId && l.Value);
            if (MayDrop(true, false, leading.ContainsKey(subjectId), others) == DropOutcome.LastAdmin)
                return new(StatusCodes.Status409Conflict, "To ostatni prowadzący tę grupę — grupa nie może zostać bez prowadzącego.", "last");
        }

        /* The new one in, the others out: nobody in between sees this role without access. */
        await InsertCertificateAsync(connection, tx, record!, signature, ct);
        await using (var cmd = new SqlCommand("""
            UPDATE app.certificate SET revoked_at = @now
             WHERE scope_kind = N'area' AND scope_id = @area AND subject_role_id = @role AND revoked_at IS NULL AND id <> @new;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@now", now);
            cmd.Parameters.AddWithValue("@area", area);
            cmd.Parameters.AddWithValue("@role", subjectId);
            cmd.Parameters.AddWithValue("@new", record!.Id);
            await cmd.ExecuteNonQueryAsync(ct);
        }

        /* 0170: a group that entered another one through this role is led by it no longer, and goes out of there. */
        if (capability != Capability.Admin) await Entry.EndGoneAsync(connection, tx, [subjectId], now, ct);

        /* 0170: whoever led and now only takes part never went through the questions of a described group. */
        if (gate is not null && await gate.RefusalAsync(ct) is { } no) return new(StatusCodes.Status409Conflict, no.Error, no.Code);
        await tx.CommitAsync(ct);
        return new(StatusCodes.Status200OK, Changed: true);
    }

    private static async Task LevelAsync(HttpContext ctx, Db db, Guid id, LevelRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        LevelOutcome outcome;
        try { outcome = await LevelOfAsync(connection, who.Value.AccountId, id, body, ctx.RequestAborted); }
        catch (SqlException e) when (e.Number is 2601 or 2627) { outcome = new(StatusCodes.Status409Conflict, "To zaświadczenie już tu jest."); }

        if (outcome.Error is not null)
        {
            ctx.Response.StatusCode = outcome.Status;
            await ctx.Response.WriteAsJsonAsync(new { error = outcome.Error, code = outcome.Code });
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id), roleId = body.RoleId, level = body.Certificate.Capability, changed = outcome.Changed
        });
    }

    /* -- The table ---------------------------------------------------------- */

    /// <summary>
    /// The group and its protected parts as columns, every role in them as a row. Only for whoever leads the group. A part the caller cannot
    /// open is not listed: who is in there is said by the overview in numbers. Names stay sealed, the browser opens them.
    /// </summary>
    private static async Task RightsAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var ct = ctx.RequestAborted;
        await using var connection = await db.OpenAsync(ct);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ct);
        if (!await MayAsync(connection, mine, id, Capability.Admin, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma."); return; }

        var columns = new List<(Guid Area, string Part, bool Change)> { (id, "group", !await SetElsewhereAsync(connection, null, id, ct)) };
        foreach (var part in await Entry.PartsAsync(connection, id, ct))
        {
            if (await MayAsync(connection, mine, part.AreaId, Capability.Read, ct))
                columns.Add((part.AreaId, part.Part, part.Part != Entry.Person && await MayAsync(connection, mine, part.AreaId, Capability.Admin, ct)));
        }

        await using var cmd = new SqlCommand($"""
            SELECT DISTINCT c.scope_id, c.subject_role_id, r.kind, c.capability
              FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
             WHERE c.scope_kind = N'area' AND c.scope_id IN ({string.Join(", ", columns.Select((_, i) => $"@a{i}"))})
               AND c.revoked_at IS NULL AND c.expires_at > @now;

            SELECT x.id,
                   (SELECT COUNT(DISTINCT e.from_role_id) FROM app.role_edge e JOIN app.role p ON p.id = e.from_role_id AND p.kind = N'person' AND p.revoked_at IS NULL
                     WHERE e.to_role_id = x.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}),
                   (SELECT COUNT(DISTINCT i.id) FROM app.invitation i
                     WHERE i.purpose = N'area-link' AND {HeldLinks.Valid}
                       AND (i.role_id = x.id OR EXISTS (SELECT 1 FROM app.role_edge e WHERE e.from_role_id = i.role_id AND e.to_role_id = x.id
                                                            AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}))),
                   (SELECT COUNT(DISTINCT s.id) FROM app.access_role a JOIN app.access s ON s.id = a.access_id
                     WHERE a.role_id = x.id AND {Audience.LiveSeat("s")})
              FROM (SELECT DISTINCT c.subject_role_id AS id FROM app.certificate c
                     WHERE c.scope_kind = N'area' AND c.scope_id = @a0 AND c.revoked_at IS NULL AND c.expires_at > @now) x;
            """, connection);
        for (var i = 0; i < columns.Count; i++) cmd.Parameters.AddWithValue($"@a{i}", columns[i].Area);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);

        var held = new List<(Guid Area, Guid Role, string Kind, string Capability)>();
        var counts = new Dictionary<Guid, (int Persons, int Links, int Places)>();
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct)) held.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetString(2), reader.GetString(3)));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) counts[reader.GetGuid(0)] = (reader.GetInt32(1), reader.GetInt32(2), reader.GetInt32(3));
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id),
            /* Only there whoever reads also talks (Chat.Speakers.cs): the words of the table depend on it. */
            described = await Entry.DescribedAsync(connection, id, ct),
            columns = columns.Select(c => new { areaId = Ids.ToText(c.Area), part = c.Part, mayChange = c.Change }),
            rows = held.GroupBy(h => (h.Role, h.Kind)).Select(row =>
            {
                var has = counts.TryGetValue(row.Key.Role, out var n);
                return new
                {
                    roleId = Ids.ToText(row.Key.Role),
                    kind = row.Key.Kind,
                    persons = has ? n.Persons : 0,
                    links = has ? n.Links : 0,
                    places = has ? n.Places : 0,
                    /* Per column all its levels: `certify` stands beside read, write and admin. */
                    levels = row.GroupBy(h => h.Area).ToDictionary(a => Ids.ToText(a.Key), a => a.Select(h => h.Capability).ToList())
                };
            })
        });
    }

    /// <summary>
    /// The groups the caller leads in which a role that does not lead may add and change things, or let others in. A number to look at, no
    /// judgement: for helpers it is meant so. Without parts, own conversations, "only me" and the small areas of forms.
    /// </summary>
    private static async Task WideAsync(HttpContext ctx, Db db)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var ct = ctx.RequestAborted;
        await using var connection = await db.OpenAsync(ct);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ct);
        var groups = new List<object>();
        if (mine.Count > 0)
        {
            static string Live(string c) => $"{c}.scope_kind = N'area' AND {c}.revoked_at IS NULL AND {c}.expires_at > @now";
            var small = await Schema.VirtualAreasAsync(connection, ct)
                ? "AND NOT EXISTS (SELECT 1 FROM app.virtual_area v WHERE v.area_id = a.id) AND NOT EXISTS (SELECT 1 FROM app.area_instance i WHERE i.area_id = a.id)" : "";
            var parts = await Schema.EntriesAsync(connection, ct) ? "AND NOT EXISTS (SELECT 1 FROM app.group_part p WHERE p.area_id = a.id)" : "";
            await using var cmd = new SqlCommand($"""
                SELECT a.id, COUNT(DISTINCT c.subject_role_id)
                  FROM app.area a
                  JOIN app.certificate c ON c.scope_id = a.id AND {Live("c")} AND c.capability IN (N'write', N'certify')
                  JOIN app.role r        ON r.id = c.subject_role_id AND r.revoked_at IS NULL
                 WHERE a.personal_role_id IS NULL {small} {parts}
                   AND NOT EXISTS (SELECT 1 FROM app.chat h WHERE h.area_id = a.id AND h.kind IN (N'group', N'direct'))
                   AND EXISTS (SELECT 1 FROM app.certificate m WHERE m.scope_id = a.id AND {Live("m")} AND m.capability = N'admin'
                                  AND m.subject_role_id IN ({string.Join(", ", mine.Select((_, i) => $"@r{i}"))}))
                   AND NOT EXISTS (SELECT 1 FROM app.certificate l WHERE l.scope_id = a.id AND {Live("l")} AND l.capability = N'admin'
                                      AND l.subject_role_id = c.subject_role_id)
                 GROUP BY a.id;
                """, connection);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i].Id);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) groups.Add(new { areaId = Ids.ToText(reader.GetGuid(0)), roles = reader.GetInt32(1) });
        }
        await ctx.Response.WriteAsJsonAsync(new { groups });
    }
}
