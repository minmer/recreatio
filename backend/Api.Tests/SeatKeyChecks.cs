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
/// 2026-12-23 — PHASE 0, P0.3 / S1 / A3 (PEOPLE-AND-GROUPS.md §12.2, §14.3): DIE SCHLÜSSEL DER MENSCHEN MIT LINK.
///
/// <para>
/// <b>Ohne Datenbank:</b> wer welche Umschläge bekommt (<c>ForCaller</c>), wann ein Link in die 30-Tage-Liste gehört
/// (<c>LinkStale</c>), welche Umschläge ein neuer Platz aus einem Link behält (<c>LinkSeatEnvelopes</c>), was als
/// Umschlag gilt (<c>Envelope</c>).
/// </para>
///
/// <para>
/// <b>Mit Datenbank</b> (<see cref="Phase0Db"/>, nie die Produktion): die echten Endpunkte über Reflexion, mit einem
/// Keks wie im Browser — die Liste der Plätze für admin / write / read / niemand, die SQL-Bausteine der beiden
/// Formularlisten (wartende Mitglieder, Plan eines virtuellen Bereichs), A3 (neu ausstellen, zurücknehmen), die zweiten
/// Umschläge der Annahme, das Nachfüllen unter der Annahme (nur NULL, nur admin, der alte Umschlag Byte für Byte
/// unverändert), die Vergleiche je Platz, ein neuer Platz aus einem Link (nur unter der Annahme; ein alter Browser und
/// ein Bereich ohne Annahme wie bisher), <c>link_renewed_at</c> beim Erneuern und die 30-Tage-Liste. Zeilen mit dem
/// Präfix <c>zz-p0seat</c>.
/// </para>
/// </summary>
internal static class SeatKeyChecks
{
    public static async Task RunAsync(Action<bool, string> outer)
    {
        var n = 0;
        void check(bool condition, string message) { outer(condition, message); n++; }

        Pure(check);

        var connection = Phase0Db.Connection("SeatKeyChecks");
        if (connection is null) { Console.WriteLine($"SeatKeyChecks: {n} checks passed (without database)."); return; }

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
        Console.WriteLine($"SeatKeyChecks: {n} checks passed (with database).");
    }

    /* -- Ohne Datenbank ------------------------------------------------------------------------------------------ */

    private static void Pure(Action<bool, string> check)
    {
        byte[] area = [1, 2, 3], link = [4, 5], intake = [6, 7, 8];

        var forAdmin = Seat.ForCaller(true, area, link);
        check(forAdmin.ForArea == area && forAdmin.Link == link, "seat keys: admin gets the area envelope and the sealed link");
        var forOther = Seat.ForCaller(false, area, link);
        check(forOther.ForArea is null && forOther.Link is null, "seat keys: anyone else gets neither");

        var now = DateTimeOffset.UtcNow;
        check(Seat.LinkStale(true, true, now.AddDays(-31), null, now), "seat keys: exposed, never renewed, 31 days -> stale");
        check(Seat.LinkStale(true, true, now.AddDays(-30), null, now), "seat keys: exactly 30 days counts");
        check(!Seat.LinkStale(true, true, now.AddDays(-29), null, now), "seat keys: 29 days -> not yet");
        check(!Seat.LinkStale(true, true, now.AddDays(-90), now.AddDays(-2), now), "seat keys: renewed lately -> not stale");
        check(Seat.LinkStale(true, true, now.AddDays(-90), now.AddDays(-40), now), "seat keys: renewed long ago -> stale again");
        check(!Seat.LinkStale(true, false, now.AddDays(-90), null, now), "seat keys: never under the area -> never listed");
        check(!Seat.LinkStale(false, true, now.AddDays(-90), null, now), "seat keys: a dead seat is not listed");

        var both = Seat.LinkSeatEnvelopes(area, intake, true);
        check(both is { ForArea: null } && both.Value.ForIntake == intake, "link seat: with an intake only the intake envelope is kept");
        var noIntake = Seat.LinkSeatEnvelopes(area, intake, false);
        check(noIntake is { ForIntake: null } && noIntake.Value.ForArea == area, "link seat: without an intake the area envelope stays");
        var oldBrowser = Seat.LinkSeatEnvelopes(area, null, true);
        check(oldBrowser is { ForIntake: null } && oldBrowser.Value.ForArea == area, "link seat: an old browser (area only) keeps working");
        check(Seat.LinkSeatEnvelopes(null, intake, false) is null, "link seat: an intake envelope without an intake is refused");
        check(Seat.LinkSeatEnvelopes(null, null, true) is null, "link seat: no envelope is refused");

        check(Seat.Envelope(null) is null && Seat.Envelope("") is null && Seat.Envelope("***") is null, "envelope: empty or unreadable -> none");
        check(Seat.Envelope(Base64Url.Encode(new byte[4097])) is null, "envelope: more than 4096 bytes -> none");
        check(Seat.Envelope(Base64Url.Encode(new byte[512]))?.Length == 512, "envelope: an RSA-4096 envelope is taken");
    }

