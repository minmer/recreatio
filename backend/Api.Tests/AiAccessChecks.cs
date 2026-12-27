using System.IO.Compression;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;

/// <summary>
/// 0126 — DOSTĘP DLA AI: was der Dienst annimmt (Geheimnis, Hüllen, Stand, Behälter), die Bytes, die
/// mit dem Browser übereinstimmen müssen (Etiketten, der Schlüssel aus dem Link), und wie er eine
/// Abschrift liest, faltet, sucht und ausschneidet.
/// </summary>
internal static class AiAccessChecks
{
    public static void Run(Action<bool, string> check)
    {
        /* Die Etiketten sind die des Browsers (aiAccess/aiAccess.ts, core/crypto.ts). */
        check(Aad.FieldName(Field.AiAccessKey) == "ai_access_key" && Aad.FieldName(Field.AiAccessWrap) == "ai_access_wrap"
            && Aad.FieldName(Field.AiAccessLink) == "ai_access_link" && Aad.FieldName(Field.AiSnapshot) == "ai_snapshot", "0126: the AI access labels are the browser's");
        var id = Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab6918b");
        var library = Guid.Parse("01a16af6-5b29-76c6-8d33-426fc1048c6b");
        check(AiAccess.WrapAad(id).Text == "ai:access:01a16af6-5a94-718f-b8b5-abdb3ab6918b:ai_access_wrap:1"
            && AiAccess.SnapshotAad(library).Text == "ai:snapshot:01a16af6-5b29-76c6-8d33-426fc1048c6b:ai_snapshot:1", "0126: the wrap is bound to the access, a snapshot to its collection");

        /* Der Schlüssel aus dem Link — Vektor aus der Ableitung des Browsers (HKDF-SHA256, 32 Null-Bytes Salz). */
        const string token = "q3XyZ0abCDefGh1JKlmNoP2r";
        check(Convert.ToHexString(AiAccess.LinkKey(token, id)).ToLowerInvariant() == "2850b60870645281d2255a590dabcf3299774d567994b848e99a923b824a0357",
            "0126: the key from the link is HKDF over the UTF-8 of the secret, bound to the access id (same bytes as the browser)");
        check(Crypto.InfoAiAccess(id) == "recreatio:v1:ai-access:01a16af6-5a94-718f-b8b5-abdb3ab6918b", "0126: its info string is in the closed list");

        var key = Crypto.NewSymmetricKey();
        var wrapped = Crypto.Seal(AiAccess.LinkKey(token, id), AiAccess.WrapAad(id), key);
        check(Crypto.Open(AiAccess.LinkKey(token, id), AiAccess.WrapAad(id), wrapped).AsSpan().SequenceEqual(key), "0126: the link opens the key of its snapshots");
        check(Fails(() => Crypto.Open(AiAccess.LinkKey(token + "x", id), AiAccess.WrapAad(id), wrapped))
            && Fails(() => Crypto.Open(AiAccess.LinkKey(token, library), AiAccess.WrapAad(id), wrapped)), "0126: another secret or another access opens nothing");
        check(AiAccess.IsSealed(wrapped) && !AiAccess.IsSealed(new byte[60]) && !AiAccess.IsSealed(Encoding.UTF8.GetBytes("RC not really sealed bytes here.....")),
            "0126: only a symmetric envelope counts as one (the service does not open the area-key ones)");

        /* Was hereinkommt. */
        check(AiAccess.TokenOf(Token.NewSecret()) is not null && AiAccess.TokenOf(" " + token + " ") == token, "a secret from Kernel.Token is a link secret (trimmed)");
        check(AiAccess.TokenOf("kurz") is null && AiAccess.TokenOf("abc/def+ghi=jklmnopq") is null && AiAccess.TokenOf(new string('a', 129)) is null && AiAccess.TokenOf(null) is null,
            "anything else is no link: too short, not base64url, too long, nothing");
        check(AiAccess.EnvelopeOf(Base64Url.Encode(new byte[48]), out _) && !AiAccess.EnvelopeOf(Base64Url.Encode(new byte[47]), out _) && !AiAccess.EnvelopeOf(Base64Url.Encode(new byte[401]), out _),
            "a sealed key or secret: 48 to 400 bytes");
        check(AiAccess.IsMark("12.-345678.2026-10-24T10:00:00.1234567+00:00.2026-10-24T09:00:00+00:00") && !AiAccess.IsMark("1 2") && !AiAccess.IsMark(null) && !AiAccess.IsMark(new string('1', 121)),
            "the state of a collection as the service writes it — nothing else");
        var a = "01a0f4c1-bab6-7be5-bdfc-6f198a63ecea";
        check(AiAccess.LibrariesOf([a, a.ToUpperInvariant(), "01a0f4c1-bab6-7be5-bdfc-6f198a63eceb"]) is { Count: 2 } && AiAccess.LibrariesOf([]) is null && AiAccess.LibrariesOf(null) is null
            && AiAccess.LibrariesOf(["x"]) is null && AiAccess.LibrariesOf(Enumerable.Range(0, 21).Select(_ => Guid.NewGuid().ToString()).ToArray()) is null,
            "the collections of a link: ids, each once, 1 to 20");
        check(AiAccess.DayChoices.SequenceEqual([7, 30, 90, 365]), "a link lasts a week, a month, three months or a year");

        /* Falten wie der Browser. */
        check(AiAccess.Fold("  Łaska  ŻYCIA\nśw. Józef ") == "laska zycia sw. jozef", "folding: lower case, no accents, ł → l, one space");
        check(AiAccess.Terms("  Chleb chleb ŻYCIA ").SequenceEqual(["chleb", "zycia"]) && AiAccess.Terms(null).Count == 0, "the words of a question: folded, each once");

        /* Eine Abschrift lesen. */
        var json = $$$"""
            {"v":1,"library":"{{{library}}}","name":"Kazania","madeAt":"2026-10-24T12:00:00Z","notes":"## Zapis","kinds":[{"id":"text","name":"Tekst","fields":[{"key":"body","label":"Treść","type":"markup","says":"Treść"}]}],
             "entries":[
              {"id":"01A00000-0000-7000-8000-000000000021","kind":"text","kinds":["text","t"],"kindName":"Tekst","typeName":"Kazanie","title":"O chlebie życia","key":"chleb-zycia","refs":["01A00000-0000-7000-8000-000000000003"],
               "data":{"title":"O chlebie życia","body":"Na początku. {{{new string('x', 400)}}} Głód, którego [[chleb|@01a00000-0000-7000-8000-000000000003]] nie syci. Koniec.","_aliases":["sekret"],"textType":"01a00000-0000-7000-8000-000000000020","year":2026}},
              {"id":"01a00000-0000-7000-8000-000000000022","kind":"delivery","kindName":"Wygłoszenie","title":"Wygłoszenie 2026-08-02","refs":["01a00000-0000-7000-8000-000000000021"],"data":{"occasion":"Msza o 18:00"}},
              {"id":"01a00000-0000-7000-8000-000000000023","kind":"text","kindName":"Tekst","title":"Inny tekst","data":{"body":"O życiu."}},
              {"kind":"text","title":"bez kennung"}
             ]}
            """;
        using var doc = JsonDocument.Parse(json);
        var snap = AiAccess.ReadSnapshot(library, "writing", doc.RootElement);
        check(snap is { Name: "Kazania", MadeAt: "2026-10-24T12:00:00Z", Notes: "## Zapis" } && snap.Items.Count == 3 && snap.Items[0].Id == "01a00000-0000-7000-8000-000000000021" && snap.Items[0].Refs[0] == "01a00000-0000-7000-8000-000000000003",
            "a snapshot: its name, when, notes; entries without an id are dropped, ids in lower case");
        using (var other = JsonDocument.Parse(json.Replace(library.ToString(), Guid.NewGuid().ToString())))
            check(AiAccess.ReadSnapshot(library, "writing", other.RootElement) is null, "a snapshot naming another collection is refused");
        using (var newer = JsonDocument.Parse("""{"v":3,"entries":[]}"""))
            check(AiAccess.ReadSnapshot(library, "writing", newer.RootElement) is null, "an unknown format is refused");

        var plain = snap!.Items[0].Plain;
        check(plain.Contains("O chlebie życia") && plain.Contains("2026") && !plain.Contains("sekret") && !plain.Contains("01a00000-0000-7000-8000-000000000020"),
            "what an entry says: texts and numbers — not internal fields, not bare ids");

        /* Suchen. */
        var (found, all) = AiAccess.Find(snap.Items, "chleb ZYCIA", null, null);
        check(all && found.Count == 1 && found[0].Title == "O chlebie życia", "search: all words, any case and accents");
        (found, all) = AiAccess.Find(snap.Items, "zyc nigdzie", null, null);
        check(!all && found.Count == 2 && found[0].Title == "O chlebie życia", "nothing has all words: each word counts, the title first");
        check(AiAccess.Find(snap.Items, "chleb-zycia", null, null).Found[0].Key == "chleb-zycia", "a key is found exactly");
        check(AiAccess.Find(snap.Items, null, null, "Kazanie").Found.Count == 1 && AiAccess.Find(snap.Items, null, null, "wygloszenie").Found.Count == 1
            && AiAccess.Find(snap.Items, null, "books", null).Found.Count == 0 && AiAccess.Find(snap.Items, null, "writing", null).Found.Count == 3,
            "filters: the text type or kind by name (folded), the part");
        var listed = AiAccess.Find(snap.Items, " ", null, null).Found.Select(i => i.Title).ToList();
        check(listed.SequenceEqual(["Inny tekst", "O chlebie życia", "Wygłoszenie 2026-08-02"]), "without words: everything, by kind name, then title");

        /* Ausschneiden. */
        var cut = AiAccess.Snippet(plain, AiAccess.Terms("głód"));
        check(cut.StartsWith('…') && cut.Contains("Głód, którego chleb nie syci") && cut.Length <= 280, "a snippet around the first find, on word boundaries, links show only their words");
        check(AiAccess.Snippet("Krótko.", AiAccess.Terms("nic")) == "Krótko." && AiAccess.Snippet("", []) == "", "a short text is its own snippet");

        /* Dieselben Antworten als Seite: Adressen werden Links, Text bleibt Text. */
        using (var page = JsonDocument.Parse("""{"title":"<b>x</b>","url":"https://api.recreatio.pl/ai/T/entry/1","howTo":["GET https://api.recreatio.pl/ai/T/search?q=<słowa> — opis."]}"""))
        {
            var html = AiAccess.Html(page.RootElement, "/ai/T");
            check(html.Contains("<a href=\"https://api.recreatio.pl/ai/T/entry/1\">") && html.Contains("&lt;b&gt;x&lt;/b&gt;") && !html.Contains("<b>x")
                && !html.Contains("search?q=\">"), "as a page: every address is a real link, text is escaped, a template is no link");
        }
        /* 0127 — „J 21": kurze Wörter nur als ganzes Wort, die Folge an Wortgrenzen. */
        check(AiAccess.Has("j 21,15-17", "j") && !AiAccess.Has("jest", "j") && AiAccess.Has("j 21,15", "21") && !AiAccess.Has("rok 2021", "21") && AiAccess.Has("przyjaciel", "przy"),
            "search: 1–2 character words count only as whole words, longer ones also inside words");
        check(AiAccess.HasWords("komentarz do j 21,15-17", "j 21") && !AiAccess.HasWords("j 210", "j 21") && !AiAccess.HasWords("1 j 21x", "j 21"), "search: a phrase only at word boundaries");

        /* 0127 — Verweise mit ihrem Feld: Felder, Hüllen {value, locator}, Zellen {ref}, Zapis mit Schlüssel; Fremdes nur als Kennung. */
        const string g1 = "01a00000-0000-7000-8000-000000000101", o1 = "01a00000-0000-7000-8000-000000000102", bible = "01a00000-0000-7000-8000-000000000103", far = "01a00000-0000-7000-8000-000000000999";
        using (var linked = JsonDocument.Parse($$$"""
            {"v":1,"entries":[
              {"id":"01a00000-0000-7000-8000-000000000100","kind":"k","title":"Główny","data":{"grounds":["{{{g1}}}"],"objections":["{{{o1}}}","{{{far}}}"],
                "content":[{"type":"table","rows":[[[{"ref":"{{{bible}}}","locator":"J 21,15"}]]]}],"passage":{"value":"{{{bible}}}","locator":"J 21,15-17"},"note":"Zob. [@bt, J 18,17] i jan@example.com"}},
              {"id":"{{{g1}}}","kind":"k","title":"Uzasadnienie","data":{}},
              {"id":"{{{o1}}}","kind":"k","title":"Zarzut","data":{}},
              {"id":"{{{bible}}}","kind":"work","key":"bt","title":"Biblia Tysiąclecia","data":{}}]}
            """))
        {
            var snap2 = AiAccess.ReadSnapshot(library, "knowledge", linked.RootElement)!;
            AiAccess.Item? Resolve(string token) => snap2.Items.FirstOrDefault(i => i.Id == token.ToLowerInvariant() || i.Key == token);
            var links = AiAccess.LinksOf(snap2.Items[0], Resolve);
            check(links.Contains(new AiAccess.Link("grounds", g1, null, false)) && links.Contains(new AiAccess.Link("objections", o1, null, false)) && links.Contains(new AiAccess.Link("objections", far, null, true)),
                "links: each reference with its field (grounds, objections); an id outside the access is only marked outside");
            check(links.Contains(new AiAccess.Link("content", bible, "J 21,15", false)) && links.Contains(new AiAccess.Link("passage", bible, "J 21,15-17", false)) && links.Contains(new AiAccess.Link("note", bible, "J 18,17", false)),
                "links: cells, envelopes with their locator and markup by key; an e-mail address is no reference");
            check(links.Count == 6, $"links: nothing else ({links.Count})");
        }

        /* 0127 — OAuth: PKCE S256, Rücksprünge, iss, Token aus Links, bekannte CIMD-Anbieter. */
        const string verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
        check(AiOAuth.PkceMatches(verifier, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM") && !AiOAuth.PkceMatches(verifier + "x", "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM") && !AiOAuth.PkceMatches("short", "x"),
            "OAuth: PKCE S256 against the RFC 7636 example");
        check(AiOAuth.IsRedirect("https://chatgpt.com/connector_platform_oauth_redirect") && AiOAuth.IsRedirect("http://localhost:6274/oauth/callback") && !AiOAuth.IsRedirect("http://evil.example/cb") && !AiOAuth.IsRedirect("https://x.example/cb#frag") && !AiOAuth.IsRedirect("javascript:alert(1)"),
            "OAuth: redirects are https, or http only on this machine, never with a fragment");
        check(AiOAuth.Back("https://c.example/cb?x=1", "https://api.recreatio.pl", [("code", "abc"), ("state", "s ą"), ("error", null)]) == "https://c.example/cb?x=1&code=abc&state=s%20%C4%85&iss=https%3A%2F%2Fapi.recreatio.pl",
            "OAuth: every answer to the client carries iss (RFC 9207), values escaped, empty ones left out");
        check(AiMcp.SecretsOf($"{token}.{token}.bad!.{Token.NewSecret()}").Count == 2 && AiMcp.SecretsOf(null).Count == 0, "OAuth: an access token is the authorized links, dot-separated, each once");
        var config = new Microsoft.Extensions.Configuration.ConfigurationBuilder().Build();
        check(AiOAuth.TrustedHost(config, "chatgpt.com") && AiOAuth.TrustedHost(config, "api.openai.com") && !AiOAuth.TrustedHost(config, "chatgpt.com.evil.example") && !AiOAuth.TrustedHost(config, "localhost"),
            "OAuth: client metadata documents only from known assistants (chatgpt.com, openai.com, claude.ai, anthropic.com)");
        check(Aad.FieldName(Field.AiOAuthCode) == "ai_oauth_code" && AiOAuth.CodeAad(id).Text == "ai:oauth:01a16af6-5a94-718f-b8b5-abdb3ab6918b:ai_oauth_code:1"
            && Crypto.InfoAiOAuthCode(id) == "recreatio:v1:ai-oauth-code:01a16af6-5a94-718f-b8b5-abdb3ab6918b", "OAuth: the code's seal is bound to its grant");

        {
            /* 0138 — eine Verbindung, die Bereiche dazubekommt, ohne neu anzumelden. */
            var conn = Guid.Parse("01a1b000-0000-7000-8000-000000000001");
            var other = Guid.Parse("01a1b000-0000-7000-8000-000000000002");
            check(Aad.FieldName(Field.AiMcpConnection) == "ai_mcp_connection" && Aad.FieldName(Field.AiMcpLink) == "ai_mcp_link"
                && AiMcpConnections.PrivateAad(conn).Text == "ai:mcp:01a1b000-0000-7000-8000-000000000001:ai_mcp_connection:1"
                && AiMcpConnections.LinkAad(conn, id).Text == "ai:mcp-01a1b000-0000-7000-8000-000000000001:01a16af6-5a94-718f-b8b5-abdb3ab6918b:ai_mcp_link:1"
                && Crypto.InfoAiMcpConnection(conn) == "recreatio:v1:ai-mcp-connection:01a1b000-0000-7000-8000-000000000001",
                "0138: a connection's private key is bound to it, a wrapped link to the connection AND the link");

            var secret = Token.NewSecret();
            var bearer = AiMcpConnections.Prefix + secret;
            check(AiMcpConnections.SecretOf(bearer) == secret && AiMcpConnections.SecretOf(" " + bearer + " ") == secret
                && AiMcpConnections.SecretOf(secret) is null && AiMcpConnections.SecretOf(AiMcpConnections.Prefix + "kurz") is null && AiMcpConnections.SecretOf(null) is null,
                "0138: a connection token is rcm~<secret>; a bare link secret is not one");
            check(AiMcp.SecretsOf(bearer).Count == 0 && AiMcp.SecretsOf($"{token}.{token}").Count == 1,
                "0138: a connection token is never read as a list of links, and old tokens (a list of links) still are");

            var (publicKey, privateSealed) = AiMcpConnections.NewKeys(secret, conn);
            var linkSecret = Token.NewSecret();
            var wrappedLink = AiMcpConnections.WrapLink(publicKey, conn, id, linkSecret);
            using (var opened = AiMcpConnections.OpenPrivate(secret, conn, privateSealed))
            {
                check(AiMcpConnections.UnwrapLink(opened, conn, id, wrappedLink) == linkSecret,
                    "0138: a link added later (wrapped with the public key, no token needed) opens with the connection's token");
                check(AiMcpConnections.UnwrapLink(opened, conn, library, wrappedLink) is null && AiMcpConnections.UnwrapLink(opened, other, id, wrappedLink) is null,
                    "0138: a wrapped link cannot be moved to another link or another connection");
            }
            check(Fails(() => AiMcpConnections.OpenPrivate(Token.NewSecret(), conn, privateSealed)) && Fails(() => AiMcpConnections.OpenPrivate(secret, other, privateSealed)),
                "0138: without the token (the database alone) or under another connection, the private key stays shut");
            check(privateSealed.AsSpan().IndexOf(Encoding.UTF8.GetBytes(secret)) == -1 &&wrappedLink.AsSpan().IndexOf(Encoding.UTF8.GetBytes(linkSecret)) == -1,
                "0138: neither the token nor a link secret is stored in the clear");

            /* Der Baum: der Elternteil ist der nächste FREIGEGEBENE Vorfahr — ein Bereich dazwischen erscheint nie. */
            Guid A = Guid.Parse("01a1b000-0000-7000-8000-00000000000a"), B = Guid.Parse("01a1b000-0000-7000-8000-00000000000b"),
                 C = Guid.Parse("01a1b000-0000-7000-8000-00000000000c"), D = Guid.Parse("01a1b000-0000-7000-8000-00000000000d"),
                 X = Guid.Parse("01a1b000-0000-7000-8000-0000000000ff");
            var tree = AiMcpTools.TreeOf(new Dictionary<Guid, IReadOnlyList<Guid>> { [A] = [X], [B] = [A, X], [C] = [D, B, A, X], [D] = [B, A, X] });
            check(tree[A] is { Parent: null, Depth: 0 } && tree[B].Parent == A && tree[D].Parent == B && tree[C].Parent == D && tree[C].Depth == 3
                && tree[A].Children.SequenceEqual([B]) && !tree.ContainsKey(X), "0138: the hierarchy of authorized areas — an unauthorized root stays out");
            var gap = AiMcpTools.TreeOf(new Dictionary<Guid, IReadOnlyList<Guid>> { [A] = [], [C] = [B, A] });
            check(gap[C].Parent == A && gap[C].Depth == 1 && gap[A].Children.SequenceEqual([C]) && !gap.ContainsKey(B),
                "0138: an unauthorized area in between is skipped, never named");
            check(AiMcpTools.ReadOnlyPermissions.SequenceEqual(["read"]), "0138: every authorized area is read-only");
        }

        {
            /* 2026-10-28 — die Formate der JSON-Importe für Assistenten (ImportFormats.json, aus der App erzeugt). */
            var importFormats = ImportFormats.All;
            string[] formatIds = ["library", "work-with-text", "source-text", "knowledge-base", "knowledge-forms", "scriptorium", "page", "area", "calendar-scheme", "calendar-plan", "registry", "guide-book", "guide-argument", "scheme-fakty", "scheme-zbior", "example-atom",
                /* 2026-10-29 — JSON für jeden Teil */
                "calendar", "masses", "tasks", "bookings", "chat", "contacts", "roles", "lamps", "persons", "workspace-view", "addresses", "learn-progress", "form", "form-entries", "quotes", "text-plan",
                /* 0137 — Wspólnoty */
                "community", "guide-community", "example-community-dk-rejon-13"];
            check(formatIds.All(x => ImportFormats.Find(x) is not null) && ImportFormats.Find(" PAGE ")?.Id == "page" && ImportFormats.Find("nic") is null && ImportFormats.Find(null) is null,
                "import formats: embedded in the program — the Library, Cogita, Scriptorium, pages, areas, calendar, registry, the AI guides and ready schemes");
            check(importFormats.Formats.All(f => f.Parts.Count > 0 && f.Parts.All(p => p.Length > 0) && (f.Parts.Count == 1 || f.Parts.All(p => p.Length <= 24_000)) && f.Where.Length > 0 && f.What.Length > 0),
                "import formats: each says what it is for and where it is imported, long ones in parts of at most 24 000 characters");
            var formatList = AiMcpTools.ListImportFormats();
            var formatPage = AiMcpTools.GetImportFormat("page");
            var formatLast = AiMcpTools.GetImportFormat("page", formatPage.Parts);
            check(formatList.Formats.Count == importFormats.Formats.Count && formatPage.Part == 1 && formatPage.Parts > 1 && formatPage.NextPart == 2 && formatPage.Contents.Any(c => c.Title.StartsWith("\"text\"")) && formatPage.Text.Contains("\"modules\"")
                && formatLast.NextPart is null && formatLast.Contents.Count == 0,
                "MCP get_import_format: the page format part by part — the first with the contents (each module kind and its part), the last without a next part");
            static string Fails(Action run) { try { run(); return "ran"; } catch (ModelContextProtocol.McpException e) { return e.Message.Split(':')[0]; } }
            check(Fails(() => AiMcpTools.GetImportFormat("nie-ma")) == "not_found" && Fails(() => AiMcpTools.GetImportFormat("library", 0)) == "not_found" && Fails(() => AiMcpTools.GetImportFormat("library", AiMcpTools.GetImportFormat("library").Parts + 1)) == "not_found",
                "MCP get_import_format: an unknown format or part says not_found");
            check(AiMcp.Instructions.Contains("list_import_formats") && AiMcp.Instructions.Contains("get_import_format"), "MCP instructions: read the format before preparing an import");
            /* 2026-11-15 — die Seiten der freigegebenen Bereiche: die Worte eines Bausteins, ohne Kennungen, Tags und Bildverweise. */
            check(AiMcp.Instructions.Contains("list_pages") && AiMcp.Instructions.Contains("get_page"), "MCP instructions: pages are read with list_pages and get_page");
            check(AiMcpTools.ReadableOf(System.Text.Json.Nodes.JsonNode.Parse("""
                {"id":"01a16af6-5a94-718f-b8b5-abdb3ab69201","title":"Witamy","text":"<p>Msze &amp; nabożeństwa</p>","image":"page-image:x","color":"#fff","items":[{"label":"Kontakt","href":"https://x.pl"},{"label":"Kontakt"}],"n":3}
                """)!) == "Witamy\nMsze & nabożeństwa\nKontakt",
                "MCP get_page: a module's readable text keeps its words, drops ids, tags, links, images, colours and repeats");
            /* 2026-11-09 — die Weltkarte: ihr Leitfaden über MCP (spec §9, §13 Teil 6). */
            var worldGuide = AiMcpTools.GetImportFormat("guide-world-map");
            var worldGuideText = string.Join("\n", ImportFormats.Find("guide-world-map")!.Parts);
            check(formatList.Formats.Any(f => f.Id == "guide-world-map" && f.Group == "Przewodniki dla AI") && worldGuide.Parts >= 1 && worldGuideText.Contains("\"style\": \"world\"") && worldGuideText.Contains("\"part\": \"up\"") && worldGuideText.Contains("levelsSetup")
                && ImportFormats.Find("guide-stories")!.Parts.Any(p => p.Contains("guide-world-map")) && ImportFormats.Find("guide-schemes")!.Parts.Any(p => p.Contains("\"part\": \"up\"")),
                "MCP get_import_format: the world map guide (places, part blocks, lines, tickets, levels), linked from the stories guide; the schemes guide documents \"part\"");
            /* 2026-11-22 (guide-good-world, I1) — was eine gute Welt ist: zuerst in seiner Gruppe, von den Leitfäden verlinkt, in den Anweisungen genannt. */
            var goodWorld = AiMcpTools.GetImportFormat("guide-good-world");
            var guides = formatList.Formats.Where(f => f.Group == "Przewodniki dla AI").ToList();
            var goodWorldText = string.Join("\n", ImportFormats.Find("guide-good-world")!.Parts);
            check(guides.Count > 0 && guides[0].Id == "guide-good-world" && goodWorld.Part == 1 && goodWorldText.Contains("## 1.13 Checklist") && goodWorldText.Contains("\"attempts\": \"one\"")
                && AiMcp.Instructions.Contains("guide-good-world")
                && new[] { "guide-stories", "guide-world-map", "guide-schemes" }.All(id => ImportFormats.Find(id)!.Parts[0].Contains("guide-good-world"))
                && worldGuideText.Contains("\"levels\": 2"),
                "MCP guide-good-world: first among the guides, read before building a world (instructions), linked at the start of the stories, world map and schemes guides; the world map guide shows the two recommended levels");
            /* 2026-12-26 (Nachtauftrag, Teil 1) — das Erste, was ein Assistent liest, ist richtig: manche Programme schneiden die Anweisungen
               nach rund 4000 Zeichen ab, darum stehen davor der Leitfaden, die vier Bauformen, das eine Mass und der Weg eines Imports. */
            var firstRead = AiMcp.Instructions[..4000];
            check(new[] { "guide-good-world", "FOUR STRUCTURES", "TOWERS hold the knowledge", "PATHS explain", "LABORATORIES let the learner solve", "STORIES tell through several towers", "a story played with a teacher", "ONE MEASURE", "ask the owner first", "\"audience\"", "1.0b", "check_import" }.All(firstRead.Contains),
                "MCP instructions: the four structures, the one measure, how to work and where to read on stand within the first 4000 characters");
            check(!new[] { "one or two explanation slides", "THREE LEVELS", "no choice of roads", "shared towers with separate self-study and teaching paths", "example-story-unit" }.Any(AiMcp.Instructions.Contains)
                && goodWorldText.Contains("## 1.0b What no longer holds (26 December 2026)") && goodWorldText.Contains("## 1.8b Several worlds side by side"),
                "MCP instructions: nothing of the older teaching is left; guide-good-world is the text of 26 December 2026");

            /* 2026-10-30 — get_knowledge_setup: was das Lernen einer Baza wiedzy steuert, als Kurs ohne Einträge. */
            using var setupDoc = JsonDocument.Parse("""
                { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69200", "name": "Bosko",
                  "entries": [ { "id": "01a16af6-5a94-718f-b8b5-abdb3ab69201", "kind": "k1", "kindName": "Okres", "title": "Turyn", "ref": "bosko/turyn", "data": {} } ],
                  "setup": {
                    "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Bosko",
                      "kinds": [ { "ref": "@czas/okres", "name": "Okres" } ],
                      "templates": [ { "ref": "@fakty/t-okres", "name": "Okres → lata", "kinds": ["@czas/okres"], "tests": [ { "of": "this", "weight": 1 } ], "graph": { "nodes": [], "edges": [] } } ],
                      "revisions": [ { "ref": "@fakty/p-ogolne", "name": "Od ogólnego do szczegółu", "graph": { "nodes": [ { "id": "p", "type": "strategy", "config": { "mode": "temporal", "order": "general", "pick": "weighted" } } ], "edges": [] } } ],
                      "views": [ { "ref": "@fakty/w-ogolne", "name": "Od ogólnego do szczegółu", "steps": [ { "type": "filter.when", "config": { "when": [ { "field": "#knowness", "rel": "before" } ] } } ] } ],
                      "settings": [ { "ref": "@ustawienia", "sources": [], "dependencies": [ { "parent": "@bosko/zycie", "child": "@bosko/turyn", "kind": "prerequisite", "impact": 0.5 } ] } ] },
                    "cards": { "total": 7, "questions": 1, "templates": [ { "ref": "@fakty/t-okres", "name": "Okres → lata", "kinds": ["Okres"], "cards": 6, "entries": 6 } ] },
                    "landscapes": [ { "view": "@fakty/w-krajobraz", "name": "Krajobraz", "cells": [ [ -1, 2, "@bosko/turyn", 0 ], [ 1, 2, "@bosko/zycie", 1 ] ], "ground": 14,
                      "areas": [ { "value": "@czas/okres-1", "label": "Młodość", "from": 0, "to": 90, "count": 1 }, { "value": "@czas/okres-2", "label": "Turyn", "from": 90, "to": 180, "count": 1 } ],
                      "regions": [ { "value": "@czas/okres-1", "label": "Młodość", "parent": null, "from": 0, "to": 90, "count": 1 } ] } ],
                    "readers": "members" } }
                """);
            var setupSnap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69200"), "knowledge", setupDoc.RootElement)!;
            setupSnap.AreaName = "Parafia";
            var whole = AiMcpTools.SetupOf(setupSnap, null, 0);
            check(whole.Complete && whole.Document["format"]?.GetValue<string>() == "recreatio.cogita.course" && whole.Document["entities"] is null
                && whole.Document["revisions"]?[0]?["graph"]?["nodes"]?[0]?["config"]?["order"]?.GetValue<string>() == "general"
                && whole.Cards?["templates"]?[0]?["cards"]?.GetValue<int>() == 6 && whole.Readers == "Czytają ją członkowie obszaru „Parafia” (i ci, którym dali link albo miejsce)."
                && whole.Sections.Any(x => x.Name == "views" && x.Items == 1) && whole.Note.Contains("No learner progress"),
                "MCP get_knowledge_setup: the course without entries (templates, revisions with all settings, views, settings), cards per template, who reads");
            /* 2026-11-03 (H) — die feste Karte jedes Krajobraz: im Ganzen dabei, auch als eigener Abschnitt; nie Höhen. */
            check(whole.Landscapes?.Count == 1 && whole.Landscapes[0]?["cells"]?.AsArray().Count == 2 && whole.Sections.Any(x => x.Name == "landscapes" && x.Items == 1)
                && whole.Document["landscapes"] is null && whole.Note.Contains("Landscapes =") && whole.Note.Contains("45 s"),
                "MCP get_knowledge_setup: the fixed map of every landscape view (cells, areas, regions), and the snapshot rule in the note");
            var onlyMaps = AiMcpTools.SetupOf(setupSnap, "krajobrazy", 0);
            check(onlyMaps.Section == "landscapes" && onlyMaps.Landscapes?.Count == 1 && onlyMaps.Document["landscapes"] is null && onlyMaps.Document["views"] is null && onlyMaps.NextOffset is null,
                "MCP get_knowledge_setup: the landscapes as their own section (Polish name too)");
            var onlyViews = AiMcpTools.SetupOf(setupSnap, "Widoki", 0);
            check(onlyViews.Section == "views" && onlyViews.Document["views"]?.AsArray().Count == 1 && onlyViews.Document["templates"] is null && onlyViews.Cards is null && onlyViews.NextOffset is null,
                "MCP get_knowledge_setup: one section by its Polish name");
            var later = AiMcpTools.SetupOf(setupSnap, "views", 1);
            check(later.Document["views"]?.AsArray().Count == 0 && !later.Complete && Fails(() => AiMcpTools.SetupOf(setupSnap, "postępy", 0)) == "not_found",
                "MCP get_knowledge_setup: paging past the end is empty; there is no section for progress");
            check(setupSnap.Items[0].Ref == "bosko/turyn" && setupSnap.Items[0].Id == "01a16af6-5a94-718f-b8b5-abdb3ab69201",
                "a knowledge entry keeps its lasting name from an import (ref)");
            /* 2026-11-03 — ein Odpis, der älter ist als die letzte Änderung, sagt es zuerst. */
            check(whole.SnapshotCurrent && !whole.Note.StartsWith("STALE"), "MCP get_knowledge_setup: a current snapshot says nothing about its age");
            setupSnap.Current = false;
            setupSnap.ChangedAt = "2026-11-03T09:00:00.0000000+00:00";
            var staleSetup = AiMcpTools.SetupOf(setupSnap, null, 0);
            check(!staleSetup.SnapshotCurrent && staleSetup.ChangedAt == setupSnap.ChangedAt && staleSetup.Note.StartsWith("STALE SNAPSHOT") && staleSetup.Note.Contains(setupSnap.ChangedAt),
                "MCP get_knowledge_setup: a snapshot older than the last change says so first, with when the base changed");
            setupSnap.Current = true;
            /* 2026-11-22 (A5) — die Tags der Welt: im Ganzen dabei, als eigener Abschnitt (auch polnisch), nie im Dokument; die Werkzeugbeschreibung sagt „erst lesen". */
            using var tagDoc = JsonDocument.Parse("""
                { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69200", "name": "Fizyka", "entries": [],
                  "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Fizyka", "views": [] },
                    "tags": [ { "ref": "@tag/mechanika", "name": "Mechanika", "parents": [], "level": 0, "towers": 0, "towersBelow": 3 },
                              { "ref": "@tag/energia", "name": "Energia", "parents": [], "level": 0, "towers": 1, "towersBelow": 3 },
                              { "ref": "@tag/energia-mech", "name": "Energia mechaniczna", "parents": ["@tag/mechanika", "@tag/energia"], "level": 1, "towers": 2, "towersBelow": 2, "knowness": 0.4 } ] } }
                """);
            var tagSnap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69200"), "knowledge", tagDoc.RootElement)!;
            var tagWhole = AiMcpTools.SetupOf(tagSnap, null, 0);
            var tagOnly = AiMcpTools.SetupOf(tagSnap, "tagi", 0);
            check(tagWhole.Complete && tagWhole.Tags?.Count == 3 && tagWhole.Tags[2]?["parents"]?.AsArray().Count == 2 && tagWhole.Tags[2]?["knowness"] is null
                && tagWhole.Sections.Any(x => x.Name == "tags" && x.Items == 3) && tagWhole.Document["tags"] is null && tagWhole.Note.Contains("Tags =")
                && tagOnly.Section == "tags" && tagOnly.Tags?.Count == 3 && tagOnly.Document["tags"] is null && tagOnly.Document["views"] is null
                && whole.Tags is null,
                "MCP get_knowledge_setup: the world's tags (ref, name, several parents, level, towers, towers below) whole and as section \"tags\"/\"tagi\"; learner data scrubbed; none without tags");
            var setupTool = typeof(AiMcpTools).GetMethod(nameof(AiMcpTools.GetKnowledgeSetup))!.GetCustomAttributes(typeof(System.ComponentModel.DescriptionAttribute), false).Cast<System.ComponentModel.DescriptionAttribute>().First().Description;
            check(setupTool.Contains("BEFORE tagging") && AiMcp.Instructions.Contains("\"tag\": \"up\""), "MCP get_knowledge_setup: the tool description and the instructions say to read the tag list before tagging");
            /* 2026-12-11 (Schichten, P6) — guide-layers und example-layers; die Abschnitte media/episodes/worksheets/classSessions (auch polnisch)
               mit cards.scopes: welche Fragen an welchen Odcinek / Arkusz / Zajęcia gebunden sind. */
            var layersGuide = string.Join("\n", ImportFormats.Find("guide-layers")!.Parts);
            check(new[] { "Jednostka opowieści", "Część opowieści", "Linia (opowieść)", "## 8. Migrating an existing world", "layer.boundNoBase", "layer.otherOwner" }.All(layersGuide.Contains)
                && AiMcp.Instructions.Contains("guide-layers"),
                "MCP guide-layers: the layers, the knowledge model and the migration of the three story kinds; named in the instructions");
            using (var layersExample = JsonDocument.Parse(string.Join("", ImportFormats.Find("example-layers")!.Parts)))
                check(layersExample.RootElement.GetProperty("episodes").GetArrayLength() == 3 && layersExample.RootElement.GetProperty("worksheets").GetArrayLength() == 1
                    && !layersExample.RootElement.TryGetProperty("classSessions", out _) && layersExample.RootElement.GetProperty("media").GetArrayLength() == 3
                    && layersExample.RootElement.GetProperty("flows").EnumerateArray().Any(x => x.TryGetProperty("use", out var use) && use.GetString() == "lesson"),
                    "MCP example-layers: one whole course with media, episodes, a worksheet and a lesson as a story with a teacher (no class session)");
            using var layerDoc = JsonDocument.Parse("""
                { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69200", "name": "Fizyka", "entries": [],
                  "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Fizyka", "views": [],
                      "media": [ { "ref": "@w/m/1", "name": "Nagranie", "type": "audio", "duration": 84 } ],
                      "episodes": [ { "ref": "@w/ep/iss", "name": "ISS", "kind": "audio", "segments": [] }, { "ref": "@w/ep/b", "name": "B", "kind": "audio", "segments": [] } ],
                      "worksheets": [ { "ref": "@w/ark/iss", "name": "Arkusz", "phases": [] } ],
                      "classSessions": [ { "ref": "@w/zaj/iss", "name": "Zajęcia", "items": [] } ] },
                    "cards": { "total": 3, "questions": 3, "templates": [],
                      "scopes": { "counts": { "base": 1, "narrative": 2 }, "owners": [ { "owner": "@w/ep/iss", "kind": "episode", "scope": "narrative", "name": "ISS", "questions": ["@w/q/a", "@w/q/b"] } ] } } } }
                """);
            var layerSnap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69200"), "knowledge", layerDoc.RootElement)!;
            var layerWhole = AiMcpTools.SetupOf(layerSnap, null, 0);
            var episodesOnly = AiMcpTools.SetupOf(layerSnap, "odcinki", 0);
            var episodesLater = AiMcpTools.SetupOf(layerSnap, "episodes", 1);
            check(layerWhole.Complete && layerWhole.Document["episodes"]?.AsArray().Count == 2 && layerWhole.Cards?["scopes"]?["owners"]?[0]?["questions"]?.AsArray().Count == 2
                && new[] { "media", "episodes", "worksheets", "classSessions" }.All(n => layerWhole.Sections.Any(x => x.Name == n))
                && episodesOnly.Section == "episodes" && episodesOnly.Document["episodes"]?.AsArray().Count == 2 && episodesOnly.Document["worksheets"] is null
                && episodesOnly.Cards?["scopes"]?["counts"]?["narrative"]?.GetValue<int>() == 2 && episodesOnly.Cards?["templates"] is null
                && AiMcpTools.SetupOf(layerSnap, "arkusze", 0).Section == "worksheets" && AiMcpTools.SetupOf(layerSnap, "zajecia", 0).Section == "classSessions" && AiMcpTools.SetupOf(layerSnap, "nagrania", 0).Section == "media"
                && episodesLater.Document["episodes"]?.AsArray().Count == 1,
                "MCP get_knowledge_setup: media, episodes, worksheets and class sessions as sections (Polish names too, paged), with cards.scopes — which questions are bound to which owner");
            /* 2026-12-13 (Geschichten, P5) — ein Odcinek auf einem Ablauf: "flow" am Odcinek, "use": "episode" am Ablauf, cards.episodeMedia
               ganz, mit den Abschnitten der Schichten und mit „flows" (dort ohne scopes); „templates" behält alle cards. */
            using var storyDoc = JsonDocument.Parse("""
                { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69200", "name": "Sowa", "entries": [],
                  "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Sowa", "views": [],
                      "flows": [ { "ref": "@sowa/f/opowiesc", "name": "Sowa z rysą", "use": "episode", "graph": { "nodes": [], "edges": [] } } ],
                      "episodes": [ { "ref": "@sowa/ep", "name": "Sowa z rysą", "kind": "story", "flow": "@sowa/f/opowiesc", "checkpoints": [ { "id": "c1", "after": "jaskinia-koniec" } ] } ] },
                    "cards": { "total": 1, "questions": 1, "templates": [],
                      "scopes": { "counts": { "base": 1, "narrative": 1 }, "owners": [ { "owner": "@sowa/ep", "kind": "episode", "scope": "narrative", "name": "Sowa z rysą", "questions": ["@sowa/q/a"] } ] },
                      "episodeMedia": [ { "episode": "@sowa/ep", "name": "Sowa z rysą", "kind": "story", "flow": "@sowa/f/opowiesc", "longFile": null, "steps": 40, "withAudio": 2, "withoutAudio": 38, "withSync": 2, "syncCoverage": 1, "duration": 21.5, "images": 12 } ] } } }
                """);
            var storySnap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69200"), "knowledge", storyDoc.RootElement)!;
            var storyWhole = AiMcpTools.SetupOf(storySnap, null, 0);
            var storyEpisodes = AiMcpTools.SetupOf(storySnap, "odcinki", 0);
            var storyFlows = AiMcpTools.SetupOf(storySnap, "przebiegi", 0);
            var storyTemplates = AiMcpTools.SetupOf(storySnap, "templates", 0);
            var setupDescription = typeof(AiMcpTools).GetMethod(nameof(AiMcpTools.GetKnowledgeSetup))!.GetCustomAttributes(typeof(System.ComponentModel.DescriptionAttribute), false).Cast<System.ComponentModel.DescriptionAttribute>().First().Description;
            check(storyWhole.Document["episodes"]?[0]?["flow"]?.GetValue<string>() == "@sowa/f/opowiesc" && storyWhole.Document["flows"]?[0]?["use"]?.GetValue<string>() == "episode"
                && storyWhole.Cards?["episodeMedia"]?[0]?["withAudio"]?.GetValue<int>() == 2
                && storyEpisodes.Cards?["episodeMedia"]?[0]?["syncCoverage"]?.GetValue<double>() == 1 && storyEpisodes.Cards?["scopes"] is not null && storyEpisodes.Cards?["templates"] is null
                && storyFlows.Cards?["episodeMedia"]?[0]?["episode"]?.GetValue<string>() == "@sowa/ep" && storyFlows.Cards?["scopes"] is null
                && storyTemplates.Cards?["episodeMedia"] is not null && storyTemplates.Cards?["templates"] is not null
                && AiMcpTools.SetupOf(layerSnap, "przebiegi", 0).Cards is null
                && setupDescription.Contains("cards.episodeMedia") && setupDescription.Contains("\"use\": \"episode\"")
                && AiMcp.Instructions.Contains("example-story") && AiMcp.Instructions.Contains("guide-stories part 12") && AiMcp.Instructions.Contains("example-story-page"),
                "MCP get_knowledge_setup: an episode shows its flow, the flow \"use\": \"episode\", cards.episodeMedia (whole, with episodes/media and with flows); descriptions and instructions name episode flows, guide-stories part 12, example-story");
            /* 2026-12-13 (Arbeitsräume, documentation/cogita-workspaces P4) — ein Arkusz als Arbeitsraum: der Abschnitt "worksheets" gibt die neuen
               Schlüssel so, wie sie gespeichert sind; Anweisungen und Beschreibungen nennen guide-workspaces, example-workspace und die Codes workspace.*.
               Seit P7 (ImportFormats.json neu geschrieben) muss der Leitfaden mit Teil 10 und example-workspace darin stehen. */
            using var wsDoc = JsonDocument.Parse("""
                { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69200", "name": "Chemia", "entries": [],
                  "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Chemia", "views": [],
                      "worksheets": [ { "ref": "@lab/ws", "name": "Titration", "brief": { "role": "Lab analyst", "objective": "Find c." },
                        "resources": [ { "id": "r-table", "name": "Readings", "kind": "dataset", "table": { "columns": ["V"], "rows": [[12.5]] }, "needs": ["t-vol"] } ],
                        "methods": [ { "id": "m-titr", "name": "Titration", "towers": ["@lab/t/acids"] } ],
                        "findings": [ { "id": "f-v", "name": "Volume", "type": "number", "task": "t-vol", "question": "@lab/q/v" } ],
                        "phases": [ { "id": "p1", "name": "Lab", "tasks": [ { "id": "t-vol", "title": "Burette" }, { "id": "t-conc", "title": "c", "needs": ["f-v"], "uses": ["r-table"] } ] } ],
                        "deliverable": { "title": "Report", "findings": ["f-v"], "write": true } } ] } } }
                """);
            var wsSnap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69200"), "knowledge", wsDoc.RootElement)!;
            var wsSection = AiMcpTools.SetupOf(wsSnap, "arkusze", 0);
            var wsSheet = wsSection.Document["worksheets"]?[0];
            var worldChecksTool = typeof(AiMcpTools).GetMethod(nameof(AiMcpTools.GetWorldChecks))!.GetCustomAttributes(typeof(System.ComponentModel.DescriptionAttribute), false).Cast<System.ComponentModel.DescriptionAttribute>().First().Description;
            var wsGuide = ImportFormats.Find("guide-workspaces");
            check(wsSection.Section == "worksheets" && wsSheet?["brief"]?["role"]?.GetValue<string>() == "Lab analyst" && wsSheet?["resources"]?[0]?["needs"]?[0]?.GetValue<string>() == "t-vol"
                && wsSheet?["findings"]?[0]?["task"]?.GetValue<string>() == "t-vol" && wsSheet?["phases"]?[0]?["tasks"]?[1]?["needs"]?[0]?.GetValue<string>() == "f-v"
                && wsSheet?["deliverable"]?["write"]?.GetValue<bool>() == true && wsSheet?["methods"]?[0]?["towers"]?[0]?.GetValue<string>() == "@lab/t/acids"
                && AiMcp.Instructions.Contains("guide-workspaces") && AiMcp.Instructions.Contains("example-workspace") && AiMcp.Instructions.Contains("WORKSPACES with a problem to solve")
                && setupDescription.Contains("guide-workspaces") && setupDescription.Contains("deliverable")
                && worldChecksTool.Contains("workspace.* codes") && worldChecksTool.Contains("laboratory.noCheck") && worldChecksTool.Contains("guide-workspaces")
                && wsGuide is not null && string.Join("\n", wsGuide.Parts).Contains("## 10. Four disciplines, one architecture") && ImportFormats.Find("example-workspace") is not null,
                "MCP workspaces: get_knowledge_setup keeps brief, resources, methods, findings, needs and the deliverable of a worksheet; instructions and descriptions name guide-workspaces, example-workspace and workspace.*");
            using var oldBase = JsonDocument.Parse("""{ "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69200", "name": "Stara", "entries": [] }""");
            check(Fails(() => AiMcpTools.SetupOf(AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69200"), "knowledge", oldBase.RootElement)!, null, 0)) == "not_ready"
                && AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69200"), "books", setupDoc.RootElement)!.Setup.ValueKind == JsonValueKind.Undefined,
                "MCP get_knowledge_setup: a snapshot from before says not_ready; only a knowledge base carries a setup");
            /* 2026-11-20 — get_feedback: die Rückmeldungen aus der Abschrift, offen zuerst, gefiltert nach Stand und Art. */
            using var fbDoc = JsonDocument.Parse("""
                { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69200", "name": "Bosko", "entries": [],
                  "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Bosko" },
                    "feedback": [
                      { "id": "f1", "state": "open", "category": "language", "means": "language problem", "target": { "kind": "question", "entity": "@bosko/q1", "card": "k1", "shownAs": "Kiedy?" }, "text": "Literówka: „Turin”", "at": "2026-11-20T10:00:00Z", "knowness": 0.5 },
                      { "id": "f2", "state": "done", "category": "good", "means": "works well", "target": { "kind": "slide", "entity": "@bosko/s1", "shownAs": "Becchi" }, "text": "", "at": "2026-11-19T10:00:00Z" } ] } }
                """);
            var fbSnap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69200"), "knowledge", fbDoc.RootElement)!;
            var fbOpen = AiMcpTools.FeedbackOf([fbSnap]);
            var fbAll = AiMcpTools.FeedbackOf([fbSnap], "all");
            var fbGood = AiMcpTools.FeedbackOf([fbSnap], "all", "good");
            check(fbOpen.Total == 1 && fbOpen.Collections[0].Open == 1 && fbOpen.Collections[0].Done == 1 && fbOpen.Collections[0].Items[0]!["target"]!["entity"]!.GetValue<string>() == "@bosko/q1"
                && fbOpen.Collections[0].Items[0]!["knowness"] is null && fbAll.Total == 2 && fbGood.Total == 1 && fbGood.Collections[0].Items[0]!["id"]!.GetValue<string>() == "f2",
                "MCP get_feedback: open feedback by default with its target's lasting names; all or one category on request; learner data scrubbed");
            var big = new System.Text.StringBuilder("""{ "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69200", "name": "Duża", "entries": [], "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Duża", "settings": [ {} ], "views": [""");
            for (var i = 0; i < 40; i++) big.Append(i == 0 ? "" : ",").Append($$"""{ "ref": "@w{{i}}", "name": "{{new string('x', 3000)}}" }""");
            big.Append("] } } }");
            using var bigDoc = JsonDocument.Parse(big.ToString());
            var bigSnap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69200"), "knowledge", bigDoc.RootElement)!;
            var bigOverview = AiMcpTools.SetupOf(bigSnap, null, 0);
            var bigFirst = AiMcpTools.SetupOf(bigSnap, "views", 0);
            var pages = new List<AiMcpTools.KnowledgeSetupResult> { bigFirst };
            while (pages[^1].NextOffset is int next && pages.Count < 10) pages.Add(AiMcpTools.SetupOf(bigSnap, "views", next));
            check(!bigOverview.Complete && bigOverview.Document["views"] is null && bigOverview.Document["settings"] is not null && bigOverview.Note.Contains("per section")
                && (bigFirst.NextOffset ?? 0) > 0 && (bigFirst.NextOffset ?? 99) < 40 && bigFirst.Document.ToJsonString().Length <= AiMcpTools.SetupBudget + 4000
                && pages.Count is > 1 and < 10 && pages.All(x => x.Document.ToJsonString().Length <= AiMcpTools.SetupBudget + 4000)
                && pages.Sum(x => x.Document["views"]!.AsArray().Count) == 40 && pages.SelectMany(x => x.Document["views"]!.AsArray()).Select(v => v!["ref"]!.GetValue<string>()).Distinct().Count() == 40,
                "MCP get_knowledge_setup: a large base — an overview, then a section in pieces with nextOffset");
            check(AiMcp.Instructions.Contains("get_knowledge_setup"), "MCP instructions: name get_knowledge_setup");
            /* 2026-11-05 (Prompt 23, D6/D7) — die bleibenden Namen neben den Kennungen in den Daten (Werte, Listen, Verweise mit Stelle). */
            {
                using var namesDoc = JsonDocument.Parse("""{ "about": ["0190aaaa-1111-7000-8000-000000000001", "0190aaaa-1111-7000-8000-000000000009"], "explain": [{ "value": "0190aaaa-1111-7000-8000-000000000002", "locator": "s. 3" }], "prompt": "Wer ist 0190aaaa?", "n": 3 }""");
                var named = AiMcpTools.NamesIn(namesDoc.RootElement, id => id.EndsWith("0001") ? "@bosko/t/dom" : id.EndsWith("0002") ? "@bosko/slajd/s1" : null);
                check(named.Count == 2 && named["0190aaaa-1111-7000-8000-000000000001"] == "@bosko/t/dom" && named["0190aaaa-1111-7000-8000-000000000002"] == "@bosko/slajd/s1",
                    "MCP: names — each id in an entry's data with its lasting name, unnamed ids and prose left out");
                check(AiMcp.Instructions.Contains("includeData") && AiMcp.Instructions.Contains("@name"), "MCP instructions: read many entries in full with includeData, lasting names");
            }
            var leaky = System.Text.Json.Nodes.JsonNode.Parse("""
                { "settings": [ { "ref": "@s", "sources": [], "storageAreaId": "x", "progress": { "a": 1 } } ],
                  "revisions": [ { "ref": "@r", "marks": [ { "correctness": 1 } ], "graph": { "nodes": [ { "config": { "knowness": 0.7, "order": "general" } } ] } } ],
                  "forms": [ { "graph": { "nodes": [ { "config": { "fields": { "answers": { "show": true }, "tresc": { "learners": 2 } } } } ] } } ],
                  "views": [ { "columns": ["#knowness", "#due"] } ] }
                """)!;
            AiMcpTools.Scrub(leaky);
            var leakText = leaky.ToJsonString();
            check(!leakText.Contains("progress") && !leakText.Contains("storageAreaId") && !leakText.Contains("marks") && !leakText.Contains("correctness") && !leakText.Contains("\"knowness\"") && !leakText.Contains("learners")
                && leakText.Contains("\"order\":\"general\"") && leakText.Contains("\"answers\":{\"show\":true}") && leakText.Contains("#knowness"),
                "MCP get_knowledge_setup: nothing of a learner even if a snapshot carried it; settings only with their structure; a form field named „answers” and the column #knowness stay");
        }

        /* 2026-10-24 — vollständige Texte in der Abschrift: lesen, eine Stelle finden, suchen. */
        var textSnap = """
            { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab6918c", "name": "Pismo", "entries": [],
              "texts": [ { "id": "T1", "work": "W1", "workTitle": "Biblia Tysiąclecia", "workKey": "bt", "scheme": "bible",
                "parts": [ { "key": "J", "label": "Ewangelia według św. Jana", "order": 43, "first": "J 21", "last": "J 21,17", "pages": [100, 101],
                  "blocks": [
                    { "type": "heading", "level": 1, "loc": "J 21", "at": "J 21", "text": "Rozdział 21" },
                    { "type": "heading", "level": 2, "at": "J 21", "text": "Jezus nad jeziorem" },
                    { "type": "paragraph", "loc": "J 21,15", "at": "J 21,15", "pages": [100, 100], "text": "Szymonie, synu Jana, czy miłujesz Mnie?" },
                    { "type": "paragraph", "loc": "J 21,16", "at": "J 21,16", "pages": [100, 101], "text": "I drugi raz [s. 101] powiedział do niego." },
                    { "type": "paragraph", "loc": "J 21,17", "at": "J 21,17", "pages": [101, 101], "text": "Po raz trzeci: czy kochasz Mnie?" }
                  ] } ] } ] }
            """;
        using (var textDoc = JsonDocument.Parse(textSnap))
        {
            var tsnap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab6918c"), "books", textDoc.RootElement)!;
            var text = tsnap.Texts.Single();
            var part = text.Parts.Single();
            check(text.Id == "t1" && text.Work == "w1" && text.WorkTitle == "Biblia Tysiąclecia" && part.Blocks.Count == 5 && part.Pages is [100, 101] && part.Blocks[3].PageTo == 101,
                "texts: a snapshot's full texts are read with work, parts, places and pages");
            check(AiAccess.Locate(part, "J 21,16", "bible") == (3, 3) && AiAccess.Locate(part, "j 21:16", "bible") == (3, 3) && AiAccess.Locate(part, "J 21", "bible") == (0, 4),
                "texts: a verse, written any way; a chapter is the whole unit (its headings too)");
            check(AiAccess.Locate(part, "J 21,15-16", "bible") == (2, 3) && AiAccess.Locate(part, "J 21,15–J 21,17", "bible") == (2, 4) && AiAccess.Locate(part, "J", "bible") == (0, 4),
                "texts: ranges (the end as a number or a place) and a whole book");
            check(AiAccess.Locate(part, "s. 101", "bible") == (3, 4) && AiAccess.Locate(part, "J 20,1", "bible") is null && AiAccess.Locate(part, "J 2", "bible") is null,
                "texts: pages; a place that is not there is not guessed (J 2 is not J 21)");
            /* 2026-10-27 — Seiten in Serien, für jedes Buch: dieselben Zahlen wie in der App (locations.ts readPage, seriesIndex; app-library-check prüft dieselben Werte). */
            check(AiAccess.PageValue("45") == 45 && AiAccess.PageValue("xii") == -9_988 && AiAccess.PageValue("12*") == 618_500_012 && AiAccess.PageValue("A12") == 1_430_200_012
                && AiAccess.SeriesIndex("#*") == 6185 && AiAccess.SeriesIndex("A#") == 14302 && AiAccess.PageValue("3’’") == AiAccess.PageValue("3''") && AiAccess.PageValue("abc") is null && AiAccess.PageValue("12a") is null,
                "texts: a printed page as a number — plain as it is, roman before 1, every other series in the band of its pattern, the same numbers as the app");
            check(AiAccess.PageWord(618_500_012) == "12*" && AiAccess.PageWord(AiAccess.PageValue("(7)")!.Value) == "(7)" && AiAccess.PageWord(AiAccess.PageValue("[7]")!.Value) == "[7]"
                && AiAccess.PageWord(AiAccess.PageValue("†3")!.Value) == "†3" && AiAccess.PageWord(AiAccess.PageValue("iv*")!.Value) == "iv*" && AiAccess.PageWord(-9_988) == "xii",
                "texts: pages of any series written back as printed (12*, (7), [7], †3, iv*, xii)");
            /* 2026-12-08 — „8”", „8"", „8″" und „8''" sind EINE Serie (Doppelstrich), getrennt von 8, (8), [8], 8*, 8' (app-source-text-check rechnet dasselbe). */
            check(AiAccess.PageValue("8”") == 818_500_008 && AiAccess.PageValue("8''") == 818_500_008 && AiAccess.PageValue("8\"") == AiAccess.PageValue("8''") && AiAccess.PageValue("8″") == AiAccess.PageValue("8''")
                && new[] { "8", "(8)", "[8]", "8*", "8'", "8''", "A8", "8**" }.Select(AiAccess.PageValue).Distinct().Count() == 8 && AiAccess.PageValue("„8”") is null
                && AiAccess.PageWord(AiAccess.PageValue("8”")!.Value) == "8''",
                "texts: a closing typographic quote after a page number is the double prime — never plain page 8; quoted „8” is no page");
            AiAccess.RememberSeries(["Q#"]);
            check(AiAccess.PageWord(AiAccess.SeriesIndex("Q#") * 100_000 + 5) == "Q5", "texts: a series named by the snapshot (pageSeries) is written back before any of its pages was read");
            var missal = new AiAccess.TextPart { Key = "wstep", Label = "Wstęp", Order = 0, Pages = [618_500_012, 618_500_013] };
            missal.Blocks.Add(new AiAccess.TextBlock { Index = 0, Type = "paragraph", PageFrom = 618_500_012, PageTo = 618_500_012, Text = "a" });
            missal.Blocks.Add(new AiAccess.TextBlock { Index = 1, Type = "paragraph", PageFrom = 618_500_013, PageTo = 618_500_013, Text = "b" });
            missal.Blocks.Add(new AiAccess.TextBlock { Index = 2, Type = "paragraph", PageFrom = 13, PageTo = 13, Text = "c" });
            missal.Blocks.Add(new AiAccess.TextBlock { Index = 3, Type = "paragraph", PageFrom = 1_430_200_013, PageTo = 1_430_200_013, Text = "d" });
            check(AiAccess.Locate(missal, "s. 13*", "pages") == (1, 1) && AiAccess.Locate(missal, "s. 12*–13*", "pages") == (0, 1) && AiAccess.Locate(missal, "s. 13", "pages") == (2, 2) && AiAccess.Locate(missal, "s. A13", "pages") == (3, 3),
                "texts: a page of a series is found by its marks; 13* and A13 are not 13");
            check(AiAccess.PlaceMatches("2.0121", "2.01", "decimal") && AiAccess.PlaceMatches("I, q. 2, a. 3, ad 1", "I, q. 2, a. 3", "aquinas") && AiAccess.PlaceMatches("nr 24 § 1", "nr 24", "numbered") && !AiAccess.PlaceMatches("§ 430", "§ 43", "sections"),
                "texts: units in every scheme — decimal comments, Aquinas articles, paragraphs of a number; § 430 is not § 43");
            var hitsT = AiAccess.SearchTexts(tsnap.Texts, "milujesz mnie");
            check(hitsT.Count == 1 && hitsT[0].Block.Index == 2 && AiAccess.SearchTexts(tsnap.Texts, "Mnie").Count == 2, "texts: search without Polish letters finds the block");
            check(AiAccess.RenderBlocks(part.Blocks.Take(3)).StartsWith("## [J 21] Rozdział 21") && AiAccess.RenderBlocks(part.Blocks.Skip(2).Take(1)) == "[J 21,15] Szymonie, synu Jana, czy miłujesz Mnie?",
                "texts: rendered with headings and each block's own place");
        }

        /* 2026-11-01 — ein Lehrbuch: Aussagen (labels, end, within), Wzory als LaTeX, die Zeile für die Suche (search). */
        var mathSnap = """
            { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab6918d", "name": "Podręczniki", "entries": [],
              "texts": [ { "id": "T2", "work": "W2", "workTitle": "Algebra", "scheme": "pages",
                "parts": [ { "key": "rozdz-3", "label": "Rozdział 3", "order": 3, "pages": [57, 58],
                  "blocks": [
                    { "type": "page", "pages": [57, 57], "text": "[s. 57]" },
                    { "type": "statement", "pages": [57, 57], "text": "Definicja 3.1 (iloczyn macierzy).", "labels": ["Definicja 3.1"], "end": 2, "within": ["definition"] },
                    { "type": "paragraph", "pages": [57, 57], "text": "Iloczyn: $$(AB)_{ik} = \\sum_{j} a_{ij} b_{jk}. \\tag{3.1}$$", "labels": ["(3.1)"], "within": ["definition"], "search": "(AB)ᵢₖ = ∑ⱼ aᵢⱼ bⱼₖ. (3.1)" },
                    { "type": "statement", "pages": [57, 57], "text": "Twierdzenie 3.2 (Cauchy'ego).", "labels": ["Twierdzenie 3.2"], "end": 6, "within": ["theorem"] },
                    { "type": "paragraph", "pages": [57, 58], "text": "Zachodzi $\\det(AB) = \\det A \\det B$ [s. 58].", "within": ["theorem"], "search": "det(AB) = det A det B" },
                    { "type": "statement", "pages": [58, 58], "text": "Dowód.", "end": 6, "within": ["theorem", "proof"] },
                    { "type": "paragraph", "pages": [58, 58], "text": "Z (3.1) wynika teza.", "within": ["theorem", "proof"] },
                    { "type": "paragraph", "pages": [58, 58], "text": "Dalej: koszt 5\\$." }
                  ] } ] } ] }
            """;
        using (var mathDoc = JsonDocument.Parse(mathSnap))
        {
            var msnap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab6918d"), "books", mathDoc.RootElement)!;
            var book = msnap.Texts.Single().Parts.Single();
            check(book.Blocks[3].Labels.SequenceEqual(["Twierdzenie 3.2"]) && book.Blocks[3].End == 6 && book.Blocks[5].Within.SequenceEqual(["theorem", "proof"]) && book.Blocks[2].Search!.Contains('∑'),
                "texts (2026-11-01): labels, the end of a statement, where a block stands and the search line are read");
            check(AiAccess.Locate(book, "Twierdzenie 3.2", "pages") == (3, 6) && AiAccess.Locate(book, "twierdzenie  3.2", "pages") == (3, 6) && AiAccess.Locate(book, "Definicja 3.1", "pages") == (1, 2),
                "texts: a statement by its label as printed — the whole statement with its proof");
            check(AiAccess.Locate(book, "(3.1)", "pages") == (2, 2) && AiAccess.Locate(book, "3.1", "pages") == (2, 2) && AiAccess.Locate(book, "Twierdzenie 9.9", "pages") is null && AiAccess.Locate(book, "s. 58", "pages") == (4, 7),
                "texts: an equation by its number, with or without brackets; a label that is not there is not guessed; pages still work");
            var rendered = AiAccess.RenderBlocks(book.Blocks.Skip(3).Take(4));
            check(rendered.StartsWith("> **Twierdzenie 3.2 (Cauchy'ego).**") && rendered.Contains("> Zachodzi $\\det(AB) = \\det A \\det B$") && rendered.Contains("> > **Dowód.**") && rendered.Contains("> > Z (3.1) wynika teza."),
                "texts: a statement and its proof as quotes (deeper: deeper), its head in bold, formulas as LaTeX");
            check(AiAccess.SearchTexts(msnap.Texts, "∑").Single().Block.Index == 2 && AiAccess.SearchTexts(msnap.Texts, "\\det").Count == 1 && AiAccess.SearchTexts(msnap.Texts, "Cauchy").Count == 1,
                "texts: a formula is found by its symbol (search line) and by its LaTeX");
        }

        Worlds(check);

        /* Entpacken mit Obergrenze. */
        var packed = Gzip(new byte[1_000_000]);
        check(AiAccess.Gunzip(Gzip("{\"v\":1}"u8.ToArray())).Length == 7 && Fails(() => AiAccess.Gunzip(packed, 10_000)), "unpacking stops at its limit (no gzip bomb)");
    }

    /// <summary>
    /// 2026-11-05 (Prompt 24) — VERWEISE IN ANDERE BAZY WIEDZY im MCP: „Fizyka" verweist auf „Historia" (geteilt), „Chemia" (nicht
    /// geteilt) und „sztuka" (unbekannt); „Historia" nennt keine „worlds" und findet „Fizyka" über deren eigenen Namen.
    /// </summary>
    private static void Worlds(Action<bool, string> check)
    {
        const string fiz = "01a16af6-5a94-718f-b8b5-abdb3ab69300", his = "01a16af6-5a94-718f-b8b5-abdb3ab69400", che = "01a16af6-5a94-718f-b8b5-abdb3ab69500";
        const string newton = "01a16af6-5a94-718f-b8b5-abdb3ab69301", praw = "01a16af6-5a94-718f-b8b5-abdb3ab69302", rew = "01a16af6-5a94-718f-b8b5-abdb3ab69401", maria = "01a16af6-5a94-718f-b8b5-abdb3ab69402";
        using var a = JsonDocument.Parse($$"""
            { "v": 1, "library": "{{fiz}}", "name": "Fizyka",
              "entries": [
                { "id": "{{newton}}", "kind": "topic", "kindName": "Temat", "title": "Prawa Newtona", "ref": "fizyka/newton",
                  "data": { "nazwa": "Prawa Newtona", "w-innych-swiatach": ["@@historia:@historia/rewolucja", "@@historia:@historia/f/rewolucja", "@@chemia:@chemia/atom"],
                            "tekst": "Newton żył w czasach [[Chwalebnej Rewolucji|@@historia:@historia/rewolucja]]; zob. też [[spór|@@historia:@historia/nie-ma]] i [[obraz|@@sztuka:@sztuka/obraz]], a w tej bazie [[pęd|@fizyka/ped]].",
                            "dalej": "{{praw}}" } },
                { "id": "{{praw}}", "kind": "topic", "kindName": "Temat", "title": "Pęd", "ref": "fizyka/ped", "data": {} } ],
              "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Fizyka",
                "settings": [ { "ref": "@ustawienia", "handle": "fizyka", "language": "pl",
                  "worlds": [ { "id": "{{his}}", "handle": "historia", "name": "Historia (stara nazwa)" }, { "id": "{{che}}", "handle": "chemia", "name": "Chemia" } ] } ] } } }
            """);
        using var b = JsonDocument.Parse($$"""
            { "v": 1, "library": "{{his}}", "name": "Historia",
              "entries": [
                { "id": "{{rew}}", "kind": "event", "kindName": "Wydarzenie", "title": "Chwalebna Rewolucja 1688", "ref": "historia/rewolucja", "data": { "streszczenie": "Rok 1688." } },
                { "id": "{{maria}}", "kind": "person", "kindName": "Osoba", "title": "Maria II", "ref": "historia/maria", "data": { "zob": "@@fizyka:@fizyka/newton" } } ],
              "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Historia",
                "flows": [ { "ref": "@historia/f/rewolucja", "name": "Chwalebna Rewolucja", "graph": { "nodes": [], "edges": [] } } ],
                "settings": [ { "ref": "@ustawienia", "handle": "historia" } ] } } }
            """);
        var A = AiAccess.ReadSnapshot(Guid.Parse(fiz), "knowledge", a.RootElement)!;
        var B = AiAccess.ReadSnapshot(Guid.Parse(his), "knowledge", b.RootElement)!;
        using var o = new AiAccess.Opened { Id = Guid.Empty, Expires = DateTimeOffset.MaxValue, Base = "/ai/T", Area = "Szkoła" };
        o.Parts.Add(A);
        o.Parts.Add(B);

        check(AiAccess.HandleOf(A) == "fizyka" && A.Handle == "fizyka" && B.Handle == "historia" && AiAccess.WorldsOf(A).Select(w => w.Handle).SequenceEqual(["historia", "chemia"]) && AiAccess.WorldsOf(B).Count == 0,
            "worlds (Prompt 24): a base's lasting name (handle) and the bases it links to (worlds) come from its settings");
        var crossRefs = AiAccess.CrossRefsOf(A.Items[0]);
        check(crossRefs.Count == 5 && crossRefs.Any(c => c.Field == "tekst" && c.Label == "spór" && c.Ref == "@historia/nie-ma") && crossRefs.Count(c => c.Text == "@@historia:@historia/rewolucja") == 1,
            "worlds: cross references from field values and markup, each once (field values first)");
        check(!AiAccess.LinksOf(A.Items[0], t => AiAccess.ItemIn(A, t) ?? AiAccess.ItemIn(B, t)).Any(l => l.Id == rew)
            && AiAccess.LinksOf(A.Items[0], t => AiAccess.ItemIn(A, t)).Any(l => l.Id == praw),
            "worlds: [[…|@@historia:@…]] is never read as an own reference (MarkupRef); own [[…|@fizyka/ped]] still is");

        var entry = AiMcpTools.EntryOf(o, newton);
        var toRew = entry.Links.FirstOrDefault(l => l.CrossBase && l.Id == rew);
        check(toRew is { Field: "w-innych-swiatach", Title: "Chwalebna Rewolucja 1688", Collection: "Historia", State: "ok", Outside: false, Ref: "@@historia:@historia/rewolucja" } && toRew.CollectionId == his
            && toRew.Url == $"/ai/T/entry/{rew}",
            "worlds: get_entry returns a cross link with the target, its base's name and id, state ok (the shared base's own name wins)");
        check(entry.Links.Any(l => l is { CrossBase: true, Kind: "flow", Id: "@historia/f/rewolucja", Title: "Chwalebna Rewolucja", State: "ok" }),
            "worlds: a story (flow) of the other base is a target too");
        check(entry.Links.Any(l => l is { CrossBase: true, State: "broken", Outside: true, Collection: "Historia", Title: null, Label: "spór" }),
            "worlds: a target that no longer exists in a shared base is broken — nothing invented");
        /* 2026-12-26 — bis dahin stand hier der Name, den die verweisende Baza für „Chemia" trägt, und deren Kennung. */
        var chemia = entry.Links.Single(l => l.Ref == "@@chemia:@chemia/atom");
        var sztuka = entry.Links.Single(l => l.Ref == "@@sztuka:@sztuka/obraz");
        check(chemia is { CrossBase: true, State: "outside", Outside: true, Collection: null, CollectionId: null, Title: null, Url: null }
            && sztuka is { CrossBase: true, State: "outside", Outside: true, Collection: null, CollectionId: null, Title: null, Url: null },
            "worlds: a base not shared with this access and a name nobody has read the same: only the reference as it is written");
        check(entry.Links.Any(l => !l.CrossBase && l.Id == praw && l.Collection == "Fizyka" && l.CollectionId == fiz), "worlds: own links name their collection too");
        check(entry.Text.Contains("## W innych światach") && !entry.Text.Contains("(wymagane)") && entry.Text.Contains("Chwalebnej Rewolucji [→ Historia: Chwalebna Rewolucja 1688 (inny świat, oferta)]")
            && entry.Text.Contains("(zerwany odnośnik"), "worlds: the readable text names the other world for every cross link, in markup too");

        var back = AiMcpTools.EntryOf(o, rew);
        check(back.LinkedFrom.Any(l => l is { CrossBase: true, Id: newton, Collection: "Fizyka", Field: "w-innych-swiatach" }),
            "worlds: the target lists who links to it from another base (linkedFrom, crossBase)");
        var viaHandle = AiMcpTools.EntryOf(o, maria);
        check(viaHandle.Links.Any(l => l is { CrossBase: true, Id: newton, State: "ok", Collection: "Fizyka" }),
            "worlds: without worlds, a name resolves to the shared base that names itself so (settings.handle)");
        check(AiMcpTools.EntryOf(o, "@@historia:@historia/rewolucja").Id == rew && AiMcpTools.EntryOf(o, "@@fizyka:" + newton).Id == newton
            && FailsMcp(() => AiMcpTools.EntryOf(o, "@@chemia:@chemia/atom")) == "not_found",
            "worlds: get_entry accepts \"@@handle:@name\" (and an id after the handle); an unshared base is not_found");

        var related = AiMcpTools.RelatedOf(o, newton, 1, "out", null, false);
        check(related.Nodes.Any(n => n.Id == rew && n.Collection == "Historia" && n.CollectionId == his) && related.Edges.Any(e => e is { From: newton, To: rew, CrossBase: true })
            && related.OutsideReferences >= 3, "worlds: get_related follows cross links into a shared base (edge crossBase); the others are only counted");
        var inward = AiMcpTools.RelatedOf(o, rew, 1, "in", null, false);
        check(inward.Nodes.Any(n => n.Id == newton) && inward.Edges.Any(e => e is { From: newton, To: rew, CrossBase: true }), "worlds: get_related in finds links from other bases");

        check(AiMcpTools.SearchOf(o, null, null, ["fizyka", "historia"], null, 50, 0, false).Total == 4
            && AiMcpTools.SearchOf(o, null, "Fizyka, Historia", null, null, 50, 0, false).Total == 4
            && AiMcpTools.SearchOf(o, null, "historia", null, null, 50, 0, false).Total == 2
            && AiMcpTools.SearchOf(o, "rewolucja", null, ["@@historia", his], null, 50, 0, false).Results.Single().CollectionId == his,
            "worlds: search_entries in several collections (a list, or comma-separated), by id, name or lasting name");

        var setup = AiMcpTools.SetupOf(A, null, 0, o);
        check(setup.Handle == "fizyka" && setup.Worlds is { Count: 3 } w && w[0] is { Handle: "historia", Name: "Historia", Shared: true } && w[0].Id == his
            && w[1] is { Handle: "chemia", Id: null, Name: null, Shared: false } && w[2] is { Handle: "sztuka", Id: null, Name: null, Shared: false }
            && setup.Document["settings"]?[0]?["handle"]?.GetValue<string>() == "fizyka" && setup.Document["settings"]?[0]?["worlds"]?.AsArray().Count == 1
            && !setup.Document.ToJsonString().Contains(che) && setup.Groups is null && setup.Home is null && setup.CameFrom is null && setup.MovedTo is null,
            "worlds: get_knowledge_setup names the base's handle and the shared worlds; of the others only the handle its content uses");
        check(AiMcp.Instructions.Contains("@@historia:@historia/rewolucja") && AiMcp.Instructions.Contains("binds") && !AiMcp.Instructions.Contains("never prerequisites"), "worlds: the MCP instructions explain cross-base links, and that some bind");
    }

    /// <summary>
    /// 2026-12-26 — MEHRERE WELTEN (documentation/COGITA-WORLDS.md, 4e): „Fizyka" (jeder liest sie) braucht „Matematyka"; aus dieser ging der
    /// Kreis nach „Geometria"; „Dodatek" ist eine Ergänzung der Matematik; „Fizyka" stammt aus einer Baza und gab Teile an eine, die beide kein
    /// Zugang hier hat. Dieselben Bazy in Zugängen verschiedener Grösse: was nicht geteilt ist, davon kein Wort.
    /// ("towers.ids" sind die kurzen Kennungen, wie der Browser sie schreibt: <c>cogita/worldIndex.ts</c> shortUuid.)
    /// </summary>
    public static async Task WorldsTogetherAsync(Action<bool, string> check)
    {
        const string fiz = "01a16af6-5a94-718f-b8b5-abdb3ab69600", mat = "01a16af6-5a94-718f-b8b5-abdb3ab69700", geo = "01a16af6-5a94-718f-b8b5-abdb3ab69800", dod = "01a16af6-5a94-718f-b8b5-abdb3ab69900";
        const string gone = "01a16af6-5a94-718f-b8b5-abdb3ab69a00", old = "01a16af6-5a94-718f-b8b5-abdb3ab69b00", group = "01a16af6-5a94-718f-b8b5-abdb3ab69c00";
        const string ped = "01a16af6-5a94-718f-b8b5-abdb3ab69601", praca = "01a16af6-5a94-718f-b8b5-abdb3ab69602", pyt = "01a16af6-5a94-718f-b8b5-abdb3ab69603";
        const string poch = "01a16af6-5a94-718f-b8b5-abdb3ab69701", kolo = "01a16af6-5a94-718f-b8b5-abdb3ab69801", dodatek = "01a16af6-5a94-718f-b8b5-abdb3ab69901";
        const string kinds = """
            "kinds": [ { "id": "question", "name": "Pytanie", "fields": [ { "key": "about", "type": "ref", "multi": true }, { "key": "needs", "type": "ref", "multi": true, "prerequisite": "up" } ] },
                       { "id": "topic", "name": "Temat", "fields": [ { "key": "nazwa", "type": "line" }, { "key": "wymaga", "type": "ref", "multi": true, "prerequisite": "up" }, { "key": "zob", "type": "ref", "multi": true, "external": true } ] } ]
            """;
        const string course = "\"format\": \"recreatio.cogita.course\", \"version\": 1";
        using var fizDoc = JsonDocument.Parse($$"""
            { "v": 1, "library": "{{fiz}}", "name": "Fizyka", {{kinds}},
              "entries": [
                { "id": "{{ped}}", "kind": "topic", "kinds": ["topic"], "kindName": "Temat", "title": "Pęd", "ref": "fiz/ped",
                  "data": { "nazwa": "Pęd", "wymaga": ["@@matma:@mat/pochodna", "@@tajne:@tajne/x", "@@nikt:@tajne/x"], "zob": ["@@matma:@mat/kolo", "@@matma:@mat/pochodna"] } },
                { "id": "{{praca}}", "kind": "topic", "kinds": ["topic"], "kindName": "Temat", "title": "Praca", "ref": "fiz/praca", "data": { "nazwa": "Praca", "wymaga": ["@@matma:@mat/nie-ma"] } },
                { "id": "{{pyt}}", "kind": "question", "kinds": ["question"], "kindName": "Pytanie", "title": "Ile?", "ref": "fiz/q", "data": { "form": "number", "about": ["{{ped}}"], "covers": ["@@matma:@mat/kolo"] } } ],
              "setup": { "readers": "everyone",
                "course": { {{course}}, "name": "Fizyka", "settings": [ { "ref": "@ustawienia", "handle": "fizyka", "groups": [ { "id": "{{group}}", "name": "Nauki", "at": "2026-12-01T00:00:00.000Z" } ],
                  "worlds": [ { "id": "{{mat}}", "handle": "matma", "name": "Matematyka" }, { "id": "{{gone}}", "handle": "tajne", "name": "Tajna baza" } ], "sources": [ { "id": "{{old}}", "name": "Stara biblioteka" } ],
                  "home": "@@tajne", "from": [ { "id": "{{old}}" } ], "movedTo": [ { "id": "{{gone}}" } ] } ] },
                "world": { "handle": "fizyka", "groups": [ { "id": "{{group}}", "name": "Nauki", "at": "9999-12-31T00:00:00.000Z" } ], "from": ["{{old}}"], "movedTo": ["{{gone}}"],
                  "outer": [ { "id": "{{ped}}", "name": "@fiz/ped", "label": "Pęd", "sort": "tower", "refs": ["@@matma:@mat/pochodna", "@@tajne:@tajne/x", "@@nikt:@tajne/x"] },
                             { "id": "{{praca}}", "name": "@fiz/praca", "label": "Praca", "sort": "tower", "refs": ["@@matma:@mat/nie-ma"] } ],
                  "proves": [ { "id": "{{pyt}}", "name": "@fiz/q", "label": "Ile?", "sort": "question", "refs": ["@@matma:@mat/kolo"] } ],
                  "towers": { "ids": ["AaFq9lqUcY-4tavbOraWAB", "AaFq9lqUcY-4tavbOraWAC"], "refs": ["fiz/ped", "fiz/praca"], "needs": [[], []], "outer": [[0, "@@matma:@mat/pochodna"], [0, "@@tajne:@tajne/x"], [0, "@@nikt:@tajne/x"], [1, "@@matma:@mat/nie-ma"]] } } } }
            """);
        using var matDoc = JsonDocument.Parse($$"""
            { "v": 1, "library": "{{mat}}", "name": "Matematyka", {{kinds}},
              "entries": [ { "id": "{{poch}}", "kind": "topic", "kinds": ["topic"], "kindName": "Temat", "title": "Pochodna", "ref": "mat/pochodna", "data": { "nazwa": "Pochodna", "wymaga": ["@@fizyka:@fiz/ped"] } } ],
              "setup": { "readers": "members",
                "course": { {{course}}, "name": "Matematyka", "settings": [ { "ref": "@ustawienia", "handle": "matma", "worlds": [ { "id": "{{fiz}}", "handle": "fizyka", "name": "Fizyka" } ] } ] },
                "world": { "handle": "matma", "groups": [ { "id": "{{group}}", "name": "Nauki ścisłe", "at": "2026-12-20T00:00:00.000Z" } ], "movedTo": ["{{geo}}"],
                  "outer": [ { "id": "{{poch}}", "name": "@mat/pochodna", "label": "Pochodna", "sort": "tower", "refs": ["@@fizyka:@fiz/ped"] } ],
                  "towers": { "ids": ["AaFq9lqUcY-4tavbOraXAB"], "refs": ["mat/pochodna"], "needs": [[]], "outer": [[0, "@@fizyka:@fiz/ped"]] } } } }
            """);
        using var geoDoc = JsonDocument.Parse($$"""
            { "v": 1, "library": "{{geo}}", "name": "Geometria", {{kinds}},
              "entries": [ { "id": "{{kolo}}", "kind": "topic", "kinds": ["topic"], "kindName": "Temat", "title": "Koło", "ref": "mat/kolo", "data": { "nazwa": "Koło" } } ],
              "setup": { "course": { {{course}}, "name": "Geometria", "settings": [ { "ref": "@ustawienia", "handle": "geo" } ] },
                "world": { "handle": "geo", "from": ["{{mat}}"], "towers": { "ids": ["AaFq9lqUcY-4tavbOraYAB"], "refs": ["mat/kolo"] } } } }
            """);
        using var dodDoc = JsonDocument.Parse($$"""
            { "v": 1, "library": "{{dod}}", "name": "Dodatek", {{kinds}},
              "entries": [ { "id": "{{dodatek}}", "kind": "topic", "kinds": ["topic"], "kindName": "Temat", "title": "Całka", "ref": "dod/calka", "data": { "nazwa": "Całka", "wymaga": ["@@matma:@mat/pochodna"] } } ],
              "setup": { "course": { {{course}}, "name": "Dodatek", "settings": [ { "ref": "@ustawienia", "handle": "dodatek", "worlds": [ { "id": "{{mat}}", "handle": "matma", "name": "Matematyka" } ] } ] },
                "world": { "handle": "dodatek", "home": "{{mat}}", "groups": [ { "id": "{{group}}", "name": "Nauki dodatkowe", "at": "2026-12-25T00:00:00.000Z" } ],
                  "outer": [ { "id": "{{dodatek}}", "name": "@dod/calka", "label": "Całka", "sort": "tower", "refs": ["@@matma:@mat/pochodna"] } ],
                  "towers": { "ids": ["AaFq9lqUcY-4tavbOraZAB"], "refs": ["dod/calka"], "needs": [[]], "outer": [[0, "@@matma:@mat/pochodna"]] } } } }
            """);
        AiAccess.Snapshot Read(string id, JsonDocument d) => AiAccess.ReadSnapshot(Guid.Parse(id), "knowledge", d.RootElement)!;
        AiAccess.Opened With(params (string Id, JsonDocument Doc)[] bases)
        {
            var one = new AiAccess.Opened { Id = Guid.Empty, Expires = DateTimeOffset.MaxValue, Base = "/ai/T", Area = "Szkoła" };
            foreach (var (id, doc) in bases) one.Parts.Add(Read(id, doc));
            return one;
        }
        static string All(object value) => JsonSerializer.Serialize(value, new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
        static AiAccess.Snapshot Part(AiAccess.Opened o, string id) => o.Parts.Single(p => p.LibraryId == Guid.Parse(id));
        using var three = With((fiz, fizDoc), (mat, matDoc), (geo, geoDoc));
        using var four = With((fiz, fizDoc), (mat, matDoc), (geo, geoDoc), (dod, dodDoc));
        using var alone = With((fiz, fizDoc));
        using var home = With((mat, matDoc));
        using var addition = With((dod, dodDoc));

        /* 1. Was bindet, sagt es; was fortging, wird dort gefunden, wo es jetzt steht. */
        var entry = AiMcpTools.EntryOf(three, ped);
        check(entry.Links.Single(l => l.Ref == "@@matma:@mat/pochodna") is { Field: "wymaga", Binds: true, State: "ok", Collection: "Matematyka" },
            "several worlds: a prerequisite across worlds carries binds, and goes before the same reference as an offer");
        check(entry.Links.Single(l => l.Ref == "@@matma:@mat/kolo") is { Field: "zob", Binds: null, State: "ok", Collection: "Geometria", Title: "Koło" } led && led.CollectionId == geo && led.Id == kolo,
            "several worlds: a reference to an entry that moved leads on to the shared base it moved to; an offer carries no binds");
        check(entry.Text.Contains("Pochodna (inny świat)") && entry.Text.Contains("(wymagane)") && entry.Text.Contains("Koło (inny świat, oferta)"), $"several worlds: the readable text tells what is required from an offer: {entry.Text}");
        check(AiMcpTools.EntryOf(three, pyt).Links.Single(l => l.CrossBase) is { Field: "covers", Binds: true, State: "ok" }, "several worlds: \"covers\" of a question binds");
        check(AiMcpTools.EntryOf(three, "@@matma:@mat/kolo").Id == kolo && FailsMcp(() => AiMcpTools.EntryOf(home, "@@matma:@mat/kolo")) == "not_found",
            "several worlds: get_entry follows a cut only into a shared base");
        var related = AiMcpTools.RelatedOf(three, ped, 1, "out", null, false);
        check(related.Edges.Any(e => e is { To: poch, CrossBase: true, Binds: true }) && related.Edges.Any(e => e is { To: kolo, CrossBase: true, Binds: null }), "several worlds: get_related tells binding edges from offers");
        check(AiMcpTools.EntryOf(three, poch).LinkedFrom.Any(l => l is { CrossBase: true, Id: ped, Binds: true }), "several worlds: linkedFrom says it too");

        /* 2. Der Platz unter den anderen: nur die geteilten. */
        var setup = AiMcpTools.SetupOf(Part(three, fiz), null, 0, three);
        check(setup.Groups is { Count: 1 } g && g[0].Id == group && g[0].Name == "Nauki ścisłe" && g[0].Worlds.Select(w => w.Name).SequenceEqual(["Fizyka", "Matematyka"]),
            "several worlds: a group has its newest name (a date that has not been yet decides nothing) and its members among the shared bases");
        check(setup.CameFrom is null && setup.MovedTo is null && setup.Home is null && !All(setup).Contains(gone) && !All(setup).Contains("Tajna") && !All(setup).Contains("Stara biblioteka"),
            "several worlds: where a base came from and went to is said only of shared bases");
        check(setup.Document["settings"]![0]!["sources"]![0]!["id"]!.GetValue<string>() == old && setup.Document["settings"]![0]!["home"] is null && setup.Document["settings"]![0]!["from"] is null,
            "several worlds: a source keeps its id (an import would take it away), not its name; home and from are not in the document");
        check(AiMcpTools.SetupOf(Part(three, mat), null, 0, three).MovedTo is { Count: 1 } moved && moved[0] is { Handle: "geo", Name: "Geometria" }
            && AiMcpTools.SetupOf(Part(three, geo), null, 0, three).CameFrom is { Count: 1 } came && came[0].Id == mat, "several worlds: a cut among shared bases is named from both sides");
        check(AiMcpTools.SetupOf(Part(four, dod), null, 0, four) is { Home: { Name: "Matematyka", Handle: "matma" }, Groups: null }, "several worlds: an addition names its shared home and is no member of a group");
        check(AiMcpTools.SetupOf(Part(addition, dod), null, 0, addition) is { Home: null } far && !All(far).Contains(mat) && !All(far).Contains("Matematyka"), "several worlds: an addition whose home is not shared says nothing of it");

        /* 3. Kein Wort über das, was nicht geteilt ist. */
        var homeInFour = AiMcpTools.SetupOf(Part(four, mat), null, 0, four);
        check(!All(homeInFour).Contains(dod) && !All(homeInFour).Contains("Dodatek", StringComparison.OrdinalIgnoreCase) && All(homeInFour) == All(AiMcpTools.SetupOf(Part(three, mat), null, 0, three)),
            "several worlds: the setup of a home reads the same whether an addition is shared or not");
        var said = All(new object[] { AiMcpTools.SetupOf(Part(alone, fiz), null, 0, alone), AiMcpTools.EntryOf(alone, ped), AiMcpTools.EntryOf(alone, praca), AiMcpTools.EntryOf(alone, pyt), AiMcpTools.RelatedOf(alone, ped, 3, "both", null, true),
            AiMcpTools.SearchOf(alone, null, null, null, null, 50, 0, true) });
        foreach (var word in new[] { mat, geo, dod, gone, "Matematyka", "Geometria", "Dodatek", "Tajna", "Stara biblioteka", "Nauki ścisłe", "Pochodna" })
            check(!said.Contains(word), $"several worlds: an access with one base never says \"{word}\"");
        var links = AiMcpTools.EntryOf(alone, ped).Links;
        check(All(links.Single(l => l.Ref == "@@tajne:@tajne/x")).Replace("tajne:", "W:") == All(links.Single(l => l.Ref == "@@nikt:@tajne/x")).Replace("nikt:", "W:"), "several worlds: not shared and unknown read the same in get_entry");
        check(AiMcpTools.SetupOf(Part(home, mat), null, 0, home) is { MovedTo: null } cut && !All(cut).Contains(geo), "several worlds: nothing says that parts of a base went to one that is not shared");

        /* 4. Suchen in einer Gruppe. */
        check(AiMcpTools.SearchOf(three, null, null, null, "topic", 50, 0, false, "nauki ścisłe").Total == 3 && AiMcpTools.SearchOf(three, null, null, null, null, 50, 0, false, group).Total == 4
            && AiMcpTools.SearchOf(three, null, "Matematyka", null, null, 50, 0, false, group).Total == 1, "several worlds: search_entries in a group, by name or id, alone or with collection");
        check(FailsMcp(() => AiMcpTools.SearchOf(alone, null, null, null, null, 50, 0, false, "Nauki ścisłe")) == "not_found" && FailsMcp(() => AiMcpTools.SearchOf(four, null, null, null, null, 50, 0, false, "Nauki dodatkowe")) == "not_found"
            && AiMcpTools.SearchOf(alone, null, null, null, null, 50, 0, false, "Nauki").Total == 3, "several worlds: a group is found only by what the shared bases say");

        /* 5. get_world_checks: die Befunde zwischen den Welten, mit dem Code der App. */
        var (found, note) = await AiMcpTools.OuterFindingsFor(three, Part(three, fiz), "en", CancellationToken.None);
        var codes = string.Join(" | ", found.Select(f => $"{f.Weight} {f.Code} {f.Entity?.Name}: {f.Message}"));
        check(note == "" && found.Select(f => f.Code).Order().SequenceEqual(["outerHidden", "outerLoop", "outerMissing", "outerNeed"]), $"several worlds: missing, a circle, a closed world needed by an open one, and what is needed: {codes} {note}");
        check(found.Single(f => f.Code == "outerMissing") is { Entity.Name: "@fiz/praca" } && found.Single(f => f.Code == "outerLoop").Entity?.Id == ped && !codes.Contains("tajne") && !codes.Contains("nikt"),
            $"several worlds: a finding names its tower, and none is about a base that is not shared: {codes}");
        check(AiMcpTools.OuterInput(alone, Part(alone, fiz)) is null && AiMcpTools.OuterInput(addition, Part(addition, dod)) is null && (await AiMcpTools.OuterFindingsFor(alone, Part(alone, fiz), "pl", CancellationToken.None)).Findings.Count == 0,
            "several worlds: with nothing else shared there is no such finding");
        var ofHome = await AiMcpTools.OuterFindingsFor(four, Part(four, mat), "en", CancellationToken.None);
        check(!All(ofHome.Findings).Contains("Dodatek"), "several worlds: the checks of a home say nothing of an addition");
        using var browser = JsonDocument.Parse("""{ "findings": [ { "code": "x.info", "weight": "info", "message": "i" }, { "code": "x.must", "weight": "must", "message": "m" } ], "size": { "towers": 2, "questions": 1 } }""");
        var together = AiMcpTools.WorldChecksOf(browser.RootElement.GetRawText(), "Fizyka", fiz, true, null, outer: found);
        check(together.Total == 6 && together.Must == 1 + found.Count(f => f.Weight == "must") && together.Findings[0].Weight == "must" && together.Findings[^1].Weight == "info"
            && AiMcpTools.WorldChecksOf(browser.RootElement.GetRawText(), "Fizyka", fiz, true, null, code: "outer", outer: found).Findings.All(f => f.Code.StartsWith("outer")),
            "several worlds: they stand in the one list, by weight, and are filtered and counted like the others");

        /* 6. check_import: worauf „@@…" in bindenden Feldern zeigt. */
        const string document = """
            { "format": "recreatio.cogita.course", "version": 1, "name": "x",
              "kinds": [ { "ref": "@n/temat", "name": "Temat n", "label": "{nazwa}", "fields": [ { "key": "nazwa", "label": "Nazwa", "type": "line" }, { "key": "wymaga", "label": "Wymaga", "type": "ref", "multi": true, "prerequisite": "up" } ] } ],
              "entities": [ { "ref": "@n/a", "kinds": ["@n/temat"], "data": { "nazwa": "A", "wymaga": ["@@matma:@mat/pochodna", "@@matma:@mat/kolo", "@@matma:@mat/nie-ma", "@@tajne:@t/x", "@@nikt:@n/x"] } } ] }
            """;
        var refs = AiMcpTools.WorldRefsJson(three, Part(three, fiz), document);
        check(refs is not null && refs.Contains("\"@@matma:@mat/pochodna\":{\"state\":\"ok\"") && refs.Contains("\"@@matma:@mat/kolo\":{\"state\":\"ok\"") && refs.Contains("\"@@matma:@mat/nie-ma\":{\"state\":\"missing\"")
            && !refs.Contains("tajne") && !refs.Contains("nikt") && !refs.Contains(gone), $"several worlds: an import's references among the shared bases; the others are left out: {refs}");
        check(AiMcpTools.WorldRefsJson(alone, Part(alone, fiz), document) == "{}" && AiMcpTools.WorldRefsJson(three, null, "{}") is null, "several worlds: with one base shared nothing is known of the others");
        async Task<AiMcpTools.CheckImportResult> Check(AiAccess.Opened o, string id, string text) => AiMcpTools.CheckResultOf((await ImportCheck.RunAsync("knowledge-base", text, ImportCheck.BaseJsonOf(Part(o, id), AiMcpTools.CourseForCheck(o, Part(o, id))), "en", CancellationToken.None,
            worldRefsJson: AiMcpTools.WorldRefsJson(o, Part(o, id), text), additionsJson: AiMcpTools.AdditionsJson(o, Part(o, id)))).Json, null, null, true, 0);
        var checkedNow = await Check(three, fiz, document);
        var lines = All(checkedNow);
        static List<string> Said(IReadOnlyList<AiMcpTools.CheckGroupInfo>? groups) => (groups ?? []).SelectMany(x => x.Count == 1 ? [x.Text] : x.Examples).ToList();
        check(checkedNow.Errors.Count == 0 && Said(checkedNow.Warnings).Count(x => x.Contains("@@matma:@mat/nie-ma") && x.Contains("has no such entry")) == 1 && !Said(checkedNow.Warnings).Any(x => x.Contains("@mat/pochodna") && x.Contains("has no such")),
            $"several worlds: check_import says what is missing in a shared base: {lines}");
        string Line(AiMcpTools.CheckImportResult r, string handle, string target) => (Said(r.Advice).SingleOrDefault(x => x.Contains($"@@{handle}:")) ?? $"none for {handle}").Replace(handle, "W").Replace(target, "T");
        check(Line(checkedNow, "tajne", "@t/x") == Line(checkedNow, "nikt", "@n/x") && !lines.Contains("Tajna"), $"several worlds: not shared and unknown give the same note, never an error: {lines}");
        var settings = All(await Check(three, fiz, $$"""{ "format": "recreatio.cogita.course", "version": 1, "name": "x", "settings": { "worlds": [ { "id": "{{gone}}", "handle": "nowe", "name": "Nowe" } ], "sources": [ { "id": "{{geo}}", "name": "Geometria" } ] } }"""));
        check(settings.Contains("Other worlds it names") && settings.Contains("Sources") && !settings.Contains("Tajna") && !settings.Contains("tajne") && !settings.Contains("Stara biblioteka"), $"several worlds: a change of the settings shows no name of a base that is not shared: {settings}");
        const string naming = """{ "format": "recreatio.cogita.course", "version": 1, "name": "x", "entities": [ { "ref": "@mat/pochodna", "data": { "zob": ["@@dodatek:@dod/calka"] } } ] }""";
        var quiet = await Check(three, mat, naming);
        var held = await Check(four, mat, naming);
        check(AiMcpTools.AdditionsJson(three, Part(three, mat)) is null && quiet.Errors.Count == 0 && !All(quiet).Contains("Dodatek") && held.Errors.Count == 1,
            $"several worlds: a home that would name its addition is held when both are shared, and nothing is said when only the home is: {All(quiet)} / {All(held)}");
    }

    private static string FailsMcp(Action run)
    {
        try { run(); return "ran"; }
        catch (ModelContextProtocol.McpException e) { return e.Message.Split(':')[0]; }
    }

    private static bool Fails(Action act)
    {
        try { act(); return false; }
        catch (DecryptException) { return true; }
        catch (InvalidDataException) { return true; }
    }

    private static byte[] Gzip(byte[] data)
    {
        using var output = new MemoryStream();
        using (var gz = new GZipStream(output, CompressionLevel.Fastest, leaveOpen: true)) gz.Write(data);
        return output.ToArray();
    }
}
