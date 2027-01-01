using System.Security.Cryptography;
using System.Text.Json;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// §15 (PEOPLE-AND-GROUPS.md, Phase 1, Teil 1) — DER UNTERSCHRIEBENE VERLAUF für Seiten, Bausteine und Menüs.
///
/// <para>
/// <b>Jede Änderung trägt eine Unterschrift</b> (<see cref="ChangeRecord"/>) im Kopf <see cref="Header"/>: über die
/// Handlung, das Ding, die Rolle, über die es erlaubt ist, die Person, die es tat, die Zeit — und den Abdruck genau der
/// Bytes, die gespeichert werden sollen. Der Dienst prüft sie (<see cref="CheckAsync"/>) und schreibt sie in DERSELBEN
/// Transaktion wie die Änderung in <c>app.change</c> (<see cref="RecordAsync"/>, die Kette wie in Phase 0). Ohne gültige
/// Unterschrift keine Änderung — außer der Schalter <see cref="Switch"/> steht auf <c>false</c>, dann wird wie vorher
/// ohne gespeichert (für eine ältere App auf dem Telefon, bis sie neu ist).
/// </para>
///
/// <para>
/// <b>Welche Rolle es erlaubt</b> rechnet der Dienst (<see cref="RoleAsync"/>; der Browser fragt vor dem Unterschreiben
/// <c>GET /workspace/change/role</c>, wie bei <c>addressLeader</c>): bei einer Seite und ihrem Menü die Rolle, die die
/// Adresse führt; bei einem Baustein mit Bereich die erste eigene Rolle mit Schreibrecht dort; ohne Bereich die Rolle
/// der Seite, auf der er steht — und wenn er noch nirgends steht (anlegen ohne Bereich), das Konto selbst. Ist es
/// inzwischen eine andere, antwortet der Dienst 409 <c>change-role</c> mit der richtigen, und der Browser unterschreibt
/// einmal neu.
/// </para>
///
/// <para>
/// <b>Wer den Verlauf sieht</b> (<c>GET /workspace/changes</c>): wer das Ding ändern darf. Besucher einer öffentlichen
/// Seite sehen weder Rolle noch Person (§15.3).
/// </para>
/// </summary>
public static class Changes
{
    public const string Header = "X-Change";

    /// <summary>Der Schalter (appsettings.json). Fehlt er, gilt: an — ohne Unterschrift keine Änderung.</summary>
    public const string Switch = "Changes:Required";

    /// <summary>Wie bei den Handlungen an Rollen: zehn Minuten, und nur einmal.</summary>
    public static readonly TimeSpan Window = TimeSpan.FromMinutes(10);

    public static readonly string[] Acts =
    [
        "page-text", "page-parts", "page-logic", "page-look", "page-subject", "page-seal",
        "module-create", "module-save", "module-remove", "menu-save",

        /* 0169 — a page put into the bin, and brought back (PageBin.cs). */
        "page-bin", "page-back",

        /* 0171 — a new personal link: made by whoever leads, to hand over, or by the person who holds the place (Seat.Links.cs). */
        Seat.LinkNewAct, Seat.LinkOwnAct,

        /* 0171 — an account that lets a place go (Seat.Holders.cs), and one that was taken away and comes back (Seat.Back.cs). */
        Seat.LetGoAct, Seat.BackAct
    ];

    public const string Missing = "Ta wersja aplikacji nie podpisuje zmian stron. Odśwież stronę (albo zaktualizuj aplikację) i spróbuj jeszcze raz.";
    public const string OtherRole = "Tę zmianę pozwala teraz zrobić inna rola — podpisz jeszcze raz.";

    /// <summary>Wie der Browser sie schickt: Base64URL des JSON im Kopf <see cref="Header"/>.</summary>
    public sealed record Proof(
        string? Act, string? Thing, string? RoleId, string? PersonId, string? Body, long At, string? ByRoleId, string? Signature);

