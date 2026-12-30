using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// Which thing a finding is about. The kept state knows no ids, so the things there are now are asked one after another
/// for their fingerprint until the wanted ones are found — only when something was found, and only for the operator.
/// </summary>
internal static partial class RecordCheck
{
    /// <summary>What the operator is told of a thing: its id, the address of a page (or of one the module stands on), the kind of a role.</summary>
    internal sealed record Thing(string Id, string? Path, string? RoleKind);

    internal static async Task<Dictionary<string, Thing?>> ThingsAsync(SqlConnection connection, IReadOnlyCollection<string> tags, CancellationToken ct)
    {
        var wanted = tags.ToHashSet();
        var found = new Dictionary<string, Thing?>();

        async Task Look(string sql, params string[] kinds)
        {
            if (wanted.Count == 0) return;
            await using var cmd = Command(connection, sql);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (wanted.Count > 0 && await reader.ReadAsync(ct))
            {
                var id = reader.GetGuid(0);
                foreach (var kind in kinds)
                {
                    var tag = ChainTag.Of(RecordSeal.Tag(kind, id)).ToString();
                    if (!wanted.Remove(tag)) continue;
                    var text = reader.IsDBNull(1) ? null : reader.GetString(1);
                    found[tag] = new Thing(Ids.ToText(id), kind == "role" ? null : text, kind == "role" ? text : null);
                }
            }
            /* The rest is not read to the end: closing would otherwise fetch it all. */
            cmd.Cancel();
        }

        var ledger = ChainTag.Of(RecordSeal.Tag(LedgerKind, Guid.Empty)).ToString();
        if (wanted.Remove(ledger)) found[ledger] = null;

        await Look("SELECT id, kind FROM app.role;", "role");
        await Look("SELECT id, path FROM app.slug;", "page", "menu");
        await Look("""
            SELECT m.id, (SELECT MIN(s.path) FROM app.slug_part p JOIN app.slug s ON s.id = p.slug_id WHERE p.module_id = m.id) FROM app.module m;
            """, "module");
        return found;
    }
}
