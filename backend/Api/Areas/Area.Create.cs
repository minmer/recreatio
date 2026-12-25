using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>Einen Bereich anlegen — und den eigenen, privaten finden.</summary>
public static partial class Area
{
    /* -- Anlegen ------------------------------------------------------------ */

    /// <summary>Ein Zertifikat, wie der Browser es unterschrieben hat.</summary>
    public sealed record Proof(string Id, string Capability, long IssuedAt, long ExpiresAt, string Signature);

    public sealed record CreateRequest(
        string AreaId, string Name, string RoleId, string WrappedKey, IReadOnlyList<Proof> Certificates,

        /// <summary>Unter welchem Bereich er liegt — `null` heisst: ganz aussen (0035).</summary>
        string? ParentAreaId = null,

        /// <summary>
        /// 0054 — DER EIGENE: „Tylko ja". Je Person höchstens einer, ganz
        /// aussen; die Oberfläche legt ihn beim ersten privaten Termin selbst an.
        /// </summary>
        bool? Personal = null);

    /// <summary>
    /// Einen Bereich anlegen.
    ///
    /// <para>
    /// <b>Die Kennung kommt aus dem Browser.</b> Die AAD des Epochenschlüssels
    /// nennt den Bereich — ohne seine Kennung lässt sich der Schlüssel nicht
    /// verpacken. Der Dienst könnte sie erst NACH dem Einfügen vergeben, und
    /// dann wäre der Schlüssel unter einer falschen AAD verpackt und für immer
    /// zu. Deshalb würfelt der Browser sie, wie er es bei Zertifikaten schon tut.
    /// </para>
    ///
    /// <para>
    /// <b>Alles in EINER Transaktion.</b> Bereich, Epoche, Zuteilung und
    /// Zertifikate gehören zusammen: ein Bereich ohne Zuteilung wäre ein
    /// Schlüssel, den niemand hat, und ein Bereich ohne Zertifikat einer, in den
    /// niemand jemanden lassen darf. Beides ist unbrauchbar und bliebe stehen.
    /// </para>
    /// </summary>
    private static async Task CreateAsync(HttpContext ctx, Db db, CreateRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var wrong = ReadCreate(body, out var name, out var areaId, out var roleId, out var parentId, out var wrapped);
        if (wrong is not null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, wrong);
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        var (status, refused, issuer) = await CreatorAsync(connection, who.Value.AccountId, roleId, parentId, ctx.RequestAborted);
        if (refused is not null)
        {
            await Fail(ctx, status, refused);
            return;
        }

        var now = DateTimeOffset.UtcNow;
        var unproven = CheckProofs(body.Certificates, areaId, roleId, issuer!, now, out var records);
        if (unproven is not null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, unproven);
            return;
        }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);

        try
        {
            await InsertAreaAsync(connection, tx, areaId, name, parentId, body.Personal == true ? roleId : null,
                roleId, wrapped, records, now, ctx.RequestAborted);

            await tx.CommitAsync(ctx.RequestAborted);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            await tx.RollbackAsync(ctx.RequestAborted);

            /* Der eigene Bereich doppelt: zwei Fenster, ein erster privater Termin. Der erste gilt. */
            if (body.Personal == true)
            {
                ctx.Response.StatusCode = StatusCodes.Status409Conflict;
                await ctx.Response.WriteAsJsonAsync(new
                {
                    error = "Ta osoba ma już swój prywatny obszar.",
                    verdict = "personal-exists",
                    areaId = await PersonalAreaOfAsync(connection, roleId, ctx.RequestAborted) is Guid had ? Ids.ToText(had) : null
                });
                return;
            }

            await Fail(ctx, StatusCodes.Status409Conflict, "Taki obszar już istnieje.");
            return;
        }
        catch
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            throw;
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(areaId),
            name,
            epoch = 1,
            roleId = Ids.ToText(roleId)
        });
    }

    /// <summary>
    /// Was am Antrag selbst nicht stimmt (alles 400) — oder <c>null</c>. Auch für die Gruppe in einem Zug (Groups.cs).
    /// </summary>
    internal static string? ReadCreate(
        CreateRequest body, out string name, out Guid areaId, out Guid roleId, out Guid? parentId, out byte[] wrapped)
    {
        areaId = Guid.Empty;
        roleId = Guid.Empty;
        parentId = null;
        wrapped = [];
        name = (body.Name ?? string.Empty).Trim();

        if (name.Length is 0 or > MaxName) return "Obszar potrzebuje nazwy.";

        if (!Guid.TryParse(body.AreaId, out areaId) || areaId == Guid.Empty
            || !Guid.TryParse(body.RoleId, out roleId))
            return "Nieczytelny identyfikator.";

        /*
         * DER VATER (0035). Wer einen inneren Bereich anlegt, muss den
         * aeusseren VERWALTEN — sonst haengte sich jeder mit Lesezugang einen
         * Bereich unter fremde Ordnung.
         */
        if (body.ParentAreaId is not null)
        {
            if (!Guid.TryParse(body.ParentAreaId, out var asked)) return "Nieczytelny identyfikator obszaru nadrzędnego.";
            parentId = asked;
        }

        if (body.Personal == true && body.ParentAreaId is not null) return "Prywatny obszar nie leży w żadnym innym.";

        try { wrapped = Base64Url.Decode(body.WrappedKey ?? string.Empty); }
        catch (FormatException) { return "Nieczytelny klucz."; }

        return wrapped.Length == 0 ? "Bez klucza obszar jest nie do otwarcia." : null;
    }

    /// <summary>
    /// Wer anlegt: die Rolle ist seine, sie ist nicht das Konto, sie hat einen Signierschlüssel, und den Vater führt
    /// er. <c>Error</c> null: ja — dann mit dem öffentlichen Signierschlüssel der Rolle.
    /// </summary>
    internal static async Task<(int Status, string? Error, byte[]? IssuerKey)> CreatorAsync(
        SqlConnection connection, Guid accountId, Guid roleId, Guid? parentId, CancellationToken ct)
    {
        var mine = await Workspace.RolesOfAsync(connection, accountId, ct);
        if (!mine.Any(r => r.Id == roleId)) return (StatusCodes.Status403Forbidden, "To nie jest Twoja rola.", null);

        if (Workspace.IsAccount(mine, roleId)) return (StatusCodes.Status409Conflict, Workspace.AccountTakesNothing, null);

        var issuer = await PublicSignKeyAsync(connection, roleId, ct);
        if (issuer is null) return (StatusCodes.Status404NotFound, "Takiej roli nie ma.", null);

        /*
         * WER INNEN ANLEGT, MUSS AUSSEN VERWALTEN (0035).
         *
         * Sonst haengte sich jeder, der die Messe nur liest, einen Bereich
         * unter sie — und die Verschachtelung waere eine Behauptung ueber
         * Ordnung statt einer Ordnung.
         *
         * Die ROLLE, auf die der neue Bereich laeuft, muss dagegen NICHT
         * aussen stehen: jeder Bereich hat seine eigenen Rollen (siehe
         * GrantAsync). Die Verschachtelung ordnet Bereiche, nicht Menschen.
         */
        if (parentId is not null)
        {
            if (!await MayAsync(connection, accountId, parentId.Value, Capability.Admin, ct))
                return (StatusCodes.Status404NotFound, "Takiego obszaru nadrzędnego nie ma.", null);

            if (await PersonalOwnerAsync(connection, parentId.Value, ct) is not null)
                return (StatusCodes.Status409Conflict, PersonalStaysPersonal, null);
        }

        return (StatusCodes.Status200OK, null, issuer);
    }

    /// <summary>
    /// Die Zertifikate, mit denen der Bereich auf <paramref name="roleId"/> läuft — alle von ihr selbst unterschrieben.
    /// Was nicht stimmt (alles 400) — oder <c>null</c>; dann liegen sie in <paramref name="records"/>.
    /// </summary>
    internal static string? CheckProofs(
        IReadOnlyList<Proof>? given, Guid areaId, Guid roleId, byte[] issuer, DateTimeOffset now,
        out List<(CertificateRecord Record, byte[] Signature)> records)
    {
        records = [];

        /*
         * EIN Zertifikat genuegt: `admin`. Es schliesst `certify` ein
         * (Kernel 3.5, seit 2026-09-24) — wer einen Bereich fuehrt, laesst auch
         * hinein. Ein zweites `certify` nimmt der Dienst weiterhin an; so
         * schickten es die Browser bis dahin, und es schadet nicht.
         */
        var proofs = given ?? [];

        if (!proofs.Any(p => Capabilities.TryParse(p.Capability, out var parsed) && parsed == Capability.Admin))
            return "Brakuje zaświadczenia: obszar potrzebuje „admin”.";

        foreach (var proof in proofs)
        {
            if (!Guid.TryParse(proof.Id, out var certificateId)
                || !Capabilities.TryParse(proof.Capability, out var capability))
                return "Nieczytelne zaświadczenie.";

            var issuedAt = DateTimeOffset.FromUnixTimeSeconds(proof.IssuedAt);
            var expiresAt = DateTimeOffset.FromUnixTimeSeconds(proof.ExpiresAt);

            if (issuedAt > now + ClockSlack || issuedAt < now - ClockSlack) return "Data podpisu nie zgadza się z zegarem.";

            if (expiresAt <= issuedAt || expiresAt > now + MaxLife) return $"Ważność: od jednego dnia do {MaxLife.Days / 365} lat.";

            byte[] signature;
            try { signature = Base64Url.Decode(proof.Signature ?? string.Empty); }
            catch (FormatException) { return "Nieczytelny podpis."; }

            var record = new CertificateRecord
            {
                Id = certificateId,
                SubjectRoleId = roleId,
                ScopeKind = ScopeKind.Area,
                ScopeId = areaId,
                Capability = capability,
                IssuedByRoleId = roleId,
                IssuedUtc = issuedAt,
                ExpiresUtc = expiresAt
            };

            if (!Verify(record, issuer, signature)) return "Podpis się nie zgadza.";

            records.Add((record, signature));
        }

        return null;
    }

    /// <summary>Bereich, erste Epoche, ihr Schlüssel für die Rolle und die Zertifikate — in der Transaktion des Aufrufers.</summary>
    internal static async Task InsertAreaAsync(
        SqlConnection connection, SqlTransaction tx, Guid areaId, string name, Guid? parentId, Guid? personalRoleId,
        Guid roleId, byte[] wrapped, IEnumerable<(CertificateRecord Record, byte[] Signature)> records,
        DateTimeOffset now, CancellationToken ct)
    {
        await using (var area = new SqlCommand("""
            INSERT INTO app.area (id, name, current_epoch, created_at, parent_area_id, personal_role_id)
            VALUES (@id, @name, 1, @now, @parent, @personal);
            """, connection, tx))
        {
            area.Parameters.AddWithValue("@id", areaId);
            area.Parameters.AddWithValue("@name", name);
            area.Parameters.AddWithValue("@now", now);
            area.Parameters.AddWithValue("@parent", (object?)parentId ?? DBNull.Value);
            area.Parameters.AddWithValue("@personal", (object?)personalRoleId ?? DBNull.Value);
            await area.ExecuteNonQueryAsync(ct);
        }

        await using (var epoch = new SqlCommand("""
            INSERT INTO app.area_epoch (area_id, epoch, reason, cut_by_role_id, created_at)
            VALUES (@area, 1, N'initial', @role, @now);
            """, connection, tx))
        {
            epoch.Parameters.AddWithValue("@area", areaId);
            epoch.Parameters.AddWithValue("@role", roleId);
            epoch.Parameters.AddWithValue("@now", now);
            await epoch.ExecuteNonQueryAsync(ct);
        }

        await GrantKeyAsync(connection, tx, roleId, areaId, 1, wrapped, roleId, now, ct);

        foreach (var (record, signature) in records)
        {
            await InsertCertificateAsync(connection, tx, record, signature, ct);
        }
    }

    internal const string PersonalStaysPersonal =
        "To Twoja prywatna przestrzeń — tylko Ty ją widzisz. Żeby coś pokazać innym, wybierz ich grupę.";

    /// <summary>Wem ein Bereich als eigener gehört — oder <c>null</c>: ein gewöhnlicher Bereich (0054).</summary>
    internal static async Task<Guid?> PersonalOwnerAsync(SqlConnection connection, Guid areaId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT personal_role_id FROM app.area WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", areaId);
        return await cmd.ExecuteScalarAsync(ct) is Guid owner ? owner : null;
    }

    /// <summary>
    /// 2026-12-25 (Auftrag People &amp; Groups, Paket 1) — DER EIGENE BEREICH NIMMT NIEMANDEN AUF, auch nicht über eine
    /// Rolle. Erreicht diese Rolle (sie selbst oder was sie hält, über jede Art von Kante) die Person, der ein eigener
    /// Bereich gehört? Dann gibt, wer sie weitergibt — über einen Link, als Halter —, „Tylko ja" weiter, und dazu alles,
    /// was die Person liest. Nur ihr Konto hält eine Person.
    /// </summary>
    internal static async Task<bool> ReachesPersonalAsync(SqlConnection connection, SqlTransaction? tx, Guid roleId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            WITH reach (id, depth) AS (
                SELECT @role, 0
                UNION ALL
                SELECT e.to_role_id, r.depth + 1
                FROM reach r
                JOIN app.role_edge e ON e.from_role_id = r.id AND e.revoked_at IS NULL
                                    AND (e.expires_at IS NULL OR e.expires_at > SYSDATETIMEOFFSET())
                WHERE r.depth < 32
            )
            SELECT CASE WHEN EXISTS (SELECT 1 FROM app.area a WHERE a.personal_role_id IN (SELECT id FROM reach)) THEN 1 ELSE 0 END
            OPTION (MAXRECURSION 33);
            """, connection, tx);
        cmd.Parameters.AddWithValue("@role", roleId);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    /// <summary>Der eigene Bereich einer Person — oder <c>null</c>: noch keiner (0054).</summary>
    internal static async Task<Guid?> PersonalAreaOfAsync(SqlConnection connection, Guid roleId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT id FROM app.area WHERE personal_role_id = @role;", connection);
        cmd.Parameters.AddWithValue("@role", roleId);
        return await cmd.ExecuteScalarAsync(ct) is Guid found ? found : null;
    }
}
