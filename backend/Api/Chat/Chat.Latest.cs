using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-26 (Eigentümer: Laden im Voraus) — DIE LETZTEN NACHRICHTEN ALLER MEINER ROZMOWY IN EINER ANTWORT, versiegelt, für
/// den Browser, der sie bereithält, bevor jemand eine Rozmowa öffnet (<c>chat/chatAhead.ts</c>). Ohne das fragte er je
/// Rozmowa einzeln.
///
/// <para>
/// Dieselben Regeln wie die Liste (<see cref="ListAsync"/>) und die Nachrichten einer Rozmowa (<see cref="MessagesAsync"/>):
/// nur, was eine meiner Rollen lesen darf, nichts für mich Gelöschtes, nichts Bereitgelegtes, Gesperrtes ohne Inhalt.
/// Nur lesen: niemand gilt dadurch als „gesehen".
/// </para>
/// </summary>
public static partial class Chat
{
    /// <summary>So viele je Rozmowa höchstens.</summary>
    internal const int LatestMost = 10;

    /// <summary>So viele Rozmowy höchstens — die zuletzt bewegten.</summary>
    internal const int LatestChats = 300;

    /// <summary>Was die Nachrichten EINER Rozmowa zusammen wiegen dürfen; die neueste kommt immer, Ältere bis dahin.</summary>
    internal const int LatestBytes = 16_000;

    internal sealed record LatestChat(Guid Chat, List<object> Messages);

    private static async Task LatestAsync(HttpContext ctx, Db db, int? take)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = (await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted)).Select(r => r.Id).ToList();
        var found = await ReadLatestAsync(connection, who.Value.AccountId, mine, take ?? 1, ctx.RequestAborted);

        await ctx.Response.WriteAsJsonAsync(new
        {
            chats = found.Select(one => new { chatId = Ids.ToText(one.Chat), messages = one.Messages })
        });
    }

    internal static async Task<List<LatestChat>> ReadLatestAsync(
        SqlConnection connection, Guid account, IReadOnlyList<Guid> mine, int take, CancellationToken ct)
    {
        var chats = new List<LatestChat>();
        if (mine.Count == 0) return chats;

        var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
        var ruled = await ContactRules.HiddenSeatsAsync(connection, account, ct);
        await using var cmd = new SqlCommand($"""
            SELECT m.*, c.id
            FROM (
                SELECT TOP {LatestChats} c.id, c.last_message_at
                FROM app.chat c
                WHERE c.last_message_at IS NOT NULL AND c.area_id IN (
                    SELECT scope_id FROM app.certificate
                    WHERE scope_kind = N'area' AND revoked_at IS NULL AND expires_at > @now
                      AND capability IN (N'read', N'write', N'admin')
                      AND subject_role_id IN ({names}))
                  AND {ChatHidden.ChatShown("c", "@account")}
                  AND {ContactRules.SeatShown("c", ruled)}
                ORDER BY c.last_message_at DESC
            ) c
            CROSS APPLY (
                SELECT TOP {Math.Clamp(take, 1, LatestMost)} {MessageColumns}
                FROM app.chat_message
                WHERE chat_id = c.id AND schedule_state = N'sent'
                  AND {ChatHidden.MessageShown("chat_message", "@account")}
                ORDER BY created_at DESC, id DESC
            ) m
            ORDER BY c.last_message_at DESC, c.id, m.created_at DESC, m.id DESC;
            """, connection);
        cmd.Parameters.AddWithValue("@account", account);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);

        long weight = 0;
        var full = false;
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct))
            {
                var chat = reader.GetGuid(MessageColumnCount);
                if (chats.Count == 0 || chats[^1].Chat != chat) { chats.Add(new LatestChat(chat, [])); weight = 0; full = false; }
                if (full) continue;
                weight += reader.IsDBNull(3) ? 0 : ((byte[])reader[3]).Length;
                if (chats[^1].Messages.Count > 0 && weight > LatestBytes) { full = true; continue; }
                chats[^1].Messages.Add(SealedRow(reader));
            }
        }

        /* Wie überall: die älteste zuerst. */
        foreach (var one in chats) one.Messages.Reverse();
        return chats;
    }
}
