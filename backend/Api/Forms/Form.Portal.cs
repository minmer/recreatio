using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>Wohin ein Link führt (Portal) und die Bögen der Kanzlei.</summary>
public static partial class Form
{
    /// <summary>
    /// Darf dieser Mensch an DIESER Einsendung etwas aendern?
    ///
    /// <para>
    /// <b>Schreiben, nicht lesen.</b> Zum Ansehen genuegt Lesen am Bereich —
    /// zum Wegraeumen oder Loeschen nicht. Wer etwas fortnimmt, aendert den
    /// Bestand, und dafuer gilt dieselbe Schwelle wie fuers Aufstellen der
    /// Fragen.
    /// </para>
    ///
    /// <para>
    /// Antwortet selbst, wenn es nicht geht — der Aufrufer sieht nur noch den
    /// Rueckgabewert an.
    /// </para>
    ///
    /// <para>
    /// <b>2026-12-23 — Phase 0, A4 (PEOPLE-AND-GROUPS.md §14.3): wer NIMMT,
    /// fuehrt.</b> <paramref name="takesAway"/> heisst: der Schritt kann einem
    /// Menschen Zugang nehmen (ausblenden, loeschen). Hat er ueber diese
    /// Einsendung eine Rolle des Formulars oder einen Kleinbereich bekommen
    /// (<see cref="GivesAccessAsync"/>), genuegt Schreiben nicht mehr — dann
    /// braucht es <c>admin</c> am Bereich des Formulars
    /// (<see cref="LeadsSheetAsync"/>). Sonst bleibt es, wie es war.
    /// </para>
    /// </summary>
    private static async Task<bool> MayTendAsync(
        HttpContext ctx, Db db, SqlConnection connection, Guid registrationId, bool takesAway = false)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return false; }

        var refusal = await TendRefusalAsync(connection, who.Value.AccountId, registrationId, takesAway, ctx.RequestAborted);
        if (refusal is null) return true;

        ctx.Response.StatusCode = refusal.Status;
        await ctx.Response.WriteAsJsonAsync(new { error = refusal.Message, code = refusal.Code });
        return false;
    }

    /// <summary>Warum jemand an einer Einsendung nichts aendern darf — <c>Code</c> fuer den Browser, <c>Message</c> fuer den Menschen.</summary>
    internal sealed record TendRefusal(int Status, string Code, string Message);

    /// <summary>Was gesagt wird, wenn ein Helfer eine Einsendung fortnehmen will, ueber die ihr Mensch Zugang hat (A4).</summary>
    internal const string GivesAccessWords =
        "Osoba z tego zgłoszenia dostała przez nie rolę albo własną grupę. Ukryć je albo usunąć może tylko administrator grupy formularza.";

    /// <summary>
    /// Die Regel von <see cref="MayTendAsync"/> ohne Anfrage: <c>null</c> heisst
    /// „darf"; sonst Status, Code und die Worte. Api.Tests ruft sie direkt.
    /// </summary>
    internal static async Task<TendRefusal?> TendRefusalAsync(
        SqlConnection connection, Guid accountId, Guid registrationId, bool takesAway, CancellationToken ct)
    {
        Guid partId;

        await using (var cmd = new SqlCommand(
            "SELECT part_id FROM app.registration WHERE id = @id;", connection))
        {
            cmd.Parameters.AddWithValue("@id", registrationId);

            if (await cmd.ExecuteScalarAsync(ct) is not Guid found)
                return new TendRefusal(StatusCodes.Status404NotFound, "notFound", "Takiego zgłoszenia nie ma.");

            partId = found;
        }

        var sheet = await SheetAsync(connection, partId, ct);
        if (sheet is null) return new TendRefusal(StatusCodes.Status404NotFound, "noForm", "Takiego bloku nie ma.");

        var fields = await ReadFieldsAsync(connection, partId, ct, withRemoved: true);
        var answerAreas = fields.Select(f => f.AreaId).Distinct().ToList();

        var mayWrite = await MayWriteSheetAsync(connection, accountId, sheet, ct);

        foreach (var areaId in answerAreas)
        {
            if (mayWrite) break;
            mayWrite = await Area.MayAsync(connection, accountId, areaId, Capability.Write, ct);
        }

        if (!mayWrite)
        {
            return new TendRefusal(StatusCodes.Status403Forbidden, "noWrite",
                "Do tego zgłoszenia nie masz prawa zapisu — ani przez adres, ani przez grupę.");
        }

        if (!takesAway || !await GivesAccessAsync(connection, registrationId, ct)) return null;

        return await LeadsSheetAsync(connection, accountId, sheet, answerAreas, ct)
            ? null
            : new TendRefusal(StatusCodes.Status403Forbidden, "entryGivesAccess", GivesAccessWords);
    }

    /// <summary>
    /// A4 — WER EINE EINSENDUNG FORTNEHMEN DARF, die Zugang gibt: <c>admin</c>
    /// am Bereich des Formulars. Ein Formular ohne Bereich (die alten, an einer
    /// Seite) hat keinen — dann zaehlt <c>admin</c> an einem der Bereiche, in
    /// die seine Antworten gehen. Wer nur die Seite fuehrt, fuehrt hier nichts.
    /// </summary>
    private static async Task<bool> LeadsSheetAsync(
        SqlConnection connection, Guid accountId, Sheet sheet, IReadOnlyList<Guid> answerAreas, CancellationToken ct)
    {
        if (sheet.AreaId is Guid area) return await Area.MayAsync(connection, accountId, area, Capability.Admin, ct);

        foreach (var areaId in answerAreas)
        {
            if (await Area.MayAsync(connection, accountId, areaId, Capability.Admin, ct)) return true;
        }

        return false;
    }

    /// <summary>
    /// A4 — GIBT DIESE EINSENDUNG IHREM MENSCHEN ZUGANG? Ja, wenn
    /// <list type="bullet">
    /// <item>sein Platz eine Rolle ueber DIESES Formular haelt
    /// (<c>access_role.module_id</c> = das Formular der Einsendung oder einer
    /// ihrer Ergaenzungen, 0091) — Ausblenden beendet sie
    /// (<see cref="LiveMember"/>); eine Rolle, die schon ein anderes Formular
    /// gab (B12), haengt nicht an dieser Einsendung;</item>
    /// <item>oder die Einsendung einen Kleinbereich hat (<c>area_instance</c>,
    /// 0120) — Loeschen loescht ihn mit.</item>
    /// </list>
    /// Vorsichtig gezaehlt: auch eine schon ausgeblendete oder zurueckgezogene
    /// Einsendung, auch ein widerrufener Platz — wer das endgueltig macht,
    /// nimmt etwas, das wiederkommen koennte.
    /// </summary>
    internal static async Task<bool> GivesAccessAsync(SqlConnection connection, Guid registrationId, CancellationToken ct, SqlTransaction? tx = null) =>
        (await GivingAccessAsync(connection, "SELECT @id", cmd => cmd.Parameters.AddWithValue("@id", registrationId), ct, tx)).Count > 0;

    /// <summary>
    /// Dieselbe Frage fuer viele Einsendungen auf einmal — <paramref name="theseIds"/>
    /// ist eine Abfrage ihrer Kennungen (wie in der Liste der Kanzlei), <paramref name="bind"/> setzt ihre Parameter.
    /// Gibt die Kennungen zurueck, die Zugang geben.
    /// </summary>
    internal static async Task<HashSet<Guid>> GivingAccessAsync(
        SqlConnection connection, string theseIds, Action<SqlCommand> bind, CancellationToken ct, SqlTransaction? tx = null)
    {
        var instances = await Schema.VirtualAreasAsync(connection, ct, tx)
            ? """
              UNION
              SELECT g.id FROM app.registration g
               WHERE g.id IN (SELECT id FROM #these)
                 AND EXISTS (SELECT 1 FROM app.area_instance ai
                              WHERE ai.registration_id = g.id
                                 OR ai.registration_id IN (SELECT x.id FROM app.registration x WHERE x.base_id = g.id))
              """
            : "";

        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            CREATE TABLE #these (id uniqueidentifier PRIMARY KEY);
            INSERT INTO #these (id) SELECT DISTINCT t.id FROM ({theseIds}) AS t (id);

            SELECT g.id FROM app.registration g
             WHERE g.id IN (SELECT id FROM #these)
               AND EXISTS (SELECT 1 FROM app.registration e
                           JOIN app.access_role ar ON ar.access_id = e.access_id AND ar.module_id = e.part_id
                           JOIN app.role r ON r.id = ar.role_id AND r.revoked_at IS NULL
                           WHERE e.id = g.id OR e.base_id = g.id)
            {instances};

            DROP TABLE #these;
            """, connection, tx);
        bind(cmd);

        var found = new HashSet<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
        return found;
    }

    /// <summary>
    /// Eine Ebene hoeher — oder der Pfad selbst, wenn er schon oben steht.
    ///
    /// <para>
    /// Eine oberste Adresse hat kein Darueber: <c>parish</c> bliebe sonst
    /// <c>""</c>, und das ist die Wurzel, die niemandem gehoert.
    /// </para>
    /// </summary>
    private static string Above(string path)
    {
        var cut = path.LastIndexOf('/');
        return cut <= 0 ? path : path[..cut];
    }

    private const string NotAnchorable =
        "Portalem może być strona z tym formularzem, strona nad nią lub pod nią — albo inna "
        + "strona tego samego właściciela, wybrana w ustawieniach formularza. Strona tylko z dostępem "
        + "— wyłącznie wtedy, gdy wybierze ją kancelaria w ustawieniach formularza.";

    /// <summary>
    /// Wo die Kanzlei das Portal dieses Bogens haben will — `portalUnder` am
    /// Baustein, oder <c>null</c>, wenn sie nichts gewaehlt hat.
    /// </summary>
    private static async Task<string?> PortalOfAsync(SqlConnection connection, Guid moduleId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT config FROM app.module WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", moduleId);
        return PortalIn(await cmd.ExecuteScalarAsync(ct) as string);
    }

    /// <summary>The page the office chose, as the settings of the form say it.</summary>
    internal static string? PortalIn(string? text)
    {
        if (string.IsNullOrEmpty(text)) return null;

        try
        {
            var config = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, string>>(text);
            return config is not null && config.TryGetValue("portalUnder", out var under) && !string.IsNullOrWhiteSpace(under)
                ? Slug.Normalise(under)
                : null;
        }
        catch (System.Text.Json.JsonException)
        {
            return null;
        }
    }

    /// <summary>
    /// Darf ein Platz dieses Bogens an der Seite <paramref name="wanted"/> haengen?
    ///
    /// <para>
    /// <b>Verwandt mit einer Seite des Bogens</b> — sie selbst, eine darueber,
    /// eine darunter: das darf jeder nennen, auch der Einsendende. Alle drei
    /// liegen im Zustaendigkeitsbereich derselben Kanzlei; darunter ist sogar
    /// ENGER als darueber, denn wer ein Formular fuehrt, fuehrt den Baum
    /// darunter.
    /// </para>
    ///
    /// <para>
    /// <b>Eine andere Seite desselben Traegers — nur, wenn die Kanzlei sie
    /// gewaehlt hat.</b> Das Formular auf `…/confirmation/signin`, das Portal
    /// auf `…/confirmation/candidate`: Geschwister, beide von derselben Rolle
    /// uebernommen. Vorher hing es davon ab, ob der Bogen ZUFAELLIG auch auf
    /// einer hoeheren Seite stand, ob diese Wahl angeboten wurde. Ein
    /// Einsendender kann das nicht erzwingen: er nennt nur, was die Kanzlei
    /// eingestellt hat (`chosenByOffice`), sonst gilt die enge Regel.
    /// </para>
    ///
    /// <para>
    /// <b>Eine Seite nur mit Zugang — nur, wenn die KANZLEI sie gewaehlt hat.</b>
    /// `access_slug` ist ein Weg hinein (0026): ein Platz dort gibt dem
    /// Einsendenden Zutritt. Nennt er die Seite selbst, darf das nie genuegen —
    /// sonst reichte ein Formular auf `lo13` und ein selbst genannter Pfad, um
    /// in `lo13/anna` zu kommen. Hat aber die Kanzlei in den Einstellungen des
    /// Formulars GENAU diese Seite als Portal gewaehlt (die Terminseite der
    /// Kandidaten, 2026-09-28), dann ist das ihre Entscheidung: wer sich hier
    /// anmeldet, bekommt Zugang zu ihr — und ein alter Link aus einem anderen
    /// Formular eben nicht.
    /// </para>
    /// </summary>
    private static async Task<bool> MayAnchorAsync(
        SqlConnection connection, IReadOnlyList<string> formPaths, string wanted, bool chosenByOffice,
        CancellationToken ct)
    {
        await using (var look = new SqlCommand(
            """
            SELECT 1 FROM app.slug s
            WHERE s.path = @p
              AND EXISTS (SELECT 1 FROM app.slug_area w WHERE w.slug_id = s.id);
            """, connection))
        {
            look.Parameters.AddWithValue("@p", wanted);
            if (await look.ExecuteScalarAsync(ct) is not null && !chosenByOffice) return false;
        }

        foreach (var page in formPaths)
        {
            if (page == wanted
                || page.StartsWith(wanted + "/", StringComparison.Ordinal)
                || wanted.StartsWith(page + "/", StringComparison.Ordinal))
            {
                return true;
            }
        }

        if (!chosenByOffice || formPaths.Count == 0) return false;

        var names = string.Join(", ", formPaths.Select((_, at) => $"@f{at}"));

        await using var cmd = new SqlCommand($"""
            SELECT TOP 1 1
            FROM app.slug w
            JOIN app.slug f ON f.claimed_by_role_id = w.claimed_by_role_id
            WHERE w.path = @wanted
              AND w.alias_of IS NULL
              AND f.path IN ({names});
            """, connection);

        cmd.Parameters.AddWithValue("@wanted", wanted);
        for (var at = 0; at < formPaths.Count; at++) cmd.Parameters.AddWithValue($"@f{at}", formPaths[at]);

        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>0169 — is there a page at this address, not in the bin, and not only another address of one that is?</summary>
    private static async Task<bool> StandsAsync(SqlConnection connection, string path, CancellationToken ct) =>
        await SlugIdAsync(connection, path, ct) is not null && (await PageBin.OutOfAsync(connection, [path], ct)).Count == 0;

    /// <summary>Which of these pages open for everybody.</summary>
    private static async Task<HashSet<string>> OpenOfAsync(SqlConnection connection, IReadOnlyList<string> paths, CancellationToken ct)
    {
        var found = new HashSet<string>(StringComparer.Ordinal);
        await using var cmd = new SqlCommand(
            $"SELECT s.path FROM app.slug s WHERE s.path IN ({string.Join(", ", paths.Select((_, i) => $"@p{i}"))}) AND NOT {PageFiles.Limited("s.id")};", connection);
        for (var i = 0; i < paths.Count; i++) cmd.Parameters.AddWithValue($"@p{i}", paths[i]);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) found.Add(reader.GetString(0));
        return found;
    }

    private static async Task<Guid?> SlugIdAsync(
        SqlConnection connection, string path, CancellationToken ct)
    {
        /* 0169 — not a page in the bin: whoever is sent there finds nothing. */
        await using var cmd = new SqlCommand(
            $"SELECT s.id FROM app.slug s WHERE s.path = @p AND NOT {PageBin.Out("s.id")};", connection);

        cmd.Parameters.AddWithValue("@p", path);
        return await cmd.ExecuteScalarAsync(ct) as Guid?;
    }

    /// <summary>
    /// Ein Formular, wie die Kanzlei es anfasst: sein BAUSTEIN (0036), sein
    /// Bereich, und die Seiten, auf denen er steht.
    /// 0133 — <c>LabelAreaId</c>: unter welchem Bereich die Fragen liegen, wenn nicht unter dem des Formulars.
    /// </summary>
    private sealed record Sheet(Guid ModuleId, Guid? AreaId, IReadOnlyList<string> Paths, Guid? LabelAreaId = null);

    /// <summary>Was gesagt wird, wenn jemand ein Formular anfasst, das nicht seines ist.</summary>
    private const string NotYours =
        "Tego formularza nie prowadzisz — ani przez jego grupę, ani przez stronę, na której stoi.";

    /// <summary>
    /// Den Bogen finden — ueber den Baustein, nicht ueber EINE Verwendung.
    ///
    /// <para>
    /// <b>Hier stand die Suche nach `slug_part.id`.</b> Sie fand nur Boegen,
    /// deren Baustein zufaellig dieselbe Kennung trug wie seine Verwendung —
    /// die vor 0036 entstandenen und die, die eine Seite nebenbei anlegt. Ein
    /// Baustein aus der Bausteinliste hat eine eigene Kennung; einer, der
    /// (noch) auf keiner Seite steht, hat gar keine Verwendung. Fuer beide
    /// sagte jeder Aufruf „Takiego bloku nie ma", obwohl der Bogen da war.
    /// </para>
    ///
    /// <para>
    /// Angenommen wird beides: die Kennung des Bausteins (so fragt der
    /// Browser) und die einer Verwendung (so fragten aeltere Aufrufer).
    /// </para>
    /// </summary>
    private static async Task<Sheet?> SheetAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        Guid moduleId;
        Guid? areaId;
        Guid? labelAreaId;

        await using (var find = new SqlCommand("""
            SELECT TOP 1 m.id, m.area_id, m.label_area_id
            FROM app.module m
            WHERE m.id = @id
               OR m.id = (SELECT module_id FROM app.slug_part WHERE id = @id)
            ORDER BY CASE WHEN m.id = @id THEN 0 ELSE 1 END;
            """, connection))
        {
            find.Parameters.AddWithValue("@id", id);

            await using var reader = await find.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return null;

            moduleId = reader.GetGuid(0);
            areaId = reader.IsDBNull(1) ? null : reader.GetGuid(1);
            labelAreaId = reader.IsDBNull(2) ? null : reader.GetGuid(2);
        }

        var paths = new List<string>();

        await using (var where = new SqlCommand("""
            SELECT DISTINCT s.path
            FROM app.slug_part p
            JOIN app.slug s ON s.id = p.slug_id
            WHERE p.module_id = @m
            ORDER BY s.path;
            """, connection))
        {
            where.Parameters.AddWithValue("@m", moduleId);

            await using var reader = await where.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) paths.Add(reader.GetString(0));
        }

        return new Sheet(moduleId, areaId, paths, labelAreaId);
    }

    /// <summary>
    /// Wer einen Bogen PFLEGEN darf — dieselbe Regel wie fuer jeden Baustein
    /// (<c>Module.MayTendAsync</c>), und die alte dazu.
    ///
    /// <para>
    /// <b>Mit Bereich entscheidet der Bereich</b>: dort liegen die Antworten.
    /// <b>Und wer eine Seite fuehrt, auf der er steht</b>, darf es weiterhin —
    /// so war es, bevor der Bogen ein eigenes Ding wurde, und niemandem wird
    /// hier etwas genommen.
    /// </para>
    /// </summary>
    private static async Task<bool> MayWriteSheetAsync(
        SqlConnection connection, Guid accountId, Sheet sheet, CancellationToken ct)
    {
        if (sheet.AreaId is Guid area
            && await Area.MayAsync(connection, accountId, area, Capability.Write, ct))
        {
            return true;
        }

        foreach (var path in sheet.Paths)
        {
            if ((await Access.OfAsync(connection, accountId, path, ct)).MayWrite) return true;
        }

        return false;
    }
}
