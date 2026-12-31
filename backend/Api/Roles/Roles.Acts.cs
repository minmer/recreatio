using System.Security.Cryptography;
using System.Text.Json;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// §14.2 (PEOPLE-AND-GROUPS.md, Phase 0, P0.2) — NUR WER FÜHRT, ÄNDERT EINE ROLLE.
///
/// <para>
/// <b>Vorher genügte es, die Rolle zu erreichen.</b> Wer einen Link einlöste, der eine Rolle gibt, erreichte sie über
/// die Linkrolle — und durfte sie umbenennen, zurücknehmen, weitergeben oder den Link selbst aus ihr nehmen: ein
/// Schüler nahm so mit einem Aufruf alle, die über den Klassencode kamen, aus „Uczniowie" heraus. Jetzt trägt jede
/// Handlung eine Unterschrift mit dem SIGNIERSCHLÜSSEL der Rolle (<see cref="RoleActRecord"/>), und den hat nur, wer
/// sie führt (0034). Eine Zeile „hat den Schlüssel" ließe sich behaupten — eine Unterschrift nicht.
/// </para>
///
/// <para>
/// <b>Wer unterschreiben darf</b> (<see cref="SignersOf"/>):
/// </para>
/// <code>
///   eine Rolle X                 X selbst
///   eine Linkrolle L             wer den Link angelegt hat (created_by_role_id) und jede Rolle, die L hält —
///                                NICHT L selbst: wer einen Link „prowadzi" einlöste, hat L's Schlüssel auch
///   jemanden abnehmen (X, H)     die Unterzeichner von X ODER die von H — der Halter darf immer selbst gehen
/// </code>
///
/// <para>
/// <b>Und die Handlung wird aufbewahrt</b> (§15.2): mit der zweiten Unterschrift der Kontowurzel, die es tat, in
/// <c>app.change</c> (0148), in derselben Transaktion wie die Änderung. Dieselbe Unterschrift ein zweites Mal ist
/// eine Wiederholung und wird abgelehnt (<c>uq_change_record</c>).
/// </para>
/// </summary>
public static partial class Roles
{
    /// <summary>Wie der Browser sie schickt: im Körper als <c>act</c>, bei DELETE und GET im Kopf <see cref="ActHeader"/>.</summary>
    public sealed record RoleActProof(
        string? Act, string? RoleId, string? Subject, long At,
        string? SignerRoleId, string? Signature, string? ByRoleId, string? BySignature);

    /// <summary>Base64URL des JSON von <see cref="RoleActProof"/>.</summary>
    public const string ActHeader = "X-Role-Act";

    /// <summary>§14.2: eine Unterschrift zählt zehn Minuten — und nur einmal.</summary>
    public static readonly TimeSpan ActWindow = TimeSpan.FromMinutes(10);

    public static readonly string[] ActKinds =
    [
        "rename", "retype", "revoke", "add-holder", "drop-holder", "make-link", "revoke-link", "list",

        /* A5/A6 — eine Adresse übergeben, darunter öffnen, ein Alias, eine Domain, ein Bereich weniger im Publikum. */
        "address-open", "address-owner", "address-alias", "address-domain", "address-audience",

        /* 0169 — the page of an address into the bin and back (PageBin.cs). */
        "address-bin",

        /* A9 — Angaben einer GETEILTEN Rolle (nicht der eigenen Person) löschen, freigeben, zurückziehen. */
        "person-forget", "person-release", "person-withdraw"
    ];

    /// <summary>Was ein Browser von vorher bekommt: er unterschreibt nichts, und das soll er klar hören.</summary>
    public const string ActMissing =
        "Ta wersja aplikacji nie podpisuje zmian ról. Odśwież stronę i spróbuj jeszcze raz.";

    public const string ActNotLeader =
        "Tę zmianę może zrobić tylko ten, kto prowadzi tę rolę (albo ten, kto utworzył link).";

    private static readonly JsonSerializerOptions ActJson = new(JsonSerializerDefaults.Web);

    /* -- Die Teile, die keine Datenbank brauchen (Api.Tests: RoleActChecks) ----------------------------------- */

