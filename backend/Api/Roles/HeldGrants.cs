using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// DIE ZWEITE HÜLLE EINER ZUTEILUNG (0037 <c>key_grant.sealed_held</c>, gefüllt seit 0154).
///
/// <para>
/// Eine Zuteilung liegt als RSA-OAEP-Umschlag für den öffentlichen Schlüssel der haltenden Rolle (<c>sealed_blob</c>).
/// Öffnet der Browser sie zum ersten Mal, versiegelt er denselben Schlüssel noch einmal unter dem SYMMETRISCHEN
/// Schlüssel der haltenden Rolle, öffnet diese Hülle zur Probe und vergleicht — und schickt sie hierher. Sie liegt
/// NEBEN dem RSA-Umschlag; den leert erst der Betreiber (<see cref="SignInOperator"/>, Vorschau und Knopf).
/// </para>
///
/// <code>
///   role / role_sign   AAD kernel:role_grant:&lt;gewährte Rolle&gt;:grant_held | grant_sign_held:1
///   epoch              AAD keys:area_epoch:&lt;Bereich&gt;:grant_held:&lt;Epoche&gt;
/// </code>
///
/// <para>
/// <b>Wer darf.</b> Nur ein Konto, das die haltende Rolle über Zuteilungen erreicht — derselbe Lauf wie im Browser
/// (<c>core/keys.ts</c>, <c>Ring.walk</c>): wer dort ihren Schlüssel hat, hat ihn hier auch gehabt. Geschrieben wird nur,
/// solange der RSA-Umschlag noch da ist: so lässt sich eine kaputte zweite Hülle aus dem ersten ersetzen, und nach dem
/// Leeren ändert niemand mehr die einzige, die bleibt. Und nur für Konten, die der Schalter
/// <see cref="OwnKeys.ConfigKey"/> zulässt: bis dahin ändert sich nichts.
/// </para>
/// </summary>
public static class HeldGrants
{
    public const int MaxItems = 200;

    /// <summary>Header 20 + Nonce 12 + 32 Byte + Tag 16.</summary>
    private const int SealedKeyBytes = 80;

    public static void Map(WebApplication app) => app.MapPost("/workspace/grants/held", WriteAsync);

    public sealed record Item(string? HolderRoleId, string? KeyKind, string? KeyRef, int? Epoch, string? SealedHeld);
    public sealed record WriteRequest(List<Item>? Items);

    private static async Task WriteAsync(HttpContext ctx, Db db, IConfiguration config, WriteRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OwnKeys.ReadyAsync(connection, ctx.RequestAborted) || !OwnKeys.SwitchOf(config).Allows(who.Value.LoginId))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Jeszcze nie włączone.");
            return;
        }

        var items = body.Items ?? [];
        if (items.Count is 0 or > MaxItems)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Od 1 do {MaxItems} kopert naraz.");
            return;
        }

        var parsed = new List<(Guid Holder, string Kind, Guid Ref, int? Epoch, byte[] Sealed)>();
        foreach (var item in items)
        {
            if (!Guid.TryParse(item.HolderRoleId, out var holder) || !Guid.TryParse(item.KeyRef, out var keyRef)
                || item.KeyKind is not ("role" or "role_sign" or "epoch")
                || (item.KeyKind == "epoch") != item.Epoch.HasValue
                || !Base64Url.TryDecode(item.SealedHeld, out var sealedHeld)
                || sealedHeld.Length != SealedKeyBytes || sealedHeld[0] != (byte)'R' || sealedHeld[1] != (byte)'C')
            {
                await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna koperta.");
                return;
            }
            parsed.Add((holder, item.KeyKind, keyRef, item.Epoch, sealedHeld));
        }

        var reach = await ReachableAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        var written = 0;
        var refused = 0;

        foreach (var one in parsed)
        {
            if (!reach.Contains(one.Holder)) { refused++; continue; }

            await using var cmd = new SqlCommand("""
                UPDATE app.key_grant SET sealed_held = @held
                WHERE role_id = @holder AND key_kind = @kind AND key_ref = @ref
                  AND ((@epoch IS NULL AND key_epoch IS NULL) OR key_epoch = @epoch)
                  AND destroyed_at IS NULL AND sealed_blob IS NOT NULL
                  AND (sealed_held IS NULL OR sealed_held <> @held);
                """, connection);
            cmd.Parameters.AddBlob("@held", one.Sealed);
            cmd.Parameters.AddWithValue("@holder", one.Holder);
            cmd.Parameters.AddWithValue("@kind", one.Kind);
            cmd.Parameters.AddWithValue("@ref", one.Ref);
            cmd.Parameters.AddWithValue("@epoch", one.Epoch.HasValue ? one.Epoch.Value : DBNull.Value);
            written += await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        await ctx.Response.WriteAsJsonAsync(new { written, refused });
    }

    /// <summary>
    /// Die Rollen, deren Schlüssel dieses Konto im Browser hat: von der Wurzel über Zuteilungen der Art <c>role</c>,
    /// Ebene für Ebene (wie <c>Ring.walk</c>). In C# und nicht rekursiv in SQL: die besuchte Menge hält Kreise und
    /// Rauten klein.
    /// </summary>
    internal static async Task<HashSet<Guid>> ReachableAsync(SqlConnection connection, Guid accountId, CancellationToken ct)
    {
        var seen = new HashSet<Guid>();
        await using (var root = new SqlCommand("SELECT person_role_id FROM app.account WHERE id = @id;", connection))
        {
            root.Parameters.AddWithValue("@id", accountId);
            if (await root.ExecuteScalarAsync(ct) is Guid rootId) seen.Add(rootId);
        }

        var frontier = seen.ToList();
        for (var depth = 0; depth < RoleGraph.MaxDepth && frontier.Count > 0; depth++)
        {
            var next = new List<Guid>();
            foreach (var chunk in frontier.Chunk(500))
            {
                var names = string.Join(", ", chunk.Select((_, i) => $"@r{i}"));
                await using var cmd = new SqlCommand(
                    $"SELECT DISTINCT key_ref FROM app.key_grant WHERE key_kind = N'role' AND destroyed_at IS NULL AND role_id IN ({names});",
                    connection);
                for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@r{i}", chunk[i]);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct))
                {
                    var id = reader.GetGuid(0);
                    if (seen.Add(id)) next.Add(id);
                }
            }
            frontier = next;
        }

        return seen;
    }

    private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