    /// <summary>Was die Stelle, die speichert, über das Ding weiß.</summary>
    public readonly record struct Target(string Kind, Guid Id, string Thing, Guid RoleId, Guid? AreaId = null);

    public static string PageThing(string normalisedPath) => "page:" + normalisedPath;
    public static string MenuThing(string normalisedPath) => "menu:" + normalisedPath;
    public static string ModuleThing(Guid id) => "module:" + Ids.ToText(id);

    /// <summary>Eine geprüfte Änderung — oder, mit ausgeschaltetem Schalter und ohne Kopf, keine (<see cref="Unsigned"/>).</summary>
    public sealed record Signed(Target Target, ChangeRecord? Record, byte[] Signature)
    {
        public bool Unsigned => Record is null;
    }

    /// <summary>Ein Nein mit seiner Zahl — und bei der falschen Rolle die richtige.</summary>
    public sealed record Refusal(int Status, string Error, string? Code = null, Guid? RoleId = null);

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void Map(WebApplication app)
    {
        app.MapGet("/workspace/change/role", RoleEndpointAsync);
        app.MapGet("/workspace/changes", ListAsync);
    }

    /// <summary>
    /// Den Körper behalten, wenn eine Unterschrift kommt: das Binden liest ihn, und danach muss er noch einmal gelesen
    /// werden, um ihn mit dem Abdruck zu vergleichen. VOR den Endpunkten einzuhängen (Program.cs).
    /// </summary>
    public static void UseBuffering(WebApplication app) => app.Use((ctx, next) =>
    {
        if (ctx.Request.Headers.ContainsKey(Header)) ctx.Request.EnableBuffering();
        return next(ctx);
    });

    /* -- Ohne Datenbank (Api.Tests: ChangeChecks) ---------------------------------------------------------- */

    public static Proof? ProofOfText(string? text)
    {
        if (string.IsNullOrWhiteSpace(text) || !Base64Url.TryDecode(text.Trim(), out var bytes)) return null;
        try { return JsonSerializer.Deserialize<Proof>(bytes, Json); }
        catch (JsonException) { return null; }
    }

    /// <summary>
    /// Passt die Unterschrift zu DIESER Anfrage? Handlung, Ding, Rolle, Konto, Zeit und Inhalt müssen genau die sein,
    /// die gespeichert werden. <c>null</c>: ja — der Datensatz und die Unterschrift liegen in den Ausgaben.
    /// </summary>
    public static Refusal? Check(
        Proof? proof, string act, Target target, Guid root, string bodyHex, DateTimeOffset now,
        out ChangeRecord? record, out byte[] signature)
    {
        record = null;
        signature = [];

        if (proof is null) return new Refusal(400, Missing, "change-missing");
        if (proof.Act != act || Array.IndexOf(Acts, act) < 0) return new Refusal(400, "Podpis dotyczy innej zmiany.");
        if (proof.Thing != target.Thing) return new Refusal(400, "Podpis dotyczy czegoś innego niż ta zmiana.");
        if (!Guid.TryParse(proof.RoleId, out var role)) return new Refusal(400, "Nieczytelny podpis zmiany.");
        if (role != target.RoleId) return new Refusal(409, OtherRole, "change-role", target.RoleId);
        if (!Guid.TryParse(proof.ByRoleId, out var by) || by != root)
            return new Refusal(403, "Podpis osoby nie należy do tego konta.");

        Guid? person = null;
        if (!string.IsNullOrWhiteSpace(proof.PersonId))
        {
            if (!Guid.TryParse(proof.PersonId, out var p)) return new Refusal(400, "Nieczytelny podpis zmiany.");
            person = p;
        }

        if (!Base64Url.TryDecode(proof.Signature, out signature) || signature.Length is < 64 or > 1024)
            return new Refusal(400, "Nieczytelny podpis zmiany.");

        var at = DateTimeOffset.FromUnixTimeSeconds(Math.Clamp(proof.At, 0, 253402300799));
        if (at > now + Window || at < now - Window)
            return new Refusal(400, "Podpis zmiany jest za stary albo zegar się nie zgadza.");

        if (!string.Equals(proof.Body, bodyHex, StringComparison.Ordinal))
            return new Refusal(400, "Podpis dotyczy innej treści niż ta, która przyszła.");

        record = new ChangeRecord
        {
            Act = act, Thing = target.Thing, RoleId = role, ByRoleId = by, PersonId = person, Body = bodyHex, At = proof.At
        };
        return null;
    }

