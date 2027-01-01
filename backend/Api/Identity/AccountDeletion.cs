using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// DAS KONTO LÖSCHEN — vom Menschen selbst, in der App wie im Browser.
///
/// <para>
/// <b>Was „das Konto" ist.</b> Das Konto und jede Rolle, die NUR von ihm aus
/// gehalten wird: seine Personen, und ein Amt, das sonst niemand hält. Eine
/// Rolle, die auch ein anderes Konto hält (das Sekretariat), bleibt — es geht
/// nur die Kante dorthin.
/// </para>
///
/// <code>
///   gelöscht            Anmeldung, Sitzungen, verwahrte Schlüssel, gemerkter
///                       Stand; die privaten Schlüssel und Namen der Rollen;
///                       Personendaten; eigene Nachrichten (nur der Inhalt —
///                       im Gespräch steht „usunięta"); künftige Buchungen;
///                       Bereiche, die NUR diese Rollen halten und die niemand
///                       sonst sieht (der eigene Kalender, eine private Gruppe)
///   bleibt              was einer Gemeinschaft gehört: Anmeldungen zu ihren
///                       Formularen, vergangene Termine, Seiten, Bereiche mit
///                       anderen Mitgliedern oder Plätzen
/// </code>
///
/// <para>
/// <b>Die Rollen bleiben als Grabstein.</b> Die Zeile bleibt (widerrufen, ohne
/// privaten Schlüssel, ohne Namen), weil fremde Zeilen auf sie zeigen: ein
/// Zertifikat, das diese Person einem anderen ausgestellt hat, eine Kante, die
/// sie unterschrieben hat. Löschte man sie, verlöre ein anderer sein Recht.
/// Ohne privaten Schlüssel und ohne Hauptschlüssel öffnet sie nichts mehr.
/// </para>
///
/// <para>
/// <b>Mit dem Passwort, nicht nur mit der Sitzung.</b> Ein vergessenes offenes
/// Telefon soll ein Konto nicht in einem Handgriff vernichten können.
/// </para>
/// </summary>
public static class AccountDeletion
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/auth/account/deletion", PreviewAsync);
        app.MapPost("/auth/account/delete", DeleteAsync);
    }

    /// <summary>Der PasswordKey (erste Art) oder der SignInKey (eigene Schlüssel, 0154) — einer von beiden.</summary>
    public sealed record DeleteRequest(string LoginId, string? PasswordKeyBase64Url, string? SignInKeyBase64Url = null);

    /* -- Vorschau ----------------------------------------------------------- */

    /// <summary>
    /// Was geschähe — ohne dass etwas geschieht. Die Oberfläche zeigt es vor
    /// dem Knopf: besonders, was danach NIEMAND mehr öffnen kann.
    /// </summary>
    private static async Task PreviewAsync(HttpContext ctx, Db db)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var doomed = await DoomedAsync(connection, null, who.Value.AccountId, ctx.RequestAborted);
        await AnalyseAsync(connection, null, doomed, ctx.RequestAborted);

        await using var cmd = new SqlCommand("""
            SELECT
                (SELECT COUNT(*) FROM #doomed d JOIN app.role r ON r.id = d.id WHERE r.kind = N'person'),
                (SELECT COUNT(*) FROM app.chat_message
                  WHERE author_role_id IN (SELECT id FROM #doomed) AND deleted_at IS NULL),
                (SELECT COUNT(*) FROM app.account_key WHERE account_id = @account),
                /* 2026-12-25 (0151) — my own notes in the areas that go (entries, not their versions). */
                (SELECT COUNT(*) FROM app.library_entry e JOIN app.library l ON l.id = e.library_id
                  WHERE l.kind = N'notes' AND l.area_id IN (SELECT id FROM #dead) AND e.deleted_at IS NULL);

            SELECT d.id FROM #doomed d JOIN app.role r ON r.id = d.id WHERE r.kind IN (N'role', N'group');

            SELECT a.id, a.name, CASE WHEN a.personal_role_id IN (SELECT id FROM #doomed) THEN 1 ELSE 0 END
            FROM app.area a WHERE a.id IN (SELECT id FROM #dead) ORDER BY a.name;

            SELECT a.id, a.name FROM app.area a WHERE a.id IN (SELECT id FROM #orphan) ORDER BY a.name;

            SELECT path FROM app.slug WHERE claimed_by_role_id IN (SELECT id FROM #doomed) AND LEFT(path, 14) <> N'removed-files/' ORDER BY path;

            -- 0129 — wofür ein Datensatz mit Heimat in einem sterbenden Bereich noch geradesteht.
            SELECT v.name, a.name
            FROM app.data_controller d
            JOIN app.data_controller_version v ON v.controller_id = d.id AND v.version = d.current_version
            JOIN app.controller_attachment x ON x.controller_id = d.id AND x.state = N'live'
            JOIN app.area a ON a.id = x.area_id
            WHERE d.home_area_id IN (SELECT id FROM #dead) AND d.closed_at IS NULL AND x.area_id NOT IN (SELECT id FROM #dead)
            ORDER BY v.name, a.name;
            """, connection);
        cmd.Parameters.AddWithValue("@account", who.Value.AccountId);

        int persons, messages, devices, notes;
        var offices = new List<string>();
        var deleted = new List<object>();
        var orphaned = new List<object>();
        var pages = new List<string>();
        var controllers = new List<(string Name, string Area)>();

        await using (var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted))
        {
            await reader.ReadAsync(ctx.RequestAborted);
            persons = reader.GetInt32(0);
            messages = reader.GetInt32(1);
            devices = reader.GetInt32(2);
            notes = reader.GetInt32(3);

            await reader.NextResultAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) offices.Add(Ids.ToText(reader.GetGuid(0)));

            await reader.NextResultAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
                deleted.Add(new { id = Ids.ToText(reader.GetGuid(0)), name = reader.GetString(1), personal = reader.GetInt32(2) == 1 });

            await reader.NextResultAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
                orphaned.Add(new { id = Ids.ToText(reader.GetGuid(0)), name = reader.GetString(1) });

            await reader.NextResultAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) pages.Add(reader.GetString(0));

            await reader.NextResultAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) controllers.Add((reader.GetString(0), reader.GetString(1)));
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            loginId = who.Value.LoginId,
            persons,
            messages,
            devices,
            notes,
            offices,
            deletedAreas = deleted,
            orphanedAreas = orphaned,
            pages,

            /* 0129 — „Administrator danych X przestanie obowiązywać w: …“ */
            endingControllers = controllers.GroupBy(c => c.Name).Select(g => new { name = g.Key, areas = g.Select(c => c.Area).ToList() }).ToList()
        });
    }

    /* -- Löschen ------------------------------------------------------------ */

    private static async Task DeleteAsync(HttpContext ctx, Db db, IConfiguration config, DeleteRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        /* Der Name wird getippt, nicht angeklickt: niemand löscht aus Versehen „das da". */
        if (!string.Equals((body.LoginId ?? string.Empty).Trim(), who.Value.LoginId, StringComparison.OrdinalIgnoreCase))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Wpisz dokładnie nazwę swojego konta.");
            return;
        }

        var own = body.SignInKeyBase64Url is not null;
        byte[] passwordKey;
        try { passwordKey = Base64Url.Decode((own ? body.SignInKeyBase64Url : body.PasswordKeyBase64Url) ?? string.Empty); }
        catch (FormatException) { passwordKey = []; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        try
        {
            if (passwordKey.Length != Password.OutputBytes
                || !await PasswordMatchesAsync(connection, who.Value.AccountId, passwordKey, own, ctx.RequestAborted))
            {
                await Fail(ctx, StatusCodes.Status403Forbidden, "Hasło się nie zgadza.");
                return;
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(passwordKey);
        }

        var left = new AreaPurge.Leftovers();
        var removed = await PurgeAsync(connection, who.Value.AccountId, left, ctx.RequestAborted);

        /*
         * Die Anhänge liegen als Dateien neben der Datenbank (und die Ordner der
         * Bibliotheken, 0109, und des Telefons, 0114). Erst NACH dem Commit:
         * scheiterte die Transaktion, wären sonst Dateien fort, auf die noch
         * Nachrichten zeigen. Bleibt hier eine liegen, ist sie versiegelt und
         * ohne Zeile — Rauschen, das niemand mehr adressiert.
         */
        AreaPurge.DropFiles(config, left);

        ctx.Response.Cookies.Delete(Auth.Cookie, new CookieOptions
        {
            HttpOnly = true, Secure = true, SameSite = SameSiteMode.None, Path = "/"
        });

        await ctx.Response.WriteAsJsonAsync(new { ok = true, removed });
    }

    /// <summary>
    /// Das Löschen in EINER Transaktion: was nur diesem Konto gehört, die sterbenden Bereiche (<see cref="AreaPurge"/>),
    /// die Rollen als Grabsteine, das Konto. Gibt die Zählung zurück; die Dateien geht der Rufer nach dem Commit an.
    /// </summary>
    internal static async Task<Dictionary<string, int>> PurgeAsync(SqlConnection connection, Guid accountId, AreaPurge.Leftovers left, CancellationToken ct)
    {
        var removed = new Dictionary<string, int>();

        await using (var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct))
        {
            /* The row of the account first, as everything of 0174 does: nobody waits for the other the wrong way round. */
            await using (var first = new SqlCommand("SELECT COUNT(*) FROM app.account WITH (UPDLOCK, HOLDLOCK, ROWLOCK) WHERE id = @id;", connection, tx))
            {
                first.Parameters.AddWithValue("@id", accountId);
                await first.ExecuteScalarAsync(ct);
            }
            var doomed = await DoomedAsync(connection, tx, accountId, ct);
            await AnalyseAsync(connection, tx, doomed, ct);
            var now = DateTimeOffset.UtcNow;

            /* Gezählt, bevor etwas geht: die Rollen, die Bereiche, die eigenen Nachrichten. */
            await using (var count = new SqlCommand("""
                SELECT (SELECT COUNT(*) FROM #doomed), (SELECT COUNT(*) FROM #dead),
                       (SELECT COUNT(*) FROM app.chat_message WHERE author_role_id IN (SELECT id FROM #doomed) AND deleted_at IS NULL);
                """, connection, tx))
            await using (var reader = await count.ExecuteReaderAsync(ct))
            {
                await reader.ReadAsync(ct);
                removed["roles"] = reader.GetInt32(0);
                removed["areas"] = reader.GetInt32(1);
                removed["messages"] = reader.GetInt32(2);
            }

            /* 2026-12-06 — die sterbenden Bereiche und die Rollen gehen dort, wo auch ein Bereich sich selbst löscht. */
            await AreaPurge.AreasAsync(connection, tx, now, left, ct);
            await AreaPurge.RolesAsync(connection, tx, now, left, ct);

            await using (var cmd = new SqlCommand(DeleteAccount, connection, tx) { CommandTimeout = 120 })
            {
                cmd.Parameters.AddWithValue("@account", accountId);
                removed["devices"] = (int)(await cmd.ExecuteScalarAsync(ct))!;
            }

            await tx.CommitAsync(ct);
        }

        return removed;
    }

    /// <summary>Gegen den Prüfwert der Art, mit der der Browser kommt; eine geschlossene Art (NULL) passt nie.</summary>
    private static async Task<bool> PasswordMatchesAsync(
        SqlConnection connection, Guid accountId, byte[] key, bool own, CancellationToken ct)
    {
        if (own && !await OwnKeys.ReadyAsync(connection, ct)) return false;
        await using var cmd = new SqlCommand(own
            ? "SELECT own_login_salt, own_login_verifier FROM app.account WHERE id = @id;"
            : "SELECT login_salt, login_verifier FROM app.account WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", accountId);

        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct) || reader.IsDBNull(0) || reader.IsDBNull(1)) return false;

        return Password.VerifyLogin(key, (byte[])reader[0], (byte[])reader[1]);
    }

    /* -- Was NUR diesem Konto gehört ----------------------------------------- */

    /// <summary>
    /// Die Rollen, die von diesem Konto aus gehalten werden und von keinem
    /// anderen. Gerechnet im Kernel (<see cref="RoleGraph"/>) und nicht als
    /// rekursive Abfrage: dort ist die besuchte Menge der Schutz vor Kreisen.
    ///
    /// <para>
    /// Nur <c>holds</c>-Kanten zählen — wie bei <c>Workspace.RolesOfAsync</c>.
    /// Wer eine Rolle nur lesen darf, hält sie nicht; sie gehört dann trotzdem
    /// allein diesem Konto.
    /// </para>
    /// </summary>
    private static async Task<HashSet<Guid>> DoomedAsync(
        SqlConnection connection, SqlTransaction? tx, Guid accountId, CancellationToken ct)
    {
        var edges = new List<RoleGraph.Edge>();
        var others = new List<Guid>();
        Guid? root = null;

        await using (var cmd = new SqlCommand("""
            SELECT from_role_id, to_role_id FROM app.role_edge
            WHERE revoked_at IS NULL AND edge_kind = N'holds';

            SELECT id, person_role_id FROM app.account WHERE person_role_id IS NOT NULL;
            """, connection, tx))
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct)) edges.Add(new RoleGraph.Edge(reader.GetGuid(0), reader.GetGuid(1)));

            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                if (reader.GetGuid(0) == accountId) root = reader.GetGuid(1);
                else others.Add(reader.GetGuid(1));
            }
        }

        if (root is null) return [];

        var doomed = RoleGraph.Reachable(root.Value, edges);
        doomed.ExceptWith(RoleGraph.ReachableFromAll(others, edges));
        return doomed;
    }

    /// <summary>
    /// Legt die Arbeitstabellen an und füllt sie: welche Bereiche diese Rollen
    /// berühren, welche davon mit ihnen sterben (privat) und welche ohne
    /// Schlüsselhalter zurückbleiben (gemeinsam).
    ///
    /// <para>
    /// Temporäre Tabellen der SITZUNG, nicht der Anweisung: angelegt in einem
    /// Stapel ohne Parameter, damit die folgenden Befehle auf derselben
    /// Verbindung sie noch sehen. Die Verbindung geht danach in den Pool, und
    /// der räumt sie ab.
    /// </para>
    /// </summary>
    private static async Task AnalyseAsync(
        SqlConnection connection, SqlTransaction? tx, HashSet<Guid> doomed, CancellationToken ct)
    {
        await using (var create = new SqlCommand("""
            CREATE TABLE #doomed (id uniqueidentifier PRIMARY KEY);
            CREATE TABLE #touched (id uniqueidentifier PRIMARY KEY);
            CREATE TABLE #dead (id uniqueidentifier PRIMARY KEY);
            CREATE TABLE #orphan (id uniqueidentifier PRIMARY KEY);
            CREATE TABLE #family (id uniqueidentifier PRIMARY KEY, root uniqueidentifier NOT NULL);
            """, connection, tx))
        {
            await create.ExecuteNonQueryAsync(ct);
        }

        foreach (var chunk in doomed.Chunk(500))
        {
            await using var insert = new SqlCommand(
                "INSERT INTO #doomed (id) VALUES " + string.Join(", ", chunk.Select((_, i) => $"(@d{i})")) + ";",
                connection, tx);
            for (var i = 0; i < chunk.Length; i++) insert.Parameters.AddWithValue($"@d{i}", chunk[i]);
            await insert.ExecuteNonQueryAsync(ct);
        }

        await using var analyse = new SqlCommand(Analyse, connection, tx);
        await analyse.ExecuteNonQueryAsync(ct);
    }

    /// <summary>
    /// Ein Bereich stirbt mit, wenn ihn NUR diese Rollen halten und er nach
    /// aussen nichts ist: nicht öffentlich, keine Plätze (Menschen mit Link),
    /// keine Seite, kein Baustein auf einer Seite, kein fremdes Formularfeld,
    /// das für ihn versiegelt. Sonst bleibt er stehen — ohne Schlüsselhalter,
    /// und die Vorschau sagt das vorher.
    /// </summary>
    private const string Analyse = """
        -- 0170: a group and its protected parts are one thing: they die together or not at all. Every other area is a family of its own.
        -- Guarded: without the migration the table is missing.
        INSERT INTO #family (id, root) SELECT id, id FROM app.area;
        IF OBJECT_ID(N'app.group_part', N'U') IS NOT NULL
            UPDATE f SET root = p.group_id FROM #family f JOIN app.group_part p ON p.area_id = f.id;

        INSERT INTO #touched (id)
        SELECT key_ref FROM app.key_grant
         WHERE key_kind = N'epoch' AND role_id IN (SELECT id FROM #doomed)
        UNION
        SELECT scope_id FROM app.certificate
         WHERE scope_kind = N'area' AND subject_role_id IN (SELECT id FROM #doomed)
        UNION
        SELECT id FROM app.area WHERE personal_role_id IN (SELECT id FROM #doomed);

        DELETE FROM #touched WHERE id NOT IN (SELECT id FROM app.area);

        -- Hält ihn noch jemand anderes? Dann bleibt er, ganz gleich was sonst.
        DELETE FROM #touched
        WHERE EXISTS (SELECT 1 FROM app.key_grant g
                       WHERE g.key_kind = N'epoch' AND g.key_ref = #touched.id
                         AND g.destroyed_at IS NULL
                         AND g.role_id NOT IN (SELECT id FROM #doomed))
           OR EXISTS (SELECT 1 FROM app.certificate c
                       WHERE c.scope_kind = N'area' AND c.scope_id = #touched.id
                         AND c.revoked_at IS NULL
                         AND c.subject_role_id NOT IN (SELECT id FROM #doomed));

        INSERT INTO #dead (id)
        SELECT a.id FROM app.area a
        WHERE a.id IN (SELECT id FROM #touched)
          AND a.public_level = N'none'
          AND NOT EXISTS (SELECT 1 FROM app.access x WHERE x.area_id = a.id)
          AND NOT EXISTS (SELECT 1 FROM app.access_grant x WHERE x.area_id = a.id)
          AND NOT EXISTS (SELECT 1 FROM app.slug_area s WHERE s.area_id = a.id)
          AND NOT EXISTS (SELECT 1 FROM app.module m JOIN app.slug_part sp ON sp.module_id = m.id
                           WHERE m.area_id = a.id)
          AND NOT EXISTS (SELECT 1 FROM app.slug_field f
                           WHERE (f.area_id = a.id OR f.label_area_id = a.id)
                             AND f.part_id NOT IN (SELECT m.id FROM app.module m
                                                     JOIN #family mine ON mine.id = m.area_id
                                                     JOIN #family its ON its.id = a.id AND its.root = mine.root));

        -- 0109: wo die Antworten anderer liegen (eine Klasse, ein Kurs), bleibt der Bereich.
        DELETE FROM #dead
         WHERE EXISTS (SELECT 1 FROM app.learn_batch b
                        WHERE b.area_id = #dead.id
                          AND (b.holder_role_id IS NULL OR b.holder_role_id NOT IN (SELECT id FROM #doomed)));

        DELETE d FROM #dead d JOIN #family f ON f.id = d.id
         WHERE EXISTS (SELECT 1 FROM #family o WHERE o.root = f.root AND o.id NOT IN (SELECT id FROM #dead));

        INSERT INTO #orphan (id)
        SELECT id FROM #touched WHERE id NOT IN (SELECT id FROM #dead);
        """;

    /// <summary>
    /// Was danach noch dem KONTO gehört — nach den sterbenden Bereichen und den Rollen
    /// (<see cref="AreaPurge"/>, seit 2026-12-06 dort, gemeinsam mit dem Löschen eines Bereichs).
    /// </summary>
    private const string DeleteAccount = """
        SET XACT_ABORT ON;

        -- 0125: Połączenia, die Pliki przez link anlegen (Thunderbird) — alle des Kontos; ihre Links in Bereichen,
        -- die bleiben, gelten weiter, nur ohne lesbares Etikett. Dynamisch: vor der Migration fehlt die SPALTE
        -- `device_id`, und eine fehlende Spalte liesse den ganzen Stapel nicht übersetzen.
        IF OBJECT_ID('app.phone_share_device', 'U') IS NOT NULL
            EXEC sp_executesql N'
                UPDATE app.phone_share SET device_id = NULL
                 WHERE device_id IN (SELECT id FROM app.phone_share_device WHERE account_id = @account);
                DELETE FROM app.phone_share_device WHERE account_id = @account;',
                N'@account uniqueidentifier', @account = @account;

        DECLARE @devices int = (SELECT COUNT(*) FROM app.account_key WHERE account_id = @account);

        DELETE FROM app.session       WHERE account_id = @account;
        DELETE FROM app.account_key   WHERE account_id = @account;
        DELETE FROM app.account_state WHERE account_id = @account;
        DELETE FROM app.chat_read     WHERE account_id = @account;
        DELETE FROM app.notify_device WHERE account_id = @account;
        DELETE FROM app.notify_seen WHERE account_id = @account;
        -- 0170: rules against this account; its own go with its row (ON DELETE CASCADE).
        IF OBJECT_ID('app.contact_rule', 'U') IS NOT NULL
            EXEC sp_executesql N'DELETE FROM app.contact_rule WHERE against_account_id = @account;', N'@account uniqueidentifier', @account = @account;
        -- 0171: places this account held stay with their answers; its name there goes, also from the notes about them, and it has no way back.
        IF COL_LENGTH('app.access_holder', 'back_until') IS NOT NULL
            EXEC sp_executesql N'
                UPDATE app.access_holder SET name_sealed = NULL, link_sealed = NULL, away_key_sealed = NULL, back_until = NULL WHERE role_id IN (SELECT id FROM #doomed);
                UPDATE app.access_link_note SET by_sealed = NULL WHERE by_role_id IN (SELECT id FROM #doomed);
                UPDATE app.access_link_note SET about_sealed = NULL WHERE about_role_id IN (SELECT id FROM #doomed);';
        -- 0174: the box, the parts and the requests of this account end, and so does helping others. The record stays: it holds only numbers, no name.
        IF OBJECT_ID('app.recovery_helper', 'U') IS NOT NULL
            EXEC sp_executesql N'
                UPDATE c SET for_device = NULL FROM app.recovery_consent c JOIN app.recovery_request r ON r.id = c.request_id WHERE r.account_id = @account;
                UPDATE app.recovery_request SET ended_at = SYSDATETIMEOFFSET() WHERE account_id = @account AND ended_at IS NULL;
                UPDATE app.recovery_set SET ended_at = SYSDATETIMEOFFSET(), box_sealed = NULL WHERE account_id = @account AND ended_at IS NULL;
                UPDATE app.recovery_helper SET ended_at = ISNULL(ended_at, SYSDATETIMEOFFSET()), share_sealed = NULL, card_sealed = NULL, private_sealed = NULL
                 WHERE account_id = @account OR helper_account_id = @account;',
                N'@account uniqueidentifier', @account = @account;
        UPDATE app.slug SET claimed_by_account_id = NULL WHERE claimed_by_account_id = @account;
        DELETE FROM app.account WHERE id = @account;

        SELECT @devices;
        """;

    private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
