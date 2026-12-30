using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// Wer an einer Adresse was darf — und wie man darunter eine Seite öffnet.
///
/// <para>
/// <b>Ein Weg zu einem Recht:</b> eine meiner Rollen FÜHRT die Adresse (oder
/// die nächsthöhere). Diese eine Stelle beantwortet die Frage für alle, die sie
/// stellen. Wer eine Seite mit Zugang führt, bindet sie an Bereiche
/// (<c>slug_area</c>, 0051) — wer einen davon liest, sieht sie.
/// </para>
///
/// <para>
/// <b>Vererbt wird nach unten.</b> Wer <c>parish</c> führt, führt auch
/// <c>parish/aktualnosci</c>: die Unterseite ist Teil dessen, was er führt.
/// Andersherum gilt es nie.
/// </para>
/// </summary>
public static class Access
{
    public static void Map(WebApplication app)
    {
        /*
         * Ohne `{*path}` in der Route: ein Fangmuster muss am Ende stehen, und
         * hier steht hinter dem Pfad noch etwas. Der Pfad reist deshalb im
         * Rumpf beziehungsweise in der Abfrage.
         */
        app.MapPost("/workspace/subpage", OpenAsync);
        app.MapPost("/workspace/slug/owner", OwnerAsync);

        /* §14.3 A5 (Phase 0) — welche Rolle eine Adresse führt: der Browser unterschreibt in ihrem Namen. */
        app.MapGet("/workspace/slug/leader", LeaderAsync);
    }

