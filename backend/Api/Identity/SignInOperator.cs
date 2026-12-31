using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// DER BETREIBER UND DIE EIGENEN SCHLÜSSEL (0154) — Sprawy → Anmeldung.
///
/// <code>
///   GET  /workspace/sign-in           wie viele Konten eigene Schlüssel haben, wer noch die erste Art hat, die Hüllen
///   POST /workspace/sign-in/close     die erste Art genannter Konten schließen (nur wo die eigene vollständig ist)
///   POST /workspace/sign-in/empty     die RSA-Umschläge leeren, wo die zweite Hülle daneben liegt (grants | forms)
/// </code>
///
/// <para>
/// Nur der Betreiber (<see cref="Reports.AsOperatorAsync"/>). Jeder Schritt hat seine Vorschau (die Zahlen und die Liste
/// von GET) und seinen Knopf; nichts geschieht von selbst. Zurück gehen beide Schritte nicht: die geleerten Spalten sind
/// fort. Was danach öffnet, ist jeweils die andere, vollständige Seite.
/// </para>
/// </summary>
public static class SignInOperator
{
    public const int MaxNames = 200;

    public static void Map(WebApplication app)
    {
        app.MapGet("/workspace/sign-in", OverviewAsync);
        app.MapPost("/workspace/sign-in/close", CloseAsync);
        app.MapPost("/workspace/sign-in/empty", EmptyAsync);
    }

    public sealed record CloseRequest(List<string>? LoginIds);
    public sealed record EmptyRequest(string? What);

