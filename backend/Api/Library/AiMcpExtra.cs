using System.Reflection;
using Kernel;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 (0168) — TOOLS THAT NOT EVERY CONNECTION HAS: <c>review_*</c> only where the assistant may review at least one area,
/// <c>get_orbis</c> only where a link shows a layer of Orbis.
///
/// <para>
/// They are not in the server's collection of tools: a filter appends them to the finished list and answers them before the server looks
/// in its collection. So the list of everybody else is the one the server makes by itself, in its order, untouched; and a tool somebody
/// does not have answers like one that does not exist.
/// </para>
/// </summary>
public static class AiMcpExtra
{
    private static readonly Lock Making = new();
    private static IReadOnlyList<McpServerTool>? tools;

    /// <summary>In the order in which they are listed.</summary>
    private static readonly (Type From, string Method)[] Methods =
    [
        (typeof(AiOrbisTools), nameof(AiOrbisTools.GetOrbis)),
        (typeof(AiOrbisTools), nameof(AiOrbisTools.GetOrbisNames)),
        (typeof(AiOrbisTools), nameof(AiOrbisTools.GetOrbisChecks)),
        (typeof(AiReviewTools), nameof(AiReviewTools.Read)),
        (typeof(AiReviewTools), nameof(AiReviewTools.Take)),
        (typeof(AiReviewTools), nameof(AiReviewTools.Write)),
        (typeof(AiReviewTools), nameof(AiReviewTools.Message))
    ];

    internal const string Orbis = "get_orbis", OrbisNames = "get_orbis_names", OrbisChecks = "get_orbis_checks";

    internal static IReadOnlyList<McpServerTool> Tools(IServiceProvider services)
    {
        if (tools is not null) return tools;
        lock (Making)
            return tools ??= [.. Methods.Select(m => McpServerTool.Create(m.From.GetMethod(m.Method, BindingFlags.Public | BindingFlags.Static)!,
                options: new McpServerToolCreateOptions { Services = services, SerializerOptions = AiMcpTools.Json }))];
    }

    internal static void Add(IMcpRequestFilterBuilder filters)
    {
        /* Around all tools, also those of the server's own collection: what one says never reaches a log. */
        AiMcpLog.Quiet(filters);
        filters.AddListToolsFilter(next => async (request, ct) =>
        {
            var list = await next(request, ct);
            /* The tools come on one page; should there ever be more, these belong on the last. */
            if (list.NextCursor is not null) return list;
            foreach (var tool in await AllowedAsync(request.Services!, ct)) list.Tools.Add(tool.ProtocolTool);
            return list;
        });
        filters.AddCallToolFilter(next => async (request, ct) =>
        {
            var name = request.Params?.Name;
            if (!Tools(request.Services!).Any(t => t.ProtocolTool.Name == name)) return await next(request, ct);
            var tool = (await AllowedAsync(request.Services!, ct)).FirstOrDefault(t => t.ProtocolTool.Name == name);
            return tool is null ? await next(request, ct) : await tool.InvokeAsync(request, ct);
        });
    }

    /// <summary>What this call has, besides the tools of every connection.</summary>
    private static async Task<List<McpServerTool>> AllowedAsync(IServiceProvider services, CancellationToken ct)
    {
        var ctx = services.GetRequiredService<IHttpContextAccessor>().HttpContext;
        if (ctx is null) return [];
        var review = ctx.Items[AiMcpConnections.ConnectionKey] is AiMcpConnections.Opened { Review.Count: > 0 };
        var orbis = ctx.Items[AiMcp.SecretsKey] is List<string> { Count: > 0 } secrets && await HasOrbisAsync(services.GetRequiredService<Db>(), secrets, ct);
        return Tools(services).Where(t => t.ProtocolTool.Name is Orbis or OrbisNames or OrbisChecks ? orbis : review).ToList();
    }

    /// <summary>Does one of these links show a layer of Orbis — also one that joined its area later (a link for the whole area)?</summary>
    private static async Task<bool> HasOrbisAsync(Db db, List<string> secrets, CancellationToken ct)
    {
        await using var connection = await db.OpenAsync(ct);
        /* Orbis goes with the review log (0168): before the migration nothing about the tools is different. */
        if (!await Schema.ReviewAsync(connection, ct)) return false;
        var whole = await AiAccess.HasWholeAreaAsync(connection, null, ct);
        await using var cmd = new SqlCommand($"""
            SELECT CASE WHEN EXISTS (
                SELECT 1 FROM app.ai_access a JOIN app.library l ON l.area_id = a.area_id AND l.kind = N'orbis'
                WHERE a.token_sha256 IN ({string.Join(", ", secrets.Select((_, i) => $"@s{i}"))}) AND a.expires_at > SYSDATETIMEOFFSET()
                  AND ({(whole ? "a.whole_area = 1 OR " : "")}EXISTS (SELECT 1 FROM app.ai_access_part p WHERE p.access_id = a.id AND p.library_id = l.id))
            ) THEN 1 ELSE 0 END;
            """, connection);
        for (var i = 0; i < secrets.Count; i++) cmd.Parameters.Add($"@s{i}", System.Data.SqlDbType.VarBinary, 32).Value = Token.HashSecret(secrets[i]);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }
}
