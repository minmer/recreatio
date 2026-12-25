using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WO EINE KARTOTEKA LIEGT (2026-12-25) — für das Menü: der Block mit Msze, Rezerwacje, Kartoteka, Formularze und Strony
/// zeigt nur, was jemand hat. Die Antwort sind die Bereiche, die dieser Rufer liest und in denen eine Adresse oder ein
/// Haushalt steht — nichts darüber hinaus: keine Zahl, kein Name, keine Adresse.
/// </summary>
public static partial class Postal
{
    private static void MapRegisters(WebApplication app) =>
        app.MapGet("/workspace/registers", RegistersAsync);

    private static async Task RegistersAsync(HttpContext ctx, Db db)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        var areas = new List<string>();
        if (mine.Count > 0)
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT DISTINCT c.scope_id
                FROM app.certificate c
                WHERE c.scope_kind = N'area' AND c.revoked_at IS NULL AND c.expires_at > @now
                  AND c.capability IN (N'read', N'write', N'admin')
                  AND c.subject_role_id IN ({names})
                  AND (EXISTS (SELECT 1 FROM app.address_place p WHERE p.area_id = c.scope_id AND p.deleted_at IS NULL)
                       OR EXISTS (SELECT 1 FROM app.household h WHERE h.area_id = c.scope_id AND h.deleted_at IS NULL));
                """, connection);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i].Id);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) areas.Add(Ids.ToText(reader.GetGuid(0)));
        }

        await ctx.Response.WriteAsJsonAsync(new { areas });
    }
}
