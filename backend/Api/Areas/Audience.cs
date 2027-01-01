using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// Die drei Zugänge (0080): Kanał, gemeinsam, einer mit einem.
/// </summary>
public enum AudienceMode
{
    /// <summary>Der Bereich schreibt, alle anderen lesen.</summary>
    Channel,

    /// <summary>Alle schreiben — der Bereich und seine Menschen gleich.</summary>
    Together,

    /// <summary>Der Bereich und EIN Mensch; die anderen Menschen sehen es nicht.</summary>
    One
}

/// <summary>
/// ODBIORCY (0080) — wer AUSSER den Mitgliedern eines Bereichs zu etwas gehört,
/// das der Bereich hält, und wie.
///
/// <para>
/// <b>Drei Zugänge, für alles, was ein Bereich hält</b> — zuerst die Rozmowa;
/// ein Kalender, eine Seite, ein Ordner können dieselben drei bekommen, ohne
/// dass sich hier etwas ändert außer einer Zeile in <see cref="Subjects"/>:
/// </para>
///
/// <code>
///   Channel    der Bereich schreibt (write/admin), alle anderen lesen
///   Together   alle schreiben, die im Bereich lesen, und seine Menschen
///   One        der Bereich und EIN Mensch (ein Platz) — sonst niemand
/// </code>
///
/// <para>
/// <b>Seine Menschen</b> sind die Plätze (Links ohne Konto) des Bereichs selbst
/// und jeder, der ein Formular ausgefüllt hat, das an dem Ding hängt
/// (<c>app.audience_form</c>) — nicht zurückgezogen, nicht ausgeblendet. Ein
/// Platz bekommt dabei nie den Schlüssel des Bereichs; jedes Ding gibt ihm nur
/// seinen eigenen, abgeleiteten.
/// </para>
///
/// <para>
/// <b>Einer mit einem</b> darf jeder Bereich sein, der mit dem Menschen zu tun
/// hat (<see cref="MayMeetAsync"/>) — etwa „Ksiądz" mit einem Kandidaten, ohne
/// dass alle mitlesen, die „Kandydaci" lesen.
/// </para>
/// </summary>
public static class Audience
{
    public static readonly string[] Readers = ["read", "write", "admin"];
    public static readonly string[] Writers = ["write", "admin"];

    /// <summary>Welche Stufen des Bereichs in diesem Zugang schreiben.</summary>
    public static string[] Speakers(AudienceMode mode) => mode == AudienceMode.Channel ? Writers : Readers;

    /// <summary>Ob ein Mensch mit Link schreibt — außer im Kanał überall.</summary>
    public static bool SeatWrites(AudienceMode mode) => mode != AudienceMode.Channel;

    /// <summary>
    /// WORAN FORMULARE HÄNGEN KÖNNEN — und wo dessen Bereich steht (SQL mit
    /// <c>@id</c>; keine Zeile: das Ding gibt es nicht, oder es nimmt keine).
    /// Ein neues Ding ist eine neue Zeile hier und in <c>ck_audience_kind</c>.
    /// </summary>
    private static readonly Dictionary<string, string> Subjects = new()
    {
        ["chat"] = "SELECT area_id FROM app.chat WHERE id = @id AND kind IN (N'area', N'channel')",

        /* 0081 — „Napisz do nas": sein Bereich sind die Rollen, die antworten; seine Formulare, wer anfangen darf (One). */
        ["module"] = "SELECT area_id FROM app.module WHERE id = @id AND kind = N'seat-ask' AND area_id IS NOT NULL"
    };

    /// <summary>
    /// Ein lebendiger Platz, der nicht mehr auf seine erste Bestätigung
    /// wartet — dieselbe Bedingung wie <c>Seat.LiveSeatAsync(gated: true)</c>,
    /// als SQL. Braucht <c>@now</c>.
    /// </summary>
    public static string LiveSeat(string a) =>
        $"{a}.revoked_at IS NULL AND {a}.status = N'active' AND ({a}.expires_at IS NULL OR {a}.expires_at > @now) "
        + $"AND ({a}.verify_hash IS NULL OR {a}.verified_at IS NOT NULL)";