    /* -- Mit Datenbank ------------------------------------------------------------------------------------------- */

    private sealed record Key(Guid Id, RSA Rsa);

    private sealed record Actor(string Name, Guid Account, Key Root, Key Person, string Secret);

    private sealed record Reply(int Status, JsonElement Json, string Text);

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

        private async Task<SqlConnection> OpenAsync()
        {
            var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            return c;
        }

        private async Task ExecAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args)
            {
                /* Nur Umschläge sind hier je leer — als varbinary, sonst wiese der Server nvarchar → varbinary ab. */
                if (value is null) cmd.Parameters.Add(name, System.Data.SqlDbType.VarBinary, -1).Value = DBNull.Value;
                else cmd.Parameters.AddWithValue(name, value);
            }
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<object?> ScalarAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            var got = await cmd.ExecuteScalarAsync();
            return got is DBNull ? null : got;
        }

        private static byte[] Bytes(int n) => RandomNumberGenerator.GetBytes(n);

        private static byte[] TokenHash(string token) => SHA256.HashData(Encoding.UTF8.GetBytes(token));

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
                """, ("@id", account), ("@login", $"zz-p0seat-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id),
                ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root.Id, person.Id);
            return new Actor(name, account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-p0seat {name} {stamp}"), ("@now", now));
            return id;
        }

        private Task CertAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
            VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @role, @now);
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        /// <summary>Ein Platz — direkt geschrieben, mit den Umschlägen, die der Fall braucht.</summary>
        private async Task<Guid> SeatAsync(
            Guid area, string token, string origin, byte[]? forArea, byte[]? forIntake, byte[]? linkSealed,
            int ageDays = 0, bool revoked = false)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, seat_key_for_intake,
                                        origin, link_sealed, status, revoked_at)
                VALUES (@id, @area, @tok, @b, 1, DATEADD(day, -@age, @now), @forArea, @forIntake, @origin, @link,
                        CASE WHEN @revoked = 1 THEN N'revoked' ELSE N'active' END, CASE WHEN @revoked = 1 THEN @now END);
                """, ("@id", id), ("@area", area), ("@tok", TokenHash(token)), ("@b", Blob), ("@age", ageDays), ("@now", now),
                ("@forArea", forArea), ("@forIntake", forIntake), ("@origin", origin), ("@link", linkSealed), ("@revoked", revoked ? 1 : 0));
            return id;
        }

        /// <summary>Ein privater Endpunkt von <paramref name="type"/>, mit Keks (oder ohne, wie ein Link-Browser).</summary>
        private async Task<Reply> CallAsync(Type type, string method, Actor? who, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            var body = new MemoryStream();
            ctx.Response.Body = body;

            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)
                    ?? throw new MissingMethodException(type.Name, method);
            await (Task)m.Invoke(null, [ctx, db, .. rest])!;
            var text = Encoding.UTF8.GetString(body.ToArray());
            JsonElement json = default;
            if (text.Length > 0 && (text[0] == '{' || text[0] == '[')) json = JsonDocument.Parse(text).RootElement.Clone();
            return new Reply(ctx.Response.StatusCode, json, text);
        }

        private static JsonElement SeatIn(Reply list, Guid seat)
        {
            foreach (var row in list.Json.GetProperty("seats").EnumerateArray())
            {
                if (Guid.Parse(row.GetProperty("seatId").GetString()!) == seat) return row;
            }
            throw new InvalidOperationException($"seat {seat} not in the list");
        }

        private static bool IsNull(JsonElement row, string name) => row.GetProperty(name).ValueKind == JsonValueKind.Null;

        private async Task<List<Guid>> RolesOfAsync(Actor who)
        {
            await using var c = await OpenAsync();
            return (await Workspace.RolesOfAsync(c, who.Account, CancellationToken.None)).Select(r => r.Id).ToList();
        }

        /// <summary>
        /// Die SQL-Bausteine der Formularlisten an einem Platz: welcher Umschlag unter dem Bereich herausginge
        /// (<c>Seat.AdminOfSeat</c>, wartende Mitglieder und Plan) und ob die Liste den Platz als zu öffnen führt
        /// (<c>Form.OpensSeat</c>).
        /// </summary>
        private async Task<(bool AreaEnvelope, bool Opens)> FormFragmentsAsync(Actor who, Guid seat)
        {
            var roles = await RolesOfAsync(who);
            var names = string.Join(", ", roles.Select((_, i) => $"@m{i}"));
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand($"""
                SELECT CASE WHEN {Seat.AdminOfSeat(names)} THEN s.seat_key_for_area END,
                       CASE WHEN {Form.OpensSeat(names)} THEN 1 ELSE 0 END
                FROM app.access s WHERE s.id = @id;
                """, c);
            cmd.Parameters.AddWithValue("@id", seat);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            for (var i = 0; i < roles.Count; i++) cmd.Parameters.AddWithValue($"@m{i}", roles[i]);
            await using var reader = await cmd.ExecuteReaderAsync();
            await reader.ReadAsync();
            return (!reader.IsDBNull(0), reader.GetInt32(1) == 1);
        }

        private async Task<byte[]?> ColumnAsync(Guid seat, string column) =>
            await ScalarAsync($"SELECT {column} FROM app.access WHERE id = @id;", ("@id", seat)) as byte[];

        private Seat.RelinkRequest Relink(string token) =>
            new(Base64Url.Encode(TokenHash(token)), Base64Url.Encode(Blob), Base64Url.Encode(Blob));

        private Chat.LinkPersonRequest LinkPerson(byte[] proof, Guid area, byte[]? forArea, string? forIntake) =>
            new(Base64Url.Encode(proof), Ids.ToText(area), 1, Ids.ToText(Guid.NewGuid()), Base64Url.Encode(Bytes(32)),
                Base64Url.Encode(Blob), forArea is null ? null : Base64Url.Encode(forArea), Base64Url.Encode(Blob), null,
                /* Ein versiegelter Name hat mindestens 49 Bytes (Names.MinSealed). */
                NameSealed: Base64Url.Encode(Bytes(80)), NameEpoch: 1, OwnNameSealed: Base64Url.Encode(Bytes(80)),
                SeatKeyForIntake: forIntake);

        public async Task RunAsync()
        {
            /* 0171 (R30) — the link belongs to the person: some rules of Phase 0 hold only before it. */
            await using (var opened = await OpenAsync()) await Schema.PersonalLinksAsync(opened, CancellationToken.None);
            var links = Schema.PersonalLinksKnown;

            var admin = await AccountAsync("admin");
            var admin2 = await AccountAsync("admin2");
            var writer = await AccountAsync("writer");
            var reader = await AccountAsync("reader");
            var outsider = await AccountAsync("outsider");

            var areaA = await AreaAsync("A");
            var areaB = await AreaAsync("B");
            await CertAsync(admin.Person.Id, areaA, "admin");
            await CertAsync(writer.Person.Id, areaA, "write");
            await CertAsync(reader.Person.Id, areaA, "read");
            await CertAsync(admin.Person.Id, areaB, "admin");

            /* Eine führende Rolle, die beide Leitenden halten — admin2 führt NUR über sie. */
            var leading = await RoleAsync("role");
            await CertAsync(leading.Id, areaA, "admin");
            await HoldsAsync(admin.Person.Id, leading.Id);
            await HoldsAsync(admin2.Person.Id, leading.Id);

            /* Die Annahme von A, angelegt von der Person des ersten Leitenden. */
            var intakeRsa = RSA.Create(2048);
            await ExecAsync("""
                INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at)
                VALUES (@area, @pub, @b, @role, @now);
                """, ("@area", areaA), ("@pub", intakeRsa.ExportSubjectPublicKeyInfo()), ("@b", Blob), ("@role", admin.Person.Id), ("@now", now));

            byte[] env1 = Bytes(60), link1 = Bytes(70), intake3 = Bytes(512);
            var t1 = $"zz-p0seat-t1-{stamp}";
            var s1 = await SeatAsync(areaA, t1, "office", env1, null, link1, ageDays: 40);
            var s2 = await SeatAsync(areaA, $"zz-p0seat-t2-{stamp}", "link", Bytes(60), null, Bytes(70));
            var t3 = $"zz-p0seat-t3-{stamp}";
            var s3 = await SeatAsync(areaA, t3, "self", null, intake3, null, ageDays: 40);
            var s4 = await SeatAsync(areaA, $"zz-p0seat-t4-{stamp}", "office", Bytes(60), null, null, ageDays: 40, revoked: true);
            var s5 = await SeatAsync(areaA, $"zz-p0seat-t5-{stamp}", "office", Bytes(60), null, null);
            var sB = await SeatAsync(areaB, $"zz-p0seat-tb-{stamp}", "office", Bytes(60), null, null);

            /* -- S1: die Liste der Plätze ------------------------------------------------------------------------ */

            var asAdmin = await CallAsync(typeof(Seat), "ListAsync", admin, areaA);
            check(asAdmin.Status == 200 && asAdmin.Json.GetProperty("admin").GetBoolean(), "seat list: admin reads it and is told admin");
            var row1 = SeatIn(asAdmin, s1);
            check(row1.GetProperty("seatKeyForArea").GetString() == Base64Url.Encode(env1)
                  && (links ? IsNull(row1, "linkSealed") : row1.GetProperty("linkSealed").GetString() == Base64Url.Encode(link1)),
                "seat list: admin gets seat_key_for_area, and the link of somebody else only before 0171");
            check(SeatIn(asAdmin, s3).GetProperty("seatKeyForIntake").GetString() == Base64Url.Encode(intake3), "seat list: the intake envelope as before");
            check(row1.GetProperty("linkStale").GetBoolean() == !links, "30 days: an exposed seat, 40 days old, never renewed, is listed (before 0171; after it no link ends by itself)");
            check(!SeatIn(asAdmin, s2).GetProperty("linkStale").GetBoolean(), "30 days: a new seat is not listed");
            check(!SeatIn(asAdmin, s3).GetProperty("linkStale").GetBoolean(), "30 days: a seat never under the area is not listed");
            check(!SeatIn(asAdmin, s4).GetProperty("linkStale").GetBoolean(), "30 days: a revoked seat is not listed");

            foreach (var who in new[] { writer, reader })
            {
                var list = await CallAsync(typeof(Seat), "ListAsync", who, areaA);
                check(list.Status == 200 && !list.Json.GetProperty("admin").GetBoolean(), $"seat list: {who.Name} reads it, not admin");
                var all = list.Json.GetProperty("seats").EnumerateArray().ToList();
                check(all.Count >= 5 && all.All(r => IsNull(r, "seatKeyForArea") && IsNull(r, "linkSealed")),
                    $"seat list: {who.Name} gets no seat_key_for_area and no link_sealed");
                check(SeatIn(list, s3).GetProperty("seatKeyForIntake").GetString() == Base64Url.Encode(intake3),
                    $"seat list: {who.Name} still gets the intake envelope (unchanged)");
            }
            check((await CallAsync(typeof(Seat), "ListAsync", outsider, areaA)).Status == 404, "seat list: an outsider gets 404");

            /* -- S1: die Formularlisten (wartende Mitglieder, Plan) — ihre SQL-Bausteine -------------------------- */

            check(await FormFragmentsAsync(admin, s1) == (true, true), "form lists: admin gets the area envelope and opens the seat");
            check(await FormFragmentsAsync(admin2, s1) == (true, true), "form lists: admin through a leading role too");
            check(await FormFragmentsAsync(writer, s1) == (false, false), "form lists: write gets no area envelope and the seat is not offered");
            check(await FormFragmentsAsync(reader, s1) == (false, false), "form lists: read neither");
            check((await FormFragmentsAsync(admin, s3)).Opens, "form lists: the intake's own role opens an intake seat");
            check(!(await FormFragmentsAsync(admin2, s3)).Opens, "form lists: a second leader without an intake envelope does not (yet)");

            /* -- A3: neu ausstellen und zurücknehmen nur mit admin ----------------------------------------------- */

            var relinkW = await CallAsync(typeof(Seat), "RelinkAsync", writer, s2, Relink($"zz-p0seat-n2w-{stamp}"));
            check(relinkW.Status == 403 && relinkW.Text.Contains(Seat.LinkNeedsAdmin), "A3: write may not re-issue a link (403 with reason)");
            check((await CallAsync(typeof(Seat), "RelinkAsync", reader, s2, Relink($"zz-p0seat-n2r-{stamp}"))).Status == 403, "A3: read may not re-issue");
            check((await CallAsync(typeof(Seat), "RelinkAsync", outsider, s2, Relink($"zz-p0seat-n2o-{stamp}"))).Status == 404, "A3: an outsider gets 404");
            check(await ScalarAsync("SELECT link_renewed_at FROM app.access WHERE id = @id;", ("@id", s2)) is null, "A3: nothing changed by the refused calls");
            var relinkA = await CallAsync(typeof(Seat), "RelinkAsync", admin, s2, Relink($"zz-p0seat-n2a-{stamp}"));
            /* Since 0171 only signed (PersonalLinkChecks.cs): without it nothing ends, whoever asks. */
            check(links ? relinkA.Status == 400 : relinkA.Status == 200, $"A3: admin re-issues the link; since 0171 not without a signature ({relinkA.Status} {relinkA.Text})");
            check(await ScalarAsync("SELECT link_renewed_at FROM app.access WHERE id = @id;", ("@id", s2)) is DateTimeOffset == !links,
                "renewal: re-issue by the leader sets link_renewed_at, a refused one does not");

            check((await CallAsync(typeof(Seat), "RevokeAsync", writer, s5)).Status == 403, "A3: write may not withdraw a link");
            check((await CallAsync(typeof(Seat), "RevokeAsync", reader, s5)).Status == 403, "A3: read may not withdraw a link");
            check((string?)await ScalarAsync("SELECT status FROM app.access WHERE id = @id;", ("@id", s5)) == "active", "A3: still active after the refusals");
            check((await CallAsync(typeof(Seat), "RevokeAsync", admin, s5)).Status == 200
                  && (string?)await ScalarAsync("SELECT status FROM app.access WHERE id = @id;", ("@id", s5)) == "revoked", "A3: admin withdraws it");

            /* -- B5: ein zweiter Umschlag der Annahme ------------------------------------------------------------ */

            Seat.IntakeHolderRequest Holder(Guid role) => new(Ids.ToText(role), Base64Url.Encode(Bytes(80)));
            check((await CallAsync(typeof(Seat), "AddIntakeHolderAsync", writer, areaA, Holder(writer.Person.Id))).Status == 403, "intake holder: write may not add one");
            check((await CallAsync(typeof(Seat), "AddIntakeHolderAsync", outsider, areaA, Holder(outsider.Person.Id))).Status == 404, "intake holder: an outsider gets 404");
            check((await CallAsync(typeof(Seat), "AddIntakeHolderAsync", admin, areaB, Holder(leading.Id))).Status == 409, "intake holder: an area without intake -> 409");
            check((await CallAsync(typeof(Seat), "AddIntakeHolderAsync", admin, areaA, Holder(admin.Person.Id))).Status == 409, "intake holder: the role of the first envelope -> 409");
            check((await CallAsync(typeof(Seat), "AddIntakeHolderAsync", admin, areaA, Holder(admin.Root.Id))).Status == 409, "intake holder: never the account itself");
            check((await CallAsync(typeof(Seat), "AddIntakeHolderAsync", admin, areaA, Holder(Guid.NewGuid()))).Status == 403, "intake holder: only a role of mine");
            check((await CallAsync(typeof(Seat), "AddIntakeHolderAsync", admin, areaA, new Seat.IntakeHolderRequest(Ids.ToText(leading.Id), ""))).Status == 400, "intake holder: no envelope -> 400");
            var sealedForLeading = Bytes(80);
            var added = await CallAsync(typeof(Seat), "AddIntakeHolderAsync", admin, areaA,
                new Seat.IntakeHolderRequest(Ids.ToText(leading.Id), Base64Url.Encode(sealedForLeading)));
            check(added.Status == 200, "intake holder: admin adds one for a leading role");
            check(await ScalarAsync("SELECT made_by_role_id FROM app.intake_holder WHERE area_id = @a AND role_id = @r;", ("@a", areaA), ("@r", leading.Id)) is Guid by && by == admin.Root.Id,
                "intake holder: made_by is the caller's root");
            check((await CallAsync(typeof(Seat), "AddIntakeHolderAsync", admin, areaA, Holder(leading.Id))).Status == 409, "intake holder: never replaced");
            var holders = await CallAsync(typeof(Seat), "IntakeHoldersAsync", reader, areaA);
            var listed = holders.Status == 200 ? holders.Json.GetProperty("holders").EnumerateArray().ToList() : [];
            check(listed.Count == 1 && Guid.Parse(listed[0].GetProperty("roleId").GetString()!) == leading.Id
                  && listed[0].GetProperty("privateKeySealed").GetString() == Base64Url.Encode(sealedForLeading), "intake holder: read back byte for byte");
            check((await CallAsync(typeof(Seat), "IntakeHoldersAsync", outsider, areaA)).Status == 404, "intake holder: an outsider reads none");
            check((await FormFragmentsAsync(admin2, s3)).Opens, "form lists: with the second envelope the second leader opens intake seats");

            var intakeCheck = await CallAsync(typeof(Area), "RecordMoveCheckAsync", admin, areaA,
                new Area.MoveCheckRequest("intake", [new Area.MoveResult(Ids.ToText(areaA), true, $"role:{leading.Id}")]));
            check(intakeCheck.Status == 200 && (int)(await ScalarAsync("SELECT COUNT(*) FROM app.move_check WHERE kind = N'intake' AND ref_id = @a AND equal = 1;", ("@a", areaA)))! == 1,
                "intake holder: the comparison is recorded (move_check intake)");

            /* -- Schritt 3: unter die Annahme nachfüllen -------------------------------------------------------- */

            var intake1 = Bytes(512);
            Seat.IntakeKeyRequest Fill(byte[] e) => new(Base64Url.Encode(e));
            check((await CallAsync(typeof(Seat), "FillIntakeKeyAsync", writer, s1, Fill(intake1))).Status == 403, "fill: write may not");
            check((await CallAsync(typeof(Seat), "FillIntakeKeyAsync", outsider, s1, Fill(intake1))).Status == 404, "fill: an outsider gets 404");
            check((await CallAsync(typeof(Seat), "FillIntakeKeyAsync", admin, s1, new Seat.IntakeKeyRequest(""))).Status == 400, "fill: an empty envelope -> 400");
            check(await ColumnAsync(s1, "seat_key_for_intake") is null, "fill: nothing written by refused calls");
            var filled = await CallAsync(typeof(Seat), "FillIntakeKeyAsync", admin, s1, Fill(intake1));
            check(filled.Status == 200 && filled.Json.GetProperty("written").GetBoolean(), "fill: admin writes where it is NULL");
            check((await ColumnAsync(s1, "seat_key_for_intake"))?.SequenceEqual(intake1) == true, "fill: the new envelope is stored");
            check((await ColumnAsync(s1, "seat_key_for_area"))?.SequenceEqual(env1) == true, "fill: the area envelope is unchanged byte for byte");
            var again = await CallAsync(typeof(Seat), "FillIntakeKeyAsync", admin, s1, Fill(Bytes(512)));
            check(again.Status == 200 && !again.Json.GetProperty("written").GetBoolean()
                  && (await ColumnAsync(s1, "seat_key_for_intake"))?.SequenceEqual(intake1) == true, "fill: a second write changes nothing");
            var onIntakeOnly = await CallAsync(typeof(Seat), "FillIntakeKeyAsync", admin, s3, Fill(Bytes(512)));
            check(onIntakeOnly.Status == 200 && !onIntakeOnly.Json.GetProperty("written").GetBoolean()
                  && (await ColumnAsync(s3, "seat_key_for_intake"))?.SequenceEqual(intake3) == true, "fill: a seat that already has one is not touched");
            check((await CallAsync(typeof(Seat), "FillIntakeKeyAsync", admin, sB, Fill(Bytes(512)))).Status == 409, "fill: an area without intake -> 409");

            var listAfterFill = await CallAsync(typeof(Seat), "ListAsync", admin, areaA);
            var filledRow = SeatIn(listAfterFill, s1);
            check(filledRow.GetProperty("seatKeyForIntake").GetString() == Base64Url.Encode(intake1)
                  && filledRow.GetProperty("seatKeyForArea").GetString() == Base64Url.Encode(env1), "fill: the list shows both envelopes");

            /* -- Schritt 4: die Vergleiche je Platz --------------------------------------------------------------- */

            check((await CallAsync(typeof(Area), "RecordMoveCheckAsync", writer, areaA,
                new Area.MoveCheckRequest("seat", [new Area.MoveResult(Ids.ToText(s1), true, null)]))).Status == 403, "compare: write may not record");
            check((await CallAsync(typeof(Area), "RecordMoveCheckAsync", admin, areaA,
                new Area.MoveCheckRequest("seat", [new Area.MoveResult(Ids.ToText(sB), true, null)]))).Status == 400, "compare: a seat of another area is refused");
            var compared = await CallAsync(typeof(Area), "RecordMoveCheckAsync", admin, areaA,
                new Area.MoveCheckRequest("seat", [new Area.MoveResult(Ids.ToText(s1), true, null), new Area.MoveResult(Ids.ToText(s2), false, "differ")]));
            check(compared.Status == 200, "compare: admin records per seat");
            check((int)(await ScalarAsync("SELECT COUNT(*) FROM app.move_check WHERE kind = N'seat' AND ref_id = @s AND area_id = @a AND equal = 1;", ("@s", s1), ("@a", areaA)))! == 1
                  && (int)(await ScalarAsync("SELECT COUNT(*) FROM app.move_check WHERE kind = N'seat' AND ref_id = @s AND equal = 0 AND note = N'differ';", ("@s", s2)))! == 1,
                "compare: one row per seat, equal and unequal");
            var state = await CallAsync(typeof(Area), "MoveCheckStateAsync", admin, areaA, "seat");
            check(state.Status == 200
                  && state.Json.GetProperty("equal").EnumerateArray().Any(e => Guid.Parse(e.GetString()!) == s1)
                  && state.Json.GetProperty("unequal").EnumerateArray().Any(e => Guid.Parse(e.GetProperty("refId").GetString()!) == s2),
                "compare: the state lists equal and unequal seats (the browser resumes from it)");
            check((await ColumnAsync(s2, "seat_key_for_area")) is not null, "compare: an unequal seat keeps its area envelope (nothing fixed)");

            /* -- Schritt 6: der Mensch erneuert selbst ----------------------------------------------------------- */

            var due = await CallAsync(typeof(Seat), "RenewalAsync", null, t1);
            check(due.Status == 200 && due.Json.GetProperty("due").GetBoolean() == !links, "renewal: an exposed, never renewed link is due (before 0171)");
            var notExposed = await CallAsync(typeof(Seat), "RenewalAsync", null, t3);
            check(notExposed.Status == 200 && !notExposed.Json.GetProperty("due").GetBoolean(), "renewal: a seat never under the area is not due");
            check((await CallAsync(typeof(Seat), "RenewalAsync", null, $"zz-p0seat-none-{stamp}")).Status == 404, "renewal: an unknown token -> 404");

            var t1b = $"zz-p0seat-t1b-{stamp}";
            var rotated = await CallAsync(typeof(Seat), "RotateAsync", null, t1,
                new Seat.RotateRequest(Base64Url.Encode(TokenHash(t1b)), Base64Url.Encode(Blob), Base64Url.Encode(Blob)));
            check(rotated.Status == 200, "renewal: the person rotates their own link");
            check(await ScalarAsync("SELECT link_renewed_at FROM app.access WHERE id = @id;", ("@id", s1)) is DateTimeOffset, "renewal: rotate sets link_renewed_at");
            check((await CallAsync(typeof(Seat), "RenewalAsync", null, t1)).Status == 404, "renewal: the old link is dead");
            var dueAfter = await CallAsync(typeof(Seat), "RenewalAsync", null, t1b);
            check(dueAfter.Status == 200 && !dueAfter.Json.GetProperty("due").GetBoolean(), "renewal: once renewed it is no longer due");
            check(!SeatIn(await CallAsync(typeof(Seat), "ListAsync", admin, areaA), s1).GetProperty("linkStale").GetBoolean(), "30 days: renewed -> off the list");

            /* Nach Schritt 7 (der Umschlag unter dem Bereich geleert, verglichen): immer noch einmal offen gewesen. */
            var t6 = $"zz-p0seat-t6-{stamp}";
            var s6 = await SeatAsync(areaA, t6, "office", null, Bytes(512), null, ageDays: 40);
            await ExecAsync("""
                INSERT INTO app.move_check (id, kind, ref_id, area_id, compared_at, compared_by_role_id, equal, note)
                VALUES (NEWID(), N'seat', @s, @a, @now, NULL, 1, NULL);
                """, ("@s", s6), ("@a", areaA), ("@now", now));
            check(SeatIn(await CallAsync(typeof(Seat), "ListAsync", admin, areaA), s6).GetProperty("linkStale").GetBoolean() == !links,
                "30 days: a seat emptied after its comparison is still listed (it was exposed)");
            check((await CallAsync(typeof(Seat), "RenewalAsync", null, t6)).Json.GetProperty("due").GetBoolean() == !links, "renewal: and still due (before 0171)");

            /* -- Schritt 2: ein neuer Platz aus einem Link ------------------------------------------------------- */

            var linkRole = await RoleAsync("role");
            await CertAsync(linkRole.Id, areaA, "read");
            await CertAsync(linkRole.Id, areaB, "read");
            var proof = Bytes(32);
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, capability, edge_kind, max_uses)
                VALUES (NEWID(), @l, @tok, @b, @by, @now, DATEADD(day, 30, @now), N'area-link', N'read', N'holds', 1000000);
                """, ("@l", linkRole.Id), ("@tok", SHA256.HashData(proof)), ("@b", new byte[64]), ("@by", admin.Person.Id), ("@now", now));

            string said = "";
            async Task<(int Status, byte[]? ForArea, byte[]? ForIntake)> PersonAsync(Guid area, byte[]? forArea, byte[]? forIntake, string? raw = null)
            {
                var body = LinkPerson(proof, area, forArea, raw ?? (forIntake is null ? null : Base64Url.Encode(forIntake)));
                var got = await CallAsync(typeof(Chat), "LinkPersonAsync", null, body);
                said = $"{got.Status} {got.Text}";
                if (got.Status != 200) return (got.Status, null, null);
                var seat = Guid.Parse(body.SeatId!);
                return (200, await ColumnAsync(seat, "seat_key_for_area"), await ColumnAsync(seat, "seat_key_for_intake"));
            }

            byte[] personArea = Bytes(60), personIntake = Bytes(512);
            var fresh = await PersonAsync(areaA, personArea, personIntake);
            check(fresh.Status == 200 && fresh.ForArea is null && fresh.ForIntake?.SequenceEqual(personIntake) == true,
                $"link seat: new browser + intake -> only seat_key_for_intake, no area envelope ({said})");
            var old = await PersonAsync(areaA, personArea, null);
            check(old.Status == 200 && old.ForArea?.SequenceEqual(personArea) == true && old.ForIntake is null, $"link seat: an old browser (area only) keeps working ({said})");
            var noIntake = await PersonAsync(areaB, personArea, personIntake);
            check(noIntake.Status == 200 && noIntake.ForArea?.SequenceEqual(personArea) == true && noIntake.ForIntake is null,
                $"link seat: an area without intake keeps the area envelope ({said})");
            check((await PersonAsync(areaB, null, personIntake)).Status == 409, "link seat: only an intake envelope where there is no intake -> 409");
            check((await PersonAsync(areaA, personArea, null, raw: "***")).Status == 400, "link seat: an unreadable intake envelope -> 400");
        }
    }
}
