using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-10-22 — MITGLIEDSCHAFTEN ERNEUERN SICH SELBST.
///
/// <para>
/// Ein Zertifikat muss ablaufen (E-07: ohne Ablauf wäre es eine Zusage auf
/// immer). Damit Rechte trotzdem bleiben, schreibt der Browser eines Menschen,
/// der im Bereich aufnehmen darf (<c>certify</c>/<c>admin</c>), jedes
/// Zertifikat neu, sobald es ein Jahr alt ist — es gilt zwei Jahre
/// (<see cref="MaxLife"/>), es bleibt also immer ein Jahr Vorlauf. Erneuert
/// wird nur, was noch besteht: eine Rolle, deren Zertifikat nicht
/// zurückgenommen und (2026-12-23, S6) nicht abgelaufen ist und deren
/// Schlüssel nicht vernichtet ist. Wer
/// hinausgenommen wurde (<c>drop</c> nimmt alle ihre Zertifikate zurück),
/// kommt so nicht wieder herein; wer niemanden mehr hat, der ihn erneuert,
/// läuft aus — das ist der Sinn des Ablaufs.
/// </para>
///
/// <code>
///   GET  /workspace/area/{id}/renewals   was hier fällig ist, und mit welcher meiner Rollen ich unterschreibe
///   POST /workspace/area/{id}/renew      die neuen Zertifikate (keine neuen Schlüssel)
/// </code>
///
/// Was fällig ist, sagt auch die Glocke (<c>renewals.waiting</c> im Digest),
/// damit der Browser nicht jeden Bereich fragen muss.
/// </summary>
public static partial class Area
{
    /// <summary>Wann ein Zertifikat erneuert wird: wenn ihm weniger als ein Jahr bleibt.</summary>
    internal static readonly TimeSpan RenewBefore = TimeSpan.FromDays(365);

    private const int MaxRenewals = 200;

    /// <summary>
    /// SQL: die LEBENDEN Mitgliedschaften (Rolle × Stufe) eines Bereichs <c>{area}</c> — mit einem Zertifikat, das
    /// nicht zurückgenommen und NICHT ABGELAUFEN ist, einer lebenden Rolle, die den Schlüssel noch hat — und bis wann
    /// die späteste gilt. Braucht <c>@now</c>.
    ///
    /// <para>
    /// <b>2026-12-23 — Phase 0 (PEOPLE-AND-GROUPS.md §8.1 S6):</b> vorher zählte auch ein abgelaufenes Zertifikat, und
    /// die Erneuerung schrieb es neu. Wer durch den Ablauf hinausging — weil niemand mehr erneuert hat —, kam so mit dem
    /// nächsten Browser eines Aufnehmenden zurück. Abgelaufen ist wie hinausgenommen: es bleibt aus. Wer so jemanden
    /// wieder haben will, lässt ihn neu herein (<c>grant</c>), mit seinem Wissen.
    /// </para>
    /// </summary>
    internal static string LiveMemberships(string area) => $"""
        SELECT c.subject_role_id, c.capability, MAX(c.expires_at) AS until
        FROM app.certificate c
        JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
        WHERE c.scope_kind = N'area' AND c.scope_id = {area}
          AND c.revoked_at IS NULL AND c.expires_at > @now
          AND EXISTS (SELECT 1 FROM app.key_grant g
                       WHERE g.key_kind = N'epoch' AND g.key_ref = c.scope_id
                         AND g.role_id = c.subject_role_id AND g.destroyed_at IS NULL)
        GROUP BY c.subject_role_id, c.capability
        """;

