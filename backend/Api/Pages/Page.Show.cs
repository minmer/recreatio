using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>Eine Seite zeigen — und wer sie sehen darf.</summary>
public static partial class Page
{
    /* -- Zeigen ------------------------------------------------------------- */

    /// <summary><paramref name="keys"/>: the browser knows the keys of files (<see cref="PageFiles"/>) and puts them into the addresses itself.</summary>
    private static async Task ShowAsync(HttpContext ctx, Db db, IConfiguration config, string? path, string? seat, string? seats, string? links, string? keys, string? @short)
    {
        var wanted = Slug.Normalise(path);

        if (!Slug.IsWellFormed(wanted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Pod tym adresem nie ma strony.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        await WritePageAsync(ctx, db, config, connection, wanted, Tokens(seat, seats), links, keys == "1", @short == "1");
    }

    /// <summary>
    /// Die Links, die dieser Browser fuer das Haus haelt — der eine (`seat`,
    /// wie bisher) und die uebrigen (`seats`, durch Kommas). Hoechstens zwanzig:
    /// mehr haelt kein Mensch, und mehr zu pruefen waere Arbeit fuer nichts.
    /// </summary>
    private static List<string> Tokens(string? seat, string? seats) =>
        new[] { seat }.Concat((seats ?? string.Empty).Split(','))
            .Select(one => (one ?? string.Empty).Trim())
            .Where(one => one.Length is > 0 and <= 200)
            .Distinct()
            .Take(20)
            .ToList();

    /// <summary>
    /// Welche Seite ein eigener Name zeigt.
    ///
    /// <para>
    /// Der Browser fragt das, sobald er unter einem anderen Namen als
    /// recreatio.pl geladen wurde: er kennt seinen Ort, aber nicht, welche
    /// Adresse dort gemeint ist. Was er nennt, ist ungeprüft — und das macht
    /// nichts: ein Name ist ein Schlüssel zum Nachschlagen, kein Recht. Was
    /// dabei herauskommt, ist ohnehin öffentlich.
    /// </para>
    /// </summary>
    private static async Task SiteAsync(HttpContext ctx, Db db, IConfiguration config, string? host, string? path, string? seat, string? seats, string? links, string? keys, string? @short)
    {
        var name = (host ?? string.Empty).Trim().ToLowerInvariant();

        // Der Browser nennt bei einem abweichenden Port „name:5173". Der Port
        // gehört nicht zum Namen.
        var colon = name.IndexOf(':');
        if (colon >= 0) name = name[..colon];

        if (!Slug.IsHostName(name))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Ta domena nie prowadzi do żadnej strony.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        string root;
        await using (var find = new SqlCommand(
            "SELECT path, alias_of FROM app.slug WHERE host = @host;", connection))
        {
            find.Parameters.AddWithValue("@host", name);

            await using var reader = await find.ExecuteReaderAsync(ctx.RequestAborted);

            if (!await reader.ReadAsync(ctx.RequestAborted))
            {
                await Fail(ctx, StatusCodes.Status404NotFound, "Ta domena nie prowadzi do żadnej strony.");
                return;
            }

            /*
             * Zeigt der Name auf einen Alias, ist die WURZEL sein Ziel: dort
             * liegt der Inhalt, und dort hängen die lokalen Routen. Ein Alias
             * hat keinen eigenen Unterbau.
             */
            root = reader.IsDBNull(1) ? reader.GetString(0) : reader.GetString(1);
        }

        /*
         * DIE UNTERROUTEN SIND LOKAL. Unter cogita.pl heisst `cogita/kursy`
         * schlicht `#/kursy`.
         *
         * Sonst müsste jeder Verweis auf der Seite wissen, unter welchem Namen
         * sie gerade ausgeliefert wird — derselbe Link wäre auf recreatio.pl
         * richtig und auf cogita.pl falsch, und eine Seite, die unter zwei Namen
         * steht, hätte zwei Sorten Links, von denen immer eine bricht.
         */
        var local = Slug.Normalise(path);

        if (local != Slug.Home && !Slug.IsWellFormed(local))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Pod tym adresem nie ma jeszcze strony.");
            return;
        }

        var wanted =
            local == Slug.Home ? root
            : root == Slug.Home ? local
            : $"{root}/{local}";

        if (wanted.Length > Slug.MaxPathLength)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Pod tym adresem nie ma jeszcze strony.");
            return;
        }

        await WritePageAsync(ctx, db, config, connection, wanted, Tokens(seat, seats), links, keys == "1", @short == "1");
    }

