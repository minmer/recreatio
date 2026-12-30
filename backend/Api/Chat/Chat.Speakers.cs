using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WHO WRITES IN A CONVERSATION, the one answer for every way of writing (2026-12-30; GROUP-RULES.md).
///
/// <para>
/// <b>First the roles, as before:</b> a role that itself stands in the group with the level the conversation asks for
/// (<see cref="ChatRules.Speakers"/>). They come first in the list, because the browser signs the handing out of keys with the first one.
/// </para>
///
/// <para>
/// <b>Then a person as themselves,</b> in the conversation of a group that describes how one enters it (<see cref="Entry"/>), and only
/// there. Whoever enters through a link holds the role of the participants, but not the key it signs with; and what somebody says is said
/// by them, not by "Participants". So their own person writes and signs, if one of the roles it holds reads the group. Whoever leaves the
/// group no longer holds such a role, and with that no longer writes.
/// </para>
///
/// <para>
/// <b>Everything else stays:</b> the channel, own conversations, the conversation of a protected part, every group without a description.
/// Before 0170 no group has one.
/// </para>
/// </summary>
public static partial class Chat
{
    /// <summary>
    /// Which of these <paramref name="roles"/> write in this conversation. <paramref name="account"/>: who asks; as themselves writes only a
    /// person the account holds directly, not one it reaches through an office.
    /// </summary>
    private static async Task<List<Guid>> SpeakingHereAsync(
        SqlConnection connection, ChatRow chat, Guid account, IReadOnlyList<Guid> roles, CancellationToken ct)
    {
        var speakers = await HoldingAsync(connection, roles, chat.AreaId, SpeakersOf(chat), ct);
        if (roles.Count == 0 || !ChatRules.PersonsSpeak(chat.Kind, chat.PostingPolicy)) return speakers;
        if (!await Entry.DescribedAsync(connection, chat.AreaId, ct)) return speakers;

        await using var cmd = new SqlCommand(PersonsReaching($"""
            SELECT oe.to_role_id FROM app.account a
              JOIN app.role_edge oe ON oe.from_role_id = a.person_role_id AND oe.edge_kind = N'holds' AND {RoleEdges.Live("oe")}
             WHERE a.id = @account AND oe.to_role_id IN ({string.Join(", ", roles.Select((_, i) => $"@r{i}"))})
            """, "c.scope_id = @area"), connection);
        cmd.Parameters.AddWithValue("@account", account);
        cmd.Parameters.AddWithValue("@area", chat.AreaId);
        for (var i = 0; i < roles.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", roles[i]);

        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            if (!speakers.Contains(reader.GetGuid(0))) speakers.Add(reader.GetGuid(0));
        }
        return speakers;
    }

    /// <summary>
    /// SQL: the persons among <paramref name="persons"/> (a query for one column of ids) and the described groups they read through what
    /// they hold: (person, area). Also for messages sent later (ChatDelivery). Needs 0170. <paramref name="where"/>: which groups, over
    /// <c>c</c> (app.certificate); <paramref name="into"/>: a table variable to fill.
    /// </summary>
    internal static string PersonsReaching(string persons, string where, string into = "") => $"""
        WITH held (person, id, depth) AS (
            SELECT p.id, p.id, 0 FROM app.role p
             WHERE p.kind = N'person' AND p.revoked_at IS NULL AND p.id IN ({persons})
            UNION ALL
            SELECT h.person, e.to_role_id, h.depth + 1
              FROM held h
              JOIN app.role_edge e ON e.from_role_id = h.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
              JOIN app.role r      ON r.id = e.to_role_id AND r.revoked_at IS NULL
             WHERE h.depth < {Kernel.RoleGraph.MaxDepth}
        )
        {(into.Length == 0 ? "" : $"INSERT INTO {into} (person, area)")}
        SELECT DISTINCT h.person, c.scope_id
          FROM held h
          JOIN app.certificate c ON c.subject_role_id = h.id AND c.scope_kind = N'area'
                                AND c.capability IN (N'read', N'write', N'admin')
                                AND c.revoked_at IS NULL AND c.expires_at > SYSDATETIMEOFFSET()
          JOIN app.group_entry g ON g.area_id = c.scope_id AND g.version > 0
         WHERE {where}
        OPTION (MAXRECURSION {Kernel.RoleGraph.MaxDepth + 1});
        """;

    /// <summary>
    /// SQL: into @self the persons who wait with a message in the conversation of a group, and the described groups they still read. All
    /// waiting ones, not only the due: one that becomes due in this very moment must not count as written by somebody who left.
    /// </summary>
    internal static string ThemselvesWaiting()
    {
        const string waiting = "app.chat_message m JOIN app.chat c ON c.id = m.chat_id WHERE m.schedule_state = N'pending' AND c.kind = N'area'";
        return PersonsReaching($"SELECT m.author_role_id FROM {waiting}", $"c.scope_id IN (SELECT c.area_id FROM {waiting})", "@self");
    }
}