    /// <summary>
    /// 0171 — SQL: a whole place, not one that is only for learning. Such a place belongs to nobody's conversation, sees no dates and no pages for a
    /// group. In lessons and contests (<see cref="JoinsIn"/>) it is there like the others.
    /// </summary>
    internal static string Whole(string seat) => Schema.PersonalLinksKnown ? $"{seat}.learn_only = 0" : "1 = 1";

    /// <summary>
    /// SQL: this place belongs to the group <paramref name="area"/> because its own data lie there. 0170: not in a group that describes how one
    /// enters it: whoever filled in one of its forms after the first description did not enter. Those from before stay. And never in a protected
    /// part: the answers of everybody who entered lie there, and each of them reads only their own.
    /// </summary>
    internal static string AtHome(string seat, string area) => $"({seat}.area_id = {area}" + (!Schema.EntriesKnown ? ")" : $"""
         AND NOT EXISTS (SELECT 1 FROM app.group_part hp WHERE hp.area_id = {seat}.area_id)
         AND NOT EXISTS (SELECT 1 FROM app.group_entry_version hv WHERE hv.area_id = {seat}.area_id AND hv.version = 1 AND hv.made_at <= {seat}.created_at))
        """);

    /// <summary>
    /// SQL: the live lessons of the group are for this place: its own data lie there (<see cref="AtHome"/>), or it reads the group, by a role or by
    /// its key. Whoever entered a described group without an account is one of these: their data lie in the part for the administrators.
    /// </summary>
    internal static string JoinsIn(string seat, string area) => $"""
        ({AtHome(seat, area)}
         OR EXISTS (SELECT 1 FROM app.access_grant jg WHERE jg.access_id = {seat}.id AND jg.area_id = {area})
         OR EXISTS (SELECT 1 FROM app.access_role_area jr WHERE jr.access_id = {seat}.id AND jr.area_id = {area}))
        """;

    /// <summary>
    /// SEINE MENSCHEN — ob der Platz <paramref name="seat"/> (ein Alias auf
    /// app.access) zu den Menschen eines Dings gehört: als SQL über die
    /// Ausdrücke für dessen Kennung und Bereich. Ob der Platz lebt, fragt der
    /// Aufrufer (<see cref="LiveSeat"/>).
    /// </summary>
    public static string PeopleOf(string kind, string subjectId, string areaId, string seat = "s")
    {
        if (!Subjects.ContainsKey(kind)) throw new ArgumentException($"No audience for {kind}.", nameof(kind));
        /*
         * 0091 — UND WER ÜBER EINE ROLLE DAZUGEHÖRT: ein Platz, dessen Rolle
         * (die seines Formulars) im Bereich liest. Die Rolle sagt, wozu sie
         * Zugang gibt; der Platz muss nicht mehr einzeln aufgezählt werden.
         *
         * 0120 — UND WER DEN SCHLÜSSEL DES BEREICHS AM PLATZ HÄLT (access_grant):
         * der Kleinbereich einer Einsendung gehört ihrem Menschen, wenn die
         * Regel seines virtuellen Bereichs ihn hineinlässt — sonst gibt es die
         * Hülle nicht (der Dienst legt sie nur dann an und nimmt sie bei
         * „nie widzi" zurück). Eine alte Tabelle, keine neue: gilt auch vor 0120.
         *
         * 0170 — in a conversation the own place counts only as AtHome says. At "write to us" (module) it goes on counting: there somebody
         * reads nothing but the conversation with themselves.
         */
        return $"""
            ({Whole(seat)} AND ({(kind == "chat" ? AtHome(seat, areaId) : $"{seat}.area_id = {areaId}")} OR EXISTS (
                SELECT 1 FROM app.audience_form af
                JOIN app.registration ar ON ar.part_id = af.module_id
                WHERE af.subject_kind = N'{kind}' AND af.subject_id = {subjectId} AND ar.access_id = {seat}.id
                  AND ar.withdrawn_at IS NULL AND ar.is_hidden = 0)
             OR EXISTS (SELECT 1 FROM app.access_role_area rx WHERE rx.access_id = {seat}.id AND rx.area_id = {areaId})
             OR EXISTS (SELECT 1 FROM app.access_grant ag WHERE ag.access_id = {seat}.id AND ag.area_id = {areaId})))
            """;
    }

