using Api;
using Microsoft.Data.SqlClient;

/// <summary>
/// 2026-12-23 — Phase 0, P0.5 (PEOPLE-AND-GROUPS.md §8.2, §12.2, §13.2) — KLASSEN. Wohin die Antworten gehen (B3) und wie ein
/// Gast heisst (B14) rechnet der Browser (<c>frontend/scripts/app-class-choice-check.mjs</c>); hier: WAS VOM FORTSCHRITT BLEIBT,
/// WENN EINE KLASSE GELÖSCHT WIRD (B16). Ohne Datenbank: die Bedingung selbst. MIT Datenbank (nur, wenn <c>PHASE0_DB</c> eine
/// LocalDB nennt): eine Klasse mit einem Schüler mit eigenem Bereich, einem ohne, einem Gast der Klasse und einem Platz eines
/// anderen Bereichs — löschen — der eigene Fortschritt steht in der eigenen Liste (dieselbe Abfrage wie der Dienst), kein Bereich
/// liest ihn mehr, der Gast und sein Fortschritt sind weg. Testzeilen tragen <c>zz-p0cls-</c>.
/// </summary>
internal static class ClassChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        var kept = AreaPurge.KeptBatch;
        check(kept.Contains("#dead") && kept.Contains("#libs") && kept.Contains("#doomed"),
            "class deletion: a batch stays only if its area dies, its base does not and its holder lives");
        check(kept.Contains("N'flags', N'counts'") && kept.Contains("NOT IN"),
            "class deletion: hints for the authors (flags, counts) never stay");
        check(kept.Contains("app.access x WHERE x.area_id IN (SELECT id FROM #dead)"),
            "class deletion: a seat of the dying area does not keep its batches (nobody opens them again)");
        var text = AreaPurge.Text;
        var move = text.IndexOf("INSERT INTO #keep", StringComparison.Ordinal);
        var drop = text.IndexOf("DELETE FROM app.learn_batch WHERE area_id IN (SELECT id FROM #dead)", StringComparison.Ordinal);
        var seats = text.IndexOf("DELETE FROM app.access", StringComparison.Ordinal);
        check(move >= 0 && drop > move && (seats < 0 || seats > move),
            "class deletion: the kept batches are moved before the area's batches and seats are deleted");
        check(text.Contains("b.key_for_area = NULL") && text.Contains("area_epoch = NULL"),
            "class deletion: a moved batch loses its key for the old area (only the holder opens it)");

        var connection = Phase0Db.Connection("ClassChecks");
        if (connection is null) return;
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

        /* -- Bausteine (wie AreaDeletionChecks) ------------------------------------------------- */

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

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

        private async Task MemberAsync(Guid role, Guid area, string capability, Guid by)
        {
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                VALUES (NEWID(), @role, N'area', @area, @cap, @by, @b, @now, DATEADD(day, 700, @now));
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @by, @now);
                """, ("@role", role), ("@area", area), ("@cap", capability), ("@by", by), ("@b", Blob), ("@now", now));
        }

        private async Task<Guid> LibraryAsync(Guid area)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind) VALUES (@id, @area, 1, @b, @now, @now, N'knowledge');
                INSERT INTO app.library_entry (id, library_id, kind, epoch, version, created_at, updated_at, sealed) VALUES (NEWID(), @id, N'question', 1, 1, @now, @now, @b);
                """, ("@id", id), ("@area", area), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task KeyAsync(Guid area, string kind, string key, Guid refId) =>
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, updated_at) VALUES (@a, @k, @key, @ref, @now);",
                ("@a", area), ("@k", kind), ("@key", key), ("@ref", refId), ("@now", now));

        /// <summary>Ein Platz ohne Konto (ein Gast über den Link der Klasse), mit seiner Identität (0053).</summary>
        private async Task<Guid> SeatAsync(Guid area, Guid? invitation)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, origin, invitation_id)
                VALUES (@id, @area, @tok, @b, 1, @now, @b, N'link', @inv);
                INSERT INTO app.seat_identity (access_id, wrap_public_key, sign_public_key, private_sealed, created_at) VALUES (@id, @b, @b, @b, @now);
                """, ("@id", id), ("@area", area), ("@tok", Guid.NewGuid().ToByteArray().Concat(Guid.NewGuid().ToByteArray()).ToArray()),
                ("@b", Blob), ("@now", now), ("@inv", (object?)invitation ?? DBNull.Value));
            return id;
        }

        /// <summary>
        /// Ein Stapel, wie <c>sealBatch</c> ihn schickt: für den Halter versiegelt, dazu (wenn <paramref name="forArea"/>) der
        /// Schlüssel für den Bereich (Epoche 1). Jeder Stapel hat eigene Bytes — so zeigt der Test, dass sie unverändert bleiben.
        /// </summary>
        private async Task<(Guid Id, byte[] Sealed)> BatchAsync(Guid library, Guid area, string kind, Guid? role = null, Guid? seat = null, bool forArea = true)
        {
            var id = Guid.NewGuid();
            var sealedBytes = id.ToByteArray();
            var holderKey = role is null && seat is null ? null : Guid.NewGuid().ToByteArray();
            await ExecAsync("""
                INSERT INTO app.learn_batch (id, library_id, area_id, holder_role_id, holder_access_id, kind, sealed, key_for_holder, key_for_area, area_epoch, created_at)
                VALUES (@id, @lib, @area, @role, @seat, @kind, @sealed, CONVERT(varbinary(max), @holder), CONVERT(varbinary(max), @forArea), @epoch, @now);
                """, ("@id", id), ("@lib", library), ("@area", area), ("@role", (object?)role ?? DBNull.Value), ("@seat", (object?)seat ?? DBNull.Value),
                ("@kind", kind), ("@sealed", sealedBytes), ("@holder", (object?)holderKey ?? DBNull.Value),
                ("@forArea", forArea ? Blob : (object)DBNull.Value), ("@epoch", forArea ? 1 : (object)DBNull.Value), ("@now", now));
            return (id, sealedBytes);
        }

        /// <summary>Die Kennungen, die eine der beiden Abfragen des Dienstes liefert (die erste Ergebnismenge ist die Zeit).</summary>
        private async Task<HashSet<Guid>> IdsAsync(Func<SqlConnection, SqlCommand> make)
        {
            await using var c = await OpenAsync();
            await using var cmd = make(c);
            await using var reader = await cmd.ExecuteReaderAsync();
            await reader.NextResultAsync();
            var ids = new HashSet<Guid>();
            while (await reader.ReadAsync()) ids.Add(reader.GetGuid(0));
            return ids;
        }

        private async Task<List<Guid>> RolesOfAsync(Guid account)
        {
            await using var c = await OpenAsync();
            return (await Workspace.RolesOfAsync(c, account, default)).Select(r => r.Id).ToList();
        }

        /* -- Der Ablauf ---------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            /* Die Lehrerin T; A (Konto mit eigenem Bereich P), A2 (Konto ohne eigenen Bereich, wie viele über den QR-Code angelegte). */
            var t = await AccountAsync($"zz-p0cls-t-{stamp}");
            var a = await AccountAsync($"zz-p0cls-a-{stamp}");
            var a2 = await AccountAsync($"zz-p0cls-a2-{stamp}");
            var p = await AreaAsync($"zz-p0cls Moje {stamp}", personal: a.Person);
            await MemberAsync(a.Person, p, "admin", a.Person);

            /* Die Baza B mit der Bibliothek; ein anderer Bereich K, der bleibt, mit einem Platz O (kein Platz der Klasse). */
            var b = await AreaAsync($"zz-p0cls Baza {stamp}");
            await MemberAsync(t.Person, b, "admin", t.Person);
            var lib = await LibraryAsync(b);
            var k = await AreaAsync($"zz-p0cls Inny {stamp}");
            await MemberAsync(t.Person, k, "admin", t.Person);
            var other = await SeatAsync(k, null);

            /* Die Klasse C unter B: Uczniowie S, Link L (hält S), A und A2 haben ihn eingelöst, G ist ein Gast der Klasse. */
            var name = $"zz-p0cls Klasa {stamp}";
            var c = await AreaAsync(name, b);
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
                """, ("@id", invitation), ("@l", l), ("@tok", Guid.NewGuid().ToByteArray().Concat(Guid.NewGuid().ToByteArray()).ToArray()), ("@b", Blob), ("@by", t.Person), ("@now", now));
            await HoldsAsync(a.Person, l);
            await HoldsAsync(a2.Person, l);
            var guest = await SeatAsync(c, invitation);
            await KeyAsync(c, "role", "students", s);
            await KeyAsync(c, "link", "class-join", invitation);
            await KeyAsync(c, "library", "base-" + lib.ToString("D"), lib);

            /* Der Fortschritt: in der Klasse (mit Schlüssel für sie), dazu A in seinem eigenen Bereich und T in der Baza. */
            var aAnswers = await BatchAsync(lib, c, "answers", role: a.Person);
            var aPosition = await BatchAsync(lib, c, "position", role: a.Person);
            var aOwn = await BatchAsync(lib, p, "answers", role: a.Person, forArea: false);
            var a2Answers = await BatchAsync(lib, c, "answers", role: a2.Person);
            var gAnswers = await BatchAsync(lib, c, "answers", seat: guest);
            var oAnswers = await BatchAsync(lib, c, "answers", seat: other);
            var flags = await BatchAsync(lib, c, "flags");
            var tBase = await BatchAsync(lib, b, "answers", role: t.Person);

            var aRoles = await RolesOfAsync(a.Account);
            var classAreas = new List<Guid> { c };
            check((await IdsAsync(db => Cogita.AreaBatchesCommand(db, classAreas, lib, null, null, true))).SetEquals([aAnswers.Id, aPosition.Id, a2Answers.Id, gAnswers.Id, oAnswers.Id]),
                "class (before): the class reads its learners' batches (not the hints for the authors)");

            /* -- Die Klasse löschen ---------------------------------------------------------------- */

            await using (var db = await OpenAsync())
                check((await AreaDeletion.DeleteOfAsync(db, [t.Root, t.Person], c, name, false, default)).Code is null, "class deletion: the class is deleted");
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @c;", ("@c", c)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE area_id = @c;", ("@c", c)) == 0,
                "class deletion: the area is gone and nothing lies in it any more");

            /* A: beide Stapel stehen in P, ohne Schlüssel für einen Bereich, die versiegelten Bytes unverändert. */
            check(await CountAsync("""
                SELECT COUNT(*) FROM app.learn_batch
                 WHERE id IN (@x, @y) AND area_id = @p AND holder_role_id = @a AND key_for_area IS NULL AND area_epoch IS NULL AND key_for_holder IS NOT NULL
                   AND ((id = @x AND sealed = @sx) OR (id = @y AND sealed = @sy));
                """, ("@x", aAnswers.Id), ("@y", aPosition.Id), ("@p", p), ("@a", a.Person), ("@sx", aAnswers.Sealed), ("@sy", aPosition.Sealed)) == 2,
                "class deletion: the account learner's own progress moved to their own area, sealed for them as before, no key for any area");
            var aOwnList = await IdsAsync(db => Cogita.OwnBatchesCommand(db, aRoles, lib, null, null, true));
            check(aOwnList.SetEquals([aAnswers.Id, aPosition.Id, aOwn.Id]),
                "class deletion: the learner's own list (the service's query) still returns all their progress");
            check(await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE id = @x AND area_id = @p AND sealed = @s;", ("@x", aOwn.Id), ("@p", p), ("@s", aOwn.Sealed)) == 1,
                "class deletion: what the learner kept in their own area is untouched");

            /* A2 (kein eigener Bereich): der Stapel steht in der Baza, wieder nur für A2. */
            check(await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE id = @x AND area_id = @b AND key_for_area IS NULL AND area_epoch IS NULL AND sealed = @s;",
                    ("@x", a2Answers.Id), ("@b", b), ("@s", a2Answers.Sealed)) == 1
                && (await IdsAsync(db => Cogita.OwnBatchesCommand(db, [a2.Root, a2.Person], lib, null, null, true))).SetEquals([a2Answers.Id]),
                "class deletion: a learner without an own area keeps their progress beside the base, readable by their own list");

            /* Ein Platz eines anderen Bereichs: sein Stapel zieht in dessen Bereich. */
            check(await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE id = @x AND area_id = @k AND holder_access_id = @o AND key_for_area IS NULL;",
                    ("@x", oAnswers.Id), ("@k", k), ("@o", other)) == 1,
                "class deletion: a seat of another area keeps its progress there");

            /* Kein Bereich liest den behaltenen Fortschritt mehr — die Lehrerin sieht in der Baza nur ihr Eigenes. */
            var areaList = await IdsAsync(db => Cogita.AreaBatchesCommand(db, [b, p, k], lib, null, null, true));
            check(areaList.SetEquals([tBase.Id]), "class deletion: no area reads the kept progress (the base still reads what was sealed for it)");

            /* Der Gast der Klasse: sein Platz, seine Identität und sein Fortschritt gehen mit ihr; die Hinweise auch. */
            check(await CountAsync("SELECT COUNT(*) FROM app.access WHERE id = @g;", ("@g", guest)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.seat_identity WHERE access_id = @g;", ("@g", guest)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE holder_access_id = @g OR id IN (@x, @f);", ("@g", guest), ("@x", gAnswers.Id), ("@f", flags.Id)) == 0,
                "class deletion: the class's guest (seat, identity, progress) and the hints for the authors are gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.access WHERE id = @o;", ("@o", other)) == 1,
                "class deletion: a seat of another area stays");
            check(await CountAsync("SELECT COUNT(*) FROM app.role WHERE id IN (@a, @a2) AND revoked_at IS NULL;", ("@a", a.Person), ("@a2", a2.Person)) == 2
                && await CountAsync("SELECT COUNT(*) FROM app.role WHERE id IN (@s, @l) AND revoked_at IS NOT NULL;", ("@s", s), ("@l", l)) == 2,
                "class deletion: the learners stay; the students role and the link role are tombstones (the class key is gone)");

            /* Der behaltene Fortschritt ist wirklich der des Lernenden: löscht A sein Konto, geht er mit. */
            await using (var db = await OpenAsync())
                await AccountDeletion.PurgeAsync(db, a.Account, new AreaPurge.Leftovers(), default);
            check(await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE holder_role_id = @a;", ("@a", a.Person)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.learn_batch WHERE id = @x;", ("@x", a2Answers.Id)) == 1,
                "class deletion: the kept progress goes with the learner's account, nobody else's");

            /* Aufräumen (eigene LocalDB; was bleibt, trägt zz-p0cls). */
            await ExecAsync("DELETE FROM app.learn_batch WHERE library_id = @lib;", ("@lib", lib));
        }
    }
}