    /// <summary>
    /// SQL: die lebenden Mitgliedschaften (<see cref="LiveMemberships"/>), deren späteste Gültigkeit vor <c>@due</c>
    /// endet — was zu erneuern ist. Braucht <c>@now</c> und <c>@due</c> (auch die Glocke, Notify.cs).
    /// </summary>
    internal static string DueMemberships(string area) => $"""
        SELECT c.subject_role_id, c.capability
        FROM app.certificate c
        JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
        WHERE c.scope_kind = N'area' AND c.scope_id = {area}
          AND c.revoked_at IS NULL AND c.expires_at > @now
          AND EXISTS (SELECT 1 FROM app.key_grant g
                       WHERE g.key_kind = N'epoch' AND g.key_ref = c.scope_id
                         AND g.role_id = c.subject_role_id AND g.destroyed_at IS NULL)
        GROUP BY c.subject_role_id, c.capability
        HAVING MAX(c.expires_at) < @due
        """;

    /// <summary>Was in diesem Bereich fällig ist (Rolle × Stufe) — nur Lebendes (S6).</summary>
    internal static async Task<List<(Guid Role, string Capability)>> DueOfAsync(
        SqlConnection connection, Guid areaId, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(DueMemberships("@area") + ";", connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@now", now);
        cmd.Parameters.AddWithValue("@due", now + RenewBefore);

        var due = new List<(Guid, string)>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) due.Add((reader.GetGuid(0), reader.GetString(1)));
        return due;
    }

    /// <summary>Die lebenden Mitgliedschaften dieses Bereichs, je mit dem Ende der spätesten (S6).</summary>
    internal static async Task<Dictionary<(Guid Role, string Capability), DateTimeOffset>> LiveOfAsync(
        SqlConnection connection, Guid areaId, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(LiveMemberships("@area") + ";", connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@now", now);

        var live = new Dictionary<(Guid, string), DateTimeOffset>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) live[(reader.GetGuid(0), reader.GetString(1))] = reader.GetDateTimeOffset(2);
        return live;
    }