    /// <summary>
    /// WER HIER HINEINDARF — je Link und je Person, nicht bloss ja oder nein.
    ///
    /// <para>
    /// Die Seite fragt nicht nur „darf dieser Browser", sondern auch „fuer
    /// WEN darf er hier handeln". Ein Link einer anderen Seite desselben
    /// Hauses (ein alter Link aus einem anderen Formular) oder eine eigene
    /// Person ohne Zugang soll hier keinen Termin nehmen und nichts eintragen —
    /// die Seite sagt dann, dass es Zugang braucht.
    /// </para>
    ///
    /// <para>
    /// <b>Gebunden an BEREICHE</b> (0051, Wunsch der Kanzlei): Zugang hat ein
    /// Link, dessen Platz in einem der Bereiche der Seite liegt (oder der an
    /// genau diese Seite gehaengt ist), eine Person, die einen dieser Bereiche
    /// lesen darf, und wer die Seite fuehrt.
    /// </para>
    /// </summary>
    private sealed record Seen(List<string> Seats, List<string> Roles, bool Manages, bool SignedIn, List<string> Links, PageFiles.Reader? Reader)
    {
        public bool Any => Seats.Count > 0 || Roles.Count > 0 || Manages || Links.Count > 0;
    }

    private static async Task<Seen> SeenByAsync(
        HttpContext ctx, Db db, SqlConnection connection,
        Guid slugId, Guid askedId, string path, IReadOnlyList<string> tokens, string? links)
    {
        /* 2026-12-30 — through WHOM the page opens, for the addresses of its files (PageFiles.cs): the account first, then a seat, then a link. */
        PageFiles.Reader? reader = null;

        /* 1. JE LINK eines Platzes. */
        var seats = new List<string>();
        foreach (var token in tokens)
        {
            var seat = await SeatOpensAsync(connection, "a.token_sha256 = @key",
                System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(token)), slugId, askedId, ctx.RequestAborted);
            if (seat is null) continue;
            seats.Add(token);
            reader ??= new PageFiles.Reader(PageFiles.ReaderKind.Seat, seat.Value);
        }

        /* 1b. JE LINK MIT ZUGANG (0073), den dieser Browser hält — ohne Konto. */
        var heldLinks = await LinkRolesOpenAsync(connection, await HeldLinks.RolesAsync(connection, links, ctx.RequestAborted), slugId, ctx.RequestAborted);
        if (reader is null && heldLinks.Count > 0)
        {
            foreach (var held in await HeldLinks.ValidAsync(connection, HeldLinks.Proofs(links), ctx.RequestAborted))
            {
                var reach = (await Workspace.ClosureAsync(connection, [held.RoleId], ctx.RequestAborted)).Select(r => r.Id);
                if (!reach.Any(heldLinks.Contains)) continue;
                reader = new PageFiles.Reader(PageFiles.ReaderKind.Link, held.InvitationId);
                break;
            }
        }