    /* -- Mit Datenbank -------------------------------------------------------------------------------------- */

    private static bool Required(HttpContext ctx) =>
        ctx.RequestServices.GetService<IConfiguration>()?.GetValue(Switch, true) ?? true;

    private static Task Fail(HttpContext ctx, Refusal no)
    {
        ctx.Response.StatusCode = no.Status;
        return ctx.Response.WriteAsJsonAsync(new
        {
            error = no.Error, code = no.Code, roleId = no.RoleId is { } r ? Ids.ToText(r) : null
        });
    }

    /// <summary>Der Abdruck der Bytes, die kamen — der Körper wurde behalten (<see cref="UseBuffering"/>).</summary>
    private static async Task<string> BodyHexAsync(HttpContext ctx)
    {
        var body = ctx.Request.Body;
        if (body.CanSeek) body.Position = 0;
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var buffer = new byte[16 * 1024];
        int read;
        while ((read = await body.ReadAsync(buffer, ctx.RequestAborted)) > 0) hash.AppendData(buffer, 0, read);
        return Crypto.ToHex(hash.GetHashAndReset());
    }

    private static async Task<Guid?> RootAsync(SqlConnection connection, SqlTransaction? tx, Guid accountId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT person_role_id FROM app.account WHERE id = @id;", connection, tx);
        cmd.Parameters.AddWithValue("@id", accountId);
        return await cmd.ExecuteScalarAsync(ct) is Guid root ? root : null;
    }

    /// <summary>
    /// Die Unterschrift einer Änderung prüfen. <c>null</c>: abgelehnt, die Antwort ist geschrieben. Sonst eine
    /// geprüfte Änderung — mit ausgeschaltetem Schalter und ohne Kopf eine ohne Unterschrift.
    /// </summary>
    internal static async Task<Signed?> CheckAsync(
        HttpContext ctx, SqlConnection connection, Guid accountId, string act, Target target)
    {
        var ct = ctx.RequestAborted;
        if (!ctx.Request.Headers.TryGetValue(Header, out var header) || string.IsNullOrWhiteSpace(header.ToString()))
        {
            if (!Required(ctx)) return new Signed(target, null, []);
            await Fail(ctx, new Refusal(400, Missing, "change-missing"));
            return null;
        }

        var root = await RootAsync(connection, null, accountId, ct);
        if (root is null)
        {
            await Fail(ctx, new Refusal(403, "Nie masz jeszcze roli osobistej."));
            return null;
        }

        var refused = Check(ProofOfText(header.ToString()), act, target, root.Value, await BodyHexAsync(ctx),
            DateTimeOffset.UtcNow, out var record, out var signature);
        if (refused is not null)
        {
            await Fail(ctx, refused);
            return null;
        }

        if (record!.PersonId is { } person && !(await Workspace.RolesOfAsync(connection, accountId, ct))
                .Any(r => r.Id == person && r.Kind == "person"))
        {
            await Fail(ctx, new Refusal(403, "Ta osoba nie należy do tego konta."));
            return null;
        }

        var spki = await Area.PublicSignKeyAsync(connection, root.Value, ct);
        if (spki is null || !Verify(spki, record, signature))
        {
            await Fail(ctx, new Refusal(400, "Podpis zmiany się nie zgadza."));
            return null;
        }

        return new Signed(target, record, signature);
    }

