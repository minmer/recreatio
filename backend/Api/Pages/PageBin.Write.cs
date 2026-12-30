using System.Text.Json;
using System.Text.RegularExpressions;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>The bin for pages: a look at what happens, putting aside, bringing back, and what lies there.</summary>
public static partial class PageBin
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/workspace/bin/look", LookAsync);
        app.MapPost("/workspace/bin", AsideAsync);
        app.MapPost("/workspace/bin/back", BackAsync);
    }

    /// <summary>One line of the register, with the role that leads it (its own or the nearest one above).</summary>
    private sealed record Line(Guid Id, string Path, Guid? Claimed, string? AliasOf, string? Host, DateTimeOffset? Out, bool Sealed)
    {
        public Guid? Leader { get; set; }
    }

    private static async Task<Dictionary<string, Line>> RegisterAsync(SqlConnection connection, CancellationToken ct)
    {
        var lines = new Dictionary<string, Line>(StringComparer.Ordinal);
        await using (var cmd = new SqlCommand($"SELECT id, path, claimed_by_role_id, alias_of, host, deleted_at, CASE WHEN page_seal IS NULL THEN 0 ELSE 1 END FROM app.slug WHERE NOT {IsKept("path")};", connection))
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
            while (await reader.ReadAsync(ct))
                lines[reader.GetString(1)] = new Line(reader.GetGuid(0), reader.GetString(1),
                    reader.IsDBNull(2) ? null : reader.GetGuid(2), reader.IsDBNull(3) ? null : reader.GetString(3),
                    reader.IsDBNull(4) ? null : reader.GetString(4), reader.IsDBNull(5) ? null : reader.GetDateTimeOffset(5), reader.GetInt32(6) == 1);
        foreach (var line in lines.Values)
            line.Leader = line.Claimed ?? Slug.Ancestors(line.Path).OrderByDescending((one) => one.Length)
                .Select((one) => lines.GetValueOrDefault(one)?.Claimed).FirstOrDefault((one) => one is not null);
        return lines;
    }

    /// <summary>
    /// Why this address is never put aside; <c>null</c>: it can be. The start page of the site, the address that names who runs the service, a
    /// page with a domain of its own, and an address that only leads to another page.
    /// </summary>
    private static (string Code, string Error)? NeverOf(Line line, IEnumerable<Line> all) =>
        line.Path == Slug.Home ? ("home", "To jest strona startowa serwisu — nie można jej usunąć.")
        : line.Path == "start" ? ("start", "Pod tym adresem jest zapisane, kto prowadzi serwis — nie można go usunąć.")
        : line.AliasOf is not null ? ("alias", $"To tylko drugi adres strony „{line.AliasOf}” — usuń tamtą stronę.")
        : line.Host is not null || all.Any((one) => one.AliasOf == line.Path && one.Host is not null)
            ? ("domain", "Ta strona ma własną domenę — najpierw odłącz domenę (Adresy i domeny).")
        : line.Out is not null ? ("in-bin", "Ta strona już jest w koszu.")
        : null;

    /* -- What lies in the bin -------------------------------------------------------------------------------------- */

    /// <summary>For the workspace: the pages in the bin that these roles lead; <c>null</c>: there is no bin yet.</summary>
    internal static async Task<List<object>?> OfRolesAsync(SqlConnection connection, IReadOnlyCollection<Guid> roles, CancellationToken ct)
    {
        if (!await ReadyAsync(connection, ct)) return null;
        var found = new List<object>();
        if (roles.Count == 0) return found;
        await using var cmd = new SqlCommand($"""
            SELECT s.id, s.path, s.deleted_at, s.page_seal, p.title, l.role
            FROM app.slug s LEFT JOIN app.slug_page p ON p.slug_id = s.id
            CROSS APPLY (SELECT TOP 1 u.claimed_by_role_id AS role FROM app.slug u
                          WHERE u.claimed_by_role_id IS NOT NULL AND (u.path = s.path OR LEFT(s.path, LEN(u.path) + 1) = u.path + N'/')
                          ORDER BY LEN(u.path) DESC) l
            WHERE s.deleted_at IS NOT NULL AND NOT {IsKept("s.path")} AND l.role IN ({string.Join(", ", roles.Select((_, i) => $"@r{i}"))})
            ORDER BY s.deleted_at DESC, s.path;
            """, connection);
        var n = 0;
        foreach (var role in roles) cmd.Parameters.AddWithValue($"@r{n++}", role);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var since = reader.GetDateTimeOffset(2);
            found.Add(new
            {
                path = reader.GetString(1),
                title = reader.IsDBNull(4) ? null : reader.GetString(4),
                seal = Page.SealOut(reader.GetGuid(0), reader.IsDBNull(3) ? null : reader.GetString(3)),
                roleId = Ids.ToText(reader.GetGuid(5)),
                since,
                until = since.AddDays(Days)
            });
        }
        return found;
    }

    /* -- Before a page is put aside --------------------------------------------------------------------------------- */

    /// <summary>Pages by their addresses, as far as whoever asks leads them, and how many there are besides.</summary>
    private sealed record Names(List<string> Pages, int Others);

    /// <summary>
    /// What happens before a page is put aside, for the page and for each page below it that could go with it. Every list names pages by their
    /// addresses, so that the browser can leave out those that go as well.
    /// </summary>
    private static async Task LookAsync(HttpContext ctx, Db db, string? path)
    {
        var ct = ctx.RequestAborted;
        ctx.Response.Headers.CacheControl = "no-store";
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ct);
        if (!await ReadyAsync(connection, ct)) { await Fail(ctx, StatusCodes.Status409Conflict, NotReady, "not-ready"); return; }

        var wanted = Slug.Normalise(path);
        var grip = await Access.OfAsync(connection, who.Value.AccountId, wanted, ct);
        if (!grip.MayWrite) { await Fail(ctx, StatusCodes.Status403Forbidden, "Tego adresu nie prowadzisz."); return; }

        var all = await RegisterAsync(connection, ct);
        if (all.GetValueOrDefault(wanted) is not { } line) { await Fail(ctx, StatusCodes.Status404NotFound, "Tego adresu nie ma w rejestrze."); return; }

        var mine = (await Workspace.RolesOfAsync(connection, who.Value.AccountId, ct)).Select((one) => one.Id).ToHashSet();
        bool Mine(Line one) => one.Leader is { } leads && mine.Contains(leads);
        var never = NeverOf(line, all.Values);
        var byId = all.Values.ToDictionary((one) => one.Id);

        var below = all.Values.Where((one) => one.Path.StartsWith(wanted + "/", StringComparison.Ordinal) && one.AliasOf is null && one.Out is null)
            .OrderBy((one) => one.Path, StringComparer.Ordinal).ToList();
        var titles = await TitlesAsync(connection, below.Select((one) => one.Id).ToList(), ct);
        bool May(Line one) => Mine(one) && NeverOf(one, all.Values) is null;

        /* The pages in question, each with all addresses that lead to it. */
        var asked = below.Where(May).Prepend(line).ToList();
        var ways = asked.ToDictionary((one) => one.Id, (one) => all.Values.Where((other) => other.AliasOf == one.Path).Select((other) => other.Path).Append(one.Path).ToHashSet(StringComparer.Ordinal));
        var entries = await MenusAsync(connection, ways, byId, ct);
        var links = await LinksAsync(connection, wanted, ways, ct);
        var fates = await PageFiles.FatesAsync(connection, asked.Select((one) => one.Id).ToList(), ct);
        var facts = await FactsAsync(connection, asked.Select((one) => one.Id).ToList(), ways, ct);

        Names Shown(IEnumerable<Guid> ids, Guid self)
        {
            var there = ids.Distinct().Where((one) => one != self && byId.TryGetValue(one, out var at) && at.Out is null).Select((one) => byId[one]).ToList();
            return new Names([.. there.Where(Mine).Select((one) => one.Path).Order(StringComparer.Ordinal)], there.Count((one) => !Mine(one)));
        }

        object ThenOf(Line one) => new
        {
            addresses = ways[one.Id].Where((other) => other != one.Path).Order(StringComparer.Ordinal),
            menus = Shown(entries[one.Id], one.Id),
            links = Shown(links[one.Id], one.Id),
            files = Shown(fates[one.Id].LostOn, one.Id),
            fileGroups = fates[one.Id].LostGroups.Count,
            forms = facts.Forms.Where((form) => form.On.Contains(one.Id)).Select((form) => new { id = Ids.ToText(form.Id), answers = form.Answers, entrance = form.Entrance, on = Shown(form.Stands, one.Id) }),
            portals = facts.Forms.Where((form) => form.Portal is { } to && ways[one.Id].Contains(to)).Select((form) => (form, on: Shown(form.On, one.Id)))
                .Where((form) => form.on.Pages.Count + form.on.Others > 0).Select((form) => new { id = form.on.Pages.Count > 0 ? Ids.ToText(form.form.Id) : null, form.on }),
            groups = facts.Groups.Where((group) => group.Page == one.Id).Select((group) => new { areaId = Ids.ToText(group.Area), name = group.Name, after = group.After }),
            people = facts.People.GetValueOrDefault(one.Id)
        };

        await ctx.Response.WriteAsJsonAsync(new
        {
            path = wanted,
            days = Days,
            until = DateTimeOffset.UtcNow.AddDays(Days),
            roleId = grip.OwnerRoleId is { } leader ? Ids.ToText(leader) : null,
            refused = never is null ? null : new { code = never.Value.Code, error = never.Value.Error },

            /* An address with nothing above it is given out with a code: once it is free, this page cannot be opened there again from here. */
            top = !Slug.Ancestors(wanted).Any((one) => all.GetValueOrDefault(one) is { } above && Mine(above)),
            then = ThenOf(line),
            below = below.Select((one) => new
            {
                path = one.Path,
                title = titles.GetValueOrDefault(one.Id).Title,
                seal = Page.SealOut(one.Id, titles.GetValueOrDefault(one.Id).Seal),
                may = May(one),
                roleId = one.Leader is { } leads ? Ids.ToText(leads) : null,
                then = May(one) ? ThenOf(one) : null
            }),

            /* Encrypted pages of the same people: what they show or lead to cannot be read here. */
            encrypted = all.Values.Where((one) => one.Sealed && one.Out is null && one.Id != line.Id && Mine(one)).Select((one) => one.Path).Order(StringComparer.Ordinal)
        });
    }

    /// <summary><c>On</c>: the pages the form stands on. <c>Stands</c>: these, and those of the form it adds to (it is opened from there as well).</summary>
    private sealed record FormFact(Guid Id, int Answers, bool Entrance, string? Portal, HashSet<Guid> On, HashSet<Guid> Stands);

    private sealed record Facts(List<FormFact> Forms, List<(Guid Page, Guid Area, string? Name, bool After)> Groups, Dictionary<Guid, int> People);

    /// <summary>Forms that stand on one of these pages or send people there, groups whose page it is, and people with a link to it.</summary>
    private static async Task<Facts> FactsAsync(SqlConnection connection, IReadOnlyList<Guid> pages, IReadOnlyDictionary<Guid, HashSet<string>> ways, CancellationToken ct)
    {
        var wanted = pages.ToHashSet();
        var targets = ways.Values.SelectMany((one) => one).ToHashSet(StringComparer.Ordinal);
        var on = new Dictionary<Guid, HashSet<Guid>>();
        var rows = new List<(Guid Id, Guid? Extends, bool Entrance, string? Portal)>();
        var groups = new List<(Guid, Guid, string?, bool)>();
        var people = new Dictionary<Guid, int>();
        await using (var cmd = new SqlCommand("""
            SELECT DISTINCT p.module_id, p.slug_id FROM app.slug_part p JOIN app.module m ON m.id = p.module_id WHERE m.kind = N'form';
            SELECT m.id, m.extends_id, CASE WHEN EXISTS (SELECT 1 FROM app.area_import_key k WHERE k.item_kind = N'form' AND k.item_key = @ask AND k.ref_id = m.id AND k.area_id = m.area_id)
                                                 AND m.audience = N'public' AND m.extends_id IS NULL THEN 1 ELSE 0 END, m.config
            FROM app.module m WHERE m.kind = N'form' AND m.closed_at IS NULL ORDER BY m.created_at, m.id;
            SELECT f.slug_id, f.after_slug_id, f.area_id, a.name FROM app.area_profile f JOIN app.area a ON a.id = f.area_id WHERE f.slug_id IS NOT NULL OR f.after_slug_id IS NOT NULL ORDER BY a.name;
            SELECT g.slug_id, COUNT(DISTINCT a.id) FROM app.access_slug g JOIN app.access a ON a.id = g.access_id
            WHERE a.revoked_at IS NULL AND a.status = N'active' AND (a.expires_at IS NULL OR a.expires_at > SYSDATETIMEOFFSET()) GROUP BY g.slug_id;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@ask", Form.AskKey);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                if (!on.TryGetValue(reader.GetGuid(0), out var at)) on[reader.GetGuid(0)] = at = [];
                at.Add(reader.GetGuid(1));
            }
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct))
                rows.Add((reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetGuid(1), reader.GetInt32(2) == 1, Form.PortalIn(reader.IsDBNull(3) ? null : reader.GetString(3))));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var name = reader.IsDBNull(3) ? null : reader.GetString(3);
                if (!reader.IsDBNull(0) && wanted.Contains(reader.GetGuid(0))) groups.Add((reader.GetGuid(0), reader.GetGuid(2), name, false));
                if (!reader.IsDBNull(1) && wanted.Contains(reader.GetGuid(1))) groups.Add((reader.GetGuid(1), reader.GetGuid(2), name, true));
            }
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) if (wanted.Contains(reader.GetGuid(0))) people[reader.GetGuid(0)] = reader.GetInt32(1);
        }

        var forms = new List<FormFact>();
        foreach (var (id, extends, entrance, portal) in rows)
        {
            var here = on.GetValueOrDefault(id) ?? [];
            if (!here.Overlaps(wanted) && (portal is null || !targets.Contains(portal))) continue;
            await using var cmd = new SqlCommand("SELECT COUNT(*) FROM app.registration WHERE part_id = @id;", connection);
            cmd.Parameters.AddWithValue("@id", id);
            forms.Add(new FormFact(id, (int)(await cmd.ExecuteScalarAsync(ct))!, entrance, portal, here, extends is { } parent ? [.. here, .. on.GetValueOrDefault(parent) ?? []] : here));
        }
        return new Facts(forms, groups, people);
    }

    private static async Task<Dictionary<Guid, (string? Title, string? Seal)>> TitlesAsync(SqlConnection connection, IReadOnlyList<Guid> ids, CancellationToken ct)
    {
        var found = new Dictionary<Guid, (string?, string?)>();
        foreach (var some in ids.Chunk(500))
        {
            await using var cmd = new SqlCommand($"""
                SELECT s.id, p.title, s.page_seal FROM app.slug s LEFT JOIN app.slug_page p ON p.slug_id = s.id
                WHERE s.id IN ({string.Join(", ", some.Select((_, i) => $"@s{i}"))});
                """, connection);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@s{i}", some[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                found[reader.GetGuid(0)] = (reader.IsDBNull(1) ? null : reader.GetString(1), reader.IsDBNull(2) ? null : reader.GetString(2));
        }
        return found;
    }

    /// <summary>For each of these pages: the pages in whose menu an entry leads there.</summary>
    private static async Task<Dictionary<Guid, HashSet<Guid>>> MenusAsync(
        SqlConnection connection, IReadOnlyDictionary<Guid, HashSet<string>> ways, IReadOnlyDictionary<Guid, Line> byId, CancellationToken ct)
    {
        var entries = ways.Keys.ToDictionary((one) => one, (_) => new HashSet<Guid>());
        await using var cmd = new SqlCommand("SELECT slug_id, menu FROM app.slug_menu WHERE menu IS NOT NULL;", connection);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            if (!byId.TryGetValue(reader.GetGuid(0), out var from)) continue;
            try
            {
                using var menu = JsonDocument.Parse(reader.GetString(1));
                var targets = TargetsOf(menu.RootElement, from.Path);
                foreach (var (page, addresses) in ways) if (targets.Overlaps(addresses)) entries[page].Add(from.Id);
            }
            catch (JsonException) { /* unreadable: it leads nowhere */ }
        }
        return entries;
    }

    /// <summary>For each of these pages, all at or below <paramref name="root"/>: the pages whose texts link to it, as far as the service can read them.</summary>
    private static async Task<Dictionary<Guid, HashSet<Guid>>> LinksAsync(SqlConnection connection, string root, IReadOnlyDictionary<Guid, HashSet<string>> ways, CancellationToken ct)
    {
        var found = ways.Keys.ToDictionary((one) => one, (_) => new HashSet<Guid>());
        /* `#/path`, or the path alone as a value of its own (then with a slash in it: a single word may mean anything). The page a form sends
           people to is told on its own. */
        var said = ways.SelectMany((one) => one.Value.Select((way) => (Page: one.Key, Way: way,
            Rule: new Regex($"(?:#/{Regex.Escape(way)}{(way.Contains('/') ? $"|(?<!\"portalUnder\":\\s*)\"{Regex.Escape(way)}" : "")})(?![a-z0-9/-])", RegexOptions.CultureInvariant)))).ToList();
        /* Every address below the root has the root in it; only other addresses of a page are looked for one by one. */
        var like = said.Select((one) => one.Way).Where((way) => !way.StartsWith(root + "/", StringComparison.Ordinal)).Append(root).Distinct().ToList();
        foreach (var some in like.Chunk(200))
        {
            await using var cmd = new SqlCommand($"""
                SELECT p.slug_id, COALESCE(m.config, p.config) FROM app.slug_part p LEFT JOIN app.module m ON m.id = p.module_id
                WHERE {string.Join(" OR ", some.Select((_, i) => $"COALESCE(m.config, p.config) LIKE @l{i}"))};
                """, connection);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@l{i}", $"%{some[i]}%");
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var text = reader.GetString(1);
                foreach (var (page, way, rule) in said)
                    if (page != reader.GetGuid(0) && text.Contains(way, StringComparison.Ordinal) && rule.IsMatch(text)) found[page].Add(reader.GetGuid(0));
            }
        }
        return found;
    }

    /* -- Putting aside and bringing back ------------------------------------------------------------------------------ */

    /// <summary><c>Act</c>: signed by the role that leads the address, like opening a page below it (A5).</summary>
    public sealed record BinRequest(string? Path, Roles.RoleActProof? Act = null);

    private static Task AsideAsync(HttpContext ctx, Db db, BinRequest body) => MoveAsync(ctx, db, body, aside: true);

    private static Task BackAsync(HttpContext ctx, Db db, BinRequest body) => MoveAsync(ctx, db, body, aside: false);

    private static async Task MoveAsync(HttpContext ctx, Db db, BinRequest body, bool aside)
    {
        var ct = ctx.RequestAborted;
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ct);
        if (!await ReadyAsync(connection, ct)) { await Fail(ctx, StatusCodes.Status409Conflict, NotReady, "not-ready"); return; }

        var path = Slug.Normalise(body.Path);
        var grip = await Access.OfAsync(connection, who.Value.AccountId, path, ct);
        if (!grip.MayCertify || grip.OwnerRoleId is not { } leader) { await Fail(ctx, StatusCodes.Status403Forbidden, "Tego adresu nie prowadzisz."); return; }

        var all = await RegisterAsync(connection, ct);
        if (all.GetValueOrDefault(path) is not { } line) { await Fail(ctx, StatusCodes.Status404NotFound, "Tego adresu nie ma w rejestrze."); return; }

        if (aside && NeverOf(line, all.Values) is { } never) { await Fail(ctx, StatusCodes.Status409Conflict, never.Error, never.Code); return; }
        if (!aside && line.Out is null) { await Fail(ctx, StatusCodes.Status409Conflict, "Tej strony nie ma w koszu.", "not-in-bin"); return; }

        var signed = await Changes.CheckAsync(ctx, connection, who.Value.AccountId, aside ? "page-bin" : "page-back",
            new Changes.Target("page", line.Id, Changes.PageThing(path), Changes.PageRole(grip)));
        if (signed is null) return;

        var now = DateTimeOffset.UtcNow;
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await Roles.ProveAsync(ctx, connection, tx, who.Value.AccountId, body.Act, "address-bin", leader,
                aside ? Roles.ActSubject.AddressBin(path) : Roles.ActSubject.AddressBack(path))
            || !await Changes.RecordAsync(ctx, connection, tx, signed))
        {
            await tx.RollbackAsync(ct);
            return;
        }

        /* Asked again in the statement: another window may have been first, or a domain was tied to the page meanwhile. */
        await using var cmd = new SqlCommand(aside
            ? """
              UPDATE s SET deleted_at = @now, deleted_by_role_id = @role FROM app.slug s
              WHERE s.id = @id AND s.path = @path AND s.deleted_at IS NULL AND s.alias_of IS NULL AND s.host IS NULL
                AND NOT EXISTS (SELECT 1 FROM app.slug a WHERE a.alias_of = s.path AND a.host IS NOT NULL);
              """
            : "UPDATE app.slug SET deleted_at = NULL, deleted_by_role_id = NULL WHERE id = @id AND path = @path AND deleted_at IS NOT NULL;", connection, tx);
        cmd.Parameters.AddWithValue("@id", line.Id);
        cmd.Parameters.AddWithValue("@path", path);
        if (aside)
        {
            cmd.Parameters.AddWithValue("@now", now);
            cmd.Parameters.AddWithValue("@role", leader);
        }
        if (await cmd.ExecuteNonQueryAsync(ct) == 0)
        {
            await tx.RollbackAsync(ct);
            await Fail(ctx, StatusCodes.Status409Conflict, "Ta strona właśnie się zmieniła — odśwież listę i spróbuj jeszcze raz.", "changed");
            return;
        }
        await tx.CommitAsync(ct);
        PageFiles.Forget();
        await ctx.Response.WriteAsJsonAsync(new { path, until = aside ? now.AddDays(Days) : (DateTimeOffset?)null });
    }
}