        var linkTexts = heldLinks.Select(Ids.ToText).ToList();
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) return new Seen(seats, [], false, false, linkTexts, reader);

        var (roles, manages) = await AccountOpensAsync(connection, who.Value.AccountId, slugId, askedId, path, ctx.RequestAborted);
        if (roles.Count > 0 || manages) reader = new PageFiles.Reader(PageFiles.ReaderKind.Account, who.Value.AccountId);
        return new Seen(seats, roles, manages, true, linkTexts, reader);
    }

    /* -- The one decision, in three parts: a seat, the roles of links, an account ------------------------------------------- */

    /// <summary>
    /// Ein Platz — schon bestaetigt, und: er liegt in einem der Bereiche der Seite, oder er haengt an genau dieser Seite.
    /// <paramref name="which"/> sagt, woran er erkannt wird (<c>@key</c>: der Abdruck seines Links oder seine Kennung).
    /// </summary>
    private static async Task<Guid?> SeatOpensAsync(
        SqlConnection connection, string which, object key, Guid slugId, Guid askedId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT TOP 1 a.id
            FROM app.access a
            WHERE {which}
              AND a.revoked_at IS NULL AND a.status = N'active'
              AND (a.expires_at IS NULL OR a.expires_at > @now)
              AND (a.verify_hash IS NULL OR a.verified_at IS NOT NULL)
              /* 0171 — pages for a group are nothing for a place that is only for learning. */
              AND {Audience.Whole("a")}
              AND (EXISTS (SELECT 1 FROM app.access_slug g
                            WHERE g.access_id = a.id AND g.slug_id IN (@slug, @asked))
                   OR EXISTS (SELECT 1 FROM app.slug_area w WHERE w.slug_id = @slug AND {Audience.AtHome("a", "w.area_id")})
                   /* 0091 — oder seine Rolle (die seines Formulars) liest einen der Bereiche der Seite. */
                   OR EXISTS (SELECT 1 FROM app.access_role_area rx JOIN app.slug_area w ON w.area_id = rx.area_id
                               WHERE rx.access_id = a.id AND w.slug_id = @slug));
            """, connection);
        cmd.Parameters.AddWithValue("@key", key);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        cmd.Parameters.AddWithValue("@slug", slugId);
        cmd.Parameters.AddWithValue("@asked", askedId);
        return await cmd.ExecuteScalarAsync(ct) as Guid?;
    }

    /// <summary>Welche dieser Rollen (die der Links, mit allem, was sie halten) haben ein Zertifikat auf einen der Bereiche der Seite?</summary>
    private static async Task<List<Guid>> LinkRolesOpenAsync(
        SqlConnection connection, IReadOnlyList<Guid> linkRoles, Guid slugId, CancellationToken ct)
    {
        var found = new List<Guid>();
        if (linkRoles.Count == 0) return found;

        var names = string.Join(", ", linkRoles.Select((_, i) => $"@l{i}"));
        await using var cmd = new SqlCommand($"""
            SELECT DISTINCT c.subject_role_id FROM app.certificate c
            WHERE c.scope_kind = N'area' AND c.revoked_at IS NULL AND c.expires_at > @now
              AND c.capability IN (N'read', N'write', N'admin')
              AND c.subject_role_id IN ({names})
              AND c.scope_id IN (SELECT w.area_id FROM app.slug_area w WHERE w.slug_id = @slug);
            """, connection);
        for (var i = 0; i < linkRoles.Count; i++) cmd.Parameters.AddWithValue($"@l{i}", linkRoles[i]);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        cmd.Parameters.AddWithValue("@slug", slugId);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
        return found;
    }

    /// <summary>
    /// Ein Konto: fuehrt es die Seite (dann sieht es sie, auch ohne Person mit Zugang), und je eigene Person: darf eine
    /// ihrer Rollen (im Rollengraphen, nur ueber „holds") einen der Bereiche der Seite lesen — ein Zertifikat read, write
    /// oder admin? Oder haelt sie einen Link dafuer, den sie sich zugeordnet hat („Przypisz do siebie")?
    /// </summary>
    private static async Task<(List<string> Roles, bool Manages)> AccountOpensAsync(
        SqlConnection connection, Guid accountId, Guid slugId, Guid askedId, string path, CancellationToken ct)
    {
        var grip = await Access.OfAsync(connection, accountId, path, ct);

        var persons = (await Workspace.RolesOfAsync(connection, accountId, ct))
            .Where(r => r.Kind == "person").Select(r => r.Id).ToList();

        var roles = new List<string>();

        if (persons.Count > 0)
        {
            var names = string.Join(", ", persons.Select((_, i) => $"@p{i}"));

            await using var cmd = new SqlCommand($"""
                WITH reach (start, id, depth) AS (
                    SELECT r.id, r.id, 0 FROM app.role r WHERE r.id IN ({names})
                    UNION ALL
                    SELECT h.start, e.to_role_id, h.depth + 1
                    FROM reach h
                    JOIN app.role_edge e ON e.from_role_id = h.id AND {RoleEdges.Live("e")}
                                        AND e.edge_kind = N'holds'
                    JOIN app.role x      ON x.id = e.to_role_id AND x.revoked_at IS NULL
                    WHERE h.depth < {RoleGraph.MaxDepth}
                )
                SELECT DISTINCT h.start
                FROM reach h
                JOIN app.certificate c ON c.subject_role_id = h.id
                WHERE c.scope_kind = N'area' AND c.revoked_at IS NULL AND c.expires_at > @now
                  AND c.capability IN (N'read', N'write', N'admin')
                  AND c.scope_id IN (SELECT w.area_id FROM app.slug_area w WHERE w.slug_id = @slug)
                UNION
                SELECT DISTINCT h.role_id
                FROM app.access_holder h
                JOIN app.access a ON a.id = h.access_id
                WHERE h.until IS NULL AND h.role_id IN ({names})
                  AND a.revoked_at IS NULL AND a.status = N'active' AND {Audience.Whole("a")}
                  AND (EXISTS (SELECT 1 FROM app.access_slug g
                                WHERE g.access_id = a.id AND g.slug_id IN (@slug, @asked))
                       OR EXISTS (SELECT 1 FROM app.slug_area w WHERE w.slug_id = @slug AND {Audience.AtHome("a", "w.area_id")})
                       OR EXISTS (SELECT 1 FROM app.access_role_area rx JOIN app.slug_area w ON w.area_id = rx.area_id
                                   WHERE rx.access_id = a.id AND w.slug_id = @slug))
                OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});
                """, connection);

            for (var i = 0; i < persons.Count; i++) cmd.Parameters.AddWithValue($"@p{i}", persons[i]);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            cmd.Parameters.AddWithValue("@slug", slugId);
            cmd.Parameters.AddWithValue("@asked", askedId);

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) roles.Add(Ids.ToText(reader.GetGuid(0)));
        }

        return (roles, grip.MayWrite);
    }

    /// <summary>
    /// 2026-12-30 — DOES THIS PAGE STILL OPEN FOR THIS READER? Asked for a file of the page, long after the page itself went out: the same
    /// parts as above and the same rule for the page „po wydarzeniu" as in <see cref="WritePageAsync"/>. The answer is the page where the
    /// content lies (behind an alias: its target), or <c>null</c>.
    /// </summary>
    internal static async Task<Guid?> OpensAsync(SqlConnection connection, Guid askedId, PageFiles.Reader who, CancellationToken ct, bool evenInBin = false)
    {
        Guid slugId;
        string path;
        string? aliasOf;
        bool restricted;
        await using (var cmd = new SqlCommand("""
            SELECT COALESCE(t.id, s.id), s.path, s.alias_of,
                   CASE WHEN EXISTS (SELECT 1 FROM app.slug_area w WHERE w.slug_id = COALESCE(t.id, s.id)) THEN 1 ELSE 0 END
            FROM app.slug s LEFT JOIN app.slug t ON s.alias_of IS NOT NULL AND t.path = s.alias_of
            WHERE s.id = @id AND COALESCE(t.claimed_by_role_id, s.claimed_by_role_id) IS NOT NULL;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", askedId);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return null;
            slugId = reader.GetGuid(0);
            path = reader.GetString(1);
            aliasOf = reader.IsDBNull(2) ? null : reader.GetString(2);
            restricted = reader.GetInt32(3) == 1;
        }

        /* 0130 — blocked after a report, 0169 — in the bin: the page opens for nobody. (`evenInBin`: for whom did it open? — PageFiles.cs) */
        if (evenInBin ? await Takedowns.IsReportedPageAsync(connection, slugId, ct) : await Takedowns.IsBlockedAsync(connection, "page", slugId, ct)) return null;

        if (who.Kind == PageFiles.ReaderKind.Account)
        {
            /* Eine Sitzung prüft das selbst (Auth.WhoAsync); hier kommt nur die Kennung des Kontos. */
            await using var live = new SqlCommand("SELECT 1 FROM app.account WHERE id = @id AND disabled_at IS NULL;", connection);
            live.Parameters.AddWithValue("@id", who.Id);
            if (await live.ExecuteScalarAsync(ct) is null) return null;
        }

        if (restricted)
        {
            var opens = who.Kind switch
            {
                PageFiles.ReaderKind.Seat => await SeatOpensAsync(connection, "a.id = @key", who.Id, slugId, askedId, ct) is not null,
                PageFiles.ReaderKind.Link => await HeldLinks.RoleByIdAsync(connection, who.Id, ct) is { } role
                    && (await LinkRolesOpenAsync(connection, (await Workspace.ClosureAsync(connection, [role], ct)).Select(r => r.Id).ToList(), slugId, ct)).Count > 0,
                _ => await AccountOpensAsync(connection, who.Id, slugId, askedId, path, ct) is var (roles, manages) && (manages || roles.Count > 0)
            };
            if (!opens) return null;
        }

        if (await Profiles.OfAfterPageAsync(connection, slugId, ct) is { } before && !before.Ended(DateTimeOffset.UtcNow)
            && !(who.Kind == PageFiles.ReaderKind.Account && (await Access.OfAsync(connection, who.Id, aliasOf ?? path, ct)).MayWrite))
            return null;

        return slugId;
    }
}
