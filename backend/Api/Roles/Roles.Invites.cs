using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// LINKS MIT ZUGANG (0065) — ein Link, der einem Konto Zugang zu einem oder
/// mehreren Bereichen gibt: lesen, schreiben oder verwalten.
///
/// <para>
/// <b>Der Link ist eine ROLLE.</b> Wer ihn anlegt, legt im Browser eine
/// Rolle an („Link: Rada parafialna"), gibt ihr die Zugänge zu den Bereichen
/// (Zertifikate und Schlüssel, wie jeder anderen Rolle) und versiegelt ihre
/// beiden Schlüssel unter einem Schlüssel, der aus dem Geheimnis im Link
/// abgeleitet ist. Wer den Link einlöst, hängt seine Person an diese Rolle —
/// mit einer Kante, die ER unterschreibt, und einer Zuteilung, die SEIN
/// Browser verpackt. Der Dienst sieht weder das Geheimnis noch einen Schlüssel.
/// </para>
///
/// <code>
///   T          32 Zufallsbytes, nur im Link (#/dolacz/T)
///   proof      HKDF(T, "recreatio:v1:invite:proof") — geht beim Einlösen hinaus
///   lookup     SHA-256(proof) — darunter liegt der Link (token_sha256)
///   sealKey    HKDF(T, "recreatio:v1:invite:seal") — versiegelt die Rollenschlüssel; bleibt im Browser
/// </code>
///
/// <para>
/// <b>Einmal oder öfter.</b> <c>max_uses</c> 1 heisst: nach dem Einlösen ist
/// der Link verbraucht. Zurückziehen geht jederzeit — wahlweise auch so, dass
/// alle, die über ihn hereinkamen, den Zugang wieder verlieren.
/// </para>
/// </summary>
public static partial class Roles
{
    private const int MaxInviteUses = 1_000_000;

    private static void MapInvites(WebApplication app)
    {
        app.MapPost("/workspace/invites", CreateInviteAsync);
        app.MapGet("/workspace/invites", ListInvitesAsync);
        app.MapPost("/workspace/invite/{id:guid}/revoke", RevokeInviteAsync);
        app.MapPost("/workspace/invite/redeem", RedeemInviteAsync);

        app.MapPost("/workspace/invite/{id:guid}/aim", AimInviteAsync);
        app.MapGet("/workspace/area/{id:guid}/class-codes", ClassCodesAsync);

        /* Ohne Konto: wer den Link öffnet, soll sehen, wozu er einlädt, bevor er sich anmeldet. */
        app.MapGet("/invite/{lookup}", ShowInviteAsync);

        /* 0073 — ohne Konto: die Schlüssel der Links, die dieser Browser hält (HeldLinks). */
        app.MapPost("/links/keys", HeldKeysAsync);
    }

    public sealed record InviteRequest(
        string? InvitationId, string? RoleId, string? TokenSha256, string? SealedRoleKey,
        string? Label, int? MaxUses, int? ExpiresDays, string? Capability,

        /* 0072 — das Geheimnis, versiegelt unter dem Schlüssel der Linkrolle: zum Wiederzeigen. */
        string? TokenSealed = null,

        /* 0073 — wo der Link aufgeht (der Weg hinter `#/`). */
        string? Aim = null,

        /* §14.2 — „make-link", unterschrieben für die Linkrolle (Roles.Acts.cs). */
        RoleActProof? Act = null,

        /* 0171 — a class code whose places are only for learning. */
        bool LearnOnly = false);

    public sealed record AimRequest(string? Aim);

    public sealed record HeldRequest(string[]? Proofs);

    public sealed record RedeemRequest(
        string? Proof, string? HolderRoleId, EdgeProof? Edge, string? GrantSealedBlob, string? SignGrantSealedBlob);

    public sealed record RevokeInviteRequest(bool DropMembers, RoleActProof? Act = null);

    /// <summary>Was an einem Antrag auf einen Link nicht stimmt — oder <c>null</c>.</summary>
    public static string? CheckInvite(InviteRequest body)
    {
        if (!Guid.TryParse(body.InvitationId, out _) || !Guid.TryParse(body.RoleId, out _)) return "Nieczytelny identyfikator.";
        if (!Base64Url.TryDecode(body.TokenSha256, out var token) || token.Length != 32) return "Odcisk linku musi mieć 32 bajty.";
        if (!Base64Url.TryDecode(body.SealedRoleKey, out var sealedKey) || sealedKey.Length is < 48 or > 8192) return "Zapieczętowane klucze linku są nieczytelne.";
        if ((body.Label?.Length ?? 0) > 200) return "Opis linku: najwyżej 200 znaków.";
        if (body.MaxUses is < 1) return "Link musi dać się użyć co najmniej raz.";
        if (body.ExpiresDays is < 1 or > 3650) return "Ważność: od jednego dnia do dziesięciu lat.";
        if (body.Capability is not ("read" or "write" or "admin")) return "Dostęp: odczyt, zapis albo zarządzanie.";
        if (body.TokenSealed is not null && (!Base64Url.TryDecode(body.TokenSealed, out var tokenSealed) || tokenSealed.Length is < 32 or > 512))
            return "Zapieczętowany link jest nieczytelny.";
        return HeldLinks.NormaliseAim(body.Aim).Error;
    }

    /// <summary>Die Rollen, die dieses Konto FÜHRT — nur über sie lässt sich ein Link anlegen oder zurückziehen.</summary>
    private static async Task<HashSet<Guid>> LedAsync(SqlConnection connection, Guid accountId, CancellationToken ct)
    {
        var person = await PersonRoleAsync(connection, null, accountId, ct);
        if (person is null) return [];
        var (_, edges) = await GraphAsync(connection, null, ct);
        return RoleGraph.Reachable(person.Value, Held(edges));
    }

    private static async Task CreateInviteAsync(HttpContext ctx, Db db, InviteRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var wrong = CheckInvite(body);
        if (wrong is not null) { await Fail(ctx, StatusCodes.Status400BadRequest, wrong); return; }

        var id = Guid.Parse(body.InvitationId!);
        var roleId = Guid.Parse(body.RoleId!);

        /* Wie LedAsync — aber in EINER Transaktion mit der Handlung (§14.2), und der Graph wird nur einmal geladen. */
        await using var scope = await BeginActAsync(ctx, db);
        if (scope is null) return;
        var (connection, person, edges, led) = (scope.Connection, (Guid?)scope.Person, scope.Edges, scope.Reachable);
        if (!led.Contains(roleId))
        {
            await scope.Tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status403Forbidden, InviteNotLed);
            return;
        }