    /// <summary>Die Gegenstände der Handlungen — dieselben Zeichenketten baut <c>roleAct.ts</c>.</summary>
    public static class ActSubject
    {
        public static string Name(byte[] sealedName) => "name:" + Crypto.ToHex(SHA256.HashData(sealedName));
        public static string Kind(string kind) => "kind:" + kind;
        public const string Revoke = "revoke";
        public static string Add(Guid holder, string edgeKind, Guid edgeId) =>
            $"holder:{Ids.ToText(holder)}:{edgeKind}:{Ids.ToText(edgeId)}";
        public static string Drop(Guid holder, string? edgeKind) => $"holder:{Ids.ToText(holder)}:{edgeKind ?? "*"}";
        public static string Invite(Guid invitationId) => "invite:" + Ids.ToText(invitationId);
        public static string RevokeInvite(Guid invitationId, bool dropMembers) =>
            $"invite:{Ids.ToText(invitationId)}:{(dropMembers ? 1 : 0)}";
        public const string List = "holders";

        public static string AddressOpen(string path, Guid roleId) => $"open:{path}:{Ids.ToText(roleId)}";
        public static string AddressOwner(string path, Guid roleId) => $"owner:{path}:{Ids.ToText(roleId)}";
        public static string AddressAlias(string path, string target, Guid roleId) =>
            $"alias:{path}:{target}:{Ids.ToText(roleId)}";
        public static string AddressDomain(string path, string? host) => $"domain:{path}:{host ?? "-"}";

        public static string AddressBin(string path) => $"bin:{path}";
        public static string AddressBack(string path) => $"back:{path}";

        /// <summary>Die Bereiche NACH der Änderung, sortiert — so passt die Unterschrift genau zu dieser Liste.</summary>
        public static string AddressAudience(string path, IEnumerable<Guid> areas) =>
            $"audience:{path}:{string.Join(',', areas.Select(Ids.ToText).Order(StringComparer.Ordinal))}";

        public static string PersonForget(string field) => "forget:" + field;
        public static string PersonRelease(string field, Guid areaId, int epoch) =>
            $"release:{field}:{Ids.ToText(areaId)}:{epoch}";
        public static string PersonWithdraw(string field, Guid areaId) => $"withdraw:{field}:{Ids.ToText(areaId)}";
    }

    /// <summary>Die Handlung aus dem Kopf <see cref="ActHeader"/> — <c>null</c>, wenn keiner da oder er unlesbar ist.</summary>
    public static RoleActProof? ActOfHeader(HttpContext ctx) =>
        ctx.Request.Headers.TryGetValue(ActHeader, out var value) ? ActOfText(value.ToString()) : null;

    public static RoleActProof? ActOfText(string? text)
    {
        if (string.IsNullOrWhiteSpace(text) || !Base64Url.TryDecode(text.Trim(), out var bytes)) return null;
        try { return JsonSerializer.Deserialize<RoleActProof>(bytes, ActJson); }
        catch (JsonException) { return null; }
    }

    /// <summary>
    /// Passt die Handlung zu DIESER Anfrage? Art, Rolle und Gegenstand müssen genau die sein, die der Aufruf ändert,
    /// und die Zeit im Fenster. <c>null</c>: ja — dann liegen der Datensatz und beide Unterschriften in den Ausgaben.
    /// </summary>
    public static string? CheckAct(
        RoleActProof? proof, string act, Guid roleId, string subject, DateTimeOffset now,
        out RoleActRecord? record, out byte[] signature, out byte[] bySignature)
    {
        record = null;
        signature = [];
        bySignature = [];

        if (proof is null) return ActMissing;
        if (proof.Act != act || Array.IndexOf(ActKinds, act) < 0) return "Podpis dotyczy innej zmiany.";
        if (!Guid.TryParse(proof.RoleId, out var role) || role != roleId) return "Podpis dotyczy innej roli.";
        if (proof.Subject != subject) return "Podpis dotyczy czegoś innego niż ta zmiana.";
        if (!Guid.TryParse(proof.SignerRoleId, out var signer) || !Guid.TryParse(proof.ByRoleId, out var by))
            return "Nieczytelny podpis zmiany.";
        if (!Base64Url.TryDecode(proof.Signature, out signature) || signature.Length is < 64 or > 1024
            || !Base64Url.TryDecode(proof.BySignature, out bySignature) || bySignature.Length is < 64 or > 1024)
            return "Nieczytelny podpis zmiany.";

        var at = DateTimeOffset.FromUnixTimeSeconds(Math.Clamp(proof.At, 0, 253402300799));
        if (at > now + ActWindow || at < now - ActWindow) return "Podpis zmiany jest za stary albo zegar się nie zgadza.";

        record = new RoleActRecord
        {
            Act = act, RoleId = roleId, Subject = subject, At = proof.At, SignerRoleId = signer, ByRoleId = by
        };
        return null;
    }

