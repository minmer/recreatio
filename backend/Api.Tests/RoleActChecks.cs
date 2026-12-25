using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 2026-12-23 — PHASE 0, P0.2 (PEOPLE-AND-GROUPS.md §12.2, §14.2): NUR WER FÜHRT, ÄNDERT EINE ROLLE — und jede
/// Handlung steht unterschrieben in <c>app.change</c>.
///
/// <para>
/// <b>Ohne Datenbank:</b> die Bytes (dieselben Vektoren wie <c>app-role-act-check.mjs</c>), was zu einer Anfrage
/// passt, wer unterschreiben darf, das Glied der Kette, Unterschreiben und Prüfen.
/// </para>
///
/// <para>
/// <b>Mit Datenbank</b> (<see cref="Phase0Db"/>, nie die Produktion): die echten Endpunkte (über Reflexion, mit einem
/// Keks wie im Browser) — die Matrix Einlöser / Mitglied / wer den Link anlegte / wer die Rolle führt × umbenennen,
/// umtypen, zurücknehmen, aufnehmen, abnehmen, einen Link machen und zurückziehen, die Halter lesen; dazu eine alte,
/// eine fremde und eine fehlende Unterschrift, eine Wiederholung, das eigene Gehen, die Kette und dass sie sich weder
/// ändern noch löschen lässt. Zeilen mit dem Präfix <c>zz-p0act</c>.
/// </para>
/// </summary>
internal static class RoleActChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        Vectors(check);
        Pure(check);

        var connection = Phase0Db.Connection("RoleActChecks");
        if (connection is null) return;

        /* Db liest API_CONNECTION zuerst — für diesen Lauf ist es die geprüfte LocalDB, nie etwas anderes. */
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        try
        {
            await new Scenario(connection, check).RunAsync();
        }
        finally
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
        }
    }

    /* -- Dieselben Bytes wie der Browser ------------------------------------------------------------------------ */

    private static void Vectors(Action<bool, string> check)
    {
        using var file = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "role-act-vectors.json")));
        var n = 0;
        foreach (var r in file.RootElement.GetProperty("records").EnumerateArray())
        {
            var record = new RoleActRecord
            {
                Act = r.GetProperty("act").GetString()!,
                RoleId = Guid.Parse(r.GetProperty("roleId").GetString()!),
                Subject = r.GetProperty("subject").GetString()!,
                At = r.GetProperty("at").GetInt64(),
                SignerRoleId = Guid.Parse(r.GetProperty("signerRoleId").GetString()!),
                ByRoleId = Guid.Parse(r.GetProperty("byRoleId").GetString()!)
            };
            check(Encoding.UTF8.GetString(record.Bytes()) == r.GetProperty("canonical").GetString(),
                $"role act vectors: {record.Act} — the Kernel bytes are the browser's bytes");
            n++;
        }
        check(n >= 2, "role act vectors: the file has records");

        var s = file.RootElement.GetProperty("subjects");
        Guid Id(int i) => Guid.Parse($"0a1b2c3d-0000-4000-8000-00000000000{i}");
        check(Roles.ActSubject.Name(Base64Url.Decode(s.GetProperty("nameSealed").GetString()!)) == s.GetProperty("name").GetString()
              && Roles.ActSubject.Kind("group") == s.GetProperty("kind").GetString()
              && Roles.ActSubject.Add(Id(2), "holds", Id(5)) == s.GetProperty("add").GetString()
              && Roles.ActSubject.Drop(Id(2), null) == s.GetProperty("drop").GetString()
              && Roles.ActSubject.Drop(Id(2), "read") == s.GetProperty("dropRead").GetString()
              && Roles.ActSubject.Invite(Id(6)) == s.GetProperty("invite").GetString()
              && Roles.ActSubject.RevokeInvite(Id(6), true) == s.GetProperty("revokeInvite").GetString()
              && Roles.ActSubject.Revoke == s.GetProperty("revoke").GetString()
              && Roles.ActSubject.List == s.GetProperty("list").GetString(),
            "role act vectors: every subject is the string roleAct.ts builds");
    }

    /* -- Ohne Datenbank ----------------------------------------------------------------------------------------- */

    private static void Pure(Action<bool, string> check)
    {
        var now = DateTimeOffset.UtcNow;
        var role = Guid.NewGuid();
        var signer = Guid.NewGuid();
        var by = Guid.NewGuid();
        var sig = Base64Url.Encode(new byte[256]);

        Roles.RoleActProof Proof(string act = "rename", Guid? roleId = null, string subject = "name:x", long? at = null, string? signature = null) =>
            new(act, Ids.ToText(roleId ?? role), subject, at ?? now.ToUnixTimeSeconds(), Ids.ToText(signer), signature ?? sig, Ids.ToText(by), sig);

        string? Check(Roles.RoleActProof? p, string act = "rename", string subject = "name:x") =>
            Roles.CheckAct(p, act, role, subject, now, out _, out _, out _);

        check(Check(null) == Roles.ActMissing, "check act: none sent — the old-browser message");
        check(Check(Proof()) is null, "check act: the right act, role, subject and time passes");
        check(Check(Proof(act: "retype")) is not null, "check act: a signature for another act is refused");
        check(Check(Proof(act: "frobnicate"), act: "frobnicate") is not null, "check act: an act that does not exist is refused");
        check(Check(Proof(roleId: Guid.NewGuid())) is not null, "check act: a signature for another role is refused");
        check(Check(Proof(subject: "name:y")) is not null, "check act: a signature for another subject is refused");
        check(Check(Proof(at: now.AddMinutes(-11).ToUnixTimeSeconds())) is not null, "check act: older than ten minutes is refused");
        check(Check(Proof(at: now.AddMinutes(11).ToUnixTimeSeconds())) is not null, "check act: more than ten minutes ahead is refused");
        check(Check(Proof(at: now.AddMinutes(-9).ToUnixTimeSeconds())) is null, "check act: nine minutes old still passes");
        check(Check(Proof(signature: Base64Url.Encode(new byte[16]))) is not null, "check act: a too short signature is refused");
        check(Check(Proof() with { SignerRoleId = "x" }) is not null, "check act: an unreadable signer is refused");

        Roles.CheckAct(Proof(), "rename", role, "name:x", now, out var record, out var roleSig, out var bySig);
        check(record is { Act: "rename", Subject: "name:x" } && record.RoleId == role && record.SignerRoleId == signer
              && record.ByRoleId == by && roleSig.Length == 256 && bySig.Length == 256,
            "check act: the record is rebuilt from the request, the signer and person from the proof");

        var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        var header = Base64Url.Encode(JsonSerializer.SerializeToUtf8Bytes(Proof(), json));
        check(Roles.ActOfText(header) == Proof() && Roles.ActOfText("not json") is null && Roles.ActOfText(Base64Url.Encode("{x"u8)) is null
              && Roles.ActOfText(null) is null,
            "header: base64url JSON reads back; anything else is no act");

        /* Wer unterschreiben darf. */
        Guid plain = Guid.NewGuid(), link = Guid.NewGuid(), creator = Guid.NewGuid(), given = Guid.NewGuid(), also = Guid.NewGuid(), redeemer = Guid.NewGuid();
        var creators = new[] { (link, creator), (link, link) }.ToLookup(p => p.Item1, p => p.Item2);
        var held = new List<RoleGraph.Edge> { new(link, given), new(link, also), new(redeemer, link), new(creator, link) };
        var ofPlain = Roles.SignersOf(plain, creators, held);
        var ofLink = Roles.SignersOf(link, creators, held);
        check(ofPlain.SetEquals([plain]), "signers: a role that is no link — only itself");
        check(ofLink.SetEquals([creator, given, also]), "signers: a link role — whoever made the link and the roles it gives");
        check(!ofLink.Contains(link) && !ofLink.Contains(redeemer),
            "signers: never the link role itself (a redeemer holds its key) and never someone who merely holds it");

        /* Das Glied der Kette. */
        var h1 = SHA256.HashData("one"u8);
        var h2 = SHA256.HashData("two"u8);
        var c1 = Roles.ChainOf(null, h1);
        check(c1.SequenceEqual(SHA256.HashData([.. new byte[32], .. h1])), "chain: the first link is SHA-256(32 zero bytes ‖ record)");
        check(Roles.ChainOf(c1, h2).SequenceEqual(SHA256.HashData([.. c1, .. h2])) && !Roles.ChainOf(c1, h2).SequenceEqual(Roles.ChainOf(null, h2)),
            "chain: each next link carries the one before");

        /* Unterschreiben und prüfen. */
        using var key = RSA.Create(2048);
        using var other = RSA.Create(2048);
        var act = new RoleActRecord { Act = "revoke", RoleId = role, Subject = "revoke", At = now.ToUnixTimeSeconds(), SignerRoleId = signer, ByRoleId = by };
        var signed = act.Sign(key);
        check(act.Verify(key, signed), "record: a signature verifies");
        check(!(act with { Subject = "holders" }).Verify(key, signed) && !(act with { At = act.At + 1 }).Verify(key, signed)
              && !(act with { ByRoleId = Guid.NewGuid() }).Verify(key, signed),
            "record: every field is part of the signature");
        check(!act.Verify(other, signed), "record: another key does not verify it");
    }

    /* -- Mit Datenbank ------------------------------------------------------------------------------------------ */

    private sealed record Key(Guid Id, RSA Rsa);

    private sealed record Actor(string Name, Guid Account, Key Root, Key Person, string Secret);

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();
        private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private static readonly byte[] SealedKey = new byte[64];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

        private async Task<SqlConnection> OpenAsync()
        {
            var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            return c;
        }

        private async Task ExecAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<int> CountAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return (int)(await cmd.ExecuteScalarAsync())!;
        }

        /* -- Bausteine --------------------------------------------------------------------------------------- */

        private async Task<Key> RoleAsync(string kind)
        {
            var key = new Key(Guid.NewGuid(), RSA.Create(2048));
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @spki, @now, @b, @b, @b);
                """, ("@id", key.Id), ("@kind", kind), ("@b", Blob), ("@spki", key.Rsa.ExportSubjectPublicKeyInfo()), ("@now", now));
            return key;
        }

        private async Task HoldsAsync(Guid from, Guid to)
        {
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
                """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));
        }

        /// <summary>Ein Konto (Wurzel kind account → Person) mit einer Sitzung — der Keks, den der Browser hätte.</summary>
        private async Task<Actor> AccountAsync(string name)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at)
                VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-p0act-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id),
                ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root.Id, person.Id);
            return new Actor(name, account, root, person, secret);
        }

        private async Task<Guid> InvitationAsync(Guid linkRole, Guid createdBy)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, capability, edge_kind, max_uses)
                VALUES (@id, @l, @tok, @b, @by, @now, DATEADD(day, 30, @now), N'area-link', N'write', N'holds', 1000000);
                """, ("@id", id), ("@l", linkRole), ("@tok", RandomNumberGenerator.GetBytes(32)), ("@b", SealedKey), ("@by", createdBy), ("@now", now));
            return id;
        }

        /// <summary>Eine Handlung, unterschrieben mit <paramref name="signer"/> und <paramref name="by"/> — wie <c>signAct</c>.</summary>
        private Roles.RoleActProof Act(
            string act, Guid roleId, string subject, Key signer, Key by,
            long? at = null, Guid? claimSigner = null, Guid? claimBy = null)
        {
            var record = new RoleActRecord
            {
                Act = act, RoleId = roleId, Subject = subject, At = at ?? DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
                SignerRoleId = claimSigner ?? signer.Id, ByRoleId = claimBy ?? by.Id
            };
            return new Roles.RoleActProof(act, Ids.ToText(roleId), subject, record.At, Ids.ToText(record.SignerRoleId),
                Base64Url.Encode(record.Sign(signer.Rsa)), Ids.ToText(record.ByRoleId), Base64Url.Encode(record.Sign(by.Rsa)));
        }

        private static string Header(Roles.RoleActProof act) => Base64Url.Encode(JsonSerializer.SerializeToUtf8Bytes(act, Json));

        /// <summary>Der Endpunkt selbst (private Methode von <see cref="Roles"/>), mit Keks und Kopf wie im Browser.</summary>
        private async Task<(int Status, string Body)> CallAsync(string method, Actor who, Roles.RoleActProof? header, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            if (header is not null) ctx.Request.Headers[Roles.ActHeader] = Header(header);
            var body = new MemoryStream();
            ctx.Response.Body = body;

            var m = typeof(Roles).GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)
                    ?? throw new MissingMethodException(nameof(Roles), method);
            await (Task)m.Invoke(null, [ctx, db, .. rest])!;
            return (ctx.Response.StatusCode, Encoding.UTF8.GetString(body.ToArray()));
        }

        private Task<(int Status, string Body)> RenameAsync(Actor who, Guid role, Roles.RoleActProof? act, byte[] name) =>
            CallAsync("RenameAsync", who, null, role, new Roles.NameRequest(Base64Url.Encode(name), act));

        private Task<(int Status, string Body)> RetypeAsync(Actor who, Guid role, string kind, Key signer) =>
            CallAsync("RetypeAsync", who, null, role, new Roles.KindRequest(kind, Act("retype", role, Roles.ActSubject.Kind(kind), signer, who.Root)));

        private Task<(int Status, string Body)> RevokeAsync(Actor who, Guid role, Key signer) =>
            CallAsync("RevokeAsync", who, Act("revoke", role, Roles.ActSubject.Revoke, signer, who.Root), role);

        private Task<(int Status, string Body)> DropAsync(Actor who, Guid role, Guid holder, Key signer) =>
            CallAsync("DropHolderAsync", who, Act("drop-holder", role, Roles.ActSubject.Drop(holder, null), signer, who.Root), role, holder, null);

        /// <summary>Den Halter <paramref name="holder"/> in <paramref name="role"/> aufnehmen; die Kante unterschreibt der Halter.</summary>
        private Task<(int Status, string Body)> AddAsync(Actor who, Guid role, Key holder, Key signer)
        {
            var edgeId = Guid.NewGuid();
            var at = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
            var edge = new RoleEdgeRecord { Id = edgeId, FromRoleId = holder.Id, ToRoleId = role, EdgeKind = "holds", SignerRoleId = holder.Id, CreatedUtc = at };
            var body = new Roles.HolderRequest(
                Ids.ToText(holder.Id), Base64Url.Encode(SealedKey),
                new Roles.EdgeProof(Ids.ToText(edgeId), at.ToUnixTimeSeconds(), Base64Url.Encode(edge.Sign(holder.Rsa))),
                EdgeKind: "holds",
                Act: Act("add-holder", role, Roles.ActSubject.Add(holder.Id, "holds", edgeId), signer, who.Root));
            return CallAsync("AddHolderAsync", who, null, role, body);
        }

        private Task<(int Status, string Body)> MakeLinkAsync(Actor who, Guid linkRole, Key signer, Guid? invitation = null)
        {
            var id = invitation ?? Guid.NewGuid();
            var body = new Roles.InviteRequest(
                Ids.ToText(id), Ids.ToText(linkRole), Base64Url.Encode(RandomNumberGenerator.GetBytes(32)), Base64Url.Encode(SealedKey),
                Label: null, MaxUses: null, ExpiresDays: null, Capability: "write",
                Act: Act("make-link", linkRole, Roles.ActSubject.Invite(id), signer, who.Root));
            return CallAsync("CreateInviteAsync", who, null, body);
        }

        private Task<(int Status, string Body)> RevokeLinkAsync(Actor who, Guid invitation, Guid linkRole, Key signer) =>
            CallAsync("RevokeInviteAsync", who, null, invitation,
                new Roles.RevokeInviteRequest(false, Act("revoke-link", linkRole, Roles.ActSubject.RevokeInvite(invitation, false), signer, who.Root)));

        private Task<(int Status, string Body)> HoldersAsync(Actor who, Guid role, Key signer) =>
            CallAsync("HoldersAsync", who, Act("list", role, Roles.ActSubject.List, signer, who.Root), role);

        private Task<int> ChangesAsync(Guid thing) =>
            CountAsync("SELECT COUNT(*) FROM app.change WHERE thing_kind = N'role' AND thing_id = @t;", ("@t", thing));

        /* -- Der Ablauf -------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            /*
             *   A führt R (Pa → R) und legte den Link L an (Pa → L, L → R, Einladung von Pa).
             *   B ist Mitglied von R (Pb → R) — erreicht R, hat aber R's Signierschlüssel nicht.
             *   C kam über den Link (Pc → L) — hat L's Schlüssel, im schlimmsten Fall auch L's Signierschlüssel.
             */
            var a = await AccountAsync("leader");
            var b = await AccountAsync("member");
            var c = await AccountAsync("redeemer");
            var r = await RoleAsync("group");
            var l = await RoleAsync("role");
            await HoldsAsync(a.Person.Id, r.Id);
            await HoldsAsync(b.Person.Id, r.Id);
            await HoldsAsync(a.Person.Id, l.Id);
            await HoldsAsync(l.Id, r.Id);
            await HoldsAsync(c.Person.Id, l.Id);
            var invitation = await InvitationAsync(l.Id, a.Person.Id);

            /* -- umbenennen -- */
            var name = RandomNumberGenerator.GetBytes(24);
            var renameAct = (Key signer, Actor who) => Act("rename", r.Id, Roles.ActSubject.Name(name), signer, who.Root);
            var changes = await ChangesAsync(r.Id);
            check((await RenameAsync(c, r.Id, renameAct(l, c), name)).Status == 403, "rename: the redeemer (signing as the link) is refused");
            check((await RenameAsync(b, r.Id, renameAct(b.Person, b), name)).Status == 403, "rename: a member (signing as themselves) is refused");
            check((await RenameAsync(a, r.Id, renameAct(a.Person, a), name)).Status == 403, "rename: the link's creator, as creator, does not lead the role");
            var forged = Act("rename", r.Id, Roles.ActSubject.Name(name), b.Person, b.Root, claimSigner: r.Id);
            check((await RenameAsync(b, r.Id, forged, name)).Status == 400, "rename: a member claiming the role's signature with their own key is refused");
            check((await RenameAsync(a, r.Id, null, name)).Status == 400, "rename: without an act (an old browser) it is refused");
            check((await RenameAsync(a, r.Id, Act("rename", r.Id, Roles.ActSubject.Name(name), r, a.Root,
                at: DateTimeOffset.UtcNow.AddMinutes(-11).ToUnixTimeSeconds()), name)).Status == 400, "rename: an old signature is refused");
            check((await RenameAsync(a, r.Id, Act("rename", r.Id, Roles.ActSubject.Name(name), r, b.Root), name)).Status == 403,
                "rename: the person signature of another account is refused");
            check((await RenameAsync(a, r.Id, renameAct(r, a), RandomNumberGenerator.GetBytes(24))).Status == 400,
                "rename: a signature for another name does not rename");
            check(await ChangesAsync(r.Id) == changes, "rename: refused acts write nothing into app.change");

            var good = renameAct(r, a);
            check((await RenameAsync(a, r.Id, good, name)).Status == 200, "rename: the leader (signing as the role) renames");
            check(await CountAsync("SELECT COUNT(*) FROM app.role WHERE id = @r AND display_name_sealed = @n;", ("@r", r.Id), ("@n", name)) == 1,
                "rename: the new sealed name is stored");
            check((await RenameAsync(a, r.Id, good, name)).Status == 409, "rename: the same signature a second time is a replay (409)");
            check(await ChangesAsync(r.Id) == changes + 1, "rename: one act, one record");

            /* -- umtypen -- */
            check((await RetypeAsync(c, r.Id, "role", l)).Status == 403, "retype: the redeemer is refused");
            check((await RetypeAsync(b, r.Id, "role", b.Person)).Status == 403, "retype: a member is refused");
            check((await RetypeAsync(a, r.Id, "role", a.Person)).Status == 403, "retype: the link's creator is refused");
            check((await RetypeAsync(a, r.Id, "role", r)).Status == 200
                  && await CountAsync("SELECT COUNT(*) FROM app.role WHERE id = @r AND kind = N'role';", ("@r", r.Id)) == 1,
                "retype: the leader retypes");
            check((await RetypeAsync(a, r.Id, "group", r)).Status == 200, "retype: and back");

            /* -- aufnehmen -- */
            var xa = await RoleAsync("role");
            var xb = await RoleAsync("role");
            var xc = await RoleAsync("role");
            await HoldsAsync(a.Person.Id, xa.Id);
            await HoldsAsync(b.Person.Id, xb.Id);
            await HoldsAsync(c.Person.Id, xc.Id);
            check((await AddAsync(c, r.Id, xc, l)).Status == 403, "add holder: the redeemer cannot pass the role on");
            check((await AddAsync(b, r.Id, xb, b.Person)).Status == 403, "add holder: a member cannot pass the role on");
            check((await AddAsync(b, r.Id, xb, xb)).Status == 403, "add holder: nor by signing as the new holder");
            check((await AddAsync(a, r.Id, xa, a.Person)).Status == 403, "add holder: the link's creator, as creator, cannot");
            check((await AddAsync(a, r.Id, xa, r)).Status == 200
                  && await CountAsync("SELECT COUNT(*) FROM app.role_edge WHERE from_role_id = @x AND to_role_id = @r AND revoked_at IS NULL;", ("@x", xa.Id), ("@r", r.Id)) == 1,
                "add holder: the leader adds");

            /* -- einen Link machen (eine zweite Einladung auf L) -- */
            check((await MakeLinkAsync(c, l.Id, l)).Status == 403, "make link: the redeemer cannot make a link from the link role");
            check((await MakeLinkAsync(c, l.Id, c.Person)).Status == 403, "make link: nor signing as themselves");
            check((await MakeLinkAsync(b, l.Id, b.Person)).Status == 403, "make link: a member of the role is refused");
            var second = Guid.NewGuid();
            check((await MakeLinkAsync(a, l.Id, a.Person, second)).Status == 200, "make link: the link's creator makes another link");
            check((await MakeLinkAsync(a, l.Id, r)).Status == 200, "make link: the leader of the role the link gives does too");

            /* -- einen Link zurückziehen -- */
            check((await RevokeLinkAsync(c, second, l.Id, l)).Status == 403, "revoke link: the redeemer cannot");
            check((await RevokeLinkAsync(b, second, l.Id, b.Person)).Status == 403, "revoke link: a member cannot");
            check((await RevokeLinkAsync(a, second, l.Id, r)).Status == 200
                  && await CountAsync("SELECT COUNT(*) FROM app.invitation WHERE id = @i AND revoked_at IS NOT NULL;", ("@i", second)) == 1,
                "revoke link: the leader of the role it gives ends it");

            /* -- die Halter lesen -- */
            check((await HoldersAsync(c, r.Id, l)).Status == 403, "holders: the redeemer does not see who holds the role");
            check((await HoldersAsync(b, r.Id, b.Person)).Status == 403, "holders: a member does not either");
            var list = await HoldersAsync(a, r.Id, r);
            check(list.Status == 200 && list.Body.Contains(Ids.ToText(l.Id)) && list.Body.Contains(Ids.ToText(b.Person.Id))
                  && list.Body.Contains("\"invitationId\"") && !list.Body.Contains(Ids.ToText(second)),
                "holders: the leader sees every holder, the link among them with its newest live invitation (not the revoked one)");
            check(await CountAsync("SELECT COUNT(*) FROM app.change WHERE thing_id = @r AND act = N'list';", ("@r", r.Id)) == 0,
                "holders: reading is not recorded");

            /* -- abnehmen -- */
            check((await DropAsync(c, r.Id, l.Id, l)).Status == 403, "drop holder: the redeemer cannot take the link out of the role");
            check((await DropAsync(b, r.Id, l.Id, b.Person)).Status == 403, "drop holder: a member cannot take the link out");
            check((await DropAsync(b, r.Id, a.Person.Id, b.Person)).Status == 403, "drop holder: a member cannot take the leader out");
            check((await DropAsync(c, l.Id, a.Person.Id, l)).Status == 403, "drop holder: the redeemer cannot take the link's creator out of the link");
            check((await DropAsync(c, l.Id, c.Person.Id, c.Person)).Status == 200
                  && await CountAsync("SELECT COUNT(*) FROM app.role_edge WHERE from_role_id = @p AND to_role_id = @l AND revoked_at IS NULL;", ("@p", c.Person.Id), ("@l", l.Id)) == 0,
                "drop holder: the redeemer leaves on their own");
            check((await DropAsync(b, r.Id, b.Person.Id, b.Person)).Status == 200, "drop holder: a member leaves on their own");
            check((await DropAsync(a, r.Id, xa.Id, r)).Status == 200, "drop holder: the leader takes someone out");
            check((await DropAsync(a, r.Id, l.Id, a.Person)).Status == 200, "drop holder: the link's creator takes the link out of the role");

            /* -- zurücknehmen -- */
            check((await RevokeAsync(c, l.Id, l)).Status is 403 or 401, "revoke: the redeemer (gone now) cannot revoke the link role");
            check((await RevokeAsync(b, r.Id, b.Person)).Status == 403, "revoke: a member cannot revoke the role");
            check((await RevokeAsync(a, r.Id, a.Person)).Status == 403, "revoke: the link's creator cannot revoke the role");
            check((await RevokeAsync(a, l.Id, a.Person)).Status == 200, "revoke: the link's creator revokes the link role");
            check((await RevokeAsync(a, r.Id, r)).Status == 200
                  && await CountAsync("SELECT COUNT(*) FROM app.role WHERE id = @r AND revoked_at IS NOT NULL;", ("@r", r.Id)) == 1,
                "revoke: the leader revokes the role");

            await ChainChecksAsync(r, a);
            await AppendOnlyChecksAsync(r.Id);
            await PersonalChecksAsync();
        }

        /* -- 2026-12-25 (Auftrag People & Groups, Paket 1): „Tylko ja" nimmt niemanden auf ------------------------- */

        /// <summary>Ein Endpunkt eines anderen Teils (`Area`, `Form`), mit Keks wie im Browser.</summary>
        private async Task<(int Status, string Body)> CallOnAsync(Type type, string method, Actor who, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            var body = new MemoryStream();
            ctx.Response.Body = body;
            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)
                    ?? throw new MissingMethodException(type.Name, method);
            await (Task)m.Invoke(null, [ctx, db, .. rest])!;
            return (ctx.Response.StatusCode, Encoding.UTF8.GetString(body.ToArray()));
        }

        private async Task<Guid> AreaLedAsync(Actor who, bool personal)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, personal_role_id) VALUES (@id, @name, 1, @now, @own);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                VALUES (NEWID(), @p, N'area', @id, N'admin', @p, @b, @now, DATEADD(day, 700, @now));
                """, ("@id", id), ("@name", $"zz-p0act {(personal ? "personal" : "group")} {stamp}"), ("@now", now),
                ("@own", personal ? who.Person.Id : DBNull.Value), ("@p", who.Person.Id), ("@b", Blob));
            return id;
        }

        /// <summary>
        /// Der eigene Bereich (0054) nimmt niemanden auf — kein Mitglied, keine Rolle über einen Link oder als Halter, auch
        /// kein älterer Link, keine Öffnung nach aussen, keinen Elternbereich, kein Kind, keine kleinen Bereiche eines
        /// Formulars. Und eine gewöhnliche Rolle bleibt davon unberührt.
        /// </summary>
        private async Task PersonalChecksAsync()
        {
            var p = await AccountAsync("own");
            var q = await AccountAsync("other");
            var guest = await AccountAsync("guest");
            var mine = await AreaLedAsync(p, personal: true);
            var group = await AreaLedAsync(p, personal: false);

            var plain = await RoleAsync("group");
            await HoldsAsync(p.Person.Id, plain.Id);
            /* Eine Rolle, die (über ein falsches älteres Glied) die Person P hält — und ein Link von Q, der sie gibt. */
            var bad = await RoleAsync("group");
            await HoldsAsync(bad.Id, p.Person.Id);
            var link = await RoleAsync("role");
            await HoldsAsync(q.Person.Id, link.Id);
            await HoldsAsync(link.Id, bad.Id);

            await using (var c = await OpenAsync())
            {
                check(await Area.ReachesPersonalAsync(c, null, p.Person.Id, default), "only me: the owner's person reaches the own area");
                check(await Area.ReachesPersonalAsync(c, null, link.Id, default), "only me: a role that holds it on the way reaches it too");
                check(!await Area.ReachesPersonalAsync(c, null, plain.Id, default), "only me: an ordinary group role does not");
            }

            /* Mitglieder */
            var grant = new Area.GrantRequest(Ids.ToText(q.Person.Id), 1, Base64Url.Encode(SealedKey), Ids.ToText(p.Person.Id),
                new Area.Proof(Ids.ToText(Guid.NewGuid()), "read", now.ToUnixTimeSeconds(), now.AddDays(30).ToUnixTimeSeconds(), Base64Url.Encode(SealedKey)));
            check((await CallOnAsync(typeof(Area), "GrantAsync", p, mine, grant)).Status == 409, "only me: no member, not even let in by the owner (409)");

            /* Halter: eine Gruppe hält die Person nicht — das Konto hält sie. */
            var before = await CountAsync("SELECT COUNT(*) FROM app.role_edge WHERE from_role_id = @f AND to_role_id = @t;", ("@f", plain.Id), ("@t", p.Person.Id));
            var held = await AddAsync(p, p.Person.Id, plain, p.Person);
            check(held.Status == 409 && held.Body.Contains("prywatna", StringComparison.Ordinal)
                  && await CountAsync("SELECT COUNT(*) FROM app.role_edge WHERE from_role_id = @f AND to_role_id = @t;", ("@f", plain.Id), ("@t", p.Person.Id)) == before,
                "only me: a group never holds the person of an own area (409, no edge)");

            /* Rolle über einen Link */
            check((await MakeLinkAsync(q, link.Id, q.Person)).Status == 409, "only me: a link never gives a role that reaches an own area (409)");

            /* Ein älterer Link, eingelöst */
            var proof = RandomNumberGenerator.GetBytes(32);
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, capability, edge_kind, max_uses)
                VALUES (NEWID(), @l, @tok, @b, @by, @now, DATEADD(day, 30, @now), N'area-link', N'read', N'holds', 10);
                """, ("@l", link.Id), ("@tok", SHA256.HashData(proof)), ("@b", SealedKey), ("@by", q.Person.Id), ("@now", now));
            var edgeId = Guid.NewGuid();
            var at = DateTimeOffset.FromUnixTimeSeconds(now.ToUnixTimeSeconds());
            var edge = new RoleEdgeRecord { Id = edgeId, FromRoleId = guest.Person.Id, ToRoleId = link.Id, EdgeKind = "holds", SignerRoleId = guest.Person.Id, CreatedUtc = at };
            var redeem = new Roles.RedeemRequest(Base64Url.Encode(proof), Ids.ToText(guest.Person.Id),
                new Roles.EdgeProof(Ids.ToText(edgeId), at.ToUnixTimeSeconds(), Base64Url.Encode(edge.Sign(guest.Person.Rsa))), Base64Url.Encode(SealedKey), null);
            check((await CallOnAsync(typeof(Roles), "RedeemInviteAsync", guest, null, redeem)).Status == 409
                  && await CountAsync("SELECT COUNT(*) FROM app.role_edge WHERE from_role_id = @f AND to_role_id = @t;", ("@f", guest.Person.Id), ("@t", link.Id)) == 0,
                "only me: an older link that reaches an own area is not redeemed (409, no edge)");

            /* Nach aussen, Eltern, Kinder */
            check((await CallOnAsync(typeof(Area), "SetPublicAsync", p, mine, new Area.PublicRequest("read", Base64Url.Encode(new byte[32])))).Status == 409,
                "only me: never public (409)");
            check((await CallOnAsync(typeof(Area), "SetParentAsync", p, mine, new Area.ParentRequest(Ids.ToText(group)))).Status == 409,
                "only me: never inside another group (409)");
            check((await CallOnAsync(typeof(Area), "SetParentAsync", p, group, new Area.ParentRequest(Ids.ToText(mine)))).Status == 409,
                "only me: no group inside it (409)");

            /* Kleine Bereiche eines Formulars, das dort liegt */
            var form = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @a);", ("@m", form), ("@now", now), ("@a", mine));
            check((await CallOnAsync(typeof(Form), "VirtualAddAsync", p, form, new Form.VirtualAddRequest(Ids.ToText(group), "write"))).Status == 409,
                "only me: a form in it gets no mini areas (409)");

            /* Unberührt: dieselbe Person nimmt eine gewöhnliche Gruppe auf. */
            check((await CallOnAsync(typeof(Area), "GrantAsync", p, group, grant)).Status != 409, "an ordinary group is not refused as \"only me\"");
        }

        /// <summary>Die Kette der Rolle R: lückenlos, jedes Glied trägt das vorige, beide Unterschriften stimmen.</summary>
        private async Task ChainChecksAsync(Key r, Actor a)
        {
            var rows = new List<(int Seq, string Act, Guid Signer, Guid By, byte[] Record, byte[] Hash, byte[] RoleSig, byte[] BySig, byte[]? Prev, byte[] Chain)>();
            await using (var c = await OpenAsync())
            await using (var cmd = new SqlCommand("""
                SELECT seq, act, role_id, by_role_id, record, record_sha256, role_signature, by_signature, prev_sha256, chain_sha256
                FROM app.change WHERE thing_kind = N'role' AND thing_id = @r ORDER BY seq;
                """, c))
            {
                cmd.Parameters.AddWithValue("@r", r.Id);
                await using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    rows.Add((reader.GetInt32(0), reader.GetString(1), reader.GetGuid(2), reader.GetGuid(3), (byte[])reader[4], (byte[])reader[5],
                        (byte[])reader[6], (byte[])reader[7], reader.IsDBNull(8) ? null : (byte[])reader[8], (byte[])reader[9]));
                }
            }

            /* rename, retype ×2, add-holder, drop ×4 (b leaves, xa, l; c's own leaving is on L), revoke */
            var acts = rows.Select(x => x.Act).ToList();
            check(acts.SequenceEqual(["rename", "retype", "retype", "add-holder", "drop-holder", "drop-holder", "drop-holder", "revoke"]),
                $"chain: exactly the accepted acts on the role, in order ({string.Join(", ", acts)})");
            check(rows.Select(x => x.Seq).SequenceEqual(Enumerable.Range(1, rows.Count)), "chain: seq runs 1, 2, 3 … without a gap");

            byte[]? previous = null;
            var linked = true;
            var hashed = true;
            foreach (var row in rows)
            {
                linked &= (previous is null ? row.Prev is null : row.Prev is not null && row.Prev.SequenceEqual(previous))
                          && row.Chain.SequenceEqual(Roles.ChainOf(previous, row.Hash));
                hashed &= SHA256.HashData(row.Record).SequenceEqual(row.Hash);
                previous = row.Chain;
            }
            check(linked, "chain: every link is SHA-256(the one before ‖ this record), starting from 32 zero bytes");
            check(hashed, "chain: record_sha256 is the hash of the stored record");

            var first = rows[0];
            var record = JsonDocument.Parse(first.Record).RootElement;
            check(record.GetProperty("kind").GetString() == RoleActRecord.Kind && record.GetProperty("act").GetString() == "rename"
                  && first.Signer == r.Id && first.By == a.Root.Id
                  && LedgerEntry.Verify(r.Rsa, SHA256.HashData(first.Record), first.RoleSig)
                  && LedgerEntry.Verify(a.Root.Rsa, SHA256.HashData(first.Record), first.BySig),
                "chain: the stored record carries both signatures — the role's and the account's — over the same bytes");
        }

        /// <summary>app.change lässt sich weder ändern noch löschen (Trigger 0148, Fehler 51480).</summary>
        private async Task AppendOnlyChecksAsync(Guid thing)
        {
            async Task<int?> FailsWith(string sql)
            {
                try
                {
                    await ExecAsync(sql, ("@t", thing));
                    return null;
                }
                catch (SqlException e)
                {
                    return e.Number;
                }
            }

            var before = await ChangesAsync(thing);
            check(await FailsWith("UPDATE app.change SET act = N'rename' WHERE thing_id = @t;") == 51480, "append only: an update is refused (51480)");
            check(await FailsWith("DELETE FROM app.change WHERE thing_id = @t;") == 51480, "append only: a delete is refused (51480)");
            check(await ChangesAsync(thing) == before
                  && await CountAsync("SELECT COUNT(*) FROM app.change WHERE thing_id = @t AND act = N'rename' AND seq > 1;", ("@t", thing)) == 0,
                "append only: nothing changed");
        }
    }
}
