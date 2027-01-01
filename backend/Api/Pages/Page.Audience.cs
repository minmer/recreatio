using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0133 — WER DIE MENSCHEN EINES BEREICHS SIND, für einen Baustein, der nur ihnen gehört
/// (auf der Seite „po wydarzeniu" etwa: die Fotos nur für die Teilnehmer).
///
/// <para>
/// Drei Wege, dieselben wie für eine Seite nur mit Zugang (<c>SeenByAsync</c>), aber für
/// EINEN Bereich: ein eigener Platz (der Link aus dem Formular — ein Mensch ohne Konto mit
/// seinem individuellen Schlüssel), ein Link mit Zugang in diesem Browser, oder ein Konto,
/// dessen Rollen den Bereich lesen.
/// </para>
/// </summary>
public static partial class Page
{
    /// <summary>Through whom this browser belongs to them — the account first, then a seat, then a link; <c>null</c>: through nobody.</summary>
    internal static async Task<PageFiles.Reader?> AreaReaderAsync(
        HttpContext ctx, Db db, SqlConnection connection, Guid area, IReadOnlyList<string> tokens, string? links)
    {
        if (await Auth.WhoAsync(ctx, db) is { } who
            && await Area.MayAsync(connection, who.AccountId, area, Kernel.Capability.Read, ctx.RequestAborted))
            return new PageFiles.Reader(PageFiles.ReaderKind.Account, who.AccountId);

        foreach (var token in tokens)
            if (await SeatSeesAsync(connection, "a.token_sha256 = @key",
                    System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(token)), area, ctx.RequestAborted) is { } seat)
                return new PageFiles.Reader(PageFiles.ReaderKind.Seat, seat);

        foreach (var held in await HeldLinks.ValidAsync(connection, HeldLinks.Proofs(links), ctx.RequestAborted))
            if (await LinkSeesAsync(connection, held.RoleId, area, ctx.RequestAborted))
                return new PageFiles.Reader(PageFiles.ReaderKind.Link, held.InvitationId);

        return null;
    }

    /// <summary>2026-12-30 — the same question about somebody who was let in before: does this reader still belong to the people of the area?</summary>
    internal static async Task<bool> ReadsAreaAsync(SqlConnection connection, Guid area, PageFiles.Reader reader, CancellationToken ct)
    {
        switch (reader.Kind)
        {
            case PageFiles.ReaderKind.Seat:
                return await SeatSeesAsync(connection, "a.id = @key", reader.Id, area, ct) is not null;
            case PageFiles.ReaderKind.Link:
                return await HeldLinks.RoleByIdAsync(connection, reader.Id, ct) is { } role && await LinkSeesAsync(connection, role, area, ct);
            default:
                await using (var live = new SqlCommand("SELECT 1 FROM app.account WHERE id = @id AND disabled_at IS NULL;", connection))
                {
                    live.Parameters.AddWithValue("@id", reader.Id);
                    if (await live.ExecuteScalarAsync(ct) is null) return false;
                }
                return await Area.MayAsync(connection, reader.Id, area, Kernel.Capability.Read, ct);
        }
    }

    private static async Task<Guid?> SeatSeesAsync(SqlConnection connection, string which, object key, Guid area, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT TOP 1 a.id
            FROM app.access a
            WHERE {which}
              AND a.revoked_at IS NULL AND a.status = N'active'
              AND (a.expires_at IS NULL OR a.expires_at > @now)
              AND (a.verify_hash IS NULL OR a.verified_at IS NOT NULL) AND {Audience.Whole("a")}
              AND ({Audience.AtHome("a", "@area")}
                   OR EXISTS (SELECT 1 FROM app.access_grant g WHERE g.access_id = a.id AND g.area_id = @area)
                   OR EXISTS (SELECT 1 FROM app.access_role_area rx WHERE rx.access_id = a.id AND rx.area_id = @area));
            """, connection);
        cmd.Parameters.AddWithValue("@key", key);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        cmd.Parameters.AddWithValue("@area", area);
        return await cmd.ExecuteScalarAsync(ct) as Guid?;
    }

    /// <summary>The role of a link, with everything it holds.</summary>
    private static async Task<bool> LinkSeesAsync(SqlConnection connection, Guid role, Guid area, CancellationToken ct)
    {
        var linkRoles = (await Workspace.ClosureAsync(connection, [role], ct)).Select((one) => one.Id).ToList();
        if (linkRoles.Count == 0) return false;
        var names = string.Join(", ", linkRoles.Select((_, i) => $"@l{i}"));
        await using var cmd = new SqlCommand($"""
            SELECT TOP 1 1 FROM app.certificate c
            WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.revoked_at IS NULL AND c.expires_at > @now
              AND c.capability IN (N'read', N'write', N'admin') AND c.subject_role_id IN ({names});
            """, connection);
        for (var i = 0; i < linkRoles.Count; i++) cmd.Parameters.AddWithValue($"@l{i}", linkRoles[i]);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        cmd.Parameters.AddWithValue("@area", area);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }
}