    /// <summary>The living memberships, read inside the transaction that writes, behind the lock of the group's row.</summary>
    private static async Task<HashSet<(Guid Role, string Capability)>> StillLiveAsync(
        SqlConnection connection, SqlTransaction tx, Guid areaId, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"SELECT id FROM app.area WITH (UPDLOCK, ROWLOCK) WHERE id = @area; {LiveMemberships("@area")};", connection, tx);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@now", now);
        var live = new HashSet<(Guid, string)>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) { /* the lock */ }
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) live.Add((reader.GetGuid(0), reader.GetString(1)));
        return live;
    }

    public sealed record RenewItem(string RoleId, Proof Certificate);

    public sealed record RenewRequest(string IssuerRoleId, List<RenewItem>? Renewals);

    /// <summary>
    /// Meine Rollen, die hier aufnehmen dürfen (lebendes <c>certify</c> oder
    /// <c>admin</c>) — die erste unterschreibt.
    /// </summary>
    private static async Task<List<Guid>> CertifyingRolesAsync(
        SqlConnection connection, List<Guid> mine, Guid areaId, CancellationToken ct)
    {
        if (mine.Count == 0) return [];
        var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
        await using var cmd = new SqlCommand($"""
            SELECT DISTINCT subject_role_id FROM app.certificate
            WHERE scope_kind = N'area' AND scope_id = @area AND revoked_at IS NULL AND expires_at > @now
              AND capability IN (N'admin', N'certify') AND subject_role_id IN ({names});
            """, connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
        var found = new List<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
        /* In der Reihenfolge meiner Rollen — dieselbe Wahl bei jedem Aufruf. */
        return mine.Where(found.Contains).ToList();
    }

    /// <summary>The levels of my roles in this group that hold now.</summary>
    private static async Task<HashSet<string>> OwnLevelsAsync(SqlConnection connection, List<Guid> mine, Guid areaId, CancellationToken ct)
    {
        var levels = new HashSet<string>();
        if (mine.Count == 0) return levels;
        await using var cmd = new SqlCommand($"""
            SELECT DISTINCT capability FROM app.certificate
            WHERE scope_kind = N'area' AND scope_id = @area AND revoked_at IS NULL AND expires_at > @now
              AND subject_role_id IN ({string.Join(", ", mine.Select((_, i) => $"@r{i}"))});
            """, connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) levels.Add(reader.GetString(0));
        return levels;
    }

    /// <summary>
    /// A renewal carries a level on, it gives nothing new. So whoever lets people in may carry on reading and their own levels; the others
    /// wait for somebody who has them (a leader has all). Nobody loses anything by this: the bell asks a year ahead.
    /// </summary>
    internal static bool MayRenew(IReadOnlySet<string> own, string capability) =>
        own.Contains("admin") || (own.Contains("certify") && (capability is "read" or "certify" || own.Contains(capability)));

    /// <summary>The same as SQL: may one of the roles <paramref name="roles"/> carry this row of <see cref="DueMemberships"/> on?</summary>
    internal static string RenewableBy(string area, string roles) => $"""
        (d.capability IN (N'read', N'certify') OR EXISTS (SELECT 1 FROM app.certificate o
           WHERE o.scope_kind = N'area' AND o.scope_id = {area} AND o.revoked_at IS NULL AND o.expires_at > @now
             AND o.subject_role_id IN ({roles}) AND (o.capability = N'admin' OR o.capability = d.capability)))
        """;

    private static async Task RenewalsAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = (await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted)).Select(r => r.Id).ToList();
        var issuers = await CertifyingRolesAsync(connection, mine, id, ctx.RequestAborted);
        if (issuers.Count == 0)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma.");
            return;
        }

        var own = await OwnLevelsAsync(connection, mine, id, ctx.RequestAborted);
        var due = (await DueOfAsync(connection, id, DateTimeOffset.UtcNow, ctx.RequestAborted))
            .Where(d => MayRenew(own, d.Capability))
            .Select(d => (object)new { roleId = Ids.ToText(d.Role), capability = d.Capability })
            .ToList();

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), issuerRoleId = Ids.ToText(issuers[0]), due });
    }

    /// <summary>Was beim Erneuern herauskommt: <c>Status</c> 200 mit den Zahlen, sonst der Fehler, wie ihn die Antwort trägt.</summary>
    internal sealed record RenewOutcome(int Status, string? Error, int Renewed = 0, int Skipped = 0);

    /// <summary>Der Kern von <see cref="RenewAsync"/>, ohne HTTP — auch für die Prüfungen (Api.Tests RightsChecks).</summary>
    internal static async Task<RenewOutcome> RenewOfAsync(
        SqlConnection connection, Guid accountId, Guid id, Guid issuerId, IReadOnlyList<RenewItem> items, CancellationToken ct)
    {
        var mine = (await Workspace.RolesOfAsync(connection, accountId, ct)).Select(r => r.Id).ToList();

        /* DARF: die unterschreibende Rolle ist meine und darf hier aufnehmen — wie beim Hereinlassen. */
        if (!(await CertifyingRolesAsync(connection, mine, id, ct)).Contains(issuerId))
            return new(StatusCodes.Status403Forbidden, "Tu nikomu nie przedłużasz dostępu.");

        var issuerKey = await PublicSignKeyAsync(connection, issuerId, ct);
        if (issuerKey is null) return new(StatusCodes.Status404NotFound, "Takiej roli nie ma.");

        var now = DateTimeOffset.UtcNow;

        /*
         * Was hier noch besteht — und was ein anderer Browser eben schon erneuert hat. S6: nur LEBENDES
         * (LiveMemberships); ein abgelaufenes Zertifikat steht hier nicht und wird nicht neu geschrieben.
         */
        var live = await LiveOfAsync(connection, id, now, ct);
        var fresh = live.Where(p => p.Value >= now + RenewBefore).Select(p => p.Key).ToHashSet();
        var own = await OwnLevelsAsync(connection, mine, id, ct);

        var accepted = new List<(CertificateRecord Record, byte[] Signature)>();
        var skipped = 0;
        foreach (var item in items)
        {
            if (!Guid.TryParse(item.RoleId, out var subjectId)
                || !Guid.TryParse(item.Certificate?.Id ?? string.Empty, out var certificateId)
                || !Capabilities.TryParse(item.Certificate!.Capability, out var capability))
                return new(StatusCodes.Status400BadRequest, "Nieczytelne zaświadczenie.");

            var line = (subjectId, Capabilities.ToText(capability));
            /* Nur Bestehendes: wer hinausgenommen wurde oder abgelaufen ist, kommt so nicht zurück. */
            if (!live.ContainsKey(line))
                return new(StatusCodes.Status409Conflict, "Ta rola nie ma już tego dostępu — przedłużyć można tylko to, co trwa (to, co wygasło, zostaje wygasłe).");

            if (!MayRenew(own, Capabilities.ToText(capability))) return new(StatusCodes.Status403Forbidden, GivesTooMuch);

            var issuedAt = DateTimeOffset.FromUnixTimeSeconds(item.Certificate.IssuedAt);
            var expiresAt = DateTimeOffset.FromUnixTimeSeconds(item.Certificate.ExpiresAt);
            if (issuedAt > now + ClockSlack || issuedAt < now - ClockSlack || expiresAt <= issuedAt || expiresAt > now + MaxLife)
                return new(StatusCodes.Status400BadRequest, "Data albo ważność zaświadczenia się nie zgadza.");

            byte[] signature;
            try { signature = Base64Url.Decode(item.Certificate.Signature ?? string.Empty); }
            catch (FormatException) { return new(StatusCodes.Status400BadRequest, "Nieczytelny podpis."); }

            var record = new CertificateRecord
            {
                Id = certificateId,
                SubjectRoleId = subjectId,
                ScopeKind = ScopeKind.Area,
                ScopeId = id,
                Capability = capability,
                IssuedByRoleId = issuerId,
                IssuedUtc = issuedAt,
                ExpiresUtc = expiresAt
            };
            if (!Verify(record, issuerKey, signature))
                return new(StatusCodes.Status400BadRequest, "Podpis się nie zgadza.");

            /* Erst prüfen, dann überspringen: ein falsches Zertifikat wird nie still übergangen. */
            if (fresh.Contains(line)) { skipped += 1; continue; }
            accepted.Add((record, signature));
            fresh.Add(line);
        }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        try
        {
            /*
             * 2026-12-30 — once more behind the lock of the group's row: somebody may have taken this level away since it was read
             * (Area.Level.cs, DropOfAsync), and a renewal never brings back what was taken away.
             */
            var still = await StillLiveAsync(connection, tx, id, now, ct);
            if (accepted.Any(a => !still.Contains((a.Record.SubjectRoleId, Capabilities.ToText(a.Record.Capability)))))
            {
                await tx.RollbackAsync(ct);
                return new(StatusCodes.Status409Conflict, "Ta rola nie ma już tego dostępu — przedłużyć można tylko to, co trwa (to, co wygasło, zostaje wygasłe).");
            }

            foreach (var (record, signature) in accepted)
            {
                await InsertCertificateAsync(connection, tx, record, signature, ct);
            }
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return new(StatusCodes.Status200OK, null, accepted.Count, skipped);
    }

    private static async Task RenewAsync(HttpContext ctx, Db db, Guid id, RenewRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var items = body.Renewals ?? [];
        if (!Guid.TryParse(body.IssuerRoleId, out var issuerId) || items.Count == 0 || items.Count > MaxRenewals)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Od jednego do {MaxRenewals} zaświadczeń, z rolą, która je podpisuje.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var outcome = await RenewOfAsync(connection, who.Value.AccountId, id, issuerId, items, ctx.RequestAborted);
        if (outcome.Error is not null)
        {
            await Fail(ctx, outcome.Status, outcome.Error);
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), renewed = outcome.Renewed, skipped = outcome.Skipped });
    }
}
