using System.Security.Cryptography;
using System.Text;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-30 — A PERSONAL LINK OF A BLOCKED ACCOUNT. Somebody connected their place with their account (<c>/seat/{token}/bind</c>); the
/// operator blocked that account (<c>Reports.Author.cs</c>). The link goes on showing everything, and what it opens, but nothing can be
/// written with it until the account is opened again.
///
/// <para>
/// <b>One place, before every handler.</b> What counts as writing is the list below; it is the part about places of the list the browser asks
/// for the terms with (<c>agreement/writing.ts</c>), and <c>app-agreement-check.mjs</c> compares the two.
/// </para>
///
/// <para>
/// <b>Whom it does not meet.</b> A place without an account, and somebody who is signed in with an account that is not blocked: both parents
/// may hold one place, and only one of them is blocked.
/// </para>
/// </summary>
public static partial class Seat
{
    internal static readonly IReadOnlySet<string> Written = new HashSet<string>(StringComparer.Ordinal)
    {
        "POST /seat/{token}/chat/{id:guid}/messages",
        "POST /seat/{token}/chat/message/{id:guid}/edit",
        "POST /seat/{token}/chat/{id:guid}/attachments",
        "PUT /seat/{token}/chat/{id:guid}/scheduled/{messageId:guid}",
        "POST /seat/{token}/chat/{id:guid}/scheduled/{messageId:guid}/now",
        "POST /seat/{token}/chat/{id:guid}/topics",
        "POST /seat/{token}/ask/{moduleId:guid}",
        "POST /seat/{token}/submission",
        "POST /seat/{token}/entry/{id:guid}/shown",
        "POST /seat/{token}/entry/{id:guid}/answers",
        "POST /seat/{token}/going/{id:guid}/{entry:guid}"
    };

    public static void UseBlockedAccounts(IApplicationBuilder app) => app.Use(async (ctx, next) =>
    {
        if (ctx.GetEndpoint() is RouteEndpoint { RoutePattern.RawText: { } route } && Written.Contains($"{ctx.Request.Method} {route}")
            && ctx.Request.RouteValues["token"] is string token && await RestsAsync(ctx, token))
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            ctx.Response.Headers.CacheControl = "no-store";
            await ctx.Response.WriteAsJsonAsync(new
            {
                error = "Ten link należy do zablokowanego konta: możesz czytać, ale nie pisać. Jeśli się z tym nie zgadzasz, napisz na kontakt@recreatio.pl.",
                verdict = "link-of-blocked-account"
            }, ctx.RequestAborted);
            return;
        }
        await next(ctx);
    });

    /// <summary>
    /// The places a blocked account holds: over the person that holds the place, up to an account. A place held by the role of a group is not
    /// theirs alone and stays as it is.
    /// </summary>
    private static async Task<bool> RestsAsync(HttpContext ctx, string token)
    {
        var ct = ctx.RequestAborted;
        var db = ctx.RequestServices.GetRequiredService<Db>();
        await using (var connection = await db.OpenAsync(ct))
        {
            await using var cmd = new SqlCommand($"""
                WITH up (id, depth) AS (
                    SELECT h.role_id, 0 FROM app.access a
                    JOIN app.access_holder h ON h.access_id = a.id AND (h.until IS NULL OR h.until > @now)
                    JOIN app.role w ON w.id = h.role_id AND w.kind IN (N'person', N'account')
                    WHERE a.token_sha256 = @token
                    UNION ALL
                    SELECT e.from_role_id, up.depth + 1 FROM up
                    JOIN app.role_edge e ON e.to_role_id = up.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                    WHERE up.depth < {RoleGraph.MaxDepth}
                )
                SELECT TOP 1 1 FROM app.account x JOIN up ON up.id = x.person_role_id WHERE x.disabled_at IS NOT NULL;
                """, connection);
            cmd.Parameters.AddWithValue("@token", SHA256.HashData(Encoding.UTF8.GetBytes(token.Trim())));
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            if (await cmd.ExecuteScalarAsync(ct) is null) return false;
        }
        return await Auth.WhoAsync(ctx, db) is null;
    }
}