    private static bool Verify(byte[] spki, ChangeRecord record, byte[] signature)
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
    /// Die Änderung in die Kette ihres Dings schreiben — in der Transaktion der Änderung. <c>false</c>: dieselbe
    /// Unterschrift lag schon da; die Antwort ist geschrieben, der Aufrufer rollt zurück.
    /// </summary>
    internal static async Task<bool> RecordAsync(HttpContext ctx, SqlConnection connection, SqlTransaction tx, Signed signed)
    {
        if (signed.Record is not { } record) return true;
        var ct = ctx.RequestAborted;
        var bytes = record.Bytes();
        var hash = SHA256.HashData(bytes);

        var seq = 1;
        byte[]? previous = null;
        await using (var last = new SqlCommand("""
            SELECT TOP 1 seq, chain_sha256 FROM app.change WITH (UPDLOCK, HOLDLOCK)
            WHERE thing_kind = @kind AND thing_id = @id ORDER BY seq DESC;
            """, connection, tx))
        {
            last.Parameters.AddWithValue("@kind", signed.Target.Kind);
            last.Parameters.AddWithValue("@id", signed.Target.Id);
            await using var reader = await last.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                seq = reader.GetInt32(0) + 1;
                previous = (byte[])reader[1];
            }
        }

        var person = await Schema.ChangesAsync(connection, ct, tx);
        await using var insert = new SqlCommand($"""
            INSERT INTO app.change
                (id, thing_kind, thing_id, seq, act, role_id, by_role_id, by_seat_id, area_id,
                 record, record_sha256, role_signature, by_signature, prev_sha256, chain_sha256, at{(person ? ", person_role_id" : "")})
            VALUES (@id, @kind, @thing, @seq, @act, @role, @by, NULL, @area,
                    @record, @hash, NULL, @sig, @prev, @chain, @at{(person ? ", @person" : "")});
            """, connection, tx);
        insert.Parameters.AddWithValue("@id", Ids.NewId());
        insert.Parameters.AddWithValue("@kind", signed.Target.Kind);
        insert.Parameters.AddWithValue("@thing", signed.Target.Id);
        insert.Parameters.AddWithValue("@seq", seq);
        insert.Parameters.AddWithValue("@act", record.Act);
        insert.Parameters.AddWithValue("@role", record.RoleId);
        insert.Parameters.AddWithValue("@by", record.ByRoleId);
        insert.Parameters.AddWithValue("@area", (object?)signed.Target.AreaId ?? DBNull.Value);
        insert.Parameters.Add("@record", System.Data.SqlDbType.VarBinary, -1).Value = bytes;
        insert.Parameters.Add("@hash", System.Data.SqlDbType.VarBinary, 32).Value = hash;
        insert.Parameters.Add("@sig", System.Data.SqlDbType.VarBinary, 1024).Value = signed.Signature;
        insert.Parameters.Add("@prev", System.Data.SqlDbType.VarBinary, 32).Value = (object?)previous ?? DBNull.Value;
        insert.Parameters.Add("@chain", System.Data.SqlDbType.VarBinary, 32).Value = Roles.ChainOf(previous, hash);
        insert.Parameters.AddWithValue("@at", DateTimeOffset.UtcNow);
        if (person) insert.Parameters.AddWithValue("@person", (object?)record.PersonId ?? DBNull.Value);