    /// <summary>
    /// DARF DIESER BEREICH MIT DIESEM MENSCHEN ALLEIN SPRECHEN (<see cref="AudienceMode.One"/>)?
    /// Ja, wenn er mit ihm zu tun hat: der Bereich seines Platzes, der eines
    /// Formulars, das er ausgefüllt hat, einer, in den dessen Fragen schreiben
    /// — oder einer darüber. Und nur, solange sein Link lebt.
    /// </summary>
    public static async Task<bool> MayMeetAsync(SqlConnection connection, Guid seatId, Guid areaId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            WITH near AS (
                SELECT s.area_id AS id FROM app.access s WHERE s.id = @seat
                UNION
                SELECT m.area_id FROM app.registration g JOIN app.module m ON m.id = g.part_id
                 WHERE g.access_id = @seat AND g.withdrawn_at IS NULL AND m.area_id IS NOT NULL
                UNION
                SELECT f.area_id FROM app.registration g JOIN app.slug_field f ON f.part_id = g.part_id
                 WHERE g.access_id = @seat AND g.withdrawn_at IS NULL
                UNION
                /* 0091 — die Bereiche seiner Rolle. */
                SELECT rx.area_id FROM app.access_role_area rx WHERE rx.access_id = @seat
                UNION
                /* 0120 — Bereiche, deren Schlüssel er am Platz hält: seine Kleinbereiche (die Rozmowa darin ist seine). */
                SELECT g.area_id FROM app.access_grant g WHERE g.access_id = @seat
            ),
            up AS (
                SELECT id FROM near
                UNION ALL
                SELECT a.parent_area_id FROM app.area a JOIN up ON a.id = up.id WHERE a.parent_area_id IS NOT NULL
            )
            SELECT 1 FROM app.access s
            WHERE s.id = @seat AND {LiveSeat("s")} AND {Whole("s")} AND (@area IN (SELECT id FROM up)
                /*
                  2026-12-06 (Eigentümer) — der Bereich eines „Napisz do nas" (seat-ask), an den ER selbst schreiben darf
                  (dieselbe Regel wie `Chat.Ask`): dann darf die antwortende Rolle dieselbe Rozmowa auch von ihrer Seite beginnen.
                */
                OR EXISTS (SELECT 1 FROM app.module m
                            WHERE m.area_id = @area AND m.kind = N'seat-ask'
                              AND {PeopleOf("module", "m.id", "m.area_id")}));
            """, connection);
        cmd.Parameters.AddWithValue("@seat", seatId);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>
    /// Ein Formular an einem Ding: wie es heisst (0097: versiegelt unter dem Schlüssel
    /// von <c>AreaId</c>), wem es gehört, wie viele Menschen mit Link dadurch dabei sind.
    /// </summary>
    public sealed record Form(Guid ModuleId, Guid? AreaId, string? AreaName, int People, byte[]? NameSealed = null, int? NameEpoch = null);

    /// <summary>Die Formulare je Ding — und wie viele lebende Links gerade dazugehören.</summary>
    public static async Task<Dictionary<Guid, List<Form>>> FormsAsync(
        SqlConnection connection, string kind, IReadOnlyList<Guid> subjects, CancellationToken ct)
    {
        var out_ = new Dictionary<Guid, List<Form>>();
        if (subjects.Count == 0) return out_;

        var names = string.Join(", ", subjects.Select((_, i) => $"@s{i}"));
        await using var cmd = new SqlCommand($"""
            SELECT f.subject_id, f.module_id, m.area_id, a.name, m.name_sealed, m.name_epoch,
                   (SELECT COUNT(DISTINCT g.access_id) FROM app.registration g
                     JOIN app.access s ON s.id = g.access_id
                     WHERE g.part_id = f.module_id AND g.withdrawn_at IS NULL AND g.is_hidden = 0
                       AND {LiveSeat("s")}) AS people
            FROM app.audience_form f
            JOIN app.module m ON m.id = f.module_id
            LEFT JOIN app.area a ON a.id = m.area_id
            WHERE f.subject_kind = @kind AND f.subject_id IN ({names})
            ORDER BY m.created_at;
            """, connection);
        cmd.Parameters.AddWithValue("@kind", kind);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < subjects.Count; i++) cmd.Parameters.AddWithValue($"@s{i}", subjects[i]);

        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var subject = reader.GetGuid(0);
            if (!out_.TryGetValue(subject, out var list)) out_[subject] = list = [];
            list.Add(new Form(reader.GetGuid(1),
                reader.IsDBNull(2) ? null : reader.GetGuid(2), reader.IsDBNull(3) ? null : reader.GetString(3), reader.GetInt32(6),
                reader.IsDBNull(4) ? null : (byte[])reader[4], reader.IsDBNull(5) ? null : reader.GetInt32(5)));
        }

        return out_;
    }

    /// <summary>Für eine Antwort: die Formulare EINES Dings.</summary>
    public static async Task<List<object>> FormsOfAsync(SqlConnection connection, string kind, Guid subject, CancellationToken ct) =>
        ((await FormsAsync(connection, kind, [subject], ct)).TryGetValue(subject, out var found) ? found : [])
            .Select(x => (object)new
            {
                moduleId = Ids.ToText(x.ModuleId),
                nameSealed = x.NameSealed is null ? null : Base64Url.Encode(x.NameSealed),
                nameEpoch = x.NameEpoch,
                areaId = x.AreaId is null ? null : Ids.ToText(x.AreaId.Value),
                areaName = x.AreaName,
                people = x.People
            }).ToList();

    public static void Map(WebApplication app)
    {
        app.MapGet("/workspace/audience/{kind}/{id:guid}/forms", ListAsync);
        app.MapPost("/workspace/audience/{kind}/{id:guid}/forms", LinkAsync);
    }

    /// <summary>Der Bereich eines Dings — oder null: das Ding gibt es nicht, oder es nimmt keine Formulare.</summary>
    private static async Task<Guid?> AreaOfAsync(SqlConnection connection, string kind, Guid id, CancellationToken ct)
    {
        if (!Subjects.TryGetValue(kind, out var areaOf)) return null;
        await using var cmd = new SqlCommand(areaOf, connection);
        cmd.Parameters.AddWithValue("@id", id);
        return await cmd.ExecuteScalarAsync(ct) as Guid?;
    }

    /// <summary>Die Formulare eines Dings — für wen dessen Bereich liest.</summary>
    private static async Task ListAsync(HttpContext ctx, Db db, string kind, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var areaId = await AreaOfAsync(connection, kind, id, ctx.RequestAborted);
        if (areaId is null || !await Area.MayAsync(connection, who.Value.AccountId, areaId.Value, Capability.Read, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Tego tu nie ma.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new { kind, id = Ids.ToText(id), forms = await FormsOfAsync(connection, kind, id, ctx.RequestAborted) });
    }

    public sealed record LinkRequest(string ModuleId, bool Linked, string? ByRoleId = null);

    /// <summary>
    /// 2026-12-23 — Phase 0 (PEOPLE-AND-GROUPS.md §14.3 A7): ANHÄNGEN gibt Menschen etwas — das darf, wer im Bereich
    /// des Dings schreibt (und das Formular sieht). ABHÄNGEN nimmt allen, die über das Formular dabei sind, das Ding
    /// (die Rozmowa, „Napisz do nas") — das darf nur, wer den Bereich führt (admin). Vorher genügte write.
    /// </summary>
    internal const Capability AttachNeeds = Capability.Write;
    internal const Capability DetachNeeds = Capability.Admin;

    internal enum UnlinkOutcome { Done, Unchanged, NotFound, NotAdmin }

    /// <summary>
    /// Ein Formular von einem Ding abhängen — der Kern ohne HTTP, auch für die Prüfungen (Api.Tests RightsChecks).
    /// Wer im Bereich nicht einmal schreibt, bekommt wie bisher „gibt es nicht"; wer schreibt, aber nicht führt, ein
    /// klares Nein.
    /// </summary>
    internal static async Task<UnlinkOutcome> UnlinkOfAsync(
        SqlConnection connection, Guid accountId, string kind, Guid id, Guid moduleId, CancellationToken ct)
    {
        if (!Subjects.ContainsKey(kind)) return UnlinkOutcome.NotFound;
        var areaId = await AreaOfAsync(connection, kind, id, ct);
        if (areaId is null) return UnlinkOutcome.NotFound;

        var caller = new Caller(accountId, await Workspace.RolesOfAsync(connection, accountId, ct));
        if (!await Area.MayAsync(connection, caller, areaId.Value, AttachNeeds, ct)) return UnlinkOutcome.NotFound;
        if (!await Area.MayAsync(connection, caller, areaId.Value, DetachNeeds, ct)) return UnlinkOutcome.NotAdmin;

        await using var drop = new SqlCommand(
            "DELETE FROM app.audience_form WHERE subject_kind = @kind AND subject_id = @id AND module_id = @module;", connection);
        drop.Parameters.AddWithValue("@kind", kind);
        drop.Parameters.AddWithValue("@id", id);
        drop.Parameters.AddWithValue("@module", moduleId);
        return await drop.ExecuteNonQueryAsync(ct) > 0 ? UnlinkOutcome.Done : UnlinkOutcome.Unchanged;
    }

    /// <summary>
    /// EIN FORMULAR AN EIN DING HÄNGEN — oder wieder ab. Wer es ausgefüllt hat,
    /// gehört dann zu dessen Menschen.
    ///
    /// <para>
    /// <b>Zwei Seiten müssen einverstanden sein.</b> Wer im Bereich des Dings
    /// schreibt — und wer das Formular sieht: wer seinen Bereich oder einen der
    /// Bereiche seiner Fragen lesen darf. Sonst holte sich jeder, der irgendwo
    /// schreibt, die Menschen eines fremden Formulars. Abhängen darf (seit
    /// 2026-12-23, §14.3 A7), wer den Bereich führt (<see cref="UnlinkOfAsync"/>).
    /// </para>
    /// </summary>
    private static async Task LinkAsync(HttpContext ctx, Db db, string kind, Guid id, LinkRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!Subjects.ContainsKey(kind) || !Guid.TryParse(body.ModuleId, out var moduleId))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        if (!body.Linked)
        {
            var outcome = await UnlinkOfAsync(connection, who.Value.AccountId, kind, id, moduleId, ctx.RequestAborted);
            if (outcome == UnlinkOutcome.NotFound)
            {
                // „Gibt es nicht" und „darfst du nicht" sehen gleich aus — wie beim Anhängen.
                await Fail(ctx, StatusCodes.Status404NotFound, "Formularze dołącza ktoś, kto pisze w grupie tej rzeczy.");
                return;
            }
            if (outcome == UnlinkOutcome.NotAdmin)
            {
                await Fail(ctx, StatusCodes.Status403Forbidden,
                    "Formularz odłącza tylko ten, kto prowadzi grupę — odłączenie zabiera dostęp wszystkim, którzy są tu przez ten formularz.");
                return;
            }
            await ctx.Response.WriteAsJsonAsync(new { kind, id = Ids.ToText(id), moduleId = Ids.ToText(moduleId), linked = false, changed = outcome == UnlinkOutcome.Done });
            return;
        }

        var areaId = await AreaOfAsync(connection, kind, id, ctx.RequestAborted);

        /* Die Rollen dieses Kontos, die im Bereich schreiben — eine davon hängt an. */
        var leading = new List<Guid>();
        var mine = (await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted)).Select(r => r.Id).ToList();
        if (areaId is not null && mine.Count > 0)
        {
            var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT DISTINCT subject_role_id FROM app.certificate
                WHERE scope_kind = N'area' AND scope_id = @area AND revoked_at IS NULL AND expires_at > @now
                  AND capability IN (N'write', N'admin') AND subject_role_id IN ({names});
                """, connection);
            cmd.Parameters.AddWithValue("@area", areaId.Value);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) leading.Add(reader.GetGuid(0));
        }

        if (areaId is null || leading.Count == 0)
        {
            // „Gibt es nicht" und „darfst du nicht" sehen gleich aus.
            await Fail(ctx, StatusCodes.Status404NotFound, "Formularze dołącza ktoś, kto pisze w grupie tej rzeczy.");
            return;
        }

        /* Das Formular — und die Bereiche, aus denen man es sieht. */
        var areas = new List<Guid>();
        string? moduleKind = null;
        await using (var cmd = new SqlCommand("""
            SELECT m.kind, m.area_id FROM app.module m WHERE m.id = @module;
            SELECT DISTINCT f.area_id FROM app.slug_field f WHERE f.part_id = @module;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@module", moduleId);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            if (await reader.ReadAsync(ctx.RequestAborted))
            {
                moduleKind = reader.GetString(0);
                if (!reader.IsDBNull(1)) areas.Add(reader.GetGuid(1));
            }
            await reader.NextResultAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) areas.Add(reader.GetGuid(0));
        }

        var sees = false;
        foreach (var area in areas.Distinct())
        {
            if (await Area.MayAsync(connection, who.Value.AccountId, area, Capability.Read, ctx.RequestAborted)) { sees = true; break; }
        }

        if (moduleKind != "form" || !sees)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego formularza nie widzisz.");
            return;
        }

        var by = Guid.TryParse(body.ByRoleId, out var wanted) && leading.Contains(wanted) ? wanted : leading[0];

        var (tied, rule) = await AttachOfAsync(connection, who.Value.AccountId, kind, id, areaId.Value, moduleId, by, ctx.RequestAborted);
        if (tied is not null) { await tied.WriteAsync(ctx); return; }
        if (await ContactRules.RefusedAsync(ctx, rule)) return;

        await ctx.Response.WriteAsJsonAsync(new { kind, id = Ids.ToText(id), moduleId = Ids.ToText(moduleId), linked = true, changed = true });
    }

    /// <summary>
    /// The row itself, after the rights were looked at — for the checks too. 0170: whoever filled in the form would read a conversation of a group
    /// that says how one enters it, or of one of its protected parts, without having entered: refused. "Write to us" is something else.
    /// </summary>
    internal static async Task<(Entry.Refusal? Tied, ContactRules.Standing Rule)> AttachOfAsync(
        SqlConnection connection, Guid account, string kind, Guid id, Guid area, Guid moduleId, Guid by, CancellationToken ct)
    {
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        /* The lock first: nobody publishes a description in between. */
        if (kind == "chat" && await EntryGate.LockAsync(connection, tx, ct, always: true) && await Entry.TiedRefusalAsync(connection, tx, area, ct) is { } tied)
        {
            await tx.RollbackAsync(ct);
            return (tied, default);
        }

        /* 0170 — a form brings its people into the conversation: not when that makes it one with a single person a rule stands with. */
        var before = kind == "chat" ? await ContactRules.NewChatAsync(connection, tx, id, area, account, ct) : default;
        await using (var add = new SqlCommand("""
            IF NOT EXISTS (SELECT 1 FROM app.audience_form WHERE subject_kind = @kind AND subject_id = @id AND module_id = @module)
                INSERT INTO app.audience_form (subject_kind, subject_id, module_id, added_by_role_id, added_at)
                VALUES (@kind, @id, @module, @by, @now);
            """, connection, tx))
        {
            add.Parameters.AddWithValue("@kind", kind);
            add.Parameters.AddWithValue("@id", id);
            add.Parameters.AddWithValue("@module", moduleId);
            add.Parameters.AddWithValue("@by", by);
            add.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);

            try
            {
                await add.ExecuteNonQueryAsync(ct);
                if (kind == "chat" && !before.Any && await ContactRules.NewChatAsync(connection, tx, id, area, account, ct) is { Any: true } rule) return (null, rule);
                await tx.CommitAsync(ct);
            }
            catch (SqlException e) when (e.Number is 2601 or 2627)
            {
                // Ein zweites Fenster war schneller — dran ist es so oder so.
            }
        }
        return (null, default);
    }

    private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
