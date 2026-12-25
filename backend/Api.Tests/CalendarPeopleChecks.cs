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
/// 0153 — WEN EIN TERMIN NENNT, UND EIN HAUS NACH SEINER KENNUNG.
///
/// <para>
/// <b>Ohne Datenbank:</b> das versiegelte Feld <c>people</c> ist erlaubt; ein unbekannter Name und dasselbe Feld zweimal
/// bleiben abgelehnt.
/// </para>
///
/// <para>
/// <b>Mit Datenbank</b> (<see cref="Phase0Db"/>, nie die Produktion): die echten Endpunkte über Reflexion — ein Ändern,
/// das <c>people</c> nicht nennt, lässt das gespeicherte stehen (solange es unter dem Bereich des Termins liegt);
/// <c>DropPeople</c> nimmt es weg; wandert der Termin in einen anderen Bereich, geht das unter dem alten versiegelte;
/// ein mitgeschicktes ersetzt es. Ein Haus nach seiner Kennung nur für wen den Bereich liest — sonst, gelöscht oder
/// unbekannt, dasselbe 404. Zeilen mit dem Präfix <c>zz-cpc</c>; danach wieder weg.
/// </para>
/// </summary>
internal static class CalendarPeopleChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        Pure(check);

        var connection = Phase0Db.Connection("CalendarPeopleChecks");
        if (connection is null) { Console.WriteLine($"CalendarPeopleChecks: {count} checks passed (no database)."); return; }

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
        Console.WriteLine($"CalendarPeopleChecks: {count} checks passed (with database).");
    }

    private static Calendar.SealedField Field(string name, Guid? area = null, byte[]? blob = null) =>
        new(name, Ids.ToText(area ?? Guid.NewGuid()), 1, Base64Url.Encode(blob ?? new byte[] { 1, 2, 3 }));

    private static void Pure(Action<bool, string> check)
    {
        check(Calendar.ParseSealedFields([Field("title"), Field("people")], out var fields, out _)
              && fields.Count == 2 && fields.Any((f) => f.Field == "people"),
            "calendar people: a sealed field named people is accepted beside the title");
        check(!Calendar.ParseSealedFields([Field("whom")], out _, out var unknown) && unknown.Length > 0,
            "calendar people: an unknown field name is still refused");
        check(!Calendar.ParseSealedFields([Field("people"), Field(" People ")], out _, out var twice) && twice.Length > 0,
            "calendar people: the same field twice is refused (also written differently)");
    }

    private sealed record Actor(string Name, Guid Account, Guid Root, Guid Person, string Secret);

    private sealed record Reply(int Status, string Body);

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

        /* Der Tag und die Stunde des Termins, als Ortszeit — wie der Browser sie schickt; die Zeit ändert sich nie. */
        private const string Zone = "Europe/Warsaw";
        private const string Day = "2027-03-15";
        private const string Hour = "10:00";

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

        private readonly List<Guid> roles = [];
        private readonly List<Guid> accounts = [];
        private readonly List<Guid> areas = [];
        private readonly List<Guid> calendars = [];
        private readonly List<Guid> items = [];
        private readonly List<Guid> households = [];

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

        private async Task<object?> ScalarAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            var v = await cmd.ExecuteScalarAsync();
            return v is DBNull ? null : v;
        }

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            roles.Add(id);
            return id;
        }

        private async Task HoldsAsync(Guid from, Guid to) =>
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
                """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));

        /// <summary>Ein Konto mit Wurzel (kind account), einer Person, die sie hält, und einer Sitzung (Keks).</summary>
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
                """, ("@id", account), ("@login", $"zz-cpc-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root),
                ("@hash", Token.HashSecret(secret)));
            accounts.Add(account);
            await HoldsAsync(root, person);
            return new Actor(name, account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-cpc {name} {stamp}"), ("@now", now));
            areas.Add(id);
            return id;
        }

        /// <summary>Ein Zertifikat und der Epochenschlüssel — wie <c>joinArea</c> im Browser es hinterlässt.</summary>
        private async Task MemberAsync(Guid role, Guid area, string capability, Guid by) =>
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                VALUES (NEWID(), @role, N'area', @area, @cap, @by, @b, @now, DATEADD(day, 700, @now));
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @by, @now);
                """, ("@role", role), ("@area", area), ("@cap", capability), ("@by", by), ("@b", Blob), ("@now", now));

        /// <summary>Der (einzige, also voreingestellte) Terminarz eines Bereichs.</summary>
        private async Task<Guid> CalendarAsync(Guid area)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.calendar (id, area_id, title, time_zone, created_at, is_default) VALUES (@id, @area, @title, @zone, @now, 1);
                """, ("@id", id), ("@area", area), ("@title", $"zz-cpc {stamp}"), ("@zone", Zone), ("@now", now));
            calendars.Add(id);
            return id;
        }

        /// <summary>Ein Termin, genau zu der Zeit, die <see cref="UpdateAsync"/> schickt — das Ändern ändert die Zeit nicht.</summary>
        private async Task<Guid> ItemAsync(Guid calendar, Guid owner, Guid area)
        {
            var id = Guid.NewGuid();
            var starts = Zones.AtLocal(DateOnly.Parse(Day, System.Globalization.CultureInfo.InvariantCulture)
                .ToDateTime(TimeOnly.Parse(Hour, System.Globalization.CultureInfo.InvariantCulture)), Zones.Of(Zone));
            await ExecAsync("""
                INSERT INTO app.calendar_item (id, calendar_id, owner_role_id, starts_at, ends_at, created_at, updated_at, visibility_area_id)
                VALUES (@id, @cal, @owner, @starts, @ends, @now, @now, @area);
                """, ("@id", id), ("@cal", calendar), ("@owner", owner), ("@starts", starts), ("@ends", starts.AddMinutes(60)),
                ("@now", now), ("@area", area));
            items.Add(id);
            return id;
        }

        private Task PutFieldAsync(Guid item, string field, Guid area, byte[] blob) =>
            ExecAsync("""
                INSERT INTO app.calendar_field (item_id, field, area_id, epoch, sealed_blob, updated_at)
                VALUES (@item, @field, @area, 1, @blob, @now);
                """, ("@item", item), ("@field", field), ("@area", area), ("@blob", blob), ("@now", now));

        private async Task<(Guid Area, int Epoch, byte[] Blob)?> FieldRowAsync(Guid item, string field)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SELECT area_id, epoch, sealed_blob FROM app.calendar_field WHERE item_id = @i AND field = @f;", c);
            cmd.Parameters.AddWithValue("@i", item);
            cmd.Parameters.AddWithValue("@f", field);
            await using var r = await cmd.ExecuteReaderAsync();
            if (!await r.ReadAsync()) return null;
            return (r.GetGuid(0), r.GetInt32(1), (byte[])r[2]);
        }

        private async Task<int> PeopleRowsAsync(Guid item) =>
            (int)(await ScalarAsync("SELECT COUNT(*) FROM app.calendar_field WHERE item_id = @i AND field = N'people';", ("@i", item)))!;

        private async Task<(Guid Calendar, Guid Visibility)> PlacedAsync(Guid item)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SELECT calendar_id, visibility_area_id FROM app.calendar_item WHERE id = @i;", c);
            cmd.Parameters.AddWithValue("@i", item);
            await using var r = await cmd.ExecuteReaderAsync();
            await r.ReadAsync();
            return (r.GetGuid(0), r.GetGuid(1));
        }

        /// <summary>Der Endpunkt selbst (private Methode), mit Keks.</summary>
        private async Task<Reply> CallAsync(Type type, string method, Actor? who, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            ctx.Request.Body = new MemoryStream();
            ctx.Request.ContentLength = 0;
            var response = new MemoryStream();
            ctx.Response.Body = response;

            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)
                    ?? throw new MissingMethodException(type.Name, method);
            await (Task)m.Invoke(null, [ctx, db, .. rest])!;
            return new Reply(ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()));
        }

        /// <summary>Den Termin ändern wie der Browser: dieselbe Zeit, diese Felder, unter diesem Bereich.</summary>
        private Task<Reply> UpdateAsync(Actor who, Guid item, Guid visibility, IReadOnlyList<Calendar.SealedField> fields, bool? dropPeople = null) =>
            CallAsync(typeof(Agenda), "UpdateAsync", who, item, new Calendar.ItemRequest(
                OwnerRoleId: Ids.ToText(who.Person), VisibilityAreaId: Ids.ToText(visibility), Kind: "appointment",
                Date: Day, Time: Hour, Minutes: 60, AllDay: false, TitlePublic: null, Status: "planned",
                Repeat: "none", Every: null, Weekdays: null, Until: null, Count: null,
                Fields: fields, ItemId: null, DropPeople: dropPeople));

        private Task<Reply> HouseholdAsync(Actor? who, Guid id) => CallAsync(typeof(Postal), "HouseholdAsync", who, id);

        private static string? Text(JsonElement root, string name) =>
            root.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

        /* -- Der Ablauf -------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            string? cleanup;
            try
            {
                await StepsAsync();
            }
            finally
            {
                cleanup = await CleanupAsync();
            }
            check(cleanup is null, $"calendar people: test rows removed{(cleanup is null ? "" : $" — {cleanup}")}");
        }

        private async Task StepsAsync()
        {
            /* W schreibt in A und B; R liest nur A; S darf nirgends. C: ein Bereich, in dem W nicht schreibt. */
            var w = await AccountAsync("writer");
            var reader = await AccountAsync("reader");
            var stranger = await AccountAsync("stranger");
            var areaA = await AreaAsync("a");
            var areaB = await AreaAsync("b");
            var areaC = await AreaAsync("c");
            await MemberAsync(w.Person, areaA, "write", w.Person);
            await MemberAsync(w.Person, areaB, "write", w.Person);
            await MemberAsync(reader.Person, areaA, "read", w.Person);
            var calendarA = await CalendarAsync(areaA);
            var calendarB = await CalendarAsync(areaB);
            var item = await ItemAsync(calendarA, w.Person, areaA);

            /* 1. Die Wanderung ist da: ein Feld namens people lässt sich speichern, ein unbekanntes weiter nicht. */
            var p1 = RandomNumberGenerator.GetBytes(48);
            string? migrated = null;
            try
            {
                await PutFieldAsync(item, "title", areaA, RandomNumberGenerator.GetBytes(32));
                await PutFieldAsync(item, "people", areaA, p1);
            }
            catch (SqlException e) { migrated = e.Message; }
            check(migrated is null, $"calendar people: 0153 lets a calendar_field named people be stored{(migrated is null ? "" : $" — {migrated}")}");
            if (migrated is not null) return;

            var refusedName = false;
            try { await PutFieldAsync(item, "whom", areaA, Blob); }
            catch (SqlException e) when (e.Number == 547) { refusedName = true; }
            check(refusedName, "calendar people: the constraint still refuses an unknown field name");

            /* 2. Ändern ohne people (und ohne DropPeople): das gespeicherte bleibt, wie es war. */
            var t2 = RandomNumberGenerator.GetBytes(32);
            var kept = await UpdateAsync(w, item, areaA, [Field("title", areaA, t2)]);
            var people2 = await FieldRowAsync(item, "people");
            check(kept.Status == 200 && people2 is { } k2 && k2.Area == areaA && k2.Epoch == 1 && k2.Blob.SequenceEqual(p1)
                  && (await FieldRowAsync(item, "title"))?.Blob.SequenceEqual(t2) == true,
                $"calendar people: an update without people keeps the stored people unchanged, the title is replaced ({kept.Status} {kept.Body})");

            /* 3. DropPeople: es geht weg. */
            var t3 = RandomNumberGenerator.GetBytes(32);
            var dropped = await UpdateAsync(w, item, areaA, [Field("title", areaA, t3)], dropPeople: true);
            check(dropped.Status == 200 && await PeopleRowsAsync(item) == 0 && (await FieldRowAsync(item, "title"))?.Blob.SequenceEqual(t3) == true,
                $"calendar people: DropPeople removes the stored people, the rest is saved ({dropped.Status} {dropped.Body})");

            /* 4. Wieder people unter A — dann wandert der Termin nach B, ohne people: was unter A lag, geht. */
            await PutFieldAsync(item, "people", areaA, RandomNumberGenerator.GetBytes(48));
            var moved = await UpdateAsync(w, item, areaB, [Field("title", areaB, RandomNumberGenerator.GetBytes(32))]);
            var placed = await PlacedAsync(item);
            check(moved.Status == 200 && placed.Visibility == areaB && placed.Calendar == calendarB && await PeopleRowsAsync(item) == 0,
                $"calendar people: moving the appointment to another area drops people sealed under the old one ({moved.Status} {moved.Body})");

            /* 4b. people unter dem Bereich, in dem der Termin jetzt steht, bleibt beim nächsten Ändern ohne people. */
            var p4 = RandomNumberGenerator.GetBytes(48);
            await PutFieldAsync(item, "people", areaB, p4);
            var stays = await UpdateAsync(w, item, areaB, [Field("title", areaB, RandomNumberGenerator.GetBytes(32))]);
            check(stays.Status == 200 && (await FieldRowAsync(item, "people")) is { } k4 && k4.Area == areaB && k4.Blob.SequenceEqual(p4),
                $"calendar people: people sealed under the item's current area survive an update that does not name them ({stays.Status} {stays.Body})");

            /* 5. Ein Ändern, das people mitbringt: genau dieses eine, mit der neuen Hülle. */
            var p5 = RandomNumberGenerator.GetBytes(48);
            var given = await UpdateAsync(w, item, areaB, [Field("title", areaB, RandomNumberGenerator.GetBytes(32)), Field("people", areaB, p5)]);
            check(given.Status == 200 && await PeopleRowsAsync(item) == 1 && (await FieldRowAsync(item, "people"))?.Blob.SequenceEqual(p5) == true,
                $"calendar people: an update that carries people stores exactly that one, with the new blob ({given.Status} {given.Body})");

            /* 5b. people unter einem Bereich, in dem W nicht schreibt: abgelehnt, nichts ändert sich. */
            var foreign = await UpdateAsync(w, item, areaB, [Field("title", areaB, RandomNumberGenerator.GetBytes(32)),
                Field("people", areaC, RandomNumberGenerator.GetBytes(48))]);
            check(foreign.Status == 403 && (await FieldRowAsync(item, "people")) is { } k5 && k5.Area == areaB && k5.Blob.SequenceEqual(p5),
                $"calendar people: people under an area the writer cannot write are refused (403), the stored ones stay ({foreign.Status})");

            /* 6. Ein Haus nach seiner Kennung. */
            var household = Guid.NewGuid();
            var doc = RandomNumberGenerator.GetBytes(64);
            await ExecAsync("""
                INSERT INTO app.household (id, area_id, place_id, epoch, doc_sealed, version, created_at, updated_at)
                VALUES (@id, @area, NULL, 1, @doc, 3, @now, @now);
                """, ("@id", household), ("@area", areaA), ("@doc", doc), ("@now", now));
            households.Add(household);

            var read = await HouseholdAsync(reader, household);
            var readOk = false;
            if (read.Status == 200)
            {
                using var json = JsonDocument.Parse(read.Body);
                var root = json.RootElement;
                readOk = Text(root, "areaId") == Ids.ToText(areaA) && Text(root, "householdId") == Ids.ToText(household)
                    && Text(root, "docSealed") == Base64Url.Encode(doc) && root.GetProperty("version").GetInt32() == 3
                    && root.GetProperty("epoch").GetInt32() == 1 && root.GetProperty("deleted").GetBoolean() == false;
            }
            check(readOk, $"calendar people: household by id — a reader of its area gets it with its area, blob and version ({read.Status} {read.Body})");
            check((await HouseholdAsync(w, household)).Status == 200, "calendar people: household by id — a writer of its area gets it too");

            var strangers = await HouseholdAsync(stranger, household);
            check(strangers.Status == 404 && !strangers.Body.Contains(Base64Url.Encode(doc), StringComparison.Ordinal),
                "calendar people: household by id — someone without a right in its area gets 404 and nothing of it");
            check((await HouseholdAsync(null, household)).Status == 401, "calendar people: household by id — without a session 401");
            check((await HouseholdAsync(reader, Guid.NewGuid())).Status == 404, "calendar people: household by id — an unknown id gives 404");

            await ExecAsync("UPDATE app.household SET deleted_at = @now WHERE id = @id;", ("@id", household), ("@now", now));
            var gone = await HouseholdAsync(reader, household);
            check(gone.Status == 404 && !gone.Body.Contains(Base64Url.Encode(doc), StringComparison.Ordinal),
                "calendar people: household by id — after it is deleted the reader gets 404 as well");
        }

        /// <summary>Was dieser Lauf angelegt hat — <c>null</c>, wenn alles fort ist, sonst der Fehler.</summary>
        private async Task<string?> CleanupAsync()
        {
            static string In(IEnumerable<Guid> ids) => ids.Any() ? string.Join(", ", ids.Select((id) => $"'{id}'")) : "NULL";
            try
            {
                await ExecAsync($"""
                    DELETE FROM app.calendar_field WHERE item_id IN ({In(items)});
                    DELETE FROM app.calendar_item WHERE id IN ({In(items)}) OR calendar_id IN ({In(calendars)});
                    DELETE FROM app.calendar WHERE id IN ({In(calendars)}) OR area_id IN ({In(areas)});
                    DELETE FROM app.household WHERE id IN ({In(households)});
                    DELETE FROM app.certificate WHERE scope_id IN ({In(areas)}) OR subject_role_id IN ({In(roles)});
                    DELETE FROM app.key_grant WHERE role_id IN ({In(roles)});
                    DELETE FROM app.area_epoch WHERE area_id IN ({In(areas)});
                    DELETE FROM app.area WHERE id IN ({In(areas)});
                    DELETE FROM app.role_edge WHERE from_role_id IN ({In(roles)}) OR to_role_id IN ({In(roles)});
                    DELETE FROM app.session WHERE account_id IN ({In(accounts)});
                    IF OBJECT_ID(N'app.account_state', N'U') IS NOT NULL
                        DELETE FROM app.account_state WHERE account_id IN ({In(accounts)});
                    DELETE FROM app.account WHERE id IN ({In(accounts)});
                    DELETE FROM app.role WHERE id IN ({In(roles)});
                    """);
                return null;
            }
            catch (SqlException e)
            {
                return e.Message;
            }
        }
    }
}