        try
        {
            await insert.ExecuteNonQueryAsync(ct);
            return true;
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            await Fail(ctx, new Refusal(409, "Ta zmiana już była zapisana — spróbuj jeszcze raz."));
            return false;
        }
    }

    /// <summary>
    /// Die Änderung und ihren Datensatz in EINER Transaktion: erst der Datensatz, dann <paramref name="write"/>.
    /// <c>false</c>: abgelehnt, zurückgerollt, die Antwort ist geschrieben. <paramref name="page"/>: the page whose look, map, subject or menu this
    /// is — a file it no longer names, or names anew, is noted in the same transaction (<see cref="PageFiles.RememberAsync"/>).
    /// </summary>
    internal static async Task<bool> WriteAsync(
        HttpContext ctx, SqlConnection connection, Signed signed, Func<SqlTransaction, Task> write, Guid? page = null)
    {
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        if (!await RecordAsync(ctx, connection, tx, signed))
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            return false;
        }
        var stood = page is { } shows ? await PageFiles.StandingAsync(connection, tx, [shows], ctx.RequestAborted) : null;
        await write(tx);
        await PageFiles.RememberAsync(connection, tx, stood, ctx.RequestAborted);
        await tx.CommitAsync(ctx.RequestAborted);
        /* What a page shows decides who gets its files: it holds at once. */
        if (page is not null) PageFiles.ForgetShown(); else PageFiles.Forget();
        return true;
    }

    /* -- Welche Rolle es erlaubt ---------------------------------------------------------------------------- */

    /// <summary>Bei einer Seite und ihrem Menü: die Rolle, über die es gilt (sie führt die Adresse).</summary>
    internal static Guid PageRole(Access.Grip grip) => grip.ViaRoleId ?? grip.OwnerRoleId!.Value;

    /// <summary>Die erste eigene Rolle (die nächste zuerst, <see cref="Workspace.RolesOfAsync"/>) mit diesem Recht am Bereich.</summary>
    internal static async Task<Guid?> AreaRoleAsync(
        SqlConnection connection, Guid accountId, Guid areaId, Capability needed, CancellationToken ct)
    {
        var mine = await Workspace.RolesOfAsync(connection, accountId, ct);
        if (mine.Count == 0) return null;

        var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
        await using var cmd = new SqlCommand($"""
            SELECT subject_role_id, capability FROM app.certificate
            WHERE scope_kind = N'area' AND scope_id = @area
              AND revoked_at IS NULL AND expires_at > @now
              AND subject_role_id IN ({names});
            """, connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i].Id);

        var covering = new HashSet<Guid>();
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct))
            {
                if (Capabilities.TryParse(reader.GetString(1), out var held) && Capabilities.CoversAny([held], needed))
                    covering.Add(reader.GetGuid(0));
            }
        }

        foreach (var role in mine)
        {
            if (covering.Contains(role.Id)) return role.Id;
        }
        return null;
    }

    /// <summary>
    /// Bei einem Baustein (<see cref="Module"/>): mit Bereich die Rolle mit Schreibrecht dort; ohne die Rolle, die eine
    /// Seite führt, auf der er steht; steht er nirgends (anlegen ohne Bereich), das Konto selbst. <c>null</c>: kein Recht.
    /// </summary>
    internal static async Task<Guid?> ModuleRoleAsync(
        SqlConnection connection, Guid accountId, Guid moduleId, Guid? areaId, bool creating, CancellationToken ct)
    {
        if (areaId is { } area) return await AreaRoleAsync(connection, accountId, area, Capability.Write, ct);

        var mine = await Workspace.RolesOfAsync(connection, accountId, ct);
        if (mine.Count == 0) return null;
        if (creating) return mine.Where(r => r.Depth == 0).Select(r => (Guid?)r.Id).FirstOrDefault();

        var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
        await using var cmd = new SqlCommand($"""
            SELECT DISTINCT s.claimed_by_role_id FROM app.slug_part p
            JOIN app.slug s ON s.id = p.slug_id
            WHERE p.module_id = @id AND s.claimed_by_role_id IN ({names});
            """, connection);
        cmd.Parameters.AddWithValue("@id", moduleId);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i].Id);

        var owners = new HashSet<Guid>();
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct)) owners.Add(reader.GetGuid(0));
        }
        return mine.Where(r => owners.Contains(r.Id)).Select(r => (Guid?)r.Id).FirstOrDefault();
    }

    /// <summary>Was <c>thing</c> meint — und woran es hängt: (Art, Kennung, Ding wie unterschrieben, Rolle, Bereich).</summary>
    private sealed record Resolved(string Kind, Guid Id, string Thing, Guid RoleId, Guid? AreaId, DateTimeOffset? Created);

    /// <summary>
    /// Das Ding aus <c>page:…</c>, <c>menu:…</c> oder <c>module:…</c> — und die Rolle, über die dieses Konto es ändern
    /// darf. <c>null</c> mit <paramref name="refused"/>: gibt es nicht oder nicht für dich (dieselbe Antwort wie beim
    /// Speichern).
    /// </summary>
    private static async Task<(Resolved? Found, Refusal? Refused)> ResolveAsync(
        SqlConnection connection, Guid accountId, string? thing, string? areaText, bool listing, CancellationToken ct)
    {
        var text = (thing ?? string.Empty).Trim();
        var colon = text.IndexOf(':');
        if (colon < 0) return (null, new Refusal(400, "Nieczytelne „co”."));
        var kind = text[..colon];
        var rest = text[(colon + 1)..];

        if (kind is "page" or "menu")
        {
            var path = Slug.Normalise(rest);
            if (!Slug.IsWellFormed(path)) return (null, new Refusal(400, "To nie jest adres."));

            Guid slugId;
            DateTimeOffset created;
            await using (var cmd = new SqlCommand("SELECT id, created_at FROM app.slug WHERE path = @p;", connection))
            {
                cmd.Parameters.AddWithValue("@p", path);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                if (!await reader.ReadAsync(ct)) return (null, new Refusal(404, "Tego adresu nie ma w rejestrze."));
                slugId = reader.GetGuid(0);
                created = reader.GetDateTimeOffset(1);
            }

            var grip = await Access.OfAsync(connection, accountId, path, ct);
            if (!grip.MayWrite || grip.OwnerRoleId is null)
                return (null, new Refusal(403, "Tego adresu nie prowadzi żadna z Twoich ról."));

            return (new Resolved(kind, slugId, kind == "page" ? PageThing(path) : MenuThing(path), PageRole(grip), null, created), null);
        }

        if (kind == "module")
        {
            if (!Guid.TryParse(rest, out var id)) return (null, new Refusal(400, "Nieczytelny identyfikator."));

            var row = await Module.ReadAsync(connection, id, ct);
            /* Den Verlauf eines Bausteins, den es nicht (mehr) gibt, liest niemand: sonst reichte jedem Konto die Kennung. */
            if (row is null && listing) return (null, new Refusal(404, "Takiego modułu nie ma."));
            Guid? area = row?.AreaId;
            if (row is null && !string.IsNullOrWhiteSpace(areaText))
            {
                if (!Guid.TryParse(areaText, out var wanted)) return (null, new Refusal(400, "Nieczytelny identyfikator grupy."));
                area = wanted;
            }

            var role = await ModuleRoleAsync(connection, accountId, id, area, creating: row is null, ct);
            if (role is null) return (null, new Refusal(403, "Tego modułu nie prowadzisz."));

            DateTimeOffset? created = null;
            if (row is not null)
            {
                await using var cmd = new SqlCommand("SELECT created_at FROM app.module WHERE id = @id;", connection);
                cmd.Parameters.AddWithValue("@id", id);
                created = await cmd.ExecuteScalarAsync(ct) as DateTimeOffset?;
            }
            return (new Resolved("module", id, ModuleThing(id), role.Value, area, created), null);
        }

        /* 0171 — the link of a place: the person who holds it, otherwise whoever leads its group. */
        if (kind == "seat" && Schema.PersonalLinksKnown)
        {
            if (!Guid.TryParse(rest, out var id)) return (null, new Refusal(400, "Nieczytelny identyfikator."));
            return await Seat.LinkRoleAsync(connection, accountId, id, ct) is { } may
                ? (new Resolved("seat", id, Seat.SeatThing(id), may.Role, may.Area, null), null)
                : (null, new Refusal(404, "Takiego miejsca nie ma."));
        }

        return (null, new Refusal(400, "Nieczytelne „co”."));
    }

    /// <summary>
    /// Die eigenen Personen, ordentlich: zuerst die, die <paramref name="roleId"/> halten (durch sie spricht man über
    /// diese Rolle), dann die übrigen. Der Browser nimmt die erste.
    /// </summary>
    private static async Task<List<Guid>> PersonsForAsync(SqlConnection connection, Guid accountId, Guid roleId, CancellationToken ct)
    {
        var mine = await Workspace.RolesOfAsync(connection, accountId, ct);
        var persons = mine.Where(r => r.Kind == "person").Select(r => r.Id).ToList();
        var holding = new List<Guid>();
        foreach (var person in persons)
        {
            if (person == roleId || (await Workspace.ClosureAsync(connection, [person], ct)).Any(r => r.Id == roleId))
                holding.Add(person);
        }
        return [.. holding, .. persons.Where(p => !holding.Contains(p))];
    }

    /// <summary>
    /// <c>GET /workspace/change/role?thing=…[&amp;area=…]</c> — über welche Rolle dieses Konto das Ding ändern darf, und
    /// als welche seiner Personen (die erste zuerst). Bei einem Baustein, den es noch nicht gibt: <c>area</c>, in dem er
    /// entstehen soll.
    /// </summary>
    private static async Task RoleEndpointAsync(HttpContext ctx, Db db, string? thing, string? area)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var (found, refused) = await ResolveAsync(connection, who.Value.AccountId, thing, area, listing: false, ctx.RequestAborted);
        if (found is null)
        {
            await Fail(ctx, refused!);
            return;
        }

        var persons = await PersonsForAsync(connection, who.Value.AccountId, found.RoleId, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new
        {
            thing = found.Thing,
            roleId = Ids.ToText(found.RoleId),
            persons = persons.Select(Ids.ToText)
        });
    }

    /// <summary>
    /// <c>GET /workspace/changes?thing=…</c> — DER VERLAUF eines Dings, das neueste zuerst: Handlung, Rolle, Person,
    /// Zeit. Nur für den, der es ändern darf. <c>before</c>: das Ding gab es schon, bevor der Verlauf für seine Art
    /// begann — was davor geändert wurde, steht nirgends („przed początkiem zapisu").
    /// </summary>
    private static async Task ListAsync(HttpContext ctx, Db db, string? thing)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var (found, refused) = await ResolveAsync(connection, who.Value.AccountId, thing, null, listing: true, ctx.RequestAborted);
        if (found is null)
        {
            await Fail(ctx, refused!);
            return;
        }

        var rows = new List<object>();
        await using (var cmd = new SqlCommand("""
            SELECT TOP 200 seq, act, role_id, by_role_id, at, record FROM app.change
            WHERE thing_kind = @kind AND thing_id = @id ORDER BY seq DESC;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@kind", found.Kind);
            cmd.Parameters.AddWithValue("@id", found.Id);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                rows.Add(new
                {
                    seq = reader.GetInt32(0),
                    act = reader.GetString(1),
                    roleId = Ids.ToText(reader.GetGuid(2)),
                    byRoleId = reader.IsDBNull(3) ? null : Ids.ToText(reader.GetGuid(3)),
                    personId = PersonOf((byte[])reader[5]),
                    at = reader.GetDateTimeOffset(4)
                });
            }
        }

        DateTimeOffset? began;
        await using (var cmd = new SqlCommand("SELECT MIN(at) FROM app.change WHERE thing_kind = @kind;", connection))
        {
            cmd.Parameters.AddWithValue("@kind", found.Kind);
            began = await cmd.ExecuteScalarAsync(ctx.RequestAborted) as DateTimeOffset?;
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            thing = found.Thing,
            changes = rows,
            began,
            before = began is null || found.Created is null || found.Created < began
        });
    }

    /// <summary>Die Person aus den unterschriebenen Bytes — dort steht sie immer, auch vor 0150.</summary>
    internal static string? PersonOf(byte[] record)
    {
        try
        {
            using var doc = JsonDocument.Parse(record);
            return doc.RootElement.TryGetProperty("personId", out var p) && p.ValueKind == JsonValueKind.String ? p.GetString() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
