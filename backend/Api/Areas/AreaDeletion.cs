using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-06 (Eigentümer: „das Löschen des Bereichs selbst") — EINEN BEREICH LÖSCHEN.
///
/// <code>
///   GET  /workspace/area/{id}/delete    Vorschau: darf ich, was ginge mit, was steht im Weg (?withChildren=1: mit Unterbereichen)
///   POST /workspace/area/{id}/delete    { confirm: "&lt;Name des Bereichs&gt;", letGoUses?: true, withChildren?: true, letGoLinks?: true } — in EINER Transaktion
/// </code>
///
/// <para><b>Mit allen Unterbereichen</b> (2026-12-23, Eigentümer: „ein Bereich mit allen Unterbereichen — wenn niemand
/// sonst Zugang hat"): <c>withChildren</c> nimmt jeden Bereich darunter mit, so tief es geht, samt allem, was in ihm
/// liegt. Nur, wenn in KEINEM dieser Unterbereiche jemand anderer hineinkommt (<c>othersInside</c>, nennt sie): kein
/// anderes Konto mit einem gültigen Zertifikat dort (über welche gehaltene Rolle auch immer), kein Link, der noch
/// hineinführt, kein lebender Platz (ein Mensch mit persönlichem Link) dort oder mit einer Rolle, die dort liest.
/// Ein privater Bereich oder eine Rozmowa zu zweit darunter geht nie mit (<c>childKept</c>). Für den Bereich selbst
/// gilt, was immer galt: wer ihn führt, entscheidet, seine Mitglieder werden gezählt. Die Kleinbereiche der Formulare
/// sind keine Unterbereiche in diesem Sinn — sie gehen wie immer mit ihrem Formular.</para>
///
/// <para><b>Nur Links im Weg</b> (2026-12-24, Eigentümer: „es ist so lästig, für die Untergruppen jeden Link zu
/// löschen"): führen in einen Unterbereich nur Links hinein — kein anderes Konto, kein Platz —, steht er nicht in
/// <c>othersInside</c>, sondern in <c>linksInside</c>, und der geht mit einer ausdrücklichen Zustimmung
/// (<c>letGoLinks</c>) mit. Die Vorschau zählt die Links: <c>ending</c> — ihre Rolle gab es nur hier, sie wird ein
/// Grabstein, der Link geht mit ihr (wie immer); <c>staying</c> — ihre Rolle trägt anderswo etwas, der Link gilt dort
/// weiter und führt nur hier nicht mehr hinein. Wohin genau, nennt <c>onward</c>: Bereiche ausserhalb und Adressen, die
/// eine ihrer Rollen führt (eine Seite, die eine Position der Wspólnota führt, hält ihre Rolle am Leben). Konten und
/// Plätze bleiben harte Sperren: das sind Menschen.</para>
///
/// <para><b>Wer.</b> Wer den Bereich FÜHRT: eine eigene Rolle mit einem gültigen <c>admin</c>-Zertifikat am Bereich
/// (<see cref="Controllers.AdminRolesAsync"/>, wie Archivieren und der Administrator danych). Sonst 404 — wie bei
/// einem Bereich, den es nicht gibt.</para>
///
/// <para><b>Was nie geht</b> (Sperren, die Vorschau nennt sie):</para>
/// <code>
///   personal      der eigene Bereich einer Person oder des Kontos (die Wurzel der Werkstatt) — er gehört zum Konto
///   conversation  der Bereich einer Rozmowa zu zweit — er gehört beiden
///   virtualArea   der virtuelle Bereich eines Formulars (0120) — er ist dessen Regel; man nimmt ihn im Formular weg
///   instance      ein Kleinbereich einer Einsendung — er geht mit der Einsendung, dem Formular, dem Bereich
///   part          a protected part of a group (0170) — it goes with its group, always, and is no group below it
///   children      Unterbereiche, die keine eigenen Kleinbereiche sind — erst löschen oder umhängen (die Vorschau nennt sie)
///   controller    Heimat eines Administratora danych, an dem andere Bereiche hängen — sie stünden ohne da
///   pages         der Bereich steht für öffentliche Seiten gerade, die bleiben — sie bräuchten einen anderen
///   foreignForms  Formulare ANDERER Bereiche versiegeln Fragen für diesen — ihre Antworten wären unlesbar
///   seatEntries   Einsendungen in Formularen anderer Bereiche, die nur über einen Platz hier gemacht wurden
/// </code>
///
/// <para><b>Was eine ausdrückliche Zustimmung braucht</b> (<c>letGoUses</c>): eine Baza oder Bibliothek des Bereichs
/// wird ANDERSWO benutzt — ein Kurs oder eine Klasse ausserhalb merkt sie sich, Antworten oder Sitzungen dazu liegen
/// ausserhalb, ein Eintrag einer anderen Bibliothek verweist auf sie. Das geht dann mit (die Antworten der anderen
/// auch), und die Vorschau sagt es vorher.</para>
///
/// <para><b>Was mitgeht.</b> Der Bereich und seine eigenen Kleinbereiche (die virtuellen Bereiche seiner Formulare
/// und deren Kleinbereiche) mit allem, was in ihnen liegt (<see cref="AreaPurge"/>): Kalender, Termine, Aufgaben,
/// Gespräche, Formulare mit Einsendungen, Plätze (Menschen mit Link), Bibliotheken, Skryptoria und Bazy mit
/// Einträgen, Dateien und Antworten der Lernenden, Sitzungen, Adressen, das Telefon, Schlüssel, Zertifikate,
/// Epochen, Profil, Einstellung, Links für AI. Seiten, die NUR an diesem Bereich hängen, werden geleert (die Adresse
/// bleibt, wer sie belegt hat, auch — ungebunden wäre eine Seite mit Zugang sonst öffentlich); andere verlieren
/// nur die Bindung. Ein Administrator danych mit Heimat hier wird geschlossen, nicht gelöscht.</para>
///
/// <para><b>Rollen, die es nur für diesen Bereich gab</b> (die Uczniowie einer Klasse, die Rolle eines Links, ein
/// Amt, das nur hier galt) werden wie beim Löschen eines Kontos Grabsteine: widerrufen, ohne private Schlüssel und
/// Namen, ohne Kanten, Zuteilungen und Zertifikate; ihre Links gehen. Eine solche Rolle ist eine Gruppe oder ein Amt
/// (nie eine Person, nie ein Konto), die der Bereich sich als eigene merkt (<c>area_import_key</c> „role") oder deren
/// Zertifikate und gehaltene Rollen alle hier liegen — und die anderswo nichts trägt (keine Seite belegt, kein
/// Formular und kein Platz anderswo gibt sie, keine Przyjęcia, Aufgabe oder Sitzung anderswo gehört ihr).</para>
///
/// <para>Der Dienst löscht Zeilen; einen Schlüssel braucht er dafür nicht. Bestätigt wird mit dem NAMEN des Bereichs,
/// getippt — wie beim Konto.</para>
/// </summary>
public static class AreaDeletion
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/workspace/area/{id:guid}/delete", PreviewAsync);
        app.MapPost("/workspace/area/{id:guid}/delete", DeleteAsync);
    }

    public sealed record DeleteRequest(string? Confirm, bool? LetGoUses, bool? WithChildren = null, bool? LetGoLinks = null);

    /// <summary>Was im Weg steht — oder was nur mit Zustimmung mitgeht (<c>Overridable</c>: <c>uses</c> mit
    /// <c>letGoUses</c>, <c>linksInside</c> mit <c>letGoLinks</c>).</summary>
    internal sealed record Blocker(string Code, object? Detail = null, bool Overridable = false);

    /// <summary>Was die Analyse sieht. <c>null</c>: den Bereich gibt es nicht.</summary>
    internal sealed record Plan(
        string Name,
        List<Blocker> Blockers,
        Dictionary<string, int> Counts,
        List<string> Roles,
        List<string> EmptiedPages,
        List<string> UnboundPages,
        List<string> Controllers,
        bool WithChildren = false)
    {
        public bool Blocked => Blockers.Any(b => !b.Overridable);
        public bool NeedsLetGo => Blockers.Any(b => b.Overridable && b.Code != "linksInside");
        public bool NeedsLetGoLinks => Blockers.Any(b => b.Code == "linksInside");
    }

    /* -- Vorschau ----------------------------------------------------------------------------- */

    private static async Task PreviewAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await MineAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        var withChildren = ctx.Request.Query["withChildren"].ToString() is "1" or "true";
        var plan = await PreviewOfAsync(connection, mine, id, ctx.RequestAborted, who.Value.AccountId, withChildren);
        if (plan is null)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "notAdmin", NotYours);
            return;
        }
        await ctx.Response.WriteAsJsonAsync(Json(id, plan));
    }

    private const string NotYours = "Takiej grupy nie ma albo jej nie prowadzisz.";

    /// <summary>
    /// Die Vorschau für diese Rollen — <c>null</c>: keine führt den Bereich (oder es gibt ihn nicht). <paramref name="account"/>:
    /// wer fragt — mit <paramref name="withChildren"/> zählt jedes ANDERE Konto als „jemand anderer" (ohne: jedes).
    /// </summary>
    internal static async Task<Plan?> PreviewOfAsync(
        SqlConnection connection, List<Guid> mine, Guid id, CancellationToken ct, Guid? account = null, bool withChildren = false)
    {
        if (!await LeadsAsync(connection, null, mine, id, ct)) return null;
        await AreaPurge.PrepareAsync(connection, null, ct);
        return await AnalyseAsync(connection, null, id, DateTimeOffset.UtcNow, ct, withChildren, account);
    }

    internal static object Json(Guid id, Plan plan) => new
    {
        areaId = Ids.ToText(id),
        name = plan.Name,
        withChildren = plan.WithChildren,
        mayDelete = !plan.Blocked,
        needsLetGo = plan.NeedsLetGo,
        needsLetGoLinks = plan.NeedsLetGoLinks,
        blockers = plan.Blockers.Select(b => new { code = b.Code, detail = b.Detail, overridable = b.Overridable }),
        counts = plan.Counts,
        roles = plan.Roles,
        emptiedPages = plan.EmptiedPages,
        unboundPages = plan.UnboundPages,
        controllers = plan.Controllers
    };

    /* -- Löschen ------------------------------------------------------------------------------ */

    /// <summary>Wie ein Löschen ausging: <c>Code</c> <c>null</c> heisst gelöscht; sonst warum nicht (mit der Analyse, wenn es eine gab).</summary>
    internal sealed record Outcome(string? Code, Plan? Plan, AreaPurge.Leftovers? Left);

    private static async Task DeleteAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, DeleteRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await MineAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        var outcome = await DeleteOfAsync(connection, mine, id, body.Confirm, body.LetGoUses == true, ctx.RequestAborted,
            who.Value.AccountId, body.WithChildren == true, body.LetGoLinks == true);

        switch (outcome.Code)
        {
            case null:
                AreaPurge.DropFiles(config, outcome.Left!);
                await ctx.Response.WriteAsJsonAsync(new { ok = true, areaId = Ids.ToText(id), removed = outcome.Plan!.Counts });
                return;
            case "notAdmin":
                await Fail(ctx, StatusCodes.Status404NotFound, "notAdmin", NotYours);
                return;
            case "confirm":
                /* Der Name wird getippt, nicht angeklickt: niemand löscht aus Versehen „das da". */
                await Fail(ctx, StatusCodes.Status400BadRequest, "confirm", "Wpisz dokładnie nazwę grupy.");
                return;
            case "blocked":
                await Fail(ctx, StatusCodes.Status409Conflict, "blocked", "Tej grupy nie można teraz usunąć.", Json(id, outcome.Plan!));
                return;
            case "links":
                await Fail(ctx, StatusCodes.Status409Conflict, "links", "Do podgrup prowadzą jeszcze linki — potwierdź, że przestaną tam prowadzić.", Json(id, outcome.Plan!));
                return;
            default:
                await Fail(ctx, StatusCodes.Status409Conflict, "uses", "Bazy tej grupy są używane gdzie indziej — potwierdź, że to też ma zniknąć.", Json(id, outcome.Plan!));
                return;
        }
    }

    /// <summary>
    /// Das Löschen selbst, in EINER Transaktion: sperren, prüfen (führt eine meiner Rollen ihn? der Name? Sperren?
    /// Zustimmung?), löschen. Die Dateien geht der Rufer nach dem Commit an (<see cref="AreaPurge.DropFiles"/>).
    /// </summary>
    internal static async Task<Outcome> DeleteOfAsync(
        SqlConnection connection, List<Guid> mine, Guid id, string? confirm, bool letGoUses, CancellationToken ct,
        Guid? account = null, bool withChildren = false, bool letGoLinks = false)
    {
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);

        /* Der Bereich gesperrt, bis alles entschieden und gelöscht ist: niemand hängt währenddessen etwas an. */
        await using (var lockIt = new SqlCommand("SELECT id FROM app.area WITH (UPDLOCK, HOLDLOCK) WHERE id = @id;", connection, tx))
        {
            lockIt.Parameters.AddWithValue("@id", id);
            await lockIt.ExecuteScalarAsync(ct);
        }

        if (!await LeadsAsync(connection, tx, mine, id, ct)) return new Outcome("notAdmin", null, null);

        var now = DateTimeOffset.UtcNow;
        await AreaPurge.PrepareAsync(connection, tx, ct);
        var plan = await AnalyseAsync(connection, tx, id, now, ct, withChildren, account);
        if (plan is null) return new Outcome("notAdmin", null, null);
        if (!ConfirmMatches(confirm, plan.Name)) return new Outcome("confirm", plan, null);
        if (plan.Blocked) return new Outcome("blocked", plan, null);
        if (plan.NeedsLetGo && !letGoUses) return new Outcome("uses", plan, null);
        if (plan.NeedsLetGoLinks && !letGoLinks) return new Outcome("links", plan, null);

        var left = new AreaPurge.Leftovers();
        await AreaPurge.AreasAsync(connection, tx, now, left, ct);
        await AreaPurge.RolesAsync(connection, tx, now, left, ct);
        await tx.CommitAsync(ct);
        return new Outcome(null, plan, left);
    }

    /// <summary>Getippt wie angezeigt — ohne Rücksicht auf Gross- und Kleinschreibung und Ränder.</summary>
    internal static bool ConfirmMatches(string? typed, string name) =>
        !string.IsNullOrWhiteSpace(typed) && string.Equals(typed.Trim(), name.Trim(), StringComparison.OrdinalIgnoreCase);

    /* Meine Rollen — VOR der Transaktion gefragt (die Abfrage kennt keine). */
    internal static async Task<List<Guid>> MineAsync(SqlConnection connection, Guid accountId, CancellationToken ct) =>
        (await Workspace.RolesOfAsync(connection, accountId, ct)).Select(r => r.Id).ToList();

    private static async Task<bool> LeadsAsync(SqlConnection connection, SqlTransaction? tx, List<Guid> mine, Guid areaId, CancellationToken ct) =>
        (await Controllers.AdminRolesAsync(connection, mine, areaId, ct, tx)).Count > 0;

    /* -- Was ginge mit, was steht im Weg -------------------------------------------------------- */

    /// <summary>
    /// Füllt <c>#dead</c> (der Bereich und seine eigenen Kleinbereiche) und <c>#doomed</c> (Rollen nur für sie) und
    /// zählt. Schreibt nichts ausser den Arbeitstabellen — die Vorschau und das Löschen sehen dasselbe.
    /// </summary>
    internal static async Task<Plan?> AnalyseAsync(
        SqlConnection connection, SqlTransaction? tx, Guid areaId, DateTimeOffset now, CancellationToken ct,
        bool withChildren = false, Guid? account = null)
    {
        await using (var fill = new SqlCommand(Fill, connection, tx) { CommandTimeout = 60 })
        {
            fill.Parameters.AddWithValue("@area", areaId);
            fill.Parameters.AddWithValue("@now", now);
            fill.Parameters.AddWithValue("@children", withChildren);
            await fill.ExecuteNonQueryAsync(ct);
        }

        await using var cmd = new SqlCommand(Look, connection, tx) { CommandTimeout = 60 };
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@now", now);
        cmd.Parameters.AddWithValue("@me", (object?)account ?? DBNull.Value);
        await using var reader = await cmd.ExecuteReaderAsync(ct);

        if (!await reader.ReadAsync(ct)) return null;
        var name = reader.GetString(0);
        var blockers = new List<Blocker>();
        if (reader.GetInt32(1) == 1) blockers.Add(new Blocker("personal"));
        if (reader.GetInt32(2) == 1) blockers.Add(new Blocker("conversation"));
        if (reader.GetInt32(3) == 1) blockers.Add(new Blocker("virtualArea"));
        if (reader.GetInt32(4) == 1) blockers.Add(new Blocker("instance"));
        if (reader.GetInt32(5) == 1) blockers.Add(new Blocker("part"));

        var children = new List<object>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) children.Add(new { id = Ids.ToText(reader.GetGuid(0)), name = reader.GetString(1) });
        if (children.Count > 0) blockers.Add(new Blocker("children", children));

        /* Mit Unterbereichen: wer ausser mir hineinkommt, und welche nie mitgehen. Ohne: keine Zeile. Wo NUR Links
           hineinführen, reicht eine Zustimmung (linksInside) — statt Link für Link zurückzunehmen. */
        var others = new List<object>();
        var linked = new List<object>();
        var kept = new List<object>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var (sub, subName) = (Ids.ToText(reader.GetGuid(0)), reader.GetString(1));
            int accounts = reader.GetInt32(2), links = reader.GetInt32(3), seats = reader.GetInt32(4);
            if (accounts + seats > 0) others.Add(new { id = sub, name = subName, accounts, links, seats });
            else if (links > 0) linked.Add(new { id = sub, name = subName, links });
            if (reader.GetInt32(5) == 1) kept.Add(new { id = sub, name = subName, reason = "personal" });
            else if (reader.GetInt32(6) == 1) kept.Add(new { id = sub, name = subName, reason = "conversation" });
        }
        await reader.NextResultAsync(ct);
        await reader.ReadAsync(ct);
        int ending = reader.GetInt32(0), staying = reader.GetInt32(1);
        var (onAreas, onPages) = (new List<string>(), new List<string>());
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) (reader.GetString(0) == "page" ? onPages : onAreas).Add(reader.GetString(1));
        if (others.Count > 0) blockers.Add(new Blocker("othersInside", others));
        if (linked.Count > 0)
            blockers.Add(new Blocker("linksInside", new { areas = linked, ending, staying, onward = new { areas = onAreas, pages = onPages } }, Overridable: true));
        if (kept.Count > 0) blockers.Add(new Blocker("childKept", kept));

        var held = new List<(string Controller, string Area)>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) held.Add((reader.GetString(0), reader.GetString(1)));
        if (held.Count > 0)
            blockers.Add(new Blocker("controller", held.GroupBy(h => h.Controller).Select(g => new { name = g.Key, areas = g.Select(h => h.Area).ToList() }).ToList()));

        var answered = new List<string>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) answered.Add(reader.GetString(0));
        if (answered.Count > 0) blockers.Add(new Blocker("pages", answered));

        var foreign = new List<object>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) foreign.Add(new { moduleId = Ids.ToText(reader.GetGuid(0)), areaId = Ids.ToText(reader.GetGuid(1)), area = reader.GetString(2) });
        if (foreign.Count > 0) blockers.Add(new Blocker("foreignForms", foreign));

        await reader.NextResultAsync(ct);
        await reader.ReadAsync(ct);
        var seatEntries = reader.GetInt32(0);
        if (seatEntries > 0) blockers.Add(new Blocker("seatEntries", new { count = seatEntries }));

        /* Bazy und Bibliotheken, die anderswo benutzt werden: nur mit Zustimmung. */
        var usedBy = new List<object>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) usedBy.Add(new { id = Ids.ToText(reader.GetGuid(0)), name = reader.GetString(1) });
        await reader.NextResultAsync(ct);
        await reader.ReadAsync(ct);
        int answersOut = reader.GetInt32(0), sessionsOut = reader.GetInt32(1), refsOut = reader.GetInt32(2);
        if (usedBy.Count > 0 || answersOut > 0 || sessionsOut > 0 || refsOut > 0)
            blockers.Add(new Blocker("uses", new { areas = usedBy, answers = answersOut, sessions = sessionsOut, references = refsOut }, Overridable: true));

        var counts = new Dictionary<string, int>();
        await reader.NextResultAsync(ct);
        await reader.ReadAsync(ct);
        for (var i = 0; i < reader.FieldCount; i++) counts[reader.GetName(i)] = reader.GetInt32(i);

        var roles = new List<string>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) roles.Add(Ids.ToText(reader.GetGuid(0)));

        var emptied = new List<string>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) emptied.Add(reader.GetString(0));

        var unbound = new List<string>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) unbound.Add(reader.GetString(0));

        var controllers = new List<string>();
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) controllers.Add(reader.GetString(0));

        return new Plan(name, blockers, counts, roles, emptied, unbound, controllers, withChildren);
    }

    /// <summary>Was eine Rolle anderswo trägt — dann bleibt sie, auch wenn sie hier entstand.</summary>
    private const string RoleUsedElsewhere = """
        NOT EXISTS (SELECT 1 FROM app.account ac WHERE ac.person_role_id = r.id)
        AND NOT EXISTS (SELECT 1 FROM app.area a WHERE a.personal_role_id = r.id AND a.id NOT IN (SELECT id FROM #dead))
        AND NOT EXISTS (SELECT 1 FROM app.slug s WHERE s.claimed_by_role_id = r.id AND LEFT(s.path, 14) <> N'removed-files/')
        AND NOT EXISTS (SELECT 1 FROM app.module m WHERE m.member_role_id = r.id AND m.area_id NOT IN (SELECT id FROM #dead))
        AND NOT EXISTS (SELECT 1 FROM app.module_role mr JOIN app.module m ON m.id = mr.module_id
                         WHERE mr.role_id = r.id AND m.area_id NOT IN (SELECT id FROM #dead))
        AND NOT EXISTS (SELECT 1 FROM app.access_role ar JOIN app.access x ON x.id = ar.access_id
                         WHERE ar.role_id = r.id AND x.area_id NOT IN (SELECT id FROM #dead))
        AND NOT EXISTS (SELECT 1 FROM app.intake i WHERE i.sealed_for_role_id = r.id AND i.area_id NOT IN (SELECT id FROM #dead))
        AND NOT EXISTS (SELECT 1 FROM app.task t WHERE t.owner_role_id = r.id AND t.area_id NOT IN (SELECT id FROM #dead))
        AND NOT EXISTS (SELECT 1 FROM app.cogita_session cs WHERE cs.host_role_id = r.id AND cs.area_id NOT IN (SELECT id FROM #dead))
        AND NOT EXISTS (SELECT 1 FROM app.item_slot sl JOIN app.calendar_item ci ON ci.id = sl.item_id JOIN app.calendar ca ON ca.id = ci.calendar_id
                         WHERE sl.host_role_id = r.id AND ca.area_id NOT IN (SELECT id FROM #dead))
        AND NOT EXISTS (SELECT 1 FROM app.area_import_key o WHERE o.item_kind = N'role' AND o.ref_id = r.id AND o.area_id NOT IN (SELECT id FROM #dead))
        """;

    /// <summary>
    /// Die Arbeitstabellen füllen: der Bereich, seine Kleinbereiche, die Rollen nur für sie — mit <c>@children</c> auch
    /// jeder Bereich darunter (und deren Kleinbereiche).
    /// </summary>
    private const string Fill = $"""
        SET NOCOUNT ON;
        DELETE FROM #dead;
        DELETE FROM #doomed;

        INSERT INTO #dead (id) SELECT id FROM app.area WHERE id = @area;

        -- 0170: the protected parts of groups, if there are any (guarded: without the migration the table is missing).
        DELETE FROM #part;
        IF OBJECT_ID(N'app.group_part', N'U') IS NOT NULL INSERT INTO #part (id, group_id) SELECT area_id, group_id FROM app.group_part;

        -- 0120: die virtuellen Bereiche seiner Formulare und deren Kleinbereiche — so tief sie gehen.
        -- 2026-12-23: mit @children auch die Unterbereiche, so tief sie gehen (ein Kreis endet, wo nichts mehr dazukommt).
        WHILE 1 = 1
        BEGIN
            INSERT INTO #dead (id)
            SELECT v.area_id FROM app.virtual_area v
             WHERE v.module_id IN (SELECT id FROM app.module WHERE area_id IN (SELECT id FROM #dead))
               AND v.area_id NOT IN (SELECT id FROM #dead)
            UNION
            SELECT i.area_id FROM app.area_instance i
             WHERE i.virtual_area_id IN (SELECT id FROM #dead) AND i.area_id NOT IN (SELECT id FROM #dead)
            UNION
            SELECT p.id FROM #part p WHERE p.group_id IN (SELECT id FROM #dead) AND p.id NOT IN (SELECT id FROM #dead)
            UNION
            SELECT a.id FROM app.area a
             WHERE @children = 1 AND a.parent_area_id IN (SELECT id FROM #dead) AND a.id NOT IN (SELECT id FROM #dead);
            IF @@ROWCOUNT = 0 BREAK;
        END

        -- Die Rollen, die der Bereich sich als eigene merkt (die Uczniowie einer Klasse, ein Amt aus dem Import) —
        -- wenn sie selbst keine anderen Rollen halten.
        INSERT INTO #doomed (id)
        SELECT DISTINCT r.id FROM app.area_import_key k JOIN app.role r ON r.id = k.ref_id
         WHERE k.area_id IN (SELECT id FROM #dead) AND k.item_kind = N'role'
           AND r.kind IN (N'role', N'group') AND r.revoked_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM app.role_edge e WHERE e.from_role_id = r.id AND e.revoked_at IS NULL)
           AND {RoleUsedElsewhere};

        -- Und jede Rolle, deren Zertifikate und gehaltene Rollen alle hier liegen (die Rolle eines Links, der nur
        -- in diese Klasse führte) — bis nichts mehr dazukommt.
        WHILE 1 = 1
        BEGIN
            INSERT INTO #doomed (id)
            SELECT r.id FROM app.role r
             WHERE r.kind IN (N'role', N'group') AND r.revoked_at IS NULL
               AND r.id NOT IN (SELECT id FROM #doomed)
               AND (EXISTS (SELECT 1 FROM app.certificate c
                             WHERE c.subject_role_id = r.id AND c.scope_kind = N'area' AND c.revoked_at IS NULL
                               AND c.scope_id IN (SELECT id FROM #dead))
                    OR EXISTS (SELECT 1 FROM app.role_edge e
                                WHERE e.from_role_id = r.id AND e.revoked_at IS NULL AND e.to_role_id IN (SELECT id FROM #doomed)))
               AND NOT EXISTS (SELECT 1 FROM app.certificate c
                                WHERE c.subject_role_id = r.id AND c.revoked_at IS NULL AND c.expires_at > @now
                                  AND c.scope_id NOT IN (SELECT id FROM #dead))
               AND NOT EXISTS (SELECT 1 FROM app.role_edge e
                                WHERE e.from_role_id = r.id AND e.revoked_at IS NULL AND e.to_role_id NOT IN (SELECT id FROM #doomed))
               AND {RoleUsedElsewhere};
            IF @@ROWCOUNT = 0 BREAK;
        END
        """;

    /// <summary>Die Antworten der Analyse — in der Reihenfolge, in der <see cref="AnalyseAsync"/> sie liest.</summary>
    private static readonly string Look = $"""
        SET NOCOUNT ON;
        CREATE TABLE #libs (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #mods (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #pages (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #chats (id uniqueidentifier PRIMARY KEY);
        INSERT INTO #libs (id) SELECT id FROM app.library WHERE area_id IN (SELECT id FROM #dead);
        INSERT INTO #mods (id) SELECT id FROM app.module WHERE area_id IN (SELECT id FROM #dead);
        INSERT INTO #pages (id)
        SELECT DISTINCT sa.slug_id FROM app.slug_area sa
         WHERE sa.area_id IN (SELECT id FROM #dead)
           AND NOT EXISTS (SELECT 1 FROM app.slug_area o WHERE o.slug_id = sa.slug_id AND o.area_id NOT IN (SELECT id FROM #dead))
           AND NOT EXISTS (SELECT 1 FROM app.slug k WHERE k.id = sa.slug_id AND LEFT(k.path, 14) = N'removed-files/');
        INSERT INTO #chats (id) SELECT id FROM app.chat
         WHERE area_id IN (SELECT id FROM #dead)
            OR seat_id IN (SELECT id FROM app.access WHERE area_id IN (SELECT id FROM #dead));

        -- 2026-12-23 — die Unterbereiche, die mitgehen (nur mit @children): was in #dead liegt, ausser dem Bereich selbst
        -- und den Kleinbereichen von Formularen (die gehen wie immer mit ihrem Formular, ohne diese Prüfung).
        CREATE TABLE #subs (id uniqueidentifier PRIMARY KEY);
        INSERT INTO #subs (id)
        SELECT d.id FROM #dead d
         WHERE d.id <> @area
           -- 0170: its own protected parts belong to the group itself; those of a group below are looked at like that group.
           AND NOT EXISTS (SELECT 1 FROM #part p WHERE p.id = d.id AND p.group_id = @area)
           AND NOT EXISTS (SELECT 1 FROM app.virtual_area v JOIN app.module m ON m.id = v.module_id
                            WHERE v.area_id = d.id AND m.area_id IN (SELECT id FROM #dead))
           AND NOT EXISTS (SELECT 1 FROM app.area_instance i WHERE i.area_id = d.id AND i.virtual_area_id IN (SELECT id FROM #dead));

        -- Wer in einen Unterbereich hineinkommt: jede Rolle mit einem gültigen Zertifikat dort, und jede, die sie hält —
        -- nach oben, bis zu den Konten, Links und Plätzen.
        CREATE TABLE #reach (role_id uniqueidentifier NOT NULL, area_id uniqueidentifier NOT NULL, PRIMARY KEY (role_id, area_id));
        WITH up (role_id, area_id, depth) AS (
            SELECT c.subject_role_id, c.scope_id, 0
              FROM app.certificate c
              JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
             WHERE c.scope_kind = N'area' AND c.scope_id IN (SELECT id FROM #subs)
               AND c.revoked_at IS NULL AND c.expires_at > @now
            UNION ALL
            SELECT e.from_role_id, u.area_id, u.depth + 1
              FROM up u
              JOIN app.role_edge e ON e.to_role_id = u.role_id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
              JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
             WHERE u.depth < {RoleGraph.MaxDepth}
        )
        INSERT INTO #reach (role_id, area_id)
        SELECT DISTINCT role_id, area_id FROM up
        OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});

        -- 1. der Bereich und was ihn unlöschbar macht
        SELECT a.name,
               CASE WHEN a.personal_role_id IS NOT NULL THEN 1 ELSE 0 END,
               CASE WHEN EXISTS (SELECT 1 FROM app.chat c WHERE c.area_id = a.id AND c.kind = N'direct') THEN 1 ELSE 0 END,
               CASE WHEN EXISTS (SELECT 1 FROM app.virtual_area v WHERE v.area_id = a.id) THEN 1 ELSE 0 END,
               CASE WHEN EXISTS (SELECT 1 FROM app.area_instance i WHERE i.area_id = a.id) THEN 1 ELSE 0 END,
               CASE WHEN EXISTS (SELECT 1 FROM #part p WHERE p.id = a.id) THEN 1 ELSE 0 END
          FROM app.area a WHERE a.id = @area;

        -- 2. Unterbereiche, die keine eigenen Kleinbereiche sind
        SELECT id, name FROM app.area
         WHERE parent_area_id IN (SELECT id FROM #dead) AND id NOT IN (SELECT id FROM #dead)
         ORDER BY name;

        -- 2b. die Unterbereiche, die mitgingen: andere Konten, Links, die noch hineinführen, lebende Plätze — und ob einer
        --     nie mitgeht (privat, Rozmowa zu zweit)
        SELECT s.id, a.name,
               (SELECT COUNT(DISTINCT ac.id) FROM app.account ac JOIN #reach r ON r.role_id = ac.person_role_id
                 WHERE r.area_id = s.id AND (@me IS NULL OR ac.id <> @me)),
               (SELECT COUNT(*) FROM app.invitation iv
                  JOIN #reach r ON r.role_id = iv.role_id
                  JOIN app.role lr ON lr.id = iv.role_id AND lr.revoked_at IS NULL
                 WHERE r.area_id = s.id AND iv.revoked_at IS NULL AND iv.expires_at > @now AND iv.used_count < iv.max_uses),
               (SELECT COUNT(*) FROM app.access x
                 WHERE x.revoked_at IS NULL AND x.status = N'active' AND (x.expires_at IS NULL OR x.expires_at > @now)
                   AND (x.area_id = s.id
                        OR EXISTS (SELECT 1 FROM app.access_role ar JOIN #reach r ON r.role_id = ar.role_id
                                    WHERE ar.access_id = x.id AND r.area_id = s.id))),
               CASE WHEN a.personal_role_id IS NOT NULL THEN 1 ELSE 0 END,
               CASE WHEN EXISTS (SELECT 1 FROM app.chat c WHERE c.area_id = s.id AND c.kind = N'direct') THEN 1 ELSE 0 END
          FROM #subs s
          JOIN app.area a ON a.id = s.id
         ORDER BY a.name;

        -- 2c. die Links, die in einen Unterbereich führen, jeder einmal: wie viele mit ihrer Rolle enden (es gab sie nur
        --     hier) und wie viele anderswo weiter gelten (ihre Rolle trägt dort etwas)
        SELECT COUNT(DISTINCT CASE WHEN d.id IS NOT NULL THEN iv.id END),
               COUNT(DISTINCT CASE WHEN d.id IS NULL THEN iv.id END)
          FROM app.invitation iv
          JOIN #reach r ON r.role_id = iv.role_id
          JOIN app.role lr ON lr.id = iv.role_id AND lr.revoked_at IS NULL
          LEFT JOIN #doomed d ON d.id = iv.role_id
         WHERE r.area_id IN (SELECT id FROM #subs)
           AND iv.revoked_at IS NULL AND iv.expires_at > @now AND iv.used_count < iv.max_uses;

        -- 2d. wohin die bleibenden davon weiter führen — von ihrer Rolle abwärts, was sie hält: Bereiche ausserhalb (ein
        --     Zertifikat, ein Formular, ein Import dort) und Adressen, die eine dieser Rollen führt
        CREATE TABLE #onward (role_id uniqueidentifier PRIMARY KEY);
        WITH down (role_id, depth) AS (
            SELECT DISTINCT iv.role_id, 0
              FROM app.invitation iv
              JOIN #reach r ON r.role_id = iv.role_id
              JOIN app.role lr ON lr.id = iv.role_id AND lr.revoked_at IS NULL
             WHERE r.area_id IN (SELECT id FROM #subs) AND iv.role_id NOT IN (SELECT id FROM #doomed)
               AND iv.revoked_at IS NULL AND iv.expires_at > @now AND iv.used_count < iv.max_uses
            UNION ALL
            SELECT e.to_role_id, d.depth + 1
              FROM down d
              JOIN app.role_edge e ON e.from_role_id = d.role_id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
              JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
             WHERE d.depth < {RoleGraph.MaxDepth}
        )
        INSERT INTO #onward (role_id) SELECT DISTINCT role_id FROM down
        OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});
        SELECT N'area', a.name FROM app.area a
         WHERE a.id NOT IN (SELECT id FROM #dead)
           AND (a.id IN (SELECT c.scope_id FROM app.certificate c
                          WHERE c.scope_kind = N'area' AND c.revoked_at IS NULL AND c.expires_at > @now
                            AND c.subject_role_id IN (SELECT role_id FROM #onward))
                OR a.id IN (SELECT m.area_id FROM app.module m WHERE m.member_role_id IN (SELECT role_id FROM #onward))
                OR a.id IN (SELECT m.area_id FROM app.module_role mr JOIN app.module m ON m.id = mr.module_id
                             WHERE mr.role_id IN (SELECT role_id FROM #onward))
                OR a.id IN (SELECT k.area_id FROM app.area_import_key k
                             WHERE k.item_kind = N'role' AND k.ref_id IN (SELECT role_id FROM #onward)))
        UNION
        SELECT N'page', s.path FROM app.slug s WHERE s.claimed_by_role_id IN (SELECT role_id FROM #onward) AND LEFT(s.path, 14) <> N'removed-files/'
        ORDER BY 1, 2;

        -- 3. Administratorzy danych mit Heimat hier, an denen andere Bereiche hängen
        SELECT v.name, a.name
          FROM app.data_controller d
          JOIN app.data_controller_version v ON v.controller_id = d.id AND v.version = d.current_version
          JOIN app.controller_attachment x ON x.controller_id = d.id AND x.state = N'live'
          JOIN app.area a ON a.id = x.area_id
         WHERE d.home_area_id IN (SELECT id FROM #dead) AND d.closed_at IS NULL AND x.area_id NOT IN (SELECT id FROM #dead)
         ORDER BY v.name, a.name;

        -- 4. Seiten, die bleiben und für die dieser Bereich geradesteht
        SELECT path FROM app.slug
         WHERE controller_area_id IN (SELECT id FROM #dead) AND id NOT IN (SELECT id FROM #pages)
         ORDER BY path;

        -- 5. Formulare anderer Bereiche, die Fragen für diesen versiegeln
        SELECT DISTINCT m.id, a.id, a.name
          FROM app.slug_field f
          JOIN app.module m ON m.id = f.part_id
          JOIN app.area a ON a.id = m.area_id
         WHERE (f.area_id IN (SELECT id FROM #dead) OR f.label_area_id IN (SELECT id FROM #dead))
           AND m.area_id NOT IN (SELECT id FROM #dead);

        -- 6. Einsendungen anderswo, die nur über einen Platz hier bestehen
        SELECT COUNT(*) FROM app.registration g
         WHERE g.access_id IN (SELECT id FROM app.access WHERE area_id IN (SELECT id FROM #dead))
           AND g.part_id NOT IN (SELECT id FROM #mods)
           AND g.role_id IS NULL AND g.claim_sha256 IS NULL AND g.base_id IS NULL AND g.by_office = 0;

        -- 7. Bazy und Bibliotheken, die anderswo benutzt werden
        SELECT DISTINCT a.id, a.name
          FROM app.area_import_key k JOIN app.area a ON a.id = k.area_id
         WHERE k.item_kind = N'library' AND k.ref_id IN (SELECT id FROM #libs) AND k.area_id NOT IN (SELECT id FROM #dead);
        SELECT
            (SELECT COUNT(*) FROM app.learn_batch WHERE library_id IN (SELECT id FROM #libs) AND area_id NOT IN (SELECT id FROM #dead)),
            (SELECT COUNT(*) FROM app.cogita_session WHERE library_id IN (SELECT id FROM #libs) AND area_id NOT IN (SELECT id FROM #dead)),
            (SELECT COUNT(*) FROM app.library_public_ref p
              WHERE p.ref_id IN (SELECT id FROM app.library_entry WHERE library_id IN (SELECT id FROM #libs))
                AND p.entry_id NOT IN (SELECT id FROM app.library_entry WHERE library_id IN (SELECT id FROM #libs)));

        -- 8. was mitgeht
        SELECT
            (SELECT COUNT(*) FROM #dead WHERE id <> @area AND id NOT IN (SELECT id FROM #subs)
                AND id NOT IN (SELECT id FROM #part WHERE group_id = @area)) AS instances,
            (SELECT COUNT(*) FROM #subs) AS subAreas,
            (SELECT COUNT(DISTINCT subject_role_id) FROM app.certificate
              WHERE scope_kind = N'area' AND scope_id = @area AND revoked_at IS NULL AND expires_at > @now) AS members,
            (SELECT COUNT(*) FROM app.access WHERE area_id IN (SELECT id FROM #dead) AND revoked_at IS NULL) AS seats,
            (SELECT COUNT(*) FROM #doomed) AS roles,
            (SELECT COUNT(*) FROM app.invitation WHERE role_id IN (SELECT id FROM #doomed) AND revoked_at IS NULL) AS links,
            (SELECT COUNT(*) FROM #pages) AS emptiedPages,
            (SELECT COUNT(DISTINCT sa.slug_id) FROM app.slug_area sa JOIN app.slug s ON s.id = sa.slug_id
              WHERE sa.area_id IN (SELECT id FROM #dead) AND sa.slug_id NOT IN (SELECT id FROM #pages) AND LEFT(s.path, 14) <> N'removed-files/') AS unboundPages,
            (SELECT COUNT(*) FROM app.slug_part
              WHERE module_id IN (SELECT id FROM #mods) AND slug_id NOT IN (SELECT id FROM #pages)) AS placedElsewhere,
            (SELECT COUNT(*) FROM app.module WHERE id IN (SELECT id FROM #mods) AND kind = N'form') AS forms,
            (SELECT COUNT(*) FROM #mods) AS modules,
            (SELECT COUNT(*) FROM app.registration WHERE part_id IN (SELECT id FROM #mods)) AS submissions,
            (SELECT COUNT(*) FROM #chats) AS chats,
            (SELECT COUNT(*) FROM app.chat_message WHERE chat_id IN (SELECT id FROM #chats) AND deleted_at IS NULL) AS messages,
            (SELECT COUNT(*) FROM app.chat_attachment WHERE chat_id IN (SELECT id FROM #chats)) AS attachments,
            (SELECT COUNT(*) FROM app.calendar WHERE area_id IN (SELECT id FROM #dead)) AS calendars,
            (SELECT COUNT(*) FROM app.calendar_item
              WHERE calendar_id IN (SELECT id FROM app.calendar WHERE area_id IN (SELECT id FROM #dead))
                 OR visibility_area_id IN (SELECT id FROM #dead)) AS items,
            (SELECT COUNT(*) FROM app.task WHERE area_id IN (SELECT id FROM #dead)) AS tasks,
            (SELECT COUNT(*) FROM app.library WHERE id IN (SELECT id FROM #libs) AND kind NOT IN (N'knowledge', N'writing', N'notes', N'studio', N'orbis')) AS libraries,
            (SELECT COUNT(*) FROM app.library WHERE id IN (SELECT id FROM #libs) AND kind = N'notes') AS notes,
            (SELECT COUNT(*) FROM app.library WHERE id IN (SELECT id FROM #libs) AND kind = N'knowledge') AS knowledgeBases,
            (SELECT COUNT(*) FROM app.library WHERE id IN (SELECT id FROM #libs) AND kind = N'writing') AS scriptoria,
            (SELECT COUNT(*) FROM app.library WHERE id IN (SELECT id FROM #libs) AND kind = N'studio') AS studios,
            (SELECT COUNT(*) FROM app.library WHERE id IN (SELECT id FROM #libs) AND kind = N'orbis') AS orbis,
            (SELECT COUNT(*) FROM app.library_entry WHERE library_id IN (SELECT id FROM #libs) AND deleted_at IS NULL) AS entries,
            (SELECT COUNT(*) FROM app.library_file WHERE library_id IN (SELECT id FROM #libs)) AS files,
            (SELECT COUNT(*) FROM app.learn_batch b
              WHERE (b.area_id IN (SELECT id FROM #dead) OR b.library_id IN (SELECT id FROM #libs)) AND NOT {AreaPurge.KeptBatch}) AS answers,
            (SELECT COUNT(*) FROM app.learn_batch b WHERE {AreaPurge.KeptBatch}) AS keptAnswers,
            (SELECT COUNT(*) FROM app.cogita_session WHERE area_id IN (SELECT id FROM #dead)) AS sessions;

        -- 9. die Rollen, die Grabsteine werden
        SELECT id FROM #doomed ORDER BY id;

        -- 10. Seiten, die geleert werden / nur ihre Bindung verlieren
        SELECT path FROM app.slug WHERE id IN (SELECT id FROM #pages) ORDER BY path;
        SELECT DISTINCT s.path FROM app.slug s JOIN app.slug_area sa ON sa.slug_id = s.id
         WHERE sa.area_id IN (SELECT id FROM #dead) AND s.id NOT IN (SELECT id FROM #pages) AND LEFT(s.path, 14) <> N'removed-files/'
         ORDER BY s.path;

        -- 11. Administratorzy danych, die geschlossen werden
        SELECT v.name
          FROM app.data_controller d
          JOIN app.data_controller_version v ON v.controller_id = d.id AND v.version = d.current_version
         WHERE d.home_area_id IN (SELECT id FROM #dead) AND d.closed_at IS NULL
         ORDER BY v.name;
        """;

    private static Task Fail(HttpContext ctx, int status, string code, string message, object? plan = null)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message, code, plan });
    }
}