    /// <summary>
    /// Die Rolle, die eine Adresse FÜHRT (die nächste übernommene darüber oder sie selbst) — nur für den, der dort
    /// schreibt. Übergeben, darunter öffnen, Alias und Domain brauchen ihre Unterschrift (A5): wer bloß zur Rolle
    /// gehört, bearbeitet die Seite, aber gibt ihre Adresse nicht weiter.
    /// </summary>
    private static async Task LeaderAsync(HttpContext ctx, Db db, string? path)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var normal = Slug.Normalise(path ?? string.Empty);
        if (!Slug.IsWellFormed(normal)) { await Fail(ctx, StatusCodes.Status400BadRequest, "To nie jest adres."); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var grip = await OfAsync(connection, who.Value.AccountId, normal, ctx.RequestAborted);
        if (grip.OwnerRoleId is null || !grip.MayWrite)
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Tego adresu nie prowadzisz.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new { path = normal, ownerPath = grip.OwnerPath, roleId = Ids.ToText(grip.OwnerRoleId.Value) });
    }

    /* -- Was jemand an einer Adresse darf ----------------------------------- */

    /// <summary>
    /// <see cref="ViaRoleId"/> ist die Rolle, ÜBER DIE es gilt. Ohne sie liesse
    /// sich nicht beantworten, warum jemand etwas darf — und ein Recht, das
    /// sich nicht erklären lässt, lässt sich auch nicht zurechtrücken.
    /// </summary>
    public readonly record struct Grip(
        bool MayWrite, bool MayCertify, Guid? OwnerRoleId, string? OwnerPath, Guid? ViaRoleId);

    public static async Task<Grip> OfAsync(
        SqlConnection connection, Guid accountId, string path, CancellationToken ct)
    {
        var paths = new List<string> { path };
        paths.AddRange(Slug.Ancestors(path));

        // Die Adresse selbst UND alles darüber: wer weiter oben führt, führt hier mit.
        var rows = new List<(Guid Id, string Path, Guid? Owner)>();

        var names = string.Join(", ", paths.Select((_, i) => $"@p{i}"));
        await using (var cmd = new SqlCommand(
            $"SELECT id, path, claimed_by_role_id FROM app.slug WHERE path IN ({names});", connection))
        {
            for (var i = 0; i < paths.Count; i++) cmd.Parameters.AddWithValue($"@p{i}", paths[i]);

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                rows.Add((reader.GetGuid(0), reader.GetString(1),
                    reader.IsDBNull(2) ? null : reader.GetGuid(2)));
            }
        }

        if (rows.Count == 0) return new Grip(false, false, null, null, null);

        // Die nächstliegende Heimat entscheidet, nicht die oberste.
        var owner = rows.Where(r => r.Owner is not null)
            .OrderByDescending(r => r.Path.Length)
            .Select(r => (r.Path, RoleId: r.Owner!.Value))
            .FirstOrDefault();

        var mine = await Workspace.RolesOfAsync(connection, accountId, ct);
        var mineIds = mine.Select(r => r.Id).ToHashSet();

        if (owner.Path is not null && mineIds.Contains(owner.RoleId))
        {
            // Wer führt, darf alles daran.
            return new Grip(true, true, owner.RoleId, owner.Path, owner.RoleId);
        }

        return new Grip(false, false, owner.Path is null ? null : owner.RoleId, owner.Path, null);
    }

    /// <summary>
    /// 2026-12-30 — which of these pages may the account change? The same question as <see cref="OfAsync"/> for many pages in two commands: one of
    /// its roles leads the nearest claimed address, the page's own or one above.
    /// </summary>
    internal static async Task<HashSet<Guid>> LedAmongAsync(SqlConnection connection, Guid accountId, IReadOnlyCollection<Guid> pages, CancellationToken ct)
    {
        var led = new HashSet<Guid>();
        if (pages.Count == 0) return led;
        var mine = (await Workspace.RolesOfAsync(connection, accountId, ct)).Select(r => r.Id).ToHashSet();
        if (mine.Count == 0) return led;
        foreach (var some in pages.Chunk(500))
        {
            await using var cmd = new SqlCommand($"""
                SELECT s.id, up.role_id
                FROM app.slug s
                CROSS APPLY (SELECT TOP 1 u.claimed_by_role_id AS role_id FROM app.slug u
                              WHERE u.claimed_by_role_id IS NOT NULL AND (u.path = s.path OR LEFT(s.path, LEN(u.path) + 1) = u.path + N'/')
                              ORDER BY LEN(u.path) DESC) up
                WHERE s.id IN ({string.Join(", ", some.Select((_, i) => $"@s{i}"))});
                """, connection);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@s{i}", some[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                if (mine.Contains(reader.GetGuid(1))) led.Add(reader.GetGuid(0));
        }
        return led;
    }

    /* -- Eine Unterseite öffnen --------------------------------------------- */

    public sealed record OpenRequest(string Path, string RoleId, string? Note, Roles.RoleActProof? Act = null);

    /// <summary>
    /// Eine Unterseite entsteht VON OBEN — ohne Code.
    ///
    /// <para>
    /// Ein Code ist das Mittel, eine Adresse an jemanden zu geben, den man nicht
    /// erreicht. Wer <c>parish</c> führt, erreicht sich selbst: ein Geheimnis,
    /// das man sich selbst schickt, ist Umstand ohne Gewinn. Deshalb steht in
    /// der Zeile kein Hash, sondern NULL (0012) — und die Adresse ist von
    /// Anfang an vergeben.
    /// </para>
    ///
    /// <para>
    /// Die Rolle muss eine EIGENE sein. Einer fremden Rolle eine Adresse zu
    /// geben, wäre eine Verfügung über jemanden, der nicht gefragt wurde; wer
    /// anderen Zugang geben will, bindet die Seite an einen Bereich.
    /// </para>
    /// </summary>
    private static async Task OpenAsync(HttpContext ctx, Db db, OpenRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var path = Slug.Normalise(body.Path);

        if (!Slug.IsWellFormed(path) || Slug.IsReserved(path))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest,
                "Adres: małe litery, cyfry i myślniki; części oddziel ukośnikiem.");
            return;
        }

        var ancestors = Slug.Ancestors(path);
        if (ancestors.Count == 0)
        {
            // Eine Adresse auf oberster Ebene hat kein „oben", das sie öffnen
            // könnte. Die gibt es weiterhin nur mit Code.
            await Fail(ctx, StatusCodes.Status400BadRequest,
                "To nie jest podstrona. Adres najwyższego poziomu bierze się kodem.");
            return;
        }

        if (!Guid.TryParse(body.RoleId, out var roleId))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna rola.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        if (!mine.Any(r => r.Id == roleId))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "To nie jest Twoja rola.");
            return;
        }

        // Dem Konto wird nichts gegeben (0040) — nur Personen und Rollen darunter.
        if (Workspace.IsAccount(mine, roleId))
        {
            await Fail(ctx, StatusCodes.Status409Conflict, Workspace.AccountTakesNothing);
            return;
        }

        // Gefragt wird am ELTERNPFAD: dort hängt das Recht, darunter etwas zu
        // öffnen. Die neue Adresse selbst kennt noch niemand.
        var parent = string.Join('/', path.Split('/')[..^1]);
        var grip = await OfAsync(connection, who.Value.AccountId, parent, ctx.RequestAborted);

        if (grip.OwnerRoleId is null)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Adresu nadrzędnego nikt jeszcze nie przejął.");
            return;
        }

        if (!grip.MayCertify)
        {
            await Fail(ctx, StatusCodes.Status403Forbidden,
                "Tu nie możesz otwierać podstron — do tego trzeba prawa „certify”.");
            return;
        }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);

        /* A5 — eine Unterseite einer EIGENEN Rolle geben heisst, ein Stück der Adresse weitergeben: nur wer sie führt. */
        if (!await Roles.ProveAsync(ctx, connection, tx, who.Value.AccountId, body.Act, "address-open",
                grip.OwnerRoleId.Value, Roles.ActSubject.AddressOpen(path, roleId)))
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            return;
        }

        var now = DateTimeOffset.UtcNow;

        await using var insert = new SqlCommand("""
            INSERT INTO app.slug
                (id, path, claim_code_sha256, note, claimed_by_role_id, claimed_by_account_id,
                 claimed_at, created_at)
            VALUES (@id, @path, NULL, @note, @role, @account, @now, @now);
            """, connection, tx);

        insert.Parameters.AddWithValue("@id", Ids.NewId());
        insert.Parameters.AddWithValue("@path", path);
        insert.Parameters.AddWithValue("@note", (object?)body.Note?.Trim() ?? DBNull.Value);
        insert.Parameters.AddWithValue("@role", roleId);
        insert.Parameters.AddWithValue("@account", who.Value.AccountId);
        insert.Parameters.AddWithValue("@now", now);

        try
        {
            await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            if (!await PageBin.HeldRefusedAsync(ctx, connection, path)) await Fail(ctx, StatusCodes.Status409Conflict, "Ten adres już istnieje.");
            return;
        }

        await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { path, roleId = Ids.ToText(roleId), claimedAt = now });
    }

    /* -- Eine Adresse übergeben (2026-11-05) -------------------------------- */

    public sealed record OwnerRequest(string Path, string RoleId, Roles.RoleActProof? Act = null);

    /// <summary>
    /// EINE ADRESSE EINER ANDEREN EIGENEN ROLLE GEBEN — z. B. die Adresse eines Krąg der Rolle
    /// „Para animatorska · Krąg“, damit sie dort Seiten bearbeitet und Unterseiten öffnet. Wer die
    /// Adresse führt (die nächste übernommene darüber oder sie selbst), gibt sie einer Rolle, die er
    /// SELBST hält — wie beim Öffnen einer Unterseite: niemand verteilt, was er nicht hat. Der Inhalt
    /// bleibt; wer sie danach führt, bestimmt <see cref="OfAsync"/> wie immer (die nächste gewinnt).
    /// Wiederholbar: dieselbe Rolle noch einmal ändert nichts (der Import der Wspólnoty ruft es so).
    /// </summary>
    private static async Task OwnerAsync(HttpContext ctx, Db db, OwnerRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var path = Slug.Normalise(body.Path);
        if (!Slug.IsWellFormed(path) || !Guid.TryParse(body.RoleId, out var roleId))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny adres albo rola.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        if (!mine.Any(r => r.Id == roleId))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "To nie jest Twoja rola.");
            return;
        }
        if (Workspace.IsAccount(mine, roleId))
        {
            await Fail(ctx, StatusCodes.Status409Conflict, Workspace.AccountTakesNothing);
            return;
        }

        var grip = await OfAsync(connection, who.Value.AccountId, path, ctx.RequestAborted);
        if (!grip.MayCertify || grip.OwnerRoleId is null)
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Tego adresu nie prowadzisz.");
            return;
        }

        /*
         * A5 — WER BLOSS ZUR FÜHRENDEN ROLLE GEHÖRT, bearbeitet die Seite, gibt ihre Adresse aber nicht an eine Rolle
         * von sich: dafür braucht es die Unterschrift der Rolle, die sie führt. Dieselbe Rolle noch einmal ändert
         * nichts und braucht keine (der Import der Wspólnoty ruft es so).
         */
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        if (grip.OwnerRoleId.Value != roleId
            && !await Roles.ProveAsync(ctx, connection, tx, who.Value.AccountId, body.Act, "address-owner",
                grip.OwnerRoleId.Value, Roles.ActSubject.AddressOwner(path, roleId)))
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            return;
        }

        await using var update = new SqlCommand("""
            UPDATE app.slug SET claimed_by_role_id = @role, claimed_by_account_id = @account, claimed_at = @now
            WHERE path = @path AND (claimed_by_role_id IS NULL OR claimed_by_role_id <> @role);
            SELECT COUNT(*) FROM app.slug WHERE path = @path;
            """, connection, tx);
        update.Parameters.AddWithValue("@role", roleId);
        update.Parameters.AddWithValue("@account", who.Value.AccountId);
        update.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        update.Parameters.AddWithValue("@path", path);
        if ((int)(await update.ExecuteScalarAsync(ctx.RequestAborted) ?? 0) == 0)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego adresu nie ma.");
            return;
        }
        await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { path, roleId = Ids.ToText(roleId) });
    }

    private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
