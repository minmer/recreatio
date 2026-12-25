using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// PEOPLE-AND-GROUPS.md §9 / §17.3 — DER VERLAUF EINER GRUPPE für ihr Fenster: wer wann hineinkam und ging (die
/// Zertifikate des Bereichs) und die unterschriebenen Handlungen an ihren Rollen und an ihr selbst (<c>app.change</c>:
/// <c>role:&lt;id&gt;</c> jeder Rolle, die hier ein Zertifikat hat oder hatte, und <c>area:&lt;id&gt;</c> — Umbenennen und
/// Weiterzählen, Phase 3).
///
/// <para>
/// <b>Nur für den, der die Gruppe führt</b> (<c>admin</c>): wer gegangen ist, steht in keiner Liste der Leser, und die
/// Handlungen an Rollen nennen den, der sie tat. Ein Leser bekommt 403 <c>history-leaders</c> — das Fenster sagt dann
/// „hier ist etwas — nicht für Dich geöffnet"; wer den Bereich nicht liest, bekommt dieselbe Antwort wie für einen
/// Bereich, den es nicht gibt.
/// </para>
///
/// <para>
/// <b>Was nicht hinausgeht:</b> der Gegenstand einer Handlung (bei <c>add-holder</c> der Halter): wer hinter einer
/// Rolle steht, sieht nur, wer sie führt (Entscheidung 3, <c>/workspace/roles/{id}/holders</c>). Hier stehen Handlung,
/// Rolle, wer, wann.
/// </para>
/// </summary>
public static partial class Area
{
    public static void MapHistory(WebApplication app) =>
        app.MapGet("/workspace/area/{id:guid}/history", HistoryAsync);

    /// <summary>Wie viele Handlungen höchstens (die neuesten).</summary>
    public const int HistoryChanges = 300;

    /// <summary><c>By</c>: wer das erste Zertifikat ausstellte — wer die Rolle hineinliess (2026-12-25, „given by whom").</summary>
    private sealed record Joined(Guid Role, string Kind, List<string> Live, DateTimeOffset First, DateTimeOffset? Gone, Guid By);

    private static async Task HistoryAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var ct = ctx.RequestAborted;
        if (!await MayAsync(connection, who.Value.AccountId, id, Capability.Read, ct))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego obszaru nie ma.");
            return;
        }
        if (!await MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ct))
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            await ctx.Response.WriteAsJsonAsync(new { error = "Historię grupy widzi ten, kto ją prowadzi.", code = "history-leaders" });
            return;
        }

        var now = DateTimeOffset.UtcNow;
        DateTimeOffset created;
        await using (var cmd = new SqlCommand("SELECT created_at FROM app.area WHERE id = @id;", connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            created = (DateTimeOffset)(await cmd.ExecuteScalarAsync(ct))!;
        }

        /* Wer kam und ging: je Rolle das erste Zertifikat, und — ist keines mehr lebendig — wann das letzte endete. */
        var joined = new Dictionary<Guid, Joined>();
        await using (var cmd = new SqlCommand("""
            SELECT c.subject_role_id, r.kind, c.capability, c.issued_at, c.expires_at, c.revoked_at, c.issued_by_role_id
            FROM app.certificate c
            JOIN app.role r ON r.id = c.subject_role_id
            WHERE c.scope_kind = N'area' AND c.scope_id = @id;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var role = reader.GetGuid(0);
                var issued = reader.GetDateTimeOffset(3);
                var expires = reader.GetDateTimeOffset(4);
                DateTimeOffset? revoked = reader.IsDBNull(5) ? null : reader.GetDateTimeOffset(5);
                var live = revoked is null && expires > now;
                var ended = revoked ?? expires;

                var by = reader.GetGuid(6);
                if (!joined.TryGetValue(role, out var had))
                    joined[role] = had = new Joined(role, reader.GetString(1), [], issued, null, by);
                if (issued < had.First) joined[role] = had = had with { First = issued, By = by };
                if (live && !had.Live.Contains(reader.GetString(2))) had.Live.Add(reader.GetString(2));
                if (!live && (had.Gone is null || ended > had.Gone)) joined[role] = had with { Gone = ended };
            }
        }

        var items = new List<(DateTimeOffset At, object Item)>();
        foreach (var j in joined.Values)
        {
            items.Add((j.First, new { kind = "joined", at = j.First, roleId = Ids.ToText(j.Role), roleKind = j.Kind, byRoleId = Ids.ToText(j.By) }));
            if (j.Live.Count == 0 && j.Gone is { } gone)
                items.Add((gone, new { kind = "left", at = gone, roleId = Ids.ToText(j.Role), roleKind = j.Kind }));
        }

        await using (var cmd = new SqlCommand($"""
            SELECT TOP {HistoryChanges} thing_kind, thing_id, act, role_id, by_role_id, at, record
            FROM app.change
            WHERE (thing_kind = N'role' AND thing_id IN (
                      SELECT subject_role_id FROM app.certificate WHERE scope_kind = N'area' AND scope_id = @id))
               OR (thing_kind = N'area' AND thing_id = @id)
            ORDER BY at DESC;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var at = reader.GetDateTimeOffset(5);
                items.Add((at, new
                {
                    kind = "change",
                    at,
                    thing = reader.GetString(0),
                    thingId = Ids.ToText(reader.GetGuid(1)),
                    act = reader.GetString(2),
                    roleId = Ids.ToText(reader.GetGuid(3)),
                    byRoleId = reader.IsDBNull(4) ? null : Ids.ToText(reader.GetGuid(4)),
                    personId = Changes.PersonOf((byte[])reader[6])
                }));
            }
        }

        DateTimeOffset? began;
        await using (var cmd = new SqlCommand("SELECT MIN(at) FROM app.change WHERE thing_kind IN (N'role', N'area');", connection))
            began = await cmd.ExecuteScalarAsync(ct) as DateTimeOffset?;

        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id),
            items = items.OrderByDescending(i => i.At).Select(i => i.Item).ToList(),
            began,
            /* Was an den Rollen vor dem Beginn des Verlaufs geschah, steht nirgends („przed początkiem zapisu"). */
            before = began is null || created < began
        });
    }
}
