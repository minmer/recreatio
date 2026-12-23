using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-23 — DER VERGLEICH ALT ↔ NEU (Phase 0, PEOPLE-AND-GROUPS.md §12.2, 0148 <c>app.move_check</c>).
///
/// <para>
/// Die Regel des Eigentümers für jeden Schritt, der vorhandene Daten anfasst: das Neue kommt neben das Alte, ein
/// zweiter Lauf im Browser eines Leitenden öffnet beides und vergleicht, was es öffnet. Der Dienst kann das nicht —
/// er öffnet nichts. Er hält nur das Ergebnis fest und sagt, ob für eine Art in einem Bereich alles verglichen und
/// gleich ist; erst dann fängt der nächste Schritt an, und erst dann darf die alte Seite gehen.
/// </para>
///
/// <code>
///   POST /workspace/area/{id}/move-check   {kind, results:[{refId, equal, note?}]}   — wer den Bereich führt (admin)
///   GET  /workspace/area/{id}/move-check?kind=…                                     — der Stand: verglichen, gleich, ungleich
/// </code>
/// </summary>
public static partial class Area
{
    /// <summary>Was verglichen wird — dieselben Wörter wie <c>ck_move_check_kind</c> (0148).</summary>
    public static readonly string[] MoveKinds = ["seat", "intake", "community-root"];

    private const int MaxMoveResults = 500;

    public sealed record MoveResult(string? RefId, bool Equal, string? Note);

    public sealed record MoveCheckRequest(string? Kind, MoveResult[]? Results);

    private static void MapMoveCheck(WebApplication app)
    {
        app.MapPost("/workspace/area/{id:guid}/move-check", RecordMoveCheckAsync);
        app.MapGet("/workspace/area/{id:guid}/move-check", MoveCheckStateAsync);
    }

    /// <summary>Was an einem Vergleich nicht stimmt — oder <c>null</c>. (geprüft ohne Datenbank)</summary>
    public static string? CheckMoveRequest(MoveCheckRequest body)
    {
        if (body.Kind is null || Array.IndexOf(MoveKinds, body.Kind) < 0) return "Nieznany rodzaj porównania.";
        if (body.Results is not { Length: > 0 } || body.Results.Length > MaxMoveResults) return $"Od 1 do {MaxMoveResults} wyników naraz.";
        foreach (var r in body.Results)
        {
            if (!Guid.TryParse(r.RefId, out _)) return "Nieczytelny identyfikator.";
            if ((r.Note?.Length ?? 0) > 200) return "Uwaga: najwyżej 200 znaków.";
        }
        return null;
    }

    private static async Task RecordMoveCheckAsync(HttpContext ctx, Db db, Guid id, MoveCheckRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var wrong = CheckMoveRequest(body);
        if (wrong is not null) { await Fail(ctx, StatusCodes.Status400BadRequest, wrong); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        if (!await MayAsync(connection, mine, id, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Porównanie zapisuje ten, kto prowadzi obszar.");
            return;
        }

        var refs = body.Results!.Select(r => Guid.Parse(r.RefId!)).Distinct().ToArray();
        if (!await RefsOfAreaAsync(connection, id, body.Kind!, refs, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Porównanie dotyczy tylko tego obszaru.");
            return;
        }

        Guid? by = mine.Where(r => r.IsPersonal).Select(r => (Guid?)r.Id).FirstOrDefault();
        var now = DateTimeOffset.UtcNow;
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        foreach (var r in body.Results!)
        {
            await using var cmd = new SqlCommand("""
                INSERT INTO app.move_check (id, kind, ref_id, area_id, compared_at, compared_by_role_id, equal, note)
                VALUES (@id, @kind, @ref, @area, @now, @by, @equal, @note);
                """, connection, tx);
            cmd.Parameters.AddWithValue("@id", Ids.NewId());
            cmd.Parameters.AddWithValue("@kind", body.Kind!);
            cmd.Parameters.AddWithValue("@ref", Guid.Parse(r.RefId!));
            cmd.Parameters.AddWithValue("@area", id);
            cmd.Parameters.AddWithValue("@now", now);
            cmd.Parameters.Add("@by", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)by ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@equal", r.Equal);
            cmd.Parameters.Add("@note", System.Data.SqlDbType.NVarChar, 200).Value = (object?)r.Note ?? DBNull.Value;
            await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(await MoveStateAsync(connection, id, body.Kind!, ctx.RequestAborted));
    }

    /// <summary>
    /// Ob jede Zeile zu DIESEM Bereich gehört — ein Vergleich wird nur für den Bereich festgehalten, den man führt:
    /// <c>seat</c> = ein Platz (<c>app.access</c>) dieses Bereichs; <c>intake</c> und <c>community-root</c> = der
    /// Bereich selbst (eine Annahme und eine Wurzel je Bereich). Die Skripte in <c>Sql/diagnostics/</c> verlassen sich darauf.
    /// </summary>
    internal static async Task<bool> RefsOfAreaAsync(SqlConnection connection, Guid areaId, string kind, Guid[] refs, CancellationToken ct)
    {
        if (kind != "seat") return refs.All(r => r == areaId);
        var names = refs.Select((_, i) => "@r" + i).ToArray();
        await using var cmd = new SqlCommand(
            $"SELECT COUNT(*) FROM app.access WHERE area_id = @area AND id IN ({string.Join(", ", names)});", connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        for (var i = 0; i < refs.Length; i++) cmd.Parameters.AddWithValue(names[i], refs[i]);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == refs.Length;
    }

    private static async Task MoveCheckStateAsync(HttpContext ctx, Db db, Guid id, string? kind)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (kind is null || Array.IndexOf(MoveKinds, kind) < 0) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieznany rodzaj porównania."); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego obszaru nie ma.");
            return;
        }
        await ctx.Response.WriteAsJsonAsync(await MoveStateAsync(connection, id, kind, ctx.RequestAborted));
    }

    /// <summary>Der letzte Vergleich je Zeile dieses Bereichs: was gleich ist und was nicht.</summary>
    internal static async Task<object> MoveStateAsync(SqlConnection connection, Guid areaId, string kind, CancellationToken ct)
    {
        var equal = new List<string>();
        var unequal = new List<object>();
        await using (var cmd = new SqlCommand("""
            SELECT ref_id, equal, note, compared_at FROM (
                SELECT ref_id, equal, note, compared_at,
                       ROW_NUMBER() OVER (PARTITION BY ref_id ORDER BY compared_at DESC) AS n
                FROM app.move_check WHERE area_id = @area AND kind = @kind) x
            WHERE n = 1;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@area", areaId);
            cmd.Parameters.AddWithValue("@kind", kind);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                if (reader.GetBoolean(1)) equal.Add(Ids.ToText(reader.GetGuid(0)));
                else unequal.Add(new { refId = Ids.ToText(reader.GetGuid(0)), note = reader.IsDBNull(2) ? null : reader.GetString(2), at = reader.GetDateTimeOffset(3) });
            }
        }
        return new { areaId = Ids.ToText(areaId), kind, equal, unequal };
    }
}