    /// <summary>
    /// Wer für eine Rolle unterschreiben darf. <paramref name="linkCreators"/>: je Linkrolle, wer den Link angelegt
    /// hat; <paramref name="held"/>: die führenden Kanten.
    /// </summary>
    public static HashSet<Guid> SignersOf(
        Guid roleId, ILookup<Guid, Guid> linkCreators, IEnumerable<RoleGraph.Edge> held)
    {
        if (!linkCreators.Contains(roleId)) return [roleId];

        var signers = new HashSet<Guid>(linkCreators[roleId]);
        foreach (var edge in held)
        {
            if (edge.From == roleId) signers.Add(edge.To);
        }
        signers.Remove(roleId);
        return signers;
    }

    /// <summary>Glied der Kette: SHA-256(vorher ‖ dieser Datensatz); am Anfang 32 Nullbytes.</summary>
    public static byte[] ChainOf(byte[]? previous, byte[] recordSha256)
    {
        var both = new byte[64];
        (previous ?? new byte[32]).CopyTo(both, 0);
        recordSha256.CopyTo(both, 32);
        return SHA256.HashData(both);
    }

    /* -- Mit Datenbank ----------------------------------------------------------------------------------------- */

    /// <summary>Alles, was eine Handlung braucht, in EINER Transaktion: Person, Graph, was sie erreicht.</summary>
    private sealed class ActScope : IAsyncDisposable
    {
        public required SqlConnection Connection { get; init; }
        public required SqlTransaction Tx { get; init; }
        public required Guid Person { get; init; }
        public required List<RoleRow> Roles { get; init; }
        public required List<EdgeRow> Edges { get; init; }
        public required HashSet<Guid> Reachable { get; init; }

        public async ValueTask DisposeAsync()
        {
            await Tx.DisposeAsync();
            await Connection.DisposeAsync();
        }
    }

    internal sealed record VerifiedAct(RoleActRecord Record, byte[] RoleSignature, byte[] BySignature);

