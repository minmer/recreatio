using System.Security.Cryptography;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;

/// <summary>
/// 2026-12-23 — Phase 0 (PEOPLE-AND-GROUPS.md §12.2, §14.3 A2/A7/A8, §8.1 S6): WER RECHTE WEGNEHMEN DARF.
///
/// <para>
/// Ohne Datenbank: die Regel des Hinausnehmens (<c>Area.MayDrop</c>, <c>Area.IsOwnRole</c>), die Stufen fürs Abhängen
/// und Moderieren, die SQL der Erneuerung. Mit Datenbank — nur, wenn <c>PHASE0_DB</c> eine LocalDB nennt
/// (<see cref="Phase0Db"/>): ein Bereich mit zwei Führenden, einem, der nur hereinlässt (certify), einem Schreibenden,
/// einem Lesenden, einer Gruppe und einem abgelaufenen admin — jeder Weg mit write, certify und admin; der letzte
/// Führende; das eigene Hinausgehen; das Abhängen eines Formulars von einer Rozmowa; wer moderiert; ein abgelaufenes
/// Zertifikat wird weder gelistet noch erneuert, ein lebendes schon. Alle Zeilen tragen <c>zz-p0r</c> / <c>zz-p0-rights</c>.
/// </para>
/// </summary>
internal static class RightsChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        Pure(check);
        var connection = Phase0Db.Connection("RightsChecks");
        if (connection is null) return;
        await new Scenario(connection, check).RunAsync();
    }

    /* -- Ohne Datenbank ------------------------------------------------------------------------ */

    private static void Pure(Action<bool, string> check)
    {
        const Area.DropOutcome no = Area.DropOutcome.NotAllowed, yes = Area.DropOutcome.Dropped, last = Area.DropOutcome.LastAdmin;
        check(Area.MayDrop(callerAdmin: false, own: false, targetAdmin: false, otherAdmins: 3) == no, "A2 rule: write or certify alone removes nobody else");
        check(Area.MayDrop(false, false, targetAdmin: true, otherAdmins: 1) == no, "A2 rule: certify cannot remove one who leads");
        check(Area.MayDrop(false, false, true, 0) == no, "A2 rule: who may not remove learns nothing about the last leader");
        check(Area.MayDrop(false, own: true, false, 0) == yes, "A2 rule: one's own person may always leave");
        check(Area.MayDrop(true, false, false, 0) == yes, "A2 rule: whoever leads removes a member");
        check(Area.MayDrop(true, false, true, 1) == yes, "A2 rule: whoever leads removes another leader while one stays");
        check(Area.MayDrop(true, false, true, 0) == last, "A2 rule: the last leader cannot be removed");
        check(Area.MayDrop(true, true, true, 0) == last, "A2 rule: the last leader cannot leave, not even on their own");
        check(Area.MayDrop(true, true, true, 2) == yes, "A2 rule: a leader leaves while others lead");

        var person = Guid.NewGuid(); var group = Guid.NewGuid(); var deep = Guid.NewGuid(); var root = Guid.NewGuid();
        var mine = new List<Workspace.RoleRow>
        {
            new(root, "account", true, 0), new(person, "person", false, 1), new(group, "group", false, 2), new(deep, "person", false, 3)
        };
        check(Area.IsOwnRole(mine, person), "A2 own: a person the account holds itself");
        check(!Area.IsOwnRole(mine, group), "A2 own: a group one belongs to is not one's own");
        check(!Area.IsOwnRole(mine, deep), "A2 own: a person under a group (depth ≥ 2) is not one's own");
        check(!Area.IsOwnRole(mine, root), "A2 own: the account itself holds nothing (0040)");
        check(!Area.IsOwnRole(mine, Guid.NewGuid()), "A2 own: a stranger's role is not one's own");
        check(!Area.IsOwnRole(new List<Workspace.RoleRow> { new(group, "group", false, 1) }, group), "A2 own: only a PERSON is one's own, even at depth 1");

        check(Audience.AttachNeeds == Capability.Write && Audience.DetachNeeds == Capability.Admin, "A7 rule: attach with write, detach with admin");
        check(!Capabilities.Covers(Capability.Write, Audience.DetachNeeds) && !Capabilities.Covers(Capability.Certify, Audience.DetachNeeds)
            && Capabilities.Covers(Capability.Admin, Audience.DetachNeeds), "A7 rule: neither write nor certify detaches, admin does");

        check(Chat.Moderators.SequenceEqual(["admin"]), "A8 rule: only admin moderates (rules, others' messages) — certify no longer");

        check(Area.DueMemberships("@area").Contains("c.expires_at > @now") && Area.LiveMemberships("@area").Contains("c.expires_at > @now"),
            "S6 rule: listing and renewing read only certificates that have not expired");
    }

    /* -- Mit Datenbank ------------------------------------------------------------------------- */

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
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

        /* -- Bausteine (wie AreaDeletionChecks) ------------------------------------------------ */

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        /// <summary>Ein Konto mit Wurzel (kind account) und einer Person, die sie hält.</summary>
        private async Task<(Guid Account, Guid Root, Guid Person)> AccountAsync(string login)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                """, ("@id", account), ("@login", login), ("@b", Blob), ("@now", now), ("@root", root));
            await HoldsAsync(root, person);
            return (account, root, person);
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

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", name), ("@now", now));
            return id;
        }

        /// <summary>
        /// Ein Zertifikat (gültig <paramref name="days"/> Tage ab jetzt, negativ: abgelaufen) und — einmal je Rolle —
        /// der Epochenschlüssel, wie <c>joinArea</c> im Browser es hinterlässt.
        /// </summary>
        private async Task MemberAsync(Guid role, Guid area, string capability, Guid by, int days = 700, int issuedDaysAgo = 0)
        {
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                VALUES (NEWID(), @role, N'area', @area, @cap, @by, @b, DATEADD(day, -@ago, @now), DATEADD(day, @days, @now));
                IF NOT EXISTS (SELECT 1 FROM app.key_grant WHERE role_id = @role AND key_kind = N'epoch' AND key_ref = @area AND key_epoch = 1 AND destroyed_at IS NULL)
                    INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                    VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @by, @now);
                """, ("@role", role), ("@area", area), ("@cap", capability), ("@by", by), ("@b", Blob), ("@now", now),
                ("@days", days), ("@ago", issuedDaysAgo));
        }

        /// <summary>Lebende Zertifikate dieser Rolle hier (mit dieser Stufe, wenn genannt).</summary>
        private Task<int> LiveAsync(Guid role, Guid area, string? capability = null) =>
            CountAsync($"""
                SELECT COUNT(*) FROM app.certificate
                WHERE subject_role_id = @r AND scope_kind = N'area' AND scope_id = @a AND revoked_at IS NULL AND expires_at > @now
                {(capability is null ? "" : "AND capability = @c")};
                """, ("@r", role), ("@a", area), ("@now", DateTimeOffset.UtcNow), ("@c", capability ?? ""));

        private Task<int> KeysAsync(Guid role, Guid area) =>
            CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE role_id = @r AND key_kind = N'epoch' AND key_ref = @a AND destroyed_at IS NULL;",
                ("@r", role), ("@a", area));

        private async Task<(Area.DropOutcome Outcome, bool Own)> DropAsync(Guid account, Guid area, Guid role)
        {
            await using var db = await OpenAsync();
            return await Area.DropOfAsync(db, account, area, role, default);
        }

        /* -- Der Ablauf ------------------------------------------------------------------------ */

        public async Task RunAsync()
        {
            var a1 = await AccountAsync($"zz-p0r-a1-{stamp}");
            var a2 = await AccountAsync($"zz-p0r-a2-{stamp}");
            var c = await AccountAsync($"zz-p0r-c-{stamp}");
            var w = await AccountAsync($"zz-p0r-w-{stamp}");
            var r = await AccountAsync($"zz-p0r-r-{stamp}");
            var x = await AccountAsync($"zz-p0r-x-{stamp}");
            var e = await AccountAsync($"zz-p0r-e-{stamp}");

            await DropChecksAsync(a1, a2, c, w, r, e);
            await DetachAndModerateChecksAsync(a1, a2, c, w, r, x);
            await RenewChecksAsync(a1, r);
        }

        /* A2 — POST /workspace/area/{id}/drop */
        private async Task DropChecksAsync(
            (Guid Account, Guid Root, Guid Person) a1, (Guid Account, Guid Root, Guid Person) a2, (Guid Account, Guid Root, Guid Person) c,
            (Guid Account, Guid Root, Guid Person) w, (Guid Account, Guid Root, Guid Person) r, (Guid Account, Guid Root, Guid Person) e)
        {
            var z = await AreaAsync($"zz-p0-rights Z {stamp}");
            await MemberAsync(a1.Person, z, "admin", a1.Person);
            await MemberAsync(a2.Person, z, "admin", a1.Person);
            await MemberAsync(c.Person, z, "read", a1.Person);
            await MemberAsync(c.Person, z, "certify", a1.Person);
            await MemberAsync(w.Person, z, "write", a1.Person);
            await MemberAsync(r.Person, z, "read", a1.Person);
            /* Eine Gruppe, zu der W gehört — sie liest hier. */
            var g = await RoleAsync("group");
            await HoldsAsync(w.Person, g);
            await MemberAsync(g, z, "read", a1.Person);
            /* E hat hier einmal geführt; das Zertifikat ist abgelaufen — es zählt nicht als Führender. */
            await MemberAsync(e.Person, z, "admin", a1.Person, days: -10, issuedDaysAgo: 800);

            check((await DropAsync(c.Account, z, r.Person)).Outcome == Area.DropOutcome.NotAllowed && await LiveAsync(r.Person, z) == 1,
                "A2: certify alone does not remove a reader — it lets people in, not out");
            check((await DropAsync(w.Account, z, r.Person)).Outcome == Area.DropOutcome.NotAllowed && await LiveAsync(r.Person, z) == 1,
                "A2: write does not remove anyone");
            check((await DropAsync(r.Account, z, w.Person)).Outcome == Area.DropOutcome.NotAllowed && await LiveAsync(w.Person, z) == 1,
                "A2: read does not remove anyone");
            check((await DropAsync(c.Account, z, a2.Person)).Outcome == Area.DropOutcome.NotAllowed && await LiveAsync(a2.Person, z, "admin") == 1,
                "A2: certify cannot remove one who leads (the old hole)");
            check((await DropAsync(w.Account, z, g)).Outcome == Area.DropOutcome.NotAllowed && await LiveAsync(g, z) == 1,
                "A2: a group one only belongs to is not one's own — taking it out needs admin");

            var left = await DropAsync(r.Account, z, r.Person);
            check(left is (Area.DropOutcome.Dropped, true) && await LiveAsync(r.Person, z) == 0 && await KeysAsync(r.Person, z) == 0,
                "A2: a reader leaves on their own — certificate revoked, key grant destroyed");
            check((await DropAsync(c.Account, z, c.Person)).Outcome == Area.DropOutcome.Dropped && await LiveAsync(c.Person, z) == 0,
                "A2: one who only lets in leaves on their own — read and certify both end");

            check((await DropAsync(a1.Account, z, w.Person)).Outcome == Area.DropOutcome.Dropped && await LiveAsync(w.Person, z) == 0,
                "A2: whoever leads removes a writer");
            check((await DropAsync(a1.Account, z, g)).Outcome == Area.DropOutcome.Dropped && await LiveAsync(g, z) == 0,
                "A2: whoever leads removes a group");
            check((await DropAsync(a1.Account, z, a2.Person)).Outcome == Area.DropOutcome.Dropped && await LiveAsync(a2.Person, z) == 0,
                "A2: whoever leads removes another who leads, while one still leads");

            var alone = await DropAsync(a1.Account, z, a1.Person);
            check(alone is (Area.DropOutcome.LastAdmin, true) && await LiveAsync(a1.Person, z, "admin") == 1 && await KeysAsync(a1.Person, z) == 1,
                "A2: the last who leads cannot leave, not even on their own (an expired admin does not count); nothing changed");
            check((await DropAsync(e.Account, z, a1.Person)).Outcome == Area.DropOutcome.NotAllowed,
                "A2: an expired admin certificate gives no right to remove");

            /* A1 führt auch über ein Amt P. */
            var p = await RoleAsync("role");
            await HoldsAsync(a1.Person, p);
            await MemberAsync(p, z, "admin", a1.Person);
            check((await DropAsync(a1.Account, z, a1.Person)) is (Area.DropOutcome.Dropped, true) && await LiveAsync(a1.Person, z) == 0,
                "A2: one's own person leaves while an office still leads");
            check((await DropAsync(a1.Account, z, p)) is (Area.DropOutcome.LastAdmin, false) && await LiveAsync(p, z, "admin") == 1,
                "A2: the last leading role cannot be removed — not even by the one who holds it");
        }

        /* A7 — Formular von einer Rozmowa abhängen; A8 — wer moderiert (Zasady, Nachrichten anderer) */
        private async Task DetachAndModerateChecksAsync(
            (Guid Account, Guid Root, Guid Person) a1, (Guid Account, Guid Root, Guid Person) a2, (Guid Account, Guid Root, Guid Person) c,
            (Guid Account, Guid Root, Guid Person) w, (Guid Account, Guid Root, Guid Person) r, (Guid Account, Guid Root, Guid Person) x)
        {
            var y = await AreaAsync($"zz-p0-rights Y {stamp}");
            await MemberAsync(a1.Person, y, "admin", a1.Person);
            await MemberAsync(w.Person, y, "write", a1.Person);
            await MemberAsync(c.Person, y, "read", a1.Person);
            await MemberAsync(c.Person, y, "certify", a1.Person);
            await MemberAsync(r.Person, y, "read", a1.Person);

            var chat = Guid.NewGuid();
            var form = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.chat (id, area_id, kind, created_at, posting_policy, created_by_role_id) VALUES (@chat, @y, N'area', @now, N'members', @a1);
                INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @y);
                INSERT INTO app.audience_form (subject_kind, subject_id, module_id, added_by_role_id, added_at) VALUES (N'chat', @chat, @m, @a1, @now);
                """, ("@chat", chat), ("@y", y), ("@now", now), ("@a1", a1.Person), ("@m", form));

            async Task<Audience.UnlinkOutcome> Unlink(Guid account)
            {
                await using var db = await OpenAsync();
                return await Audience.UnlinkOfAsync(db, account, "chat", chat, form, default);
            }
            Task<int> Attached() => CountAsync("SELECT COUNT(*) FROM app.audience_form WHERE subject_kind = N'chat' AND subject_id = @c AND module_id = @m;",
                ("@c", chat), ("@m", form));

            check(await Unlink(w.Account) == Audience.UnlinkOutcome.NotAdmin && await Attached() == 1, "A7: write in the chat's area no longer detaches a form");
            check(await Unlink(c.Account) == Audience.UnlinkOutcome.NotFound && await Attached() == 1, "A7: certify (with read) does not detach");
            check(await Unlink(r.Account) == Audience.UnlinkOutcome.NotFound && await Attached() == 1, "A7: a reader does not detach");
            check(await Unlink(x.Account) == Audience.UnlinkOutcome.NotFound && await Attached() == 1, "A7: an outsider gets 'not here'");
            check(await Unlink(a1.Account) == Audience.UnlinkOutcome.Done && await Attached() == 0, "A7: whoever leads the chat's area detaches");
            check(await Unlink(a1.Account) == Audience.UnlinkOutcome.Unchanged, "A7: detaching again changes nothing");

            /* A8 — dieselbe Frage, die Zasady (PolicyAsync), das Löschen und Zurückholen fremder Nachrichten stellen. */
            async Task<bool> Moderates((Guid Account, Guid Root, Guid Person) who, Guid chatId)
            {
                await using var db = await OpenAsync();
                var mine = (await Workspace.RolesOfAsync(db, who.Account, default)).Select(z => z.Id).ToList();
                return await Chat.ModeratesAsync(db, chatId, mine, default);
            }
            check(await Moderates(a1, chat), "A8: whoever leads the area moderates its chat");
            check(!await Moderates(c, chat), "A8: certify (with read) no longer moderates — no rules, no deleting others' messages");
            check(!await Moderates(w, chat), "A8: write does not moderate");
            check(!await Moderates(r, chat), "A8: read does not moderate");

            /* Eine eigene Gruppe (Rozmowa) und eine zu zweit. */
            var y2 = await AreaAsync($"zz-p0-rights Y2 {stamp}");
            await MemberAsync(a2.Person, y2, "admin", a2.Person);
            await MemberAsync(c.Person, y2, "write", a2.Person);
            await MemberAsync(c.Person, y2, "certify", a2.Person);
            var group = Guid.NewGuid();
            var y3 = await AreaAsync($"zz-p0-rights Y3 {stamp}");
            await MemberAsync(a1.Person, y3, "admin", a1.Person);
            await MemberAsync(w.Person, y3, "admin", a1.Person);
            var direct = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.chat (id, area_id, kind, created_at, posting_policy, created_by_role_id) VALUES (@g, @y2, N'group', @now, N'members', @a2);
                INSERT INTO app.chat (id, area_id, kind, created_at, posting_policy, created_by_role_id, pair_key) VALUES (@d, @y3, N'direct', @now, N'members', @a1, @pair);
                """, ("@g", group), ("@y2", y2), ("@d", direct), ("@y3", y3), ("@now", now), ("@a1", a1.Person), ("@a2", a2.Person),
                ("@pair", $"zz-p0r-{stamp}"));
            check(await Moderates(a2, group) && !await Moderates(c, group), "A8: in a group chat its leader moderates, one who writes and lets in does not");
            check(!await Moderates(a1, direct) && !await Moderates(w, direct), "A8: a one-to-one chat has no moderator");
            check(!await Moderates(a1, Guid.NewGuid()), "A8: no chat, no moderator");
        }

        /* S6 — Zertifikate erneuern: nur, was nicht abgelaufen ist */
        private async Task RenewChecksAsync((Guid Account, Guid Root, Guid Person) a1, (Guid Account, Guid Root, Guid Person) r)
        {
            using var key = RSA.Create(2048);
            await ExecAsync("UPDATE app.role SET sign_public_key = @k WHERE id = @id;", ("@k", key.ExportSubjectPublicKeyInfo()), ("@id", a1.Person));

            var v = await AreaAsync($"zz-p0-rights V {stamp}");
            await MemberAsync(a1.Person, v, "admin", a1.Person);
            var due = await RoleAsync("group");
            await MemberAsync(due, v, "read", a1.Person, days: 100, issuedDaysAgo: 600);
            var gone = await RoleAsync("group");
            await MemberAsync(gone, v, "read", a1.Person, days: -10, issuedDaysAgo: 720);
            var fresh = await RoleAsync("group");
            await MemberAsync(fresh, v, "write", a1.Person);

            await using (var db = await OpenAsync())
            {
                var list = await Area.DueOfAsync(db, v, DateTimeOffset.UtcNow, default);
                check(list.Contains((due, "read")), "S6: a live certificate with less than a year left is listed");
                check(!list.Any(d => d.Role == gone), "S6: an expired certificate is not listed");
                check(!list.Any(d => d.Role == fresh) && !list.Any(d => d.Role == a1.Person), "S6: a certificate with more than a year left is not listed");
                var live = await Area.LiveOfAsync(db, v, DateTimeOffset.UtcNow, default);
                check(live.ContainsKey((due, "read")) && live.ContainsKey((fresh, "write")) && !live.Keys.Any(k => k.Role == gone),
                    "S6: only live memberships count as existing");
            }

            /* Die Glocke (Notify.cs) fragt dieselbe SQL in einem EXISTS — ein Bereich nur mit Abgelaufenem ist nicht fällig. */
            var v2 = await AreaAsync($"zz-p0-rights V2 {stamp}");
            await MemberAsync(a1.Person, v2, "admin", a1.Person);
            await MemberAsync(gone, v2, "read", a1.Person, days: -1, issuedDaysAgo: 730);
            check(await CountAsync($"SELECT CASE WHEN EXISTS ({Area.DueMemberships("@area")}) THEN 1 ELSE 0 END;",
                    ("@area", v2), ("@now", DateTimeOffset.UtcNow), ("@due", DateTimeOffset.UtcNow + Area.RenewBefore)) == 0,
                "S6: the bell does not call for renewing an expired membership");

            async Task<Area.RenewOutcome> Renew(Guid account, Guid issuer, Guid subject, string capability)
            {
                var issued = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
                Capabilities.TryParse(capability, out var cap);
                var record = new CertificateRecord
                {
                    Id = Guid.NewGuid(), SubjectRoleId = subject, ScopeKind = ScopeKind.Area, ScopeId = v, Capability = cap,
                    IssuedByRoleId = issuer, IssuedUtc = issued, ExpiresUtc = issued.AddDays(700)
                };
                var item = new Area.RenewItem(Ids.ToText(subject), new Area.Proof(Ids.ToText(record.Id), capability,
                    record.IssuedUtc.ToUnixTimeSeconds(), record.ExpiresUtc.ToUnixTimeSeconds(), Base64Url.Encode(record.Sign(key))));
                await using var db = await OpenAsync();
                return await Area.RenewOfAsync(db, account, v, issuer, [item], default);
            }

            var expired = await Renew(a1.Account, a1.Person, gone, "read");
            check(expired.Status == 409 && await LiveAsync(gone, v) == 0
                    && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE subject_role_id = @r AND scope_id = @v;", ("@r", gone), ("@v", v)) == 1,
                "S6: an expired certificate is not renewed — it stays expired (409), no new certificate");
            var renewed = await Renew(a1.Account, a1.Person, due, "read");
            check(renewed is { Status: 200, Renewed: 1, Skipped: 0 }
                    && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE subject_role_id = @r AND scope_id = @v AND revoked_at IS NULL AND expires_at > @t;",
                        ("@r", due), ("@v", v), ("@t", DateTimeOffset.UtcNow.AddDays(600))) == 1,
                "S6: a live certificate is renewed");
            check((await Renew(a1.Account, a1.Person, fresh, "write")) is { Status: 200, Renewed: 0, Skipped: 1 }, "S6: a fresh one is checked and skipped");
            check((await Renew(r.Account, r.Person, due, "read")).Status == 403, "S6: who cannot let people in cannot renew");
        }
    }
}