    private static async Task OverviewAsync(HttpContext ctx, Db db, IConfiguration config)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await Reports.AsOperatorAsync(ctx, db, connection, config) is null) return;

        var ready = await OwnKeys.ReadyAsync(connection, ctx.RequestAborted);
        var mode = OwnKeys.SwitchOf(config);
        if (!ready)
        {
            await ctx.Response.WriteAsJsonAsync(new { ready, mode = mode.Mode, names = mode.Names.Order(), accounts = 0 });
            return;
        }

        int accounts, own, ownWithFirst, firstOnly;
        await using (var cmd = new SqlCommand("""
            SELECT COUNT(*),
                   SUM(CASE WHEN own_login_verifier IS NOT NULL THEN 1 ELSE 0 END),
                   SUM(CASE WHEN own_login_verifier IS NOT NULL AND login_verifier IS NOT NULL THEN 1 ELSE 0 END),
                   SUM(CASE WHEN own_login_verifier IS NULL THEN 1 ELSE 0 END)
            FROM app.account WHERE disabled_at IS NULL;
            """, connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            await reader.ReadAsync(ctx.RequestAborted);
            accounts = reader.GetInt32(0);
            own = reader.IsDBNull(1) ? 0 : reader.GetInt32(1);
            ownWithFirst = reader.IsDBNull(2) ? 0 : reader.GetInt32(2);
            firstOnly = reader.IsDBNull(3) ? 0 : reader.GetInt32(3);
        }

        /* Die Vorschau zum Schließen: wer eigene Schlüssel hat und die erste Art noch dazu — die ältesten zuerst. */
        var open = new List<object>();
        await using (var cmd = new SqlCommand("""
            SELECT TOP (500) login_id, own_since FROM app.account
            WHERE own_login_verifier IS NOT NULL AND login_verifier IS NOT NULL AND disabled_at IS NULL
            ORDER BY own_since, login_id;
            """, connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                open.Add(new { loginId = reader.GetString(0), ownSince = reader.IsDBNull(1) ? (DateTimeOffset?)null : reader.GetDateTimeOffset(1) });
            }
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            ready,
            mode = mode.Mode,
            names = mode.Names.Order(),
            accounts, own, ownWithFirst, firstOnly,
            open,
            grants = await GrantsAsync(connection, ctx.RequestAborted),
            forms = await FormsAsync(connection, ctx.RequestAborted)
        });
    }

    private static async Task<object> GrantsAsync(SqlConnection connection, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT COUNT(*),
                   SUM(CASE WHEN sealed_held IS NOT NULL THEN 1 ELSE 0 END),
                   SUM(CASE WHEN sealed_held IS NOT NULL AND sealed_blob IS NOT NULL THEN 1 ELSE 0 END),
                   SUM(CASE WHEN sealed_held IS NULL THEN 1 ELSE 0 END)
            FROM app.key_grant WHERE destroyed_at IS NULL AND key_kind IN (N'role', N'role_sign', N'epoch');
            """, connection);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        return new
        {
            total = reader.GetInt32(0),
            held = reader.IsDBNull(1) ? 0 : reader.GetInt32(1),
            heldWithRsa = reader.IsDBNull(2) ? 0 : reader.GetInt32(2),
            rsaOnly = reader.IsDBNull(3) ? 0 : reader.GetInt32(3)
        };
    }

    private static async Task<object> FormsAsync(SqlConnection connection, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT COUNT(*),
                   SUM(CASE WHEN office_key_sealed IS NOT NULL THEN 1 ELSE 0 END),
                   SUM(CASE WHEN office_key_sealed IS NOT NULL AND wrapped_key IS NOT NULL THEN 1 ELSE 0 END),
                   SUM(CASE WHEN office_key_sealed IS NULL THEN 1 ELSE 0 END)
            FROM app.registration_value;
            """, connection);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        return new
        {
            total = reader.GetInt32(0),
            held = reader.IsDBNull(1) ? 0 : reader.GetInt32(1),
            heldWithRsa = reader.IsDBNull(2) ? 0 : reader.GetInt32(2),
            rsaOnly = reader.IsDBNull(3) ? 0 : reader.GetInt32(3)
        };
    }

    /// <summary>
    /// Die erste Art schließen: die vier Spalten auf NULL — nur bei Konten, deren eigene Art vollständig ist
    /// (<c>ck_account_a_way_in</c> verlangt es ohnehin). Danach meldet sich das Konto nur noch mit eigenen Schlüsseln an.
    /// </summary>
    private static async Task CloseAsync(HttpContext ctx, Db db, IConfiguration config, CloseRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await Reports.AsOperatorAsync(ctx, db, connection, config) is null) return;
        if (!await OwnKeys.ReadyAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status409Conflict, "Najpierw migracja 0154."); return; }

        var names = (body.LoginIds ?? []).Select(n => (n ?? string.Empty).Trim().ToLowerInvariant()).Where(n => n.Length > 0).Distinct().ToList();
        if (names.Count is 0 or > MaxNames)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Od 1 do {MaxNames} kont naraz.");
            return;
        }

        var list = string.Join(", ", names.Select((_, i) => $"@n{i}"));
        await using var cmd = new SqlCommand($"""
            UPDATE app.account
            SET password_salt = NULL, login_salt = NULL, login_verifier = NULL, master_key_sealed = NULL
            WHERE login_id IN ({list})
              AND login_verifier IS NOT NULL
              AND own_salt IS NOT NULL AND own_login_salt IS NOT NULL
              AND own_login_verifier IS NOT NULL AND own_master_sealed IS NOT NULL;
            """, connection);
        for (var i = 0; i < names.Count; i++) cmd.Parameters.AddWithValue($"@n{i}", names[i]);

        var closed = await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { closed, asked = names.Count });
    }

    /// <summary>
    /// Die RSA-Umschläge leeren, wo die zweite Hülle daneben liegt. <c>grants</c>: <c>key_grant.sealed_blob</c>;
    /// <c>forms</c>: <c>registration_value.wrapped_key</c>. Die Hüllen der Plätze (<c>seat_key_for_intake</c>) bleiben.
    /// </summary>
    /// <remarks>
    /// 0170 — not where more than one role opens the answers (<c>app.intake_holder</c>, every protected part of a group): the second envelope lies
    /// under the key of ONE role, and the others would lose what they are meant to read.
    /// </remarks>
    internal const string EmptyForms = """
        UPDATE v SET wrapped_key = NULL
          FROM app.registration_value v
         WHERE v.office_key_sealed IS NOT NULL AND v.wrapped_key IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM app.slug_field f JOIN app.intake_holder h ON h.area_id = f.area_id WHERE f.id = v.field_id);
        """;

    private static async Task EmptyAsync(HttpContext ctx, Db db, IConfiguration config, EmptyRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await Reports.AsOperatorAsync(ctx, db, connection, config) is null) return;

        var sql = body.What switch
        {
            "grants" => """
                UPDATE app.key_grant SET sealed_blob = NULL
                WHERE sealed_held IS NOT NULL AND sealed_blob IS NOT NULL AND destroyed_at IS NULL
                  AND key_kind IN (N'role', N'role_sign', N'epoch');
                """,
            "forms" => EmptyForms,
            _ => null
        };
        if (sql is null) { await Fail(ctx, StatusCodes.Status400BadRequest, "grants albo forms."); return; }

        await using var cmd = new SqlCommand(sql, connection) { CommandTimeout = 300 };
        var emptied = await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { emptied });
    }

    private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