        /* 2026-12-25 — ein Link gibt nie eine Rolle, die „Tylko ja" erreicht (eine Person mit eigenem Bereich). */
        if (await Area.ReachesPersonalAsync(connection, scope.Tx, roleId, ctx.RequestAborted))
        {
            await scope.Tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status409Conflict, Area.PersonalStaysPersonal);
            return;
        }

        /*
         * §14.2 — EINEN LINK AUS EINER ROLLE MACHEN darf nur, wer die Linkrolle führt: beim ersten Link die Linkrolle
         * selbst (sie ist eben im Browser entstanden), danach wer den Link anlegte oder eine der Rollen führt, die er
         * gibt. Wer einen Link bloß einlöste, hält den Schlüssel der Linkrolle auch — und macht daraus keinen zweiten.
         */
        if (!await ActAsync(ctx, scope, body.Act, "make-link", roleId, ActSubject.Invite(id),
                await SignersForAsync(scope, ctx.RequestAborted, roleId)))
        {
            return;
        }

        /* 0170 — a link that leads in a group that asks lets people in without the questions: that is for its administrators. */
        if (await EntryGate.PastQuestionsAsync(connection, scope.Tx, led, roleId, ctx.RequestAborted))
        {
            await scope.Tx.RollbackAsync(ctx.RequestAborted);
            await EntryGate.AdminOnly.WriteAsync(ctx);
            return;
        }

        var creator = CreatorOf(roleId, edges, led, person.Value);
        var gate = await EntryGate.WatchAsync(connection, scope.Tx, null, [roleId], ctx.RequestAborted);

        try
        {
            await InsertInviteAsync(connection, scope.Tx, id, roleId, creator, body, DateTimeOffset.UtcNow, ctx.RequestAborted);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            await scope.Tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status409Conflict, InviteExists);
            return;
        }

        if (body.Capability == "admin" && !await LeadsAsync(connection, scope.Tx, roleId, ctx.RequestAborted))
        {
            await scope.Tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status403Forbidden, Area.GivesTooMuch);
            return;
        }

        /* 0170: a link into a group with protected parts leads to its questions, from its first moment. */
        var asking = await EntryGate.AskingAsync(connection, scope.Tx, roleId, soon: true, ctx.RequestAborted);
        if (asking.Count > 1)
        {
            await scope.Tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status409Conflict, InviteAsksTwice);
            return;
        }
        /* And a link that makes somebody lead a group which is in another one is only for an account: it opens nothing by itself either. */
        var account = asking.Count == 0 && (await EntryGate.NeedAccountAsync(connection, scope.Tx, [roleId], ctx.RequestAborted)).Count > 0;
        if (asking.Count == 1 || account) await Entry.LinkAsksAsync(connection, scope.Tx, id, DateTimeOffset.UtcNow, ctx.RequestAborted);
        if (await EntryGate.RefusedAsync(ctx, gate, scope.Tx)) return;

        await scope.Tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { invitationId = Ids.ToText(id), asks = asking.Count == 1, account });
    }

    /// <summary>
    /// Does the role of this link lead anything: a group (its own certificate says so), or a role whose signing key it was given? Only then a
    /// link may be called one that leads, and hand on the signing key of its role: the word alone gives nothing.
    /// </summary>
    internal static async Task<bool> LeadsAsync(SqlConnection connection, SqlTransaction? tx, Guid linkRole, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN EXISTS (SELECT 1 FROM app.certificate c WHERE c.subject_role_id = @role AND c.scope_kind = N'area' AND c.capability = N'admin'
                                        AND c.revoked_at IS NULL AND c.expires_at > @now)
                          OR EXISTS (SELECT 1 FROM app.key_grant g WHERE g.role_id = @role AND g.key_kind = N'role_sign' AND g.key_ref <> @role AND g.destroyed_at IS NULL)
                        THEN 1 ELSE 0 END;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@role", linkRole);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    internal const string InviteNotLed = "Link może dawać tylko rolę, którą prowadzisz.";
    internal const string InviteExists = "Ten link już jest.";
    private const string InviteAsksTwice = "Każda z tych grup zadaje na wejściu własne pytania. Zrób osobny link do każdej.";

    /// <summary>Wer ihn anlegt — die Person, die die Linkrolle hält (die erste, die sie erreicht).</summary>
    internal static Guid CreatorOf(Guid roleId, IEnumerable<EdgeRow> edges, IReadOnlySet<Guid> led, Guid person)
    {
        var creator = edges.Where(e => e.To == roleId && e.Kind == HoldsEdge && led.Contains(e.From)).Select(e => e.From).FirstOrDefault();
        return creator == Guid.Empty ? person : creator;
    }

    /// <summary>Schreibt den geprüften Link (<see cref="CheckInvite"/>). Doppelt: <see cref="SqlException"/> 2601/2627.</summary>
    internal static async Task InsertInviteAsync(
        SqlConnection connection, SqlTransaction tx, Guid id, Guid roleId, Guid creator, InviteRequest body,
        DateTimeOffset now, CancellationToken ct)
    {
        var learn = body.LearnOnly && Schema.PersonalLinksKnown;
        await using var insert = new SqlCommand($"""
            INSERT INTO app.invitation
                (id, role_id, token_sha256, sealed_role_key, label, max_uses, used_count,
                 created_by_role_id, created_at, expires_at, edge_kind, capability, purpose, token_sealed, aim{(learn ? ", learn_only" : "")})
            VALUES (@id, @role, @token, @sealed, @label, @max, 0, @by, @now, @expires, N'holds', @cap, N'area-link', @tokenSealed, @aim{(learn ? ", 1" : "")});
            """, connection, tx);
        insert.Parameters.Add("@aim", System.Data.SqlDbType.NVarChar, HeldLinks.MaxAim).Value =
            (object?)HeldLinks.NormaliseAim(body.Aim).Aim ?? DBNull.Value;
        insert.Parameters.AddWithValue("@id", id);
        insert.Parameters.AddWithValue("@role", roleId);
        insert.Parameters.AddWithValue("@token", Base64Url.Decode(body.TokenSha256!));
        insert.Parameters.AddWithValue("@sealed", Base64Url.Decode(body.SealedRoleKey!));
        insert.Parameters.AddWithValue("@label", string.IsNullOrWhiteSpace(body.Label) ? DBNull.Value : body.Label.Trim());
        insert.Parameters.AddWithValue("@max", Math.Min(body.MaxUses ?? MaxInviteUses, MaxInviteUses));
        insert.Parameters.AddWithValue("@by", creator);
        insert.Parameters.AddWithValue("@now", now);
        insert.Parameters.AddWithValue("@expires", now.AddDays(body.ExpiresDays ?? 30));
        insert.Parameters.AddWithValue("@cap", body.Capability!);
        insert.Parameters.Add("@tokenSealed", System.Data.SqlDbType.VarBinary, 512).Value =
            body.TokenSealed is null ? DBNull.Value : Base64Url.Decode(body.TokenSealed);
        await insert.ExecuteNonQueryAsync(ct);
    }

    /// <summary>
    /// Die Bereiche, zu denen eine Rolle Zugang hat — mit Namen (sie liegen im
    /// Klartext). 0091: auch über die Rollen, die sie hält — ein Link, der
    /// „Rada parafialna" gibt, gibt deren Bereiche.
    /// </summary>
    /// <param name="without">Areas that are not named to whoever asks.</param>
    internal static async Task<List<object>> AreasOfRoleAsync(SqlConnection connection, Guid roleId, CancellationToken ct, IReadOnlySet<Guid>? without = null)
    {
        var reach = (await Workspace.ClosureAsync(connection, [roleId], ct)).Select(r => r.Id).ToList();
        if (reach.Count == 0) return [];
        var names = string.Join(", ", reach.Select((_, i) => $"@r{i}"));
        await using var cmd = new SqlCommand($"""
            SELECT a.id, a.name, c.capability
            FROM app.certificate c JOIN app.area a ON a.id = c.scope_id
            WHERE c.scope_kind = N'area' AND c.subject_role_id IN ({names}) AND c.revoked_at IS NULL AND c.expires_at > @now
            ORDER BY a.name;
            """, connection);
        for (var i = 0; i < reach.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", reach[i]);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var areas = new Dictionary<Guid, (string Name, string Capability)>();
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct))
            {
                var id = reader.GetGuid(0);
                var capability = reader.GetString(2);
                /* Je Bereich die stärkste Stufe — eine Zuteilung je Epoche bringt dasselbe Zertifikat mehrfach. */
                if (!areas.TryGetValue(id, out var had) || Rank(capability) > Rank(had.Capability)) areas[id] = (reader.GetString(1), capability);
            }
        }

        /* 0129 — je Bereich, wer für seine Daten geradesteht (null: niemand — ein Link wird dafür nicht gesperrt). */
        var list = new List<object>();
        foreach (var a in areas)
        {
            if (without?.Contains(a.Key) == true) continue;
            list.Add(new
            {
                areaId = Ids.ToText(a.Key), name = a.Value.Name, capability = a.Value.Capability,
                controller = Controllers.Json(await Controllers.OfAreaAsync(connection, a.Key, ct))
            });
        }
        return list;
    }

    /// <summary>0091 — die Rollen, die eine (Link-)Rolle unmittelbar hält: das, was der Link gibt.</summary>
    internal static async Task<List<string>> HeldRoleIdsAsync(SqlConnection connection, Guid roleId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT e.to_role_id FROM app.role_edge e JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
            WHERE e.from_role_id = @role AND {RoleEdges.Live("e")} AND e.edge_kind = N'holds'
            ORDER BY e.created_at;
            """, connection);
        cmd.Parameters.AddWithValue("@role", roleId);
        var held = new List<string>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) held.Add(Ids.ToText(reader.GetGuid(0)));
        return held;
    }

    /// <summary>
    /// 2027-01-01 — THE CODES OF A CLASS THAT STILL LET PEOPLE IN, whoever made them: the list of links shows everybody only their own, so a code somebody
    /// else made, or one that could not be taken back when a new one was made, stayed open unseen. Read by whoever manages the class. It says when a code was
    /// made and which kind it is; not its secret, not who made it, not who came with it. <c>mayEnd</c>: whoever asks may take it back (the rule of
    /// <see cref="RevokeInviteAsync"/>). Nothing ends here.
    /// </summary>
    private static async Task ClassCodesAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await Area.MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Kody klasy widzi ten, kto prowadzi tę grupę.");
            return;
        }

        var rows = new List<(Guid Id, Guid Role, bool Learn, DateTimeOffset Created, DateTimeOffset Expires)>();
        await using (var cmd = new SqlCommand($"""
            SELECT i.id, i.role_id, {(Schema.PersonalLinksKnown ? "i.learn_only" : "CAST(0 AS bit)")}, i.created_at, i.expires_at
            FROM app.invitation i JOIN app.role r ON r.id = i.role_id AND r.revoked_at IS NULL
            WHERE i.purpose = N'area-link' AND i.revoked_at IS NULL AND i.expires_at > @now AND i.used_count < i.max_uses
              AND (i.aim LIKE @aim OR i.id IN (SELECT k.ref_id FROM app.area_import_key k WHERE k.area_id = @area AND k.item_kind = N'link' AND k.item_key = N'class-join'))
            ORDER BY i.created_at DESC;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            cmd.Parameters.AddWithValue("@area", id);
            cmd.Parameters.AddWithValue("@aim", $"workspace/klasa/{Ids.ToText(id)}/%");
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) rows.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetBoolean(2), reader.GetDateTimeOffset(3), reader.GetDateTimeOffset(4)));
        }

        var codes = new List<object>();
        if (rows.Count > 0)
        {
            var person = await PersonRoleAsync(connection, null, who.Value.AccountId, ctx.RequestAborted);
            var (_, edges) = await GraphAsync(connection, null, ctx.RequestAborted);
            var held = Held(edges);
            var mine = person is { } me ? RoleGraph.Reachable(me, held) : [];
            var creators = await LinkCreatorsAsync(connection, null, ctx.RequestAborted);
            foreach (var row in rows)
                codes.Add(new
                {
                    invitationId = Ids.ToText(row.Id), roleId = Ids.ToText(row.Role), learnOnly = row.Learn, createdAt = row.Created, expiresAt = row.Expires,
                    mayEnd = SignersOf(row.Role, creators, held).Overlaps(mine)
                });
        }
        ctx.Response.Headers.CacheControl = "no-store";
        /* `learnOnly`: the kinds can be told apart (0171). */
        await ctx.Response.WriteAsJsonAsync(new { codes, learnOnly = Schema.PersonalLinksKnown });
    }

    private static async Task ListInvitesAsync(HttpContext ctx, Db db)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var led = (await LedAsync(connection, who.Value.AccountId, ctx.RequestAborted)).ToList();
        var rows = new List<(Guid Id, Guid Role, string? Label, int Max, int Used, DateTimeOffset Created, DateTimeOffset Expires, DateTimeOffset? Revoked, string? Capability, byte[]? TokenSealed, string? Aim, bool Learn)>();

        if (led.Count > 0)
        {
            var names = string.Join(", ", led.Select((_, i) => $"@r{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT id, role_id, label, max_uses, used_count, created_at, expires_at, revoked_at, capability, token_sealed, aim, {(Schema.PersonalLinksKnown ? "learn_only" : "CAST(0 AS bit)")}
                FROM app.invitation
                WHERE purpose = N'area-link' AND created_by_role_id IN ({names})
                ORDER BY created_at DESC;
                """, connection);
            for (var i = 0; i < led.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", led[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                rows.Add((reader.GetGuid(0), reader.GetGuid(1), reader.IsDBNull(2) ? null : reader.GetString(2),
                    reader.GetInt32(3), reader.GetInt32(4), reader.GetDateTimeOffset(5), reader.GetDateTimeOffset(6),
                    reader.IsDBNull(7) ? null : reader.GetDateTimeOffset(7), reader.IsDBNull(8) ? null : reader.GetString(8),
                    reader.IsDBNull(9) ? null : (byte[])reader[9], reader.IsDBNull(10) ? null : reader.GetString(10), reader.GetBoolean(11)));
            }
        }

        var asking = await Entry.LinksThatAskAsync(connection, rows.Select(r => r.Id).ToList(), ctx.RequestAborted);
        var first = rows.Where(r => asking.Contains(r.Id)).Select(r => r.Role).ToList();
        var account = await EntryGate.NeedAccountAsync(connection, null, first, ctx.RequestAborted);
        /* As the page of the link has it (ShowInviteAsync): made while the group was in another one, and that is over. No questions, but still an account. */
        var questions = await EntryGate.AskingAsync(connection, null, first, soon: true, ctx.RequestAborted);
        account.UnionWith(rows.Where(r => asking.Contains(r.Id) && r.Revoked is null && r.Expires > DateTimeOffset.UtcNow && !questions.ContainsKey(r.Role)).Select(r => r.Role));
        /* 0170 — which of the links still open a group that asks by now: all of them in one go. */
        var alive = rows.Where(r => r.Revoked is null && r.Expires > DateTimeOffset.UtcNow && !asking.Contains(r.Id)).Select(r => r.Role).ToList();
        var could = await EntryGate.AskingAsync(connection, null, alive, soon: false, ctx.RequestAborted);

        var invites = new List<object>();
        foreach (var row in rows)
        {
            var redeemed = new List<object>();
            await using (var cmd = new SqlCommand($"""
                SELECT r.role_id, r.redeemed_at,
                       CASE WHEN EXISTS (SELECT 1 FROM app.role_edge e WHERE e.from_role_id = r.role_id AND e.to_role_id = @role
                                          AND {RoleEdges.Live("e")}) THEN 1 ELSE 0 END
                FROM app.invitation_redemption r WHERE r.invitation_id = @id ORDER BY r.redeemed_at;
                """, connection))
            {
                cmd.Parameters.AddWithValue("@id", row.Id);
                cmd.Parameters.AddWithValue("@role", row.Role);
                await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
                while (await reader.ReadAsync(ctx.RequestAborted))
                {
                    redeemed.Add(new { roleId = Ids.ToText(reader.GetGuid(0)), at = reader.GetDateTimeOffset(1), active = reader.GetInt32(2) == 1 });
                }
            }

            invites.Add(new
            {
                invitationId = Ids.ToText(row.Id),
                roleId = Ids.ToText(row.Role),
                label = row.Label,
                capability = row.Capability,
                maxUses = row.Max >= MaxInviteUses ? (int?)null : row.Max,
                used = row.Used,
                createdAt = row.Created,
                expiresAt = row.Expires,
                revokedAt = row.Revoked,
                tokenSealed = row.TokenSealed is null ? null : Base64Url.Encode(row.TokenSealed),
                aim = row.Aim,
                /* 0171 — a class code whose places are only for learning. */
                learnOnly = row.Learn,
                areas = await AreasOfRoleAsync(connection, row.Role, ctx.RequestAborted),

                /* 0091 — die Rollen, die der Link gibt (ihre Namen öffnet der Browser). Leer: ein Link der alten Art, direkt zu Bereichen. */
                roles = await HeldRoleIdsAsync(connection, row.Role, ctx.RequestAborted),
                redeemed,
                /* 0170: true: the questions of the group come first. false: it could ask, but was sent out before and still opens the group at once. */
                account = account.Contains(row.Role),
                asks = account.Contains(row.Role) ? null : asking.Contains(row.Id) ? true
                    : row.Revoked is null && row.Expires > DateTimeOffset.UtcNow && could.GetValueOrDefault(row.Role) is { Count: 1 } ? false : (bool?)null
            });
        }

        /* 0171 — `learnOnly`: codes can be marked as only for learning. */
        await ctx.Response.WriteAsJsonAsync(new { invites, learnOnly = Schema.PersonalLinksKnown });
    }

    private static string? InviteState(int max, int used, DateTimeOffset expires, DateTimeOffset? revoked, DateTimeOffset now) =>
        revoked is not null ? "revoked" : expires <= now ? "expired" : used >= max ? "used" : null;

    /// <summary>Was ein Link gibt — ohne Konto lesbar. Die versiegelten Schlüssel nützen nur dem, der den Link hat.</summary>
    private static async Task ShowInviteAsync(HttpContext ctx, Db db, string lookup)
    {
        if (!Base64Url.TryDecode(lookup, out var hash) || hash.Length != 32)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego linku nie ma.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var learnOnly = false;
        await using var cmd = new SqlCommand($"""
            SELECT i.id, i.role_id, i.sealed_role_key, i.label, i.max_uses, i.used_count, i.expires_at,
                   CASE WHEN r.revoked_at IS NOT NULL THEN COALESCE(i.revoked_at, r.revoked_at) ELSE i.revoked_at END,
                   i.capability, i.edge_kind, i.aim, {(Schema.PersonalLinksKnown ? "i.learn_only" : "CAST(0 AS bit)")}
            FROM app.invitation i JOIN app.role r ON r.id = i.role_id
            WHERE i.token_sha256 = @token AND i.purpose = N'area-link';
            """, connection);
        cmd.Parameters.AddWithValue("@token", hash);

        (Guid Id, Guid Role, byte[] Sealed, string? Label, int Max, int Used, DateTimeOffset Expires, DateTimeOffset? Revoked, string? Capability, string? EdgeKind, string? Aim)? row = null;
        await using (var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted))
        {
            if (await reader.ReadAsync(ctx.RequestAborted))
            {
                row = (reader.GetGuid(0), reader.GetGuid(1), (byte[])reader[2], reader.IsDBNull(3) ? null : reader.GetString(3),
                    reader.GetInt32(4), reader.GetInt32(5), reader.GetDateTimeOffset(6),
                    reader.IsDBNull(7) ? null : reader.GetDateTimeOffset(7), reader.IsDBNull(8) ? null : reader.GetString(8),
                    reader.IsDBNull(9) ? null : reader.GetString(9), reader.IsDBNull(10) ? null : reader.GetString(10));
                learnOnly = reader.GetBoolean(11);
            }
        }

        if (row is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiego linku nie ma."); return; }

        /* 0130 — ein nach einer Meldung gesperrter Link zeigt nichts mehr. */
        if (await Takedowns.IsBlockedAsync(connection, "link", row.Value.Id, ctx.RequestAborted))
        {
            await Takedowns.BlockedResponse(ctx);
            return;
        }

        var r = row.Value;
        /* 0170: the group whose questions come first (#/moje/<id>/wejscie). A link from before opens the group as it did; into an account it leads through them too. */
        var asks = await EntryGate.AskingAsync(connection, null, r.Role, soon: true, ctx.RequestAborted);
        var closed = await Entry.LinksThatAskAsync(connection, [r.Id], ctx.RequestAborted) is { Count: > 0 };
        var held = await HeldRoleIdsAsync(connection, r.Role, ctx.RequestAborted);
        /* Whoever takes it leads a group that is in another one, and is there too: read before taking it. Said to somebody who is signed in, and never which group. */
        var along = await Auth.WhoAsync(ctx, db) is not null && (await EntryGate.NeedAccountAsync(connection, null, [r.Role], ctx.RequestAborted, there: true)).Count > 0;
        await ctx.Response.WriteAsJsonAsync(new
        {
            invitationId = Ids.ToText(r.Id),
            roleId = Ids.ToText(r.Role),
            label = r.Label,
            capability = r.Capability,
            edgeKind = r.EdgeKind ?? HoldsEdge,
            state = InviteState(r.Max, r.Used, r.Expires, r.Revoked, DateTimeOffset.UtcNow),
            once = r.Max == 1,
            expiresAt = r.Expires,
            sealedRoleKey = Base64Url.Encode(r.Sealed),
            aim = r.Aim,
            /* 0171 — whoever comes in with it without an account gets a place only for learning. */
            learnOnly,
            learns = await Library.LearnsWithAsync(connection, r.Role, r.Aim, ctx.RequestAborted),
            areas = await AreasOfRoleAsync(connection, r.Role, ctx.RequestAborted, await Entry.WhereTheyAreAsync(connection, [.. held.Select(Guid.Parse)], ctx.RequestAborted)),
            roles = held,
            /* It opens nothing by itself, and nobody asks anything: it is for somebody with an account (EntryGate.NeedAccountAsync). */
            account = closed && asks.Count == 0,
            along,
            entry = asks.Count == 0 ? null : new
            {
                areaId = Ids.ToText(asks[0]),
                described = (await Entry.StateAsync(connection, asks[0], ctx.RequestAborted))?.Version > 0,
                /* Does it open nothing before that? */
                first = closed
            }
        });
    }

    /// <summary>Wohin ein Link führt — ändern darf es, wer ihn angelegt hat. Der Link selbst bleibt gültig; nur neu verschickte Adressen tragen das neue Ziel.</summary>
    private static async Task AimInviteAsync(HttpContext ctx, Db db, Guid id, AimRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var (aim, error) = HeldLinks.NormaliseAim(body.Aim);
        if (error is not null) { await Fail(ctx, StatusCodes.Status400BadRequest, error); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var led = await LedAsync(connection, who.Value.AccountId, ctx.RequestAborted);

        Guid by = Guid.Empty;
        await using (var cmd = new SqlCommand("SELECT created_by_role_id FROM app.invitation WHERE id = @id AND purpose = N'area-link';", connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            if (await cmd.ExecuteScalarAsync(ctx.RequestAborted) is Guid found) by = found;
        }
        if (by == Guid.Empty || !led.Contains(by)) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiego linku nie ma."); return; }

        await using (var cmd = new SqlCommand("UPDATE app.invitation SET aim = @aim WHERE id = @id;", connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.Add("@aim", System.Data.SqlDbType.NVarChar, HeldLinks.MaxAim).Value = (object?)aim ?? DBNull.Value;
            await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        await ctx.Response.WriteAsJsonAsync(new { invitationId = Ids.ToText(id), aim });
    }

    /// <summary>
    /// DIE SCHLÜSSEL DER LINKS IN DIESEM BROWSER (0073) — ohne Konto. Für jeden
    /// Beweis, dessen Link gilt: die versiegelten Rollenschlüssel (aufzumachen
    /// nur mit T), der versiegelte private Verpackungsschlüssel der Linkrolle
    /// und ihre Zuteilungen der Bereichsepochen. Daraus baut der Browser die
    /// Schlüssel, mit denen er Kalender und Seiten dieser Bereiche öffnet.
    /// </summary>
    private static async Task HeldKeysAsync(HttpContext ctx, Db db, HeldRequest body)
    {
        var proofs = (body.Proofs ?? [])
            .Select(p => Base64Url.TryDecode(p, out var bytes) && bytes.Length == 32 ? bytes : null)
            .Where(p => p is not null).Select(p => p!).Take(HeldLinks.Max).ToList();

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var held = await HeldLinks.ValidAsync(connection, proofs, ctx.RequestAborted, learning: true);
        var links = new List<object>();

        foreach (var link in held)
        {
            string? label = null, capability = null, aim = null;
            byte[]? sealedKey = null, wrapPrivate = null;
            DateTimeOffset expires = default;
            await using (var cmd = new SqlCommand("""
                SELECT i.label, i.capability, i.aim, i.sealed_role_key, i.expires_at, r.wrap_private_sealed
                FROM app.invitation i JOIN app.role r ON r.id = i.role_id WHERE i.id = @id;
                """, connection))
            {
                cmd.Parameters.AddWithValue("@id", link.InvitationId);
                await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
                if (!await reader.ReadAsync(ctx.RequestAborted)) continue;
                label = reader.IsDBNull(0) ? null : reader.GetString(0);
                capability = reader.IsDBNull(1) ? null : reader.GetString(1);
                aim = reader.IsDBNull(2) ? null : reader.GetString(2);
                sealedKey = (byte[])reader[3];
                expires = reader.GetDateTimeOffset(4);
                wrapPrivate = reader.IsDBNull(5) ? null : (byte[])reader[5];
            }

            var grants = new List<object>();
            await using (var cmd = new SqlCommand("""
                SELECT key_ref, key_epoch, sealed_blob, sealed_held FROM app.key_grant
                WHERE key_kind = N'epoch' AND destroyed_at IS NULL AND key_epoch IS NOT NULL AND role_id = @role
                ORDER BY key_ref, key_epoch;
                """, connection))
            {
                cmd.Parameters.AddWithValue("@role", link.RoleId);
                await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
                while (await reader.ReadAsync(ctx.RequestAborted))
                {
                    grants.Add(new
                    {
                        areaId = Ids.ToText(reader.GetGuid(0)), epoch = reader.GetInt32(1),
                        sealedBlob = reader.IsDBNull(2) ? null : Base64Url.Encode((byte[])reader[2]),
                        sealedHeld = reader.IsDBNull(3) ? null : Base64Url.Encode((byte[])reader[3])
                    });
                }
            }

            links.Add(new
            {
                lookup = Base64Url.Encode(link.Lookup),
                invitationId = Ids.ToText(link.InvitationId),
                roleId = Ids.ToText(link.RoleId),
                label,
                capability,
                aim,
                expiresAt = expires,
                sealedRoleKey = Base64Url.Encode(sealedKey!),
                wrapPrivateSealed = wrapPrivate is null ? null : Base64Url.Encode(wrapPrivate),
                learnOnly = link.LearnOnly,
                areas = await AreasOfRoleAsync(connection, link.RoleId, ctx.RequestAborted),
                grants,

                /*
                 * 0091 — DER WEG ZU DEN ROLLEN, DIE DER LINK GIBT: ihre Hüllen, wer sie
                 * hält, ihre Epochen. Aufzumachen mit dem Schlüssel der Linkrolle,
                 * also nur mit T.
                 */
                bundle = await RoleBundle.BuildAsync(connection, [link.RoleId], ctx.RequestAborted, dates: !link.LearnOnly)
            });
        }

        /* 0170 — and the ones that open nothing yet: which group they lead to, whose questions come first. No keys. */
        var asking = new List<object>();
        foreach (var link in await HeldLinks.AskingAsync(connection, proofs, ctx.RequestAborted))
            if (await EntryGate.AskingAsync(connection, null, link.RoleId, soon: true, ctx.RequestAborted) is { Count: > 0 } groups)
                asking.Add(new { lookup = Base64Url.Encode(link.Lookup), areaId = Ids.ToText(groups[0]) });

        await ctx.Response.WriteAsJsonAsync(new { links, asking });
    }

    /// <summary>
    /// DEN LINK EINLÖSEN: die eigene Person an die Linkrolle hängen.
    ///
    /// <para>
    /// Der Beweis (<c>proof</c>) zeigt, dass der Browser das Geheimnis kennt —
    /// ohne es preiszugeben. Kante und Zuteilungen kommen fertig aus dem
    /// Browser; hier wird geprüft, dass die Kante von der Person unterschrieben
    /// ist, dass kein Kreis entsteht, und dass der Link noch gilt — alles in
    /// EINER Transaktion, damit ein einmaliger Link nicht zweimal aufgeht.
    /// </para>
    /// </summary>
    private static async Task RedeemInviteAsync(HttpContext ctx, Db db, Push push, RedeemRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (ReadRedeem(body, out var step) is { } wrong) { await Fail(ctx, StatusCodes.Status400BadRequest, wrong); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var person = await PersonRoleAsync(connection, null, who.Value.AccountId, ctx.RequestAborted);
        if (person is null) { await Fail(ctx, StatusCodes.Status403Forbidden, "Nie masz jeszcze roli osobistej."); return; }

        /* Which role a link gives never changes; read before the transaction, which starts with the lock and holds on to every row it reads. */
        var asked = await LinkRoleAsync(connection, null, step!.Lookup, ctx.RequestAborted);
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ctx.RequestAborted);

        /* 0170 — a link that leads to the questions of a group first gives nothing here; neither does an older one into a group that asks. */
        var gate = asked is { } linkRole ? await EntryGate.WatchAsync(connection, tx, null, [linkRole], ctx.RequestAborted) : null;

        var done = await RedeemOfAsync(connection, tx, who.Value.AccountId, person.Value, step, ctx.RequestAborted);
        if (await ContactRules.RefusedAsync(ctx, done.Rule)) return;
        if (done.Error is not null)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, done.Status, done.Error);
            return;
        }
        if (await Entry.LinksThatAskAsync(connection, [done.Id], ctx.RequestAborted, tx) is { Count: > 0 }
            && await EntryGate.AskingAsync(connection, tx, done.Role, soon: true, ctx.RequestAborted) is { Count: > 0 })
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await EntryGate.Needs.WriteAsync(ctx);
            return;
        }
        if (await EntryGate.RefusedAsync(ctx, gate, tx)) return;

        await tx.CommitAsync(ctx.RequestAborted);
        push.Link(done.Id, who.Value.AccountId);
        await ctx.Response.WriteAsJsonAsync(new { roleId = Ids.ToText(done.Role), areas = await AreasOfRoleAsync(connection, done.Role, ctx.RequestAborted) });
    }

    /// <summary>What putting a link into an account takes, read and measured.</summary>
    internal sealed record RedeemStep(byte[] Lookup, Guid Holder, Guid Edge, DateTimeOffset CreatedAt, byte[] Signature, byte[] Grant, byte[]? SignGrant);

    /// <summary>Was an einem Einlösen selbst nicht stimmt (alles 400) — oder <c>null</c>.</summary>
    internal static string? ReadRedeem(RedeemRequest body, out RedeemStep? step)
    {
        step = null;
        if (!Base64Url.TryDecode(body.Proof, out var proof) || proof.Length != 32
            || !Guid.TryParse(body.HolderRoleId, out var holderId) || body.Edge is null || !Guid.TryParse(body.Edge.Id, out var edgeId))
            return "Nieczytelny link albo podpis.";

        if (BlobsError((body.GrantSealedBlob, "grantSealedBlob"), (body.Edge.Signature, "signature")) is { } blobs) return blobs;

        var createdAt = DateTimeOffset.FromUnixTimeSeconds(body.Edge.CreatedAt);
        if (!IsFresh(createdAt)) return "Data podpisu nie zgadza się z zegarem.";

        step = new RedeemStep(SHA256.HashData(proof), holderId, edgeId, createdAt, Base64Url.Decode(body.Edge.Signature), Base64Url.Decode(body.GrantSealedBlob!),
            !string.IsNullOrWhiteSpace(body.SignGrantSealedBlob) && Base64Url.TryDecode(body.SignGrantSealedBlob, out var sign) ? sign : null);
        return null;
    }

    /// <summary>The role a link gives, whether the link is still valid or not. <c>null</c>: there is no such link.</summary>
    internal static async Task<Guid?> LinkRoleAsync(SqlConnection connection, SqlTransaction? tx, byte[] lookup, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT role_id FROM app.invitation WHERE token_sha256 = @token AND purpose = N'area-link';", connection, tx);
        cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = lookup;
        return await cmd.ExecuteScalarAsync(ct) as Guid?;
    }

    internal sealed record Redeemed(int Status, string? Error, Guid Id = default, Guid Role = default, string EdgeKind = HoldsEdge, string Capability = "read",
        ContactRules.Standing Rule = default, string? Code = null);

    private static string? EndedWords(string? state) => state switch
    {
        null => null,
        "revoked" => "Ten link został wycofany.",
        "expired" => "Ten link wygasł.",
        _ => "Ten link został już wykorzystany."
    };

    /// <summary>Why this link gives nothing any more — <c>null</c>: it does, or there is none. Read only; <see cref="UseLinkAsync"/> decides.</summary>
    internal static async Task<string?> LinkEndedAsync(SqlConnection connection, SqlTransaction tx, byte[] lookup, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT max_uses, used_count, expires_at, revoked_at FROM app.invitation WHERE token_sha256 = @token AND purpose = N'area-link';", connection, tx);
        cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = lookup;
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct)
            ? EndedWords(InviteState(reader.GetInt32(0), reader.GetInt32(1), reader.GetDateTimeOffset(2), reader.IsDBNull(3) ? null : reader.GetDateTimeOffset(3), DateTimeOffset.UtcNow)) : null;
    }

    /// <summary>
    /// The link, held until the end of the transaction, and one use of it counted. Counted for a personal link too (0170): "for one person"
    /// means one person, with an account or without.
    /// </summary>
    internal static async Task<Redeemed> UseLinkAsync(SqlConnection connection, SqlTransaction tx, byte[] lookup, CancellationToken ct, bool place = true)
    {
        (Guid Id, Guid Role, int Max, int Used, DateTimeOffset Expires, DateTimeOffset? Revoked, string EdgeKind, string Capability, bool RoleGone, int Places)? invite = null;
        await using (var cmd = new SqlCommand($"""
            SELECT i.id, i.role_id, i.max_uses, i.used_count, i.expires_at, i.revoked_at, COALESCE(i.edge_kind, N'holds'), COALESCE(i.capability, N'read'),
                   CASE WHEN r.revoked_at IS NULL AND NOT {Takedowns.Exists("link", "i.id")} THEN 0 ELSE 1 END, (SELECT COUNT(*) FROM app.access a WHERE a.invitation_id = i.id)
            FROM app.invitation i WITH (UPDLOCK, HOLDLOCK) JOIN app.role r ON r.id = i.role_id WHERE i.token_sha256 = @token AND i.purpose = N'area-link';
            """, connection, tx))
        {
            cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = lookup;
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                invite = (reader.GetGuid(0), reader.GetGuid(1), reader.GetInt32(2), reader.GetInt32(3), reader.GetDateTimeOffset(4),
                    reader.IsDBNull(5) ? null : reader.GetDateTimeOffset(5), reader.GetString(6), reader.GetString(7), reader.GetInt32(8) == 1, reader.GetInt32(9));
            }
        }

        if (invite is not { } inv) return new(StatusCodes.Status404NotFound, "Takiego linku nie ma.");
        if (EndedWords(InviteState(inv.Max, inv.Used, inv.Expires, inv.Revoked, DateTimeOffset.UtcNow)) is { } ended) return new(StatusCodes.Status410Gone, ended);
        /* Die Linkrolle selbst zurückgenommen (im Rollengraphen) — dann gilt auch der Link nicht mehr; und auch der nach einer Meldung gesperrte (0130) nicht. */
        if (inv.RoleGone) return new(StatusCodes.Status410Gone, "Ten link został wycofany.");
        if (place && inv.Places >= Chat.MaxLinkPersons) return new(StatusCodes.Status429TooManyRequests, "Przez ten link przedstawiło się już zbyt wiele osób.");

        await using (var used = new SqlCommand("UPDATE app.invitation SET used_count = used_count + 1 WHERE id = @id;", connection, tx))
        {
            used.Parameters.AddWithValue("@id", inv.Id);
            await used.ExecuteNonQueryAsync(ct);
        }
        return new(StatusCodes.Status200OK, null, inv.Id, inv.Role, inv.EdgeKind, inv.Capability);
    }

    /// <summary>
    /// The core of <see cref="RedeemInviteAsync"/>, in the transaction of the caller, who rolls back when there is an <c>Error</c> or a
    /// <c>Rule</c>. Entering a described group takes the same step together with the answers (<c>Entry.EnterOfAsync</c>).
    /// <paramref name="group"/>: a whole group enters, and the holder is the role of those who lead it, looked at by the caller (Entry.Group.cs).
    /// <paramref name="each"/>: whether the link was taken already is asked of the person, not of the whole account.
    /// </summary>
    internal static async Task<Redeemed> RedeemOfAsync(
        SqlConnection connection, SqlTransaction tx, Guid account, Guid person, RedeemStep step, CancellationToken ct, bool each = false, bool group = false)
    {
        var holderId = step.Holder;
        var inv = await UseLinkAsync(connection, tx, step.Lookup, ct, place: false);
        if (inv.Error is not null) return inv;

        var (roles, edges) = await GraphAsync(connection, tx, ct);

        /* 2026-12-25 — auch ein älterer Link öffnet „Tylko ja" nicht: erreicht seine Rolle inzwischen eine Person mit eigenem Bereich, gilt er nicht. */
        if (await Area.ReachesPersonalAsync(connection, tx, inv.Role, ct)) return new(StatusCodes.Status409Conflict, Area.PersonalStaysPersonal);

        var links = Held(edges);
        var reachable = RoleGraph.Reachable(person, links);
        var holder = roles.FirstOrDefault(r => r.Id == holderId);

        if (holder is null || !reachable.Contains(holderId) || holderId == person || (group ? holder.Kind is "person" or "account" : holder.Kind != "person"))
            return new(StatusCodes.Status403Forbidden, "Link przyjmuje Twoja osoba — nie konto ani cudza rola.");

        if ((each ? RoleGraph.Reachable(holderId, links) : reachable).Contains(inv.Role)) return new(StatusCodes.Status409Conflict, "Ten dostęp już masz.", Code: "have");

        if (RoleGraph.WouldCreateCycle(holderId, inv.Role, links)
            || !VerifyEdge(holder.SignPublic, step.Edge, holderId, inv.Role, holderId, step.CreatedAt, step.Signature, inv.EdgeKind))
            return new(StatusCodes.Status400BadRequest, "Podpis dołączenia się nie zgadza.");

        /* 0170 — an invitation from a person a rule stands with (Chat/ContactRules.cs). */
        var rule = await ContactRules.LinkAsync(connection, tx, inv.Id, account, ct, hold: true);
        if (rule.Any) return new(StatusCodes.Status409Conflict, null, inv.Id, inv.Role, Rule: rule);

        await InsertEdgeAsync(connection, tx, step.Edge, holderId, inv.Role, holderId, step.CreatedAt, step.Signature, inv.EdgeKind, ct);
        await InsertGrantAsync(connection, tx, holderId, inv.Role, step.Grant, holderId, ct);
        /*
         * DEN SIGNIERSCHLÜSSEL NUR BEI „ZARZĄDZANIE": wer verwalten soll, muss im
         * Namen der Linkrolle Zertifikate ausstellen. Wer liest oder schreibt,
         * braucht ihn nicht — und ohne ihn kann er die Rolle nicht weitergeben.
         */
        if (step.SignGrant is not null && inv.EdgeKind == HoldsEdge && inv.Capability == "admin" && await LeadsAsync(connection, tx, inv.Role, ct))
        {
            await InsertGrantAsync(connection, tx, holderId, inv.Role, step.SignGrant, holderId, ct, "role_sign");
        }

        /* The same person may come back by the same link after leaving: one line for each, with the last time. */
        await using (var used = new SqlCommand("""
            UPDATE app.invitation_redemption SET redeemed_at = @now WHERE invitation_id = @id AND role_id = @holder;
            IF @@ROWCOUNT = 0 INSERT INTO app.invitation_redemption (invitation_id, role_id, redeemed_at) VALUES (@id, @holder, @now);
            """, connection, tx))
        {
            used.Parameters.AddWithValue("@id", inv.Id);
            used.Parameters.AddWithValue("@holder", holderId);
            used.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await used.ExecuteNonQueryAsync(ct);
        }
        return inv;
    }

    /// <summary>
    /// Einen Link zurückziehen. <c>dropMembers</c>: auch wer über ihn
    /// hereinkam, verliert den Zugang — die Kanten zur Linkrolle fallen, mit
    /// ihren Zuteilungen. (Was schon gelesen wurde, ist gelesen. Ab jetzt gibt der
    /// Dienst ihm nichts mehr heraus; einen neuen Schlüssel macht das NICHT: wer
    /// den alten behalten hat, hat ihn noch.)
    /// </summary>
    private static async Task RevokeInviteAsync(HttpContext ctx, Db db, Guid id, RevokeInviteRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var scope = await BeginActAsync(ctx, db);
        if (scope is null) return;
        var (connection, tx) = (scope.Connection, scope.Tx);

        Guid? role = null;
        await using (var cmd = new SqlCommand("SELECT role_id FROM app.invitation WHERE id = @id AND purpose = N'area-link';", connection, tx))
        {
            cmd.Parameters.AddWithValue("@id", id);
            if (await cmd.ExecuteScalarAsync(ctx.RequestAborted) is Guid found) role = found;
        }

        if (role is null)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego linku nie ma.");
            return;
        }

        /*
         * Zurückziehen darf, wer ihn angelegt hat — nicht, wer über ihn hereinkam (der führt die Linkrolle auch).
         * §14.2: bewiesen durch die Unterschrift, nicht durch Erreichen; und auch, wer eine Rolle führt, die der Link
         * gibt — er beendet einen Link, den jemand anderes aus SEINER Rolle machte.
         */
        if (!await ActAsync(ctx, scope, body.Act, "revoke-link", role.Value, ActSubject.RevokeInvite(id, body.DropMembers),
                await SignersForAsync(scope, ctx.RequestAborted, role.Value)))
        {
            return;
        }

        var now = DateTimeOffset.UtcNow;
        await using (var cmd = new SqlCommand("UPDATE app.invitation SET revoked_at = COALESCE(revoked_at, @now) WHERE id = @id;", connection, tx))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@now", now);
            await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        var dropped = 0;
        if (body.DropMembers)
        {
            /* 0095 — und die Personen, die sich über den Link vorgestellt haben (Plätze am Link). */
            await using var drop = new SqlCommand("""
                UPDATE app.access SET revoked_at = COALESCE(revoked_at, @now), status = N'revoked'
                 WHERE invitation_id = @id AND revoked_at IS NULL;
                UPDATE app.role_edge SET revoked_at = @now
                 WHERE to_role_id = @role AND revoked_at IS NULL
                   AND from_role_id IN (SELECT role_id FROM app.invitation_redemption WHERE invitation_id = @id);
                UPDATE app.key_grant SET destroyed_at = @now
                 WHERE key_ref = @role AND key_kind IN (N'role', N'role_sign') AND destroyed_at IS NULL
                   AND role_id IN (SELECT role_id FROM app.invitation_redemption WHERE invitation_id = @id);
                """, connection, tx);
            drop.Parameters.AddWithValue("@id", id);
            drop.Parameters.AddWithValue("@role", role.Value);
            drop.Parameters.AddWithValue("@now", now);
            dropped = await drop.ExecuteNonQueryAsync(ctx.RequestAborted);

            /* 0170 — and with them their entries in a described group. */
            var gone = new List<Guid>();
            await using (var who2 = new SqlCommand("""
                SELECT role_id FROM app.invitation_redemption WHERE invitation_id = @id UNION SELECT id FROM app.access WHERE invitation_id = @id;
                """, connection, tx))
            {
                who2.Parameters.AddWithValue("@id", id);
                await using var reader = await who2.ExecuteReaderAsync(ctx.RequestAborted);
                while (await reader.ReadAsync(ctx.RequestAborted)) gone.Add(reader.GetGuid(0));
            }
            await Entry.EndGoneAsync(connection, tx, gone, now, ctx.RequestAborted);
        }

        await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { invitationId = Ids.ToText(id), revoked = true, dropped = dropped > 0 });
    }
}