    /// <summary><c>null</c>: die Antwort ist schon geschrieben (nicht angemeldet, keine Person).</summary>
    /// <param name="ties">
    /// This act ties one role to another. Then the lock is taken also while no group describes its entry: two such acts at the same moment
    /// would each look for a ring in a graph that does not show the other one, and together make it.
    /// </param>
    private static async Task<ActScope?> BeginActAsync(HttpContext ctx, Db db, bool ties = false)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return null; }

        var connection = await db.OpenAsync(ctx.RequestAborted);
        var person = await PersonRoleAsync(connection, null, who.Value.AccountId, ctx.RequestAborted);
        if (person is null)
        {
            await connection.DisposeAsync();
            await Fail(ctx, StatusCodes.Status403Forbidden, "Nie masz jeszcze roli osobistej.");
            return null;
        }

        var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        /* 0170 — before the graph is read: from here on nobody else gives access to anything (EntryGate). */
        await EntryGate.LockAsync(connection, tx, ctx.RequestAborted, always: ties);
        var (roles, edges) = await GraphAsync(connection, tx, ctx.RequestAborted);
        return new ActScope
        {
            Connection = connection, Tx = tx, Person = person.Value, Roles = roles, Edges = edges,
            Reachable = RoleGraph.Reachable(person.Value, Held(edges))
        };
    }

    /// <summary>Je Linkrolle, wer den Link angelegt hat — alle Links, wie <see cref="GraphAsync"/> alle Rollen liest.</summary>
    internal static async Task<ILookup<Guid, Guid>> LinkCreatorsAsync(
        SqlConnection connection, SqlTransaction? tx, CancellationToken ct)
    {
        var pairs = new List<(Guid Role, Guid By)>();
        await using var cmd = new SqlCommand(
            "SELECT DISTINCT role_id, created_by_role_id FROM app.invitation WHERE purpose = N'area-link';",
            connection, tx);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) pairs.Add((reader.GetGuid(0), reader.GetGuid(1)));
        return pairs.ToLookup(p => p.Role, p => p.By);
    }

    private static async Task<HashSet<Guid>> SignersForAsync(ActScope scope, CancellationToken ct, params Guid[] roleIds)
    {
        var creators = await LinkCreatorsAsync(scope.Connection, scope.Tx, ct);
        var held = Held(scope.Edges);
        var all = new HashSet<Guid>();
        foreach (var id in roleIds) all.UnionWith(SignersOf(id, creators, held));
        return all;
    }

    /// <summary>
    /// Die Handlung prüfen: passt sie zur Anfrage, darf ihr Unterzeichner das, erreicht der Aufrufer ihn, ist
    /// <c>by</c> die eigene Kontowurzel — und stimmen beide Unterschriften. <c>null</c>: abgelehnt, Antwort geschrieben.
    /// </summary>
    private static async Task<VerifiedAct?> VerifyActAsync(
        HttpContext ctx, ActScope scope, RoleActProof? proof, string act, Guid roleId, string subject,
        IReadOnlySet<Guid> allowed)
    {
        var wrong = CheckSignedAct(proof, act, roleId, subject, DateTimeOffset.UtcNow, scope.Person, allowed,
            scope.Reachable, scope.Roles, out var status, out var verified);
        if (wrong is not null)
        {
            await Fail(ctx, status, wrong);
            return null;
        }
        return verified;
    }

    /// <summary>
    /// Dasselbe ohne Antwort: <c>null</c> und die geprüfte Handlung — sonst Status und Fehler. <paramref name="roles"/>
    /// liefert die öffentlichen Schlüssel; bei der Gruppe in einem Zug (Groups.cs) samt den Rollen, die erst entstehen.
    /// </summary>
    internal static string? CheckSignedAct(
        RoleActProof? proof, string act, Guid roleId, string subject, DateTimeOffset now, Guid person,
        IReadOnlySet<Guid> allowed, IReadOnlySet<Guid> reachable, IEnumerable<RoleRow> roles,
        out int status, out VerifiedAct? verified)
    {
        verified = null;
        status = StatusCodes.Status400BadRequest;

        var wrong = CheckAct(proof, act, roleId, subject, now, out var record, out var signature, out var bySignature);
        if (wrong is not null) return wrong;

        status = StatusCodes.Status403Forbidden;
        if (record!.ByRoleId != person) return "Podpis osoby nie należy do tego konta.";
        if (!allowed.Contains(record.SignerRoleId) || !reachable.Contains(record.SignerRoleId)) return ActNotLeader;

        status = StatusCodes.Status400BadRequest;
        var signer = roles.FirstOrDefault(r => r.Id == record.SignerRoleId);
        var root = roles.FirstOrDefault(r => r.Id == person);
        if (signer is null || root is null
            || !VerifyAct(signer.SignPublic, record, signature) || !VerifyAct(root.SignPublic, record, bySignature))
            return "Podpis zmiany się nie zgadza.";

        verified = new VerifiedAct(record, signature, bySignature);
        return null;
    }

    internal static bool VerifyAct(byte[] spki, RoleActRecord record, byte[] signature)
    {
        try
        {
            using var rsa = RSA.Create();
            rsa.ImportSubjectPublicKeyInfo(spki, out _);
            return record.Verify(rsa, signature);
        }
        catch (CryptographicException)
        {
            return false;
        }
    }

    /// <summary>
    /// Die Handlung in die Kette der Rolle schreiben — VOR der Änderung, in ihrer Transaktion. <c>false</c>: dieselbe
    /// Unterschrift lag schon da (oder jemand schrieb im selben Augenblick an dieselbe Rolle); die Antwort ist
    /// geschrieben, der Aufrufer rollt zurück.
    /// </summary>
    private static async Task<bool> RecordActAsync(HttpContext ctx, ActScope scope, VerifiedAct act, Guid thingId)
    {
        if (await WriteActAsync(scope.Connection, scope.Tx, act, thingId, ctx.RequestAborted)) return true;
        await Fail(ctx, StatusCodes.Status409Conflict, ActRepeated);
        return false;
    }

    internal const string ActRepeated = "Ta zmiana już była zapisana — spróbuj jeszcze raz.";

    /// <summary>Die Handlung in die Kette schreiben. <c>false</c>: dieselbe Unterschrift lag schon da.</summary>
    internal static async Task<bool> WriteActAsync(
        SqlConnection connection, SqlTransaction tx, VerifiedAct act, Guid thingId, CancellationToken ct)
    {
        var bytes = act.Record.Bytes();
        var hash = SHA256.HashData(bytes);

        var seq = 1;
        byte[]? previous = null;
        await using (var last = new SqlCommand("""
            SELECT TOP 1 seq, chain_sha256 FROM app.change WITH (UPDLOCK, HOLDLOCK)
            WHERE thing_kind = N'role' AND thing_id = @id ORDER BY seq DESC;
            """, connection, tx))
        {
            last.Parameters.AddWithValue("@id", thingId);
            await using var reader = await last.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                seq = reader.GetInt32(0) + 1;
                previous = (byte[])reader[1];
            }
        }

        await using var insert = new SqlCommand("""
            INSERT INTO app.change
                (id, thing_kind, thing_id, seq, act, role_id, by_role_id, by_seat_id, area_id,
                 record, record_sha256, role_signature, by_signature, prev_sha256, chain_sha256, at)
            VALUES (@id, N'role', @thing, @seq, @act, @role, @by, NULL, NULL,
                    @record, @hash, @roleSig, @bySig, @prev, @chain, @at);
            """, connection, tx);
        insert.Parameters.AddWithValue("@id", Ids.NewId());
        insert.Parameters.AddWithValue("@thing", thingId);
        insert.Parameters.AddWithValue("@seq", seq);
        insert.Parameters.AddWithValue("@act", act.Record.Act);
        insert.Parameters.AddWithValue("@role", act.Record.SignerRoleId);
        insert.Parameters.AddWithValue("@by", act.Record.ByRoleId);
        insert.Parameters.Add("@record", System.Data.SqlDbType.VarBinary, -1).Value = bytes;
        insert.Parameters.Add("@hash", System.Data.SqlDbType.VarBinary, 32).Value = hash;
        insert.Parameters.Add("@roleSig", System.Data.SqlDbType.VarBinary, 1024).Value = act.RoleSignature;
        insert.Parameters.Add("@bySig", System.Data.SqlDbType.VarBinary, 1024).Value = act.BySignature;
        insert.Parameters.Add("@prev", System.Data.SqlDbType.VarBinary, 32).Value = (object?)previous ?? DBNull.Value;
        insert.Parameters.Add("@chain", System.Data.SqlDbType.VarBinary, 32).Value = ChainOf(previous, hash);
        insert.Parameters.AddWithValue("@at", DateTimeOffset.UtcNow);

        try
        {
            await insert.ExecuteNonQueryAsync(ct);
            return true;
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            return false;
        }
    }

    /// <summary>Prüfen und aufschreiben in einem Zug. <c>false</c>: abgelehnt, zurückgerollt, Antwort geschrieben.</summary>
    private static async Task<bool> ActAsync(
        HttpContext ctx, ActScope scope, RoleActProof? proof, string act, Guid roleId, string subject,
        IReadOnlySet<Guid> allowed, Guid? thingId = null)
    {
        var verified = await VerifyActAsync(ctx, scope, proof, act, roleId, subject, allowed);
        if (verified is null || !await RecordActAsync(ctx, scope, verified, thingId ?? roleId))
        {
            await scope.Tx.RollbackAsync(ctx.RequestAborted);
            return false;
        }
        return true;
    }

    /// <summary>
    /// Für Stellen außerhalb der Rollen (Adressen, Angaben einer geteilten Rolle): beweist die Handlung, dass der
    /// Aufrufer <paramref name="roleId"/> FÜHRT, und schreibt sie in DERSELBEN Transaktion in die Kette dieser Rolle.
    /// <c>false</c>: abgelehnt, Antwort geschrieben — der Aufrufer rollt zurück.
    /// </summary>
    internal static async Task<bool> ProveAsync(
        HttpContext ctx, SqlConnection connection, SqlTransaction tx, Guid accountId,
        RoleActProof? proof, string act, Guid roleId, string subject)
    {
        var ct = ctx.RequestAborted;
        var person = await PersonRoleAsync(connection, tx, accountId, ct);
        if (person is null)
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Nie masz jeszcze roli osobistej.");
            return false;
        }

        var (roles, edges) = await GraphAsync(connection, tx, ct);

        /* Nicht freigeben: Verbindung und Transaktion gehören dem Aufrufer. */
        var scope = new ActScope
        {
            Connection = connection, Tx = tx, Person = person.Value, Roles = roles, Edges = edges,
            Reachable = RoleGraph.Reachable(person.Value, Held(edges))
        };

        var verified = await VerifyActAsync(ctx, scope, proof, act, roleId, subject,
            await SignersForAsync(scope, ct, roleId));
        return verified is not null && await RecordActAsync(ctx, scope, verified, roleId);
    }

    /* -- Wer eine Rolle hält: für den, der sie führt ------------------------------------------------------------ */

    /// <summary>
    /// §12.2 P0.2 — ALLE, die diese Rolle halten, auch über Links, die jemand anderes aus ihr gemacht hat. Der
    /// Graph zeigt dem Führenden nur, was er selbst erreicht; wer über einen fremden Link kam, stand dort nie. Lesen
    /// darf es nur, wer sie führt (Handlung <c>list</c> im Kopf, nicht aufgeschrieben — Lesen ändert nichts).
    /// </summary>
    private static async Task HoldersAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var scope = await BeginActAsync(ctx, db);
        if (scope is null) return;

        var allowed = await SignersForAsync(scope, ctx.RequestAborted, id);
        if (await VerifyActAsync(ctx, scope, ActOfHeader(ctx), "list", id, ActSubject.List, allowed) is null)
        {
            await scope.Tx.RollbackAsync(ctx.RequestAborted);
            return;
        }

        var leading = new HashSet<Guid>();
        await using (var cmd = new SqlCommand("""
            SELECT role_id FROM app.key_grant
            WHERE key_kind = N'role_sign' AND key_ref = @id AND destroyed_at IS NULL;
            """, scope.Connection, scope.Tx))
        {
            cmd.Parameters.AddWithValue("@id", id);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) leading.Add(reader.GetGuid(0));
        }

        var links = new Dictionary<Guid, object>();
        await using (var cmd = new SqlCommand($"""
            SELECT i.id, i.role_id, i.label, i.capability, i.created_at, i.expires_at, i.revoked_at,
                   i.used_count, i.max_uses, i.created_by_role_id,
                   (SELECT COUNT(*) FROM app.invitation_redemption r
                     WHERE r.invitation_id = i.id
                       AND EXISTS (SELECT 1 FROM app.role_edge x WHERE x.from_role_id = r.role_id
                                    AND x.to_role_id = i.role_id AND {RoleEdges.Live("x")}))
            FROM app.invitation i
            WHERE i.purpose = N'area-link'
              AND i.role_id IN (SELECT e.from_role_id FROM app.role_edge e WHERE e.to_role_id = @id AND {RoleEdges.Live("e")})
            /* Eine Linkrolle kann mehrere Einladungen haben: gezeigt wird die neueste lebende, sonst die neueste. */
            ORDER BY CASE WHEN i.revoked_at IS NULL THEN 0 ELSE 1 END, i.created_at DESC;
            """, scope.Connection, scope.Tx))
        {
            cmd.Parameters.AddWithValue("@id", id);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                var max = reader.GetInt32(8);
                if (links.ContainsKey(reader.GetGuid(1))) continue;
                links[reader.GetGuid(1)] = new
                {
                    invitationId = Ids.ToText(reader.GetGuid(0)),
                    label = reader.IsDBNull(2) ? null : reader.GetString(2),
                    capability = reader.IsDBNull(3) ? null : reader.GetString(3),
                    createdAt = reader.GetDateTimeOffset(4),
                    expiresAt = reader.GetDateTimeOffset(5),
                    revokedAt = reader.IsDBNull(6) ? (DateTimeOffset?)null : reader.GetDateTimeOffset(6),
                    used = reader.GetInt32(7),
                    maxUses = max >= MaxInviteUses ? (int?)null : max,
                    byYou = scope.Reachable.Contains(reader.GetGuid(9)),
                    joined = reader.GetInt32(10)
                };
            }
        }

        await scope.Tx.CommitAsync(ctx.RequestAborted);

        var kinds = scope.Roles.ToDictionary(r => r.Id, r => r.Kind);
        await ctx.Response.WriteAsJsonAsync(new
        {
            roleId = Ids.ToText(id),
            holders = scope.Edges.Where(e => e.To == id).OrderBy(e => e.CreatedAt).Select(e => new
            {
                roleId = Ids.ToText(e.From),
                kind = kinds.GetValueOrDefault(e.From),
                edgeKind = e.Kind,
                since = e.CreatedAt,
                lead = e.Kind == HoldsEdge && leading.Contains(e.From),
                yours = scope.Reachable.Contains(e.From),
                link = links.GetValueOrDefault(e.From)
            })
        });
    }
}
