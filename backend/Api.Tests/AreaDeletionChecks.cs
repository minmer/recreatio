using Api;
using Microsoft.Data.SqlClient;

/// <summary>
/// 2026-12-06 — EINEN BEREICH LÖSCHEN (AreaDeletion, AreaPurge) und das Löschen eines Kontos, das dieselbe Reinigung
/// benutzt. Ohne Datenbank: die Bestätigung und die Sperren. MIT Datenbank — nur, wenn <c>AREA_DELETION_DB</c> eine
/// eigene LocalDB nennt (nie die Produktion; jede andere Zeichenfolge wird abgelehnt): ein ganzer Aufbau aus Zeilen
/// (Lehrerin, Klasse mit Uczniowie und Link, Baza, ein Bereich mit Formular, Einsendung, Rozmowa, Termin und Seiten,
/// ein Unterbereich, ein eigener Bereich, ein Schüler-Konto), dann Vorschau, Sperren, Löschen und das Konto.
/// </summary>
internal static class AreaDeletionChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        check(AreaDeletion.ConfirmMatches(" Klasa 3b ", "Klasa 3b") && AreaDeletion.ConfirmMatches("klasa 3B", "Klasa 3b"),
            "area deletion: the typed name matches without case and edges");
        check(!AreaDeletion.ConfirmMatches("Klasa 3", "Klasa 3b") && !AreaDeletion.ConfirmMatches(null, "Klasa 3b") && !AreaDeletion.ConfirmMatches("  ", "Klasa 3b"),
            "area deletion: anything else (or nothing) is not a confirmation");
        var plan = (params AreaDeletion.Blocker[] blockers) => new AreaDeletion.Plan("x", [.. blockers], new Dictionary<string, int>(), [], [], [], []);
        check(!plan().Blocked && !plan().NeedsLetGo, "area deletion: nothing in the way — may delete");
        check(plan(new AreaDeletion.Blocker("uses", null, true)) is { Blocked: false, NeedsLetGo: true }, "area deletion: a base used elsewhere needs the extra consent, it does not block");
        check(plan(new AreaDeletion.Blocker("children"), new AreaDeletion.Blocker("uses", null, true)).Blocked, "area deletion: a hard reason blocks whatever the consent");

        var connection = Environment.GetEnvironmentVariable("AREA_DELETION_DB");
        if (string.IsNullOrWhiteSpace(connection)) { Console.WriteLine("AreaDeletionChecks: AREA_DELETION_DB not set — database checks skipped."); return; }
        if (!connection.Contains("(localdb)", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("AREA_DELETION_DB must name a LocalDB — never the production database.");
        await new Scenario(connection, check).RunAsync();
    }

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

        /* -- Bausteine ------------------------------------------------------------------------- */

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

        private async Task<Guid> AreaAsync(string name, Guid? parent = null, Guid? personal = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, parent_area_id, personal_role_id) VALUES (@id, @name, 1, @now, @parent, @personal);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", name), ("@now", now), ("@parent", (object?)parent ?? DBNull.Value), ("@personal", (object?)personal ?? DBNull.Value));
            return id;
        }

        /// <summary>Ein Zertifikat und der Epochenschlüssel — wie <c>joinArea</c> im Browser es hinterlässt.</summary>
        private async Task MemberAsync(Guid role, Guid area, string capability, Guid by)
        {
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                VALUES (NEWID(), @role, N'area', @area, @cap, @by, @b, @now, DATEADD(day, 700, @now));
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @by, @now);
                """, ("@role", role), ("@area", area), ("@cap", capability), ("@by", by), ("@b", Blob), ("@now", now));
        }

        private async Task<Guid> LibraryAsync(Guid area, string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind) VALUES (@id, @area, 1, @b, @now, @now, @kind);
                INSERT INTO app.library_entry (id, library_id, kind, epoch, version, created_at, updated_at, sealed) VALUES (NEWID(), @id, N'question', 1, 1, @now, @now, @b);
                """, ("@id", id), ("@area", area), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task AnswerAsync(Guid library, Guid area, Guid holder) =>
            await ExecAsync("""
                INSERT INTO app.learn_batch (id, library_id, area_id, holder_role_id, kind, sealed, key_for_holder, created_at)
                VALUES (NEWID(), @lib, @area, @holder, N'answers', @b, @b, @now);
                """, ("@lib", library), ("@area", area), ("@holder", holder), ("@b", Blob), ("@now", now));

        private async Task KeyAsync(Guid area, string kind, string key, Guid refId) =>
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, updated_at) VALUES (@a, @k, @key, @ref, @now);",
                ("@a", area), ("@k", kind), ("@key", key), ("@ref", refId), ("@now", now));

        private static List<Guid> Mine(params Guid[] roles) => [.. roles];

        /* -- Der Ablauf ------------------------------------------------------------------------ */

        public async Task RunAsync()
        {
            await CoverageAsync();

            /* Die Lehrerin T, ein anderer O, ein Schüler A. */
            var t = await AccountAsync($"zz-adel-t-{stamp}");
            var o = await AccountAsync($"zz-adel-o-{stamp}");
            var a = await AccountAsync($"zz-adel-a-{stamp}");

            /* Die Baza (Bereich B mit einer Bibliothek der Art knowledge), daneben ein Bereich K, der bleibt. */
            var b = await AreaAsync($"Baza {stamp}");
            await MemberAsync(t.Person, b, "admin", t.Person);
            var lib = await LibraryAsync(b, "knowledge");
            var k = await AreaAsync($"Bleibt {stamp}");
            await MemberAsync(t.Person, k, "admin", t.Person);
            await MemberAsync(a.Person, k, "read", t.Person);

            /* Die Klasse C unter B: Uczniowie S (Gruppe, liest C und B), der Link L (hält S), A hat den Link eingelöst und antwortet. */
            var c = await AreaAsync($"Klasa {stamp}", b);
            await MemberAsync(t.Person, c, "admin", t.Person);
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, created_at, updated_at) VALUES (@a, N'class', @now, @now);", ("@a", c), ("@now", now));
            var s = await RoleAsync("group");
            await HoldsAsync(t.Person, s);
            await MemberAsync(s, c, "read", t.Person);
            await MemberAsync(s, b, "read", t.Person);
            var l = await RoleAsync("role");
            await HoldsAsync(t.Person, l);
            await HoldsAsync(l, s);
            var invitation = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose)
                VALUES (@id, @l, @tok, @b, @by, @now, DATEADD(day, 365, @now), N'area-link');
                INSERT INTO app.invitation_redemption (invitation_id, role_id, redeemed_at) VALUES (@id, @a, @now);
                """, ("@id", invitation), ("@l", l), ("@tok", Guid.NewGuid().ToByteArray().Concat(Guid.NewGuid().ToByteArray()).ToArray()), ("@b", Blob), ("@by", t.Person), ("@a", a.Person), ("@now", now));
            await HoldsAsync(a.Person, l);
            await KeyAsync(c, "role", "students", s);
            await KeyAsync(c, "link", "class-join", invitation);
            await KeyAsync(c, "library", "base-" + lib.ToString("D"), lib);
            await AnswerAsync(lib, c, a.Person);
            await AnswerAsync(lib, b, t.Person);

            /* Ein Bereich X mit allem: Formular + Einsendung, Rozmowa + Nachricht, Kalender + Termin, zwei Seiten, ein Unterbereich Y. */
            var x = await AreaAsync($"Oaza {stamp}");
            await MemberAsync(t.Person, x, "admin", t.Person);
            await MemberAsync(a.Person, x, "write", t.Person);
            var form = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @x);
                INSERT INTO app.registration (id, part_id, submitted_at, role_id) VALUES (NEWID(), @m, @now, @o);
                """, ("@m", form), ("@now", now), ("@x", x), ("@o", o.Person));
            var chat = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.chat (id, area_id, kind, created_at, posting_policy, created_by_role_id) VALUES (@id, @x, N'area', @now, N'members', @t);
                INSERT INTO app.chat_message (id, chat_id, epoch, body_sha256, signature, signed_at, created_at, author_role_id, body_sealed)
                VALUES (NEWID(), @id, 1, @b, @b, @now, @now, @t, @b);
                """, ("@id", chat), ("@x", x), ("@now", now), ("@t", t.Person), ("@b", Blob));
            var calendar = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.calendar (id, area_id, title, created_at) VALUES (@id, @x, N'Kalendarz', @now);
                INSERT INTO app.calendar_item (id, calendar_id, owner_role_id, starts_at, ends_at, created_at, updated_at, visibility_area_id)
                VALUES (NEWID(), @id, @t, @now, DATEADD(hour, 1, @now), @now, @now, @x);
                """, ("@id", calendar), ("@x", x), ("@now", now), ("@t", t.Person));
            var only = Guid.NewGuid();
            var shared = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (@only, @p1, @now, @t, @now), (@shared, @p2, @now, @t, @now);
                INSERT INTO app.slug_area (slug_id, area_id) VALUES (@only, @x), (@shared, @x), (@shared, @k);
                INSERT INTO app.slug_page (slug_id, title, updated_at) VALUES (@only, N'Strona', @now), (@shared, N'Wspólna', @now);
                INSERT INTO app.slug_part (id, slug_id, kind, position, layout, created_at, module_id) VALUES (NEWID(), @only, N'form', 0, N'{}', @now, @m), (NEWID(), @shared, N'form', 0, N'{}', @now, @m);
                """, ("@only", only), ("@shared", shared), ("@p1", $"zz-adel-{stamp}/tylko"), ("@p2", $"zz-adel-{stamp}/wspolna"), ("@now", now), ("@t", t.Person),
                ("@x", x), ("@k", k), ("@m", form));
            var y = await AreaAsync($"Podobszar {stamp}", x);
            await MemberAsync(t.Person, y, "admin", t.Person);

            /* Der eigene Bereich der Person T. */
            var personal = await AreaAsync($"Moje {stamp}", personal: t.Person);
            await MemberAsync(t.Person, personal, "admin", t.Person);

            /* -- Vorschau und Sperren ------------------------------------------------------------ */

            await using (var db = await OpenAsync())
                check(await AreaDeletion.PreviewOfAsync(db, Mine(o.Root, o.Person), x, default) is null, "area deletion: someone who does not lead the area gets nothing (404)");
            await using (var db = await OpenAsync())
                check(await AreaDeletion.PreviewOfAsync(db, Mine(t.Root, t.Person, a.Person), x, default) is null == false, "area deletion: the leader gets the preview");
            await using (var db = await OpenAsync())
            {
                var p = await AreaDeletion.PreviewOfAsync(db, Mine(t.Root, t.Person), personal, default);
                check(p is { Blocked: true } && p.Blockers.Any(z => z.Code == "personal"), "area deletion: a personal area is never deleted");
            }
            await using (var db = await OpenAsync())
            {
                var p = await AreaDeletion.PreviewOfAsync(db, Mine(t.Root, t.Person), x, default);
                check(p is { Blocked: true } && p.Blockers.Any(z => z.Code == "children"), "area deletion: an area with a child area is refused (and the child is named)");
                check(p!.Counts["forms"] == 1 && p.Counts["submissions"] == 1 && p.Counts["chats"] == 1 && p.Counts["messages"] == 1 && p.Counts["items"] == 1,
                    "area deletion: the preview counts forms, submissions, chats, messages, calendar items");
                check(p.EmptiedPages.SequenceEqual([$"zz-adel-{stamp}/tylko"]) && p.UnboundPages.SequenceEqual([$"zz-adel-{stamp}/wspolna"]),
                    "area deletion: a page only of this area is emptied, a shared one only loses the binding");
            }
            await using (var db = await OpenAsync())
            {
                var outcome = await AreaDeletion.DeleteOfAsync(db, Mine(t.Root, t.Person), x, $"Oaza {stamp}", false, default);
                check(outcome.Code == "blocked" && await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @x;", ("@x", x)) == 1,
                    "area deletion: refused with a child area, nothing changed");
            }
            await using (var db = await OpenAsync())
            {
                var outcome = await AreaDeletion.DeleteOfAsync(db, Mine(o.Root, o.Person), c, $"Klasa {stamp}", false, default);
                check(outcome.Code == "notAdmin", "area deletion: someone who does not lead it cannot delete it");
            }

            /* -- Die Klasse ------------------------------------------------------------------------ */

            await using (var db = await OpenAsync())
            {
                var p = await AreaDeletion.PreviewOfAsync(db, Mine(t.Root, t.Person), c, default);
                check(p is { Blocked: false, NeedsLetGo: false } && p.Roles.Count == 2 && p.Counts["links"] == 1 && p.Counts["answers"] == 0 && p.Counts["keptAnswers"] == 1,
                    "class: deletable; the students role and the link role go, one link; the student's own answers are kept");
            }
            await using (var db = await OpenAsync())
                check((await AreaDeletion.DeleteOfAsync(db, Mine(t.Root, t.Person), c, "Klasa", false, default)).Code == "confirm", "class: a wrong name does not delete");
            await using (var db = await OpenAsync())
                check((await AreaDeletion.DeleteOfAsync(db, Mine(t.Root, t.Person), c, $"klasa {stamp}", false, default)).Code is null, "class: deleted with its name");

            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @c;", ("@c", c)) == 0, "class: the area is gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.area_import_key WHERE area_id = @c;", ("@c", c)) == 0, "class: its keys (students, join link, base) are gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE area_id = @c;", ("@c", c)) == 0, "class: the students' answers in the class are gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.role WHERE id IN (@s, @l) AND revoked_at IS NOT NULL AND wrap_private_sealed IS NULL AND sign_private_sealed IS NULL AND display_name_sealed IS NULL;", ("@s", s), ("@l", l)) == 2,
                "class: the students role and the link role are tombstones (revoked, no keys, no name)");
            check(await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE subject_role_id IN (@s, @l);", ("@s", s), ("@l", l)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE role_id IN (@s, @l) OR key_ref IN (@s, @l);", ("@s", s), ("@l", l)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.role_edge WHERE from_role_id IN (@s, @l) OR to_role_id IN (@s, @l);", ("@s", s), ("@l", l)) == 0,
                "class: no certificate, key or edge of those roles is left (also not the read of the base)");
            check(await CountAsync("SELECT COUNT(*) FROM app.invitation WHERE id = @i;", ("@i", invitation)) == 0, "class: the join link is gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @b;", ("@b", b)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.library WHERE id = @l;", ("@l", lib)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE area_id = @b AND holder_role_id = @t;", ("@b", b), ("@t", t.Person)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE area_id = @b AND holder_role_id = @a AND key_for_area IS NULL;", ("@b", b), ("@a", a.Person)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE subject_role_id = @t AND scope_id = @b AND capability = N'admin';", ("@t", t.Person), ("@b", b)) == 1,
                "class: the base area, its base and its answers stay, the student's answer moved next to the base; the teacher still leads it");
            check(await CountAsync("SELECT COUNT(*) FROM app.role WHERE id IN (@t, @a) AND revoked_at IS NULL;", ("@t", t.Person), ("@a", a.Person)) == 2,
                "class: persons are never touched");

            /* -- Die Baza, anderswo benutzt ---------------------------------------------------------- */

            var u = await AreaAsync($"Kurs {stamp}");
            await MemberAsync(t.Person, u, "admin", t.Person);
            await KeyAsync(u, "library", "base-" + lib.ToString("D"), lib);
            await AnswerAsync(lib, u, a.Person);
            await using (var db = await OpenAsync())
            {
                var p = await AreaDeletion.PreviewOfAsync(db, Mine(t.Root, t.Person), b, default);
                check(p is { Blocked: false, NeedsLetGo: true } && p.Blockers.Single().Code == "uses", "base: used by a course elsewhere — needs the extra consent");
            }
            await using (var db = await OpenAsync())
                check((await AreaDeletion.DeleteOfAsync(db, Mine(t.Root, t.Person), b, $"Baza {stamp}", false, default)).Code == "uses", "base: without the consent nothing goes");
            await using (var db = await OpenAsync())
                check((await AreaDeletion.DeleteOfAsync(db, Mine(t.Root, t.Person), b, $"Baza {stamp}", true, default)).Code is null, "base: with the consent it goes");
            check(await CountAsync("SELECT COUNT(*) FROM app.library WHERE id = @l;", ("@l", lib)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE library_id = @l;", ("@l", lib)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE library_id = @l;", ("@l", lib)) == 0,
                "base: the base, its entries and every answer to it are gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @u;", ("@u", u)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.area_import_key WHERE area_id = @u;", ("@u", u)) == 0,
                "base: the course stays and no longer remembers the base");

            /* -- Der Bereich X, nachdem der Unterbereich umgehängt ist -------------------------------- */

            await ExecAsync("UPDATE app.area SET parent_area_id = NULL WHERE id = @y;", ("@y", y));

            /* 2026-12-23 (Phase 0) — eine Wurzel mit behaltener alter Fassung, eine geteilte Annahme und die Vergleiche. */
            await ExecAsync("""
                INSERT INTO app.area_setup (area_id, epoch, sealed_blob, version, role_id, updated_at) VALUES (@x, 1, @b, 2, @t, @now);
                INSERT INTO app.area_setup_history (id, area_id, epoch, sealed_blob, version, created_at, kept) VALUES (NEWID(), @x, 1, @b, 1, @now, 1);
                INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at) VALUES (@x, @b, @b, @t, @now);
                INSERT INTO app.intake_holder (area_id, role_id, private_key_sealed, made_at, made_by_role_id) VALUES (@x, @a, @b, @now, @t);
                INSERT INTO app.move_check (id, kind, ref_id, area_id, compared_at, compared_by_role_id, equal)
                VALUES (NEWID(), N'community-root', @x, @x, @now, @t, 1), (NEWID(), N'intake', @x, @x, @now, @t, 1), (NEWID(), N'seat', NEWID(), @x, @now, @t, 1);
                """, ("@x", x), ("@b", Blob), ("@t", t.Person), ("@a", a.Person), ("@now", now));

            await using (var db = await OpenAsync())
                check((await AreaDeletion.DeleteOfAsync(db, Mine(t.Root, t.Person), x, $"Oaza {stamp}", false, default)).Code is null, "area: deleted once the child is moved out");
            check(await CountAsync("SELECT COUNT(*) FROM app.area_setup WHERE area_id = @x;", ("@x", x)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.area_setup_history WHERE area_id = @x;", ("@x", x)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.intake WHERE area_id = @x;", ("@x", x)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.intake_holder WHERE area_id = @x;", ("@x", x)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.move_check WHERE area_id = @x;", ("@x", x)) == 0,
                "area: its community setup with the kept version, the shared intake key and the comparisons go with it");
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @x;", ("@x", x)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.module WHERE id = @m;", ("@m", form)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.registration WHERE part_id = @m;", ("@m", form)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.chat WHERE id = @c;", ("@c", chat)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.chat_message WHERE chat_id = @c;", ("@c", chat)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.calendar_item WHERE calendar_id = @c;", ("@c", calendar)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id = @x;", ("@x", x)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE key_ref = @x;", ("@x", x)) == 0,
                "area: form, submission, chat, message, calendar item, certificates and keys are gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.slug WHERE id = @s;", ("@s", only)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.slug_page WHERE slug_id = @s;", ("@s", only)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.slug_part WHERE slug_id IN (@s, @w);", ("@s", only), ("@w", shared)) == 0,
                "area: its own page keeps the address but is emptied; its form is gone from every page");
            check(await CountAsync("SELECT COUNT(*) FROM app.slug_page WHERE slug_id = @w;", ("@w", shared)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.slug_area WHERE slug_id = @w;", ("@w", shared)) == 1,
                "area: the shared page stays, bound to the other area only");
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id IN (@k, @y, @p);", ("@k", k), ("@y", y), ("@p", personal)) == 3
                && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id = @k;", ("@k", k)) == 2,
                "area: other areas are untouched");

            await WithChildrenAsync(t, o);

            /* -- Das Konto des Schülers (dieselbe Reinigung) ------------------------------------------ */

            var own = await AreaAsync($"Prywatny {stamp}");
            await MemberAsync(a.Person, own, "admin", a.Person);
            await ExecAsync("""
                INSERT INTO app.calendar (id, area_id, title, created_at) VALUES (@cal, @own, N'Mój', @now);
                INSERT INTO app.calendar_item (id, calendar_id, owner_role_id, starts_at, ends_at, created_at, updated_at, visibility_area_id)
                VALUES (NEWID(), @cal, @a, @now, DATEADD(hour, 1, @now), @now, @now, @own);
                """, ("@cal", Guid.NewGuid()), ("@own", own), ("@a", a.Person), ("@now", now));
            Dictionary<string, int> removed;
            await using (var db = await OpenAsync())
                removed = await AccountDeletion.PurgeAsync(db, a.Account, new AreaPurge.Leftovers(), default);
            check(removed["areas"] == 1 && removed["roles"] >= 2, "account deletion: its private area and its roles are counted");
            check(await CountAsync("SELECT COUNT(*) FROM app.account WHERE id = @a;", ("@a", a.Account)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @own;", ("@own", own)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.calendar WHERE area_id = @own;", ("@own", own)) == 0,
                "account deletion: the account and its private area (with its calendar) are gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.role WHERE id = @p AND revoked_at IS NOT NULL AND wrap_private_sealed IS NULL;", ("@p", a.Person)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @k;", ("@k", k)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id = @k;", ("@k", k)) == 1,
                "account deletion: the person is a tombstone; the shared area stays, only its certificate went");
        }

        /// <summary>
        /// 2026-12-23 — MIT ALLEN UNTERBEREICHEN: W (T führt) mit W1, W2 ⊃ W2a, W3 und einem Formular mit Kleinbereichen.
        /// Erst steht jeder im Weg, der ausser T hineinkommt — ein anderes Konto, ein Link, ein Mensch mit Platz —, und
        /// ein privater Bereich darunter geht nie mit; ist das alles weg, geht der ganze Baum in einem Zug.
        /// </summary>
        private async Task WithChildrenAsync((Guid Account, Guid Root, Guid Person) t, (Guid Account, Guid Root, Guid Person) o)
        {
            var w = await AreaAsync($"Drzewo {stamp}");
            await MemberAsync(t.Person, w, "admin", t.Person);
            await MemberAsync(o.Person, w, "read", t.Person);
            var w1 = await AreaAsync($"Drzewo-1 {stamp}", w);
            await MemberAsync(t.Person, w1, "admin", t.Person);
            var w2 = await AreaAsync($"Drzewo-2 {stamp}", w);
            var w2a = await AreaAsync($"Drzewo-2a {stamp}", w2);
            await MemberAsync(t.Person, w2a, "read", t.Person);
            var w3 = await AreaAsync($"Drzewo-3 {stamp}", w);
            await MemberAsync(t.Person, w3, "admin", t.Person);
            await MemberAsync(o.Person, w3, "read", t.Person);
            var w4 = await AreaAsync($"Drzewo-4 {stamp}", w, personal: await RoleAsync("person"));
            await MemberAsync(t.Person, w4, "admin", t.Person);

            /* Ein Formular in W mit einem virtuellen Bereich und dem Kleinbereich einer Einsendung, in dem O liest — kein Unterbereich. */
            var form = Guid.NewGuid();
            var registration = Guid.NewGuid();
            var v = await AreaAsync($"Drzewo-v {stamp}", w);
            var mini = await AreaAsync($"Drzewo-mini {stamp}", v);
            await ExecAsync("""
                INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @w);
                INSERT INTO app.registration (id, part_id, submitted_at, role_id) VALUES (@r, @m, @now, @o);
                INSERT INTO app.virtual_area (area_id, module_id, submitter_level, position, created_by_role_id, created_at) VALUES (@v, @m, N'write', 0, @t, @now);
                INSERT INTO app.area_instance (area_id, virtual_area_id, registration_id, created_by_role_id, created_at) VALUES (@mini, @v, @r, @t, @now);
                """, ("@m", form), ("@r", registration), ("@w", w), ("@v", v), ("@mini", mini), ("@o", o.Person), ("@t", t.Person), ("@now", now));
            await MemberAsync(o.Person, mini, "write", t.Person);

            async Task<AreaDeletion.Plan?> LookAsync(bool children)
            {
                await using var db = await OpenAsync();
                return await AreaDeletion.PreviewOfAsync(db, Mine(t.Root, t.Person), w, default, t.Account, children);
            }
            async Task<AreaDeletion.Outcome> GoAsync(bool letGoLinks = false)
            {
                await using var db = await OpenAsync();
                return await AreaDeletion.DeleteOfAsync(db, Mine(t.Root, t.Person), w, $"drzewo {stamp}", false, default, t.Account,
                    withChildren: true, letGoLinks: letGoLinks);
            }
            string OthersIn(AreaDeletion.Plan p) => System.Text.Json.JsonSerializer.Serialize(p.Blockers.FirstOrDefault(b => b.Code == "othersInside")?.Detail);
            string LinksIn(AreaDeletion.Plan? p) => System.Text.Json.JsonSerializer.Serialize(p?.Blockers.FirstOrDefault(b => b.Code == "linksInside")?.Detail);

            var plain = await LookAsync(false);
            check(plain is { Blocked: true } && plain.Blockers.Any(b => b.Code == "children") && plain.Counts["subAreas"] == 0,
                "with children: without the tick, areas inside still block (and none are counted)");

            var first = await LookAsync(true);
            check(first is { Blocked: true, WithChildren: true } && first.Blockers.All(b => b.Code != "children"),
                "with children: the areas inside no longer block as such");
            check(first!.Blockers.Any(b => b.Code == "childKept") && first.Counts["subAreas"] == 5 && first.Counts["instances"] == 2,
                "with children: a private area inside never goes along; five areas inside, the form's two small areas counted apart");
            var others = OthersIn(first);
            check(others.Contains($"Drzewo-3 {stamp}") && others.Contains("\"accounts\":1") && !others.Contains("Drzewo-v") && !others.Contains("Drzewo-mini")
                && !others.Contains($"Drzewo-1 {stamp}"),
                "with children: another account inside one of them blocks and is named; the main area's members and the form's small areas do not count");
            check((await GoAsync()).Code == "blocked" && await CountAsync("SELECT COUNT(*) FROM app.area WHERE id IN (@w, @a, @b, @c);", ("@w", w), ("@a", w1), ("@b", w2a), ("@c", w3)) == 4,
                "with children: refused while someone else is inside, nothing changed");

            /* Der private Bereich kommt heraus, O verliert W3 — nun führt ein Link (über eine Rolle, die W3 liest) hinein. */
            await ExecAsync("UPDATE app.area SET parent_area_id = NULL WHERE id = @x;", ("@x", w4));
            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE scope_id = @x AND subject_role_id = @o;", ("@x", w3), ("@o", o.Person), ("@now", now));
            var linkRole = await RoleAsync("role");
            await MemberAsync(linkRole, w3, "read", t.Person);
            var invitation = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose)
                VALUES (@id, @l, @tok, @b, @by, @now, DATEADD(day, 30, @now), N'area-link');
                """, ("@id", invitation), ("@l", linkRole), ("@tok", Guid.NewGuid().ToByteArray().Concat(Guid.NewGuid().ToByteArray()).ToArray()), ("@b", Blob), ("@by", t.Person), ("@now", now));
            /* 2026-12-24 — und ein zweiter Link, dessen Rolle W2 liest UND einen Bereich ausserhalb: er gilt dort weiter. */
            var outside = await AreaAsync($"Poza drzewem {stamp}");
            var wideRole = await RoleAsync("role");
            await MemberAsync(wideRole, w2, "read", t.Person);
            await MemberAsync(wideRole, outside, "read", t.Person);
            var wide = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose)
                VALUES (@id, @l, @tok, @b, @by, @now, DATEADD(day, 30, @now), N'area-link');
                """, ("@id", wide), ("@l", wideRole), ("@tok", Guid.NewGuid().ToByteArray().Concat(Guid.NewGuid().ToByteArray()).ToArray()), ("@b", Blob), ("@by", t.Person), ("@now", now));
            /* … und ein dritter wie in einer Wspólnota: sein Link hält eine Position (sie schreibt in W1), und die Position
               führt eine Adresse — so bleibt sie, und der Link mit ihr. */
            var position = await RoleAsync("role");
            await MemberAsync(position, w1, "write", t.Person);
            var heldRole = await RoleAsync("role");
            await HoldsAsync(heldRole, position);
            var held = Guid.NewGuid();
            var address = $"zz-adel-{stamp}/rejon";
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose)
                VALUES (@id, @l, @tok, @b, @by, @now, DATEADD(day, 30, @now), N'area-link');
                INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (NEWID(), @p, @now, @pos, @now);
                """, ("@id", held), ("@l", heldRole), ("@tok", Guid.NewGuid().ToByteArray().Concat(Guid.NewGuid().ToByteArray()).ToArray()), ("@b", Blob), ("@by", t.Person),
                ("@now", now), ("@p", address), ("@pos", position));
            var second = await LookAsync(true);
            check(second is { Blocked: false, NeedsLetGoLinks: true, NeedsLetGo: false } && second.Blockers.All(b => b.Code is not ("childKept" or "othersInside")),
                "with children: where only links lead in, it does not block — it needs the links consent");
            check(LinksIn(second).Contains($"Drzewo-3 {stamp}") && LinksIn(second).Contains($"Drzewo-2 {stamp}") && LinksIn(second).Contains("\"links\":1")
                && LinksIn(second).Contains($"Drzewo-1 {stamp}") && LinksIn(second).Contains("\"ending\":1") && LinksIn(second).Contains("\"staying\":2"),
                "with children: the links are named per area — one ends with its role, two keep working elsewhere");
            check(LinksIn(second).Contains($"\"areas\":[\"Poza drzewem {stamp}\"]") && LinksIn(second).Contains($"\"pages\":[\"{address}\"]"),
                "with children: where the staying links still lead is named — the area outside, and the address a held position leads");
            check((await GoAsync()).Code == "links" && await CountAsync("SELECT COUNT(*) FROM app.area WHERE id IN (@w, @c);", ("@w", w), ("@c", w3)) == 2,
                "with children: without the links consent it is refused, nothing changed");

            /* Die Links bleiben — nun ein Mensch mit persönlichem Link (ein Platz) in W2a. */
            var seat = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area)
                VALUES (@id, @area, @tok, @b, 1, @now, @b);
                """, ("@id", seat), ("@area", w2a), ("@tok", Guid.NewGuid().ToByteArray().Concat(Guid.NewGuid().ToByteArray()).ToArray()), ("@b", Blob), ("@now", now));
            var third = await LookAsync(true);
            check(third is { Blocked: true } && OthersIn(third).Contains($"Drzewo-2a {stamp}") && OthersIn(third).Contains("\"seats\":1")
                && !OthersIn(third).Contains($"Drzewo-3 {stamp}") && third.Blockers.Any(b => b.Code == "linksInside"),
                "with children: a person with a personal link in an area inside blocks hard — the links consent does not lift it");
            check((await GoAsync(letGoLinks: true)).Code == "blocked", "with children: a seat inside is refused even with the links consent");

            /* Der Platz ist zurückgenommen: nur noch Links führen hinein — mit der Zustimmung geht der ganze Baum. */
            await ExecAsync("UPDATE app.access SET revoked_at = @now WHERE id = @id;", ("@id", seat), ("@now", now));
            var fourth = await LookAsync(true);
            check(fourth is { Blocked: false, NeedsLetGoLinks: true } && fourth.Counts["subAreas"] == 4,
                "with children: with no one else inside but links, it may go — four areas inside");
            await using (var db = await OpenAsync())
                check((await AreaDeletion.DeleteOfAsync(db, Mine(t.Root, t.Person), w, $"drzewo {stamp}", false, default, t.Account)).Code == "blocked",
                    "with children: without the tick the same request is still refused");
            check((await GoAsync()).Code == "links", "with children: with the tick but without the links consent still refused");
            check((await GoAsync(letGoLinks: true)).Code is null, "with children: deleted with both ticks");
            check(await CountAsync("SELECT COUNT(*) FROM app.invitation WHERE id = @i;", ("@i", invitation)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.invitation WHERE id = @i AND revoked_at IS NULL;", ("@i", wide)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.role WHERE id = @r AND revoked_at IS NULL;", ("@r", wideRole)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE subject_role_id = @r AND scope_id = @x;", ("@r", wideRole), ("@x", outside)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE subject_role_id = @r AND scope_id = @x;", ("@r", wideRole), ("@x", w2)) == 0,
                "with children: the link that led only here is gone; the other still opens the area outside, no longer the tree");
            check(await CountAsync("SELECT COUNT(*) FROM app.invitation WHERE id = @i AND revoked_at IS NULL;", ("@i", held)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.slug WHERE path = @p AND claimed_by_role_id = @r;", ("@p", address), ("@r", position)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.role WHERE id = @r AND revoked_at IS NULL;", ("@r", position)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE subject_role_id = @r;", ("@r", position)) == 0,
                "with children: the position that leads an address stays with it (and the link holding it), without its place in the tree");
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id IN (@w, @a, @b, @c, @d, @v, @m);",
                    ("@w", w), ("@a", w1), ("@b", w2), ("@c", w2a), ("@d", w3), ("@v", v), ("@m", mini)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id IN (@a, @c, @d);", ("@a", w1), ("@c", w2a), ("@d", w3)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.access WHERE id = @s;", ("@s", seat)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.module WHERE id = @m;", ("@m", form)) == 0,
                "with children: the whole tree is gone — areas, certificates, the seat, the form");
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @p AND parent_area_id IS NULL;", ("@p", w4)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.role WHERE id = @l AND revoked_at IS NOT NULL;", ("@l", linkRole)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.role WHERE id IN (@t, @o) AND revoked_at IS NULL;", ("@t", t.Person), ("@o", o.Person)) == 2,
                "with children: the private area moved out stays; the link role that existed only there is a tombstone; persons stay");
        }

        /// <summary>Jede Tabelle mit einem Fremdschlüssel (ohne Kaskade) auf einen Bereich oder auf das, was in ihm liegt, steht in der Reinigung.</summary>
        private async Task CoverageAsync()
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("""
                SELECT DISTINCT OBJECT_NAME(fk.parent_object_id)
                  FROM sys.foreign_keys fk
                 WHERE fk.delete_referential_action = 0
                   AND OBJECT_NAME(fk.referenced_object_id) IN (N'area', N'library', N'library_entry', N'module', N'chat', N'chat_message',
                       N'calendar', N'calendar_item', N'cogita_session', N'access', N'registration', N'form_step', N'task', N'resource')
                   AND OBJECT_NAME(fk.parent_object_id) <> N'area';
                """, c);
            var missing = new List<string>();
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var table = reader.GetString(0);
                if (!System.Text.RegularExpressions.Regex.IsMatch(AreaPurge.Text, $@"app\.{table}\b")) missing.Add(table);
            }
            check(missing.Count == 0, $"area purge: every table pointing at an area (or at what lies in it) is handled — missing: {string.Join(", ", missing)}");
        }
    }
}
