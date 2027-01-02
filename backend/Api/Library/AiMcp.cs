using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// RECREATIO ALS MCP-SERVER (0127, 2026-10-24) — <c>https://api.recreatio.pl/mcp</c>, Streamable HTTP
/// über das offizielle SDK (<c>ModelContextProtocol.AspNetCore</c>), zustandslos.
///
/// <para>
/// <b>Eine dünne Schicht über dem Dostęp dla AI (0126).</b> Wer sich verbindet, bringt einen oder
/// mehrere Links mit — als OAuth-Zugangstoken (<c>AiOAuth.cs</c>: der Mensch gibt im Browser seine
/// Links frei; das Token IST die Liste ihrer Geheimnisse) oder als Pfad <c>/mcp/{link}</c> für
/// Programme ohne OAuth. Jeder Aufruf öffnet die Abschriften dieser Links genau so wie
/// <c>/ai/{link}</c> (<see cref="AiAccess.OpenLinkAsync"/>): dieselben Behälter, dieselbe Gültigkeit,
/// derselbe Urheber, der den Bereich noch prowadzi. Es gibt nichts zu schreiben.
/// </para>
///
/// <para>
/// <b>Kein Geheimnis in einer Antwort.</b> Die Adressen der Einträge zeigen in die App
/// (<c>recreatio.pl/#/workspace/…</c> — dort öffnet sie nur, wer den Bereich liest), nie auf
/// <c>/ai/{link}</c>.
/// </para>
/// </summary>
public static class AiMcp
{
    public const string Scope = "recreatio.read";
    public const string OpenCors = "ai-open";
    internal const string SecretsKey = "ai.mcp.secrets";
    private const int MaxLinks = 10;

    /// <summary>
    /// The instructions of the server: the fixed text below, then — 2026-12-25 — the table „what belongs where" from the app
    /// (<c>library/belongs.ts</c>, generated into <c>ImportFormats.json</c> as the format <c>guide-where</c>), so it stands once.
    /// </summary>
    public static string Instructions => instructions.Value;

    private static readonly Lazy<string> instructions = new(() =>
        ImportFormats.Find("guide-where") is { } where && where.Parts.Count > 0
            ? $"{FixedInstructions} What belongs where (decided by the owner; get_import_format guide-where; written in Polish): {string.Join("", where.Parts)}"
            : FixedInstructions);

    private const string FixedInstructions =
        "Recreatio: read-only access to the Library (sources), Scriptorium (own texts) and knowledge bases (Cogita) the user authorized. Nothing is written from here: you prepare JSON, the user imports it in the app and sees every change first. " +
        "Start with list_collections (get_access_overview shows the authorized areas as a tree with their permissions — always read-only; areas the user adds in Recreatio appear at the next call, without reconnecting), read entry types with get_schema, find entries with search_entries (all words; a short reference like \"J 21\" matches as a phrase), read full entries with get_entry and follow arguments with get_related (fields such as grounds/objections). " +
        "Before building or improving a knowledge world, read guide-good-world (get_import_format guide-good-world): it decides, the other guides give the exact syntax. A world has FOUR STRUCTURES, each with one task. TOWERS hold the knowledge, a small piece each, with its question groups; testing and repetition belong to them and to nothing else. PATHS explain: one path leads to one tower and explains to one person exactly what this tower asks. LABORATORIES let the learner solve a problem with material; the computer checks every task. STORIES tell through several towers, in any form, and say what they need and what they introduce; a lesson is not a fifth structure but a story played with a teacher. Everything is read from ONE MEASURE, how well a question group is known: known from 10 % on, due for review below 100 %. A tower is won in the arena, or by itself as soon as enough of its groups are known at the same moment — answers on its own path never win it; it warns when all its groups are below 30 % and falls only when all are below 10 %. FOUR DUTIES, also in a world that is renewed: every region has a short title and, as its subtitle, its question; every question has \"time\" and \"difficulty\" (1 = an ordinary question, about 30 seconds for somebody who sees it for the first time); a tower is measured in minutes added up from them (about 4 to 6), never in the number of its questions; a map, a graphic or a quiet line of extra information stands beside questions, slides and steps wherever it helps and gives nothing away. IN PROGRESS: how good stories and laboratories are built is not explained in full yet; the guides give the valid syntax and a general description, so build new ones only when the owner asks for them (1.7a). How to work: (1) ask the owner first, in one short message in the owner's language — who learns, what they already know, alone or in a class, what it is for — and store the answers in the setting \"audience\"; (2) plan several ways through the same towers, a world is not a text with one order, and deliver a pilot of a few towers before the rest; (3) every wrong answer leads to its own help slide that says why; (4) in an existing world get_feedback and get_world_checks are the to-do list, before you start and again after the import. Where an older world or chat shows something else (a placement test, a teaching path per tower, class sessions, a question after every few slides), guide-good-world 1.0b says what holds now. Read on: guide-layers (stories and laboratories over the towers, older worlds), guide-stories, guide-workspaces and guide-kits (laboratories), guide-world-map (the map). " +
        "To prepare data the user will import into any part (Library entries, a work with its full text, a knowledge base, an Orbis world, a page, a calendar, masses and intentions, tasks, contacts…), first read the format: list_import_formats, then get_import_format part by part — it is generated from the app itself. Before handing a document to the user, check it with check_import (format, document; for a knowledge base also collection): the app's own import preview with everything it would create, change and delete and ALL errors and warnings at once — fix every error and check again (a long document can come in parts: part, of and upload). " +
        "Orbis is a separate, newer kind of learning world with formats of its own (orbis-world, orbis-region, orbis-tower, orbis-filter, orbis-story): towers with several entrances, question groups, questions that also cover groups of other towers, mistake tables, and layers that add to a base. For such a world read guide-orbis instead of guide-good-world; each import sends the other's documents back. Read what an Orbis world holds with get_orbis (listed when the user shares one; get_orbis_names: all towers with what they need, get_orbis_checks: what is open in it), one region, tower or story at a time. " +
        "To read many entries in full (e.g. all questions of a base), call search_entries with kind and includeData true — pages of up to 200 with the data as stored; every entry and every id in its data comes with its lasting name (ref, names: id → \"@name\"), the same names an import uses; a reference value may be a UUID or \"@name\". " +
        "A reconstructed argument of a work: a field whose schema says \"structure\": \"up\" links a step to the step above it. Start at the leading question and call get_related with direction \"in\", fields [that field] and depth 3; continue with another call from every node at depth 3. If the result is truncated (at most 60 nodes per call), its edges still name the steps that did not fit: continue from those too. Order steps by the locator of their reference to the work. " +
        "Learning order in a knowledge base: a field whose schema says \"prerequisite\": \"up\" names what must be known first (\"down\": what builds on this); questions are entries of kind \"question\" whose \"form\" is the type of question, \"about\" what they test and \"needs\" what comes before them. " +
        "What steers learning in a knowledge base — card templates with their weights (tests), revisions, views, flows (in full), collections, anchors, forms, settings, how many cards each template makes, who reads it and the fixed map of every landscape view — comes from get_knowledge_setup, in the shape of the export \"recreatio.cogita.course\" (without entries, without learner progress). It is a snapshot built in the browser of someone who writes there (45 s after the last change while a tab is open, and right after an import): when SnapshotCurrent is false the base changed after it was made. " +
        "Links between knowledge bases: a value \"@@historia:@historia/rewolucja\" (a field value, inside markup as [[words|@@historia:@…]], or a detour step's flow) points into ANOTHER knowledge base — the one whose lasting name (handle, get_knowledge_setup) is \"historia\"; the linking base lists such bases under worlds. They bind in a field whose schema says \"prerequisite\": \"up\", in \"needs\" of a story, in the \"review\" phases of a laboratory (the learner must have that tower there first) and in \"covers\" of a question (a right answer proves that question there, too); everywhere else they are offers to read on. They never change the heights, order or groups of the linking base, and answers stay in the base where they are given. get_entry and get_related return them as links with crossBase = true (binds = true where they bind), the target's collection name and state (ok / outside = no base of that name is shared with this access / broken = the target no longer exists there); get_entry also accepts \"@@handle:@name\" as id, and search_entries searches several collections at once (collections) or the worlds of a group (group). About a base that is not shared nothing is ever said, not even that it exists. " +
        "Tags of a world (knowledge base): reference fields with \"tag\": \"up\" name an entry's tags; a tag's own tag fields name its parent tags (a network with levels, a subtag may have several parents); get_knowledge_setup section \"tags\" lists every tag with its parents, level and the number of towers carrying it and below it — read it before tagging and reuse existing tags. " +
        "Feedback people left in the app on cards, questions and slides of a knowledge base (category good, wrong, answer, language, unclear, hard, easy, display or other, a comment, and the target with lasting names) is read with get_feedback — read it before preparing an update and say which items (by id) you addressed. " +
        "Stories (\"episodes\") have \"needs\" and \"introduces\" and are played as segments, as one recording with markers, or through a flow with \"use\": \"episode\" (\"self\" only alone, \"lesson\" only with a teacher): slides with sound, pictures and text in step with the recording, choices, optional questions, checkpoints — read or listened to; such a flow is no tower path and no line on the map. The syntax and a general description (the full explanation of how to build a good one is in progress): get_import_format guide-stories part 12; the keys: knowledge-base, section „Odcinki na przebiegach i media na slajdach”; a short example: example-story; as a presentation page (a flow with \"look\": \"scenes\", \"presentation\": \"<page>\"): example-story-page. A question about the story's own case has \"scope\": \"narrative\" and \"owner\" and stands in the \"group\" of a base question (guide-layers; a complete course: example-layers). Recordings and pictures are optional: declare them in \"media\" (\"package\" = the file name), the owner attaches the files later in the JSON import or as a ZIP. " +
        "Laboratories (\"worksheets\", WORKSPACES with a problem to solve): a brief, resources (texts, Library passages, tables, media — some unlocked later by \"needs\"), methods, tasks as a graph (\"needs\" without cycles, several independent starts), findings (a later task uses the verified value, never the raw input) and a deliverable; scenes and tools come from \"kits\". The syntax and a general description (the full explanation of how to build a good one is in progress): get_import_format guide-workspaces, guide-kits; a short example: example-workspace; the syntax: knowledge-base, section „Warsztaty”. " +
        "Maps (OpenStreetMap via OpenFreeMap): a ```map block in any text (slides, explanations, steps) and the key \"map\" on a question — the start view, the area that may be reached, the zoom range, the layers shown (without layers: everything except names, so the map never names the place) and pins, dots, circles, regions and lines; a \"point\" question is answered on that map, any other question shows it under the question (\"What is this place?\"); syntax: get_import_format guide-visuals §6b and knowledge-base. " +
        "Forms: do NOT ask for PESEL, a home address or an e-mail address — nothing in Recreatio needs them (name, date of birth and phone are enough); add one only when the user explicitly asks for it. " +
        "A presentation page the visitor travels through as through a space (depth planes \"back\"/\"subject\"/\"near\", one scroll-driven camera, a gate into the next scene, \"change\": \"travel\"): get_import_format guide-space, a complete example: example-space-page. " +
        "Full texts of works (books, articles, the Bible, documents) are read with list_texts, read_text (by place such as \"J 21,15-17\", \"nr 24\", \"s. 45\", a page of a separately numbered part written as printed, e.g. \"s. xii\", \"s. 12*\", \"s. 3'\", \"s. A12\", or part by part) and search_text. " +
        "In textbooks, formulas are LaTeX between $…$ (inline) and $$…$$ (displayed, numbered with \\tag{…}); definitions, theorems, lemmas, proofs and examples are blocks of type \"statement\" (their head in bold, their content quoted with \"> \"); read_text also takes such a label as printed (\"Twierdzenie 2.3\", \"(2.4)\", \"Rys. 1.2\"). " +
        "Web pages (recreatio.pl/<path>) of the authorized areas — access-only pages bound to an authorized area and public pages an authorized area is responsible for — are read with list_pages and get_page: title, lead, mode, look, logic, menu and every module with its layout, stored config and a readable text; a sealed page shows only its address. " +
        "Works (Scriptorium projects built from the whole down to the smallest unit — books, cycles of sermons, lessons, articles): get_work_briefing gives the rulebook with reasons, the structure tree (purpose, role, key thought, target per node), dimensions and paths (editions), templates and the knowledge of the work (persons, places, terms, phases); get_work_context gives what a writer needs at one node on one path (what is already introduced and may be used, what the node must introduce, rules in scope, valid phases, findings); get_work_checks gives the app's own check report (introduced before used, roles, lengths, gaps, rules, citations). To write: read the rules, read the node's context, write the text as a \"scriptorium\" import (marks [[word|@id|intro]]), let the user import it, then call get_work_checks to self-check; the guide is get_import_format guide-work. " +
        "A work in the Scriptorium is planned top-down in conversation with the author, one level at a time: read the stored level with get_work_level (its roundTrip is exactly what is stored, in the import shape), discuss, send JSON for this level only (scriptorium import), let the author import and check it, read it back, then the next level; write the text only when the plan is accepted down to its lowest level (guide-work). Accepted units are protected: an import cannot change their description or delete them — only add thread notes and text; to change one, ask the author in a note to reopen it. The author reviews a work's structure node by node: get_work_review lists the verdicts (accepted = keep, revise = rework following the notes, remove = never write) and the open notes for the AI in reading order; get_work_context shows them at one node (review, thread). Follow open author notes, answer them in the scriptorium import (thread items with \"by\": \"ai\", \"reply\": the note's id — the import adds them). Cite entries by title and url, passages by work and place; quote texts exactly; never invent entries or text. Content is mostly Polish. " +
        "Sermons (recordings, transcripts, retreats, Roraty, series) — a sermon with a recording or a VTT: read guide-sermon first, then guide-boards (get_import_format); the thoughts, issues and boards there are, and where each was said: get_boards; exact times: get_cues. Call get_sermons before proposing anything — structures with what they share and their free places, tags and topics already in use, what each sermon lacks, what waits for the author and what is public. Then write a „scriptorium” import (get_import_format scriptorium, chapter Kazania): outline, corrections with times, materials, tags, parallels, the place in a structure, and for a sermon that was only recorded also its plan. Shared parts belong once on the project or the day, never copied into sermons. Everything imported is a proposal until the author checks it; only the author publishes. " +
        "Recordings in the Cantorium (the vocal studio, part studio): get_cantorium_sessions gives each session with its score and tracks, and per note with something to say its bar, beat, syllable, written pitch, the deviation in cents (100 ct = a semitone, negative = flat) and ms (positive = late), what is already corrected and what is still open — coach with bar numbers and syllables (\"bar 23, „on” in the bass: 25 ct flat and late\"); never audio, nothing is changed from here. " +
        "The author's whole archive (articles, devotions, booklet days with strands, catecheses, interviews, cards, manuscripts — every text, with its place or the station of its date, origin, fiction, lang, strands, picture and companions) is read with get_writings; building blocks (texts with use = block that sermons include, points \"z5/t3\") and the table of where each was said, skipped or repeated with get_block_usage. A quoted text (origin quoted) is someone else's and is never published. Files come with a ZIP package (scriptorium.json + files, \"package\" on file fields) — get_import_format scriptorium. " +
        "Where a work stands: call get_work_progress first when you start or resume — the state of every unit (proposed, discussion, again = done but the author is not satisfied, accepted, changed, written, read), recent activity, what is open and the guide's next step; tell the author where you continue. Passages: every passage you write is marked with a kind of the work (passageKinds; in the import the node's passages with kind and at = its exact words, refs to sources, parts and knowledge entries); you only propose verdicts (proposal, proposalNote — never verdict), the author decides, and accepted units stay locked. To check sources call get_work_sources for a node (each source resolved to the work and place) and read the places with read_text / search_text. One scriptorium document per level may carry a knowledge section with new entries of the work's knowledge base, named by @name in marks and passage refs (guide-work). " +
        "Liturgia is a parallel Library collection (part liturgy), connected to Cogita as a source. Its import format is get_import_format liturgy (a whole example: example-liturgy); read the current data exactly with get_liturgy_library, following nextOffset with the returned snapshotId until null — never rebuild a collection from search snippets or one page. To change an entity send its id with only the fields to change (null clears one); {\"id\", \"remove\": true} deletes it. " +
        "When you improved a knowledge world, mark the feedback you addressed in the import itself (\"feedback\": [{\"id\", \"state\": \"done\", \"note\"}]). After writing a drawing (a slide's \"drawing\", a graphic, an interactive question), run check_drawing: its layout on a phone, a phone held sideways and a desktop — overlapping texts, texts on axis titles, elements beyond the drawing or the frame, too many controls for a phone, own names that are built-in or reserved ones (name.builtin) — as geometry (no picture on the server), also while a button-started simulation runs.";

    public static void AddServices(IServiceCollection services)
    {
        services.AddHttpContextAccessor();
        services.AddMcpServer(options =>
            {
                options.ServerInfo = new Implementation { Name = "recreatio", Title = "Recreatio", Version = "1.0.0" };
                options.ServerInstructions = Instructions;
            })
            .WithHttpTransport()
            .WithTools<AiMcpTools>(AiMcpTools.Json)
            /* 2026-12-29 (0168) — review_* and get_orbis, only for connections that have them (AiMcpExtra.cs); the list above stays as it is. */
            .WithRequestFilters(AiMcpExtra.Add);
        /* 2026-12-29 — nothing an assistant says or gets reaches a log (AiMcpLog.cs). */
        AiMcpLog.GuardLoggers(services);

        /* Ohne Kekse, für jeden Ursprung: der MCP-Server und OAuth werden auch aus Browsern (MCP Inspector) gerufen. */
        services.AddCors(options => options.AddPolicy(OpenCors, policy => policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()
            .WithExposedHeaders("WWW-Authenticate", "Mcp-Session-Id", "Mcp-Protocol-Version")));
    }

    public static void Map(WebApplication app)
    {
        app.Use(GateAsync);
        app.MapMcp("/mcp").RequireCors(OpenCors);
        app.MapMcp("/mcp/{link}").RequireCors(OpenCors);
        AiMcpTools.MapUpload(app);
        AiOAuth.Map(app);
    }

    /// <summary>Die Geheimnisse eines Zugangstokens: Links, mit Punkt getrennt (höchstens zehn).</summary>
    public static List<string> SecretsOf(string? token) =>
        (token ?? "").Split('.', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(AiAccess.TokenOf).OfType<string>().Distinct().Take(MaxLinks).ToList();

    /// <summary>
    /// DIE TÜR ZUM MCP: ohne Ausweis 401 mit dem Hinweis, wo OAuth beginnt (RFC 9728); mit Ausweis nur
    /// die Links, die gerade gelten. Gilt keiner, ist es wieder 401 — der Assistent meldet sich neu an.
    /// </summary>
    private static async Task GateAsync(HttpContext ctx, RequestDelegate next)
    {
        if (!ctx.Request.Path.StartsWithSegments("/mcp") || HttpMethods.IsOptions(ctx.Request.Method))
        {
            await next(ctx);
            return;
        }

        var db = ctx.RequestServices.GetRequiredService<Db>();
        var fromPath = ctx.GetRouteValue("link") as string;
        var header = ctx.Request.Headers.Authorization.ToString();
        var bearer = header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ? header[7..].Trim() : null;

        /*
         * 0138 — EINE VERBINDUNG: ihre Bereiche, jeder für sich geprüft. Gilt gerade keiner, bleibt sie trotzdem
         * angemeldet (die Werkzeuge sagen, wo man einen Bereich hinzufügt) — sonst müsste sich der Assistent neu
         * anmelden, und genau das soll das Hinzufügen nicht verlangen.
         */
        if (fromPath is null && AiMcpConnections.SecretOf(bearer) is not null)
        {
            var opened = await AiMcpConnections.OpenAsync(db, bearer!, ctx.RequestAborted);
            if (opened is null)
            {
                await Refuse(ctx, true);
                return;
            }
            ctx.Items[SecretsKey] = opened.Secrets;
            ctx.Items[AiMcpConnections.ConnectionKey] = opened;
            await next(ctx);
            return;
        }

        var secrets = fromPath is not null ? SecretsOf(fromPath) : SecretsOf(bearer);

        var works = new List<string>();
        foreach (var secret in secrets) if (await AiAccess.LinkWorksAsync(db, secret, ctx.RequestAborted)) works.Add(secret);
        if (works.Count == 0)
        {
            await Refuse(ctx, secrets.Count > 0);
            return;
        }
        ctx.Items[SecretsKey] = works;
        await next(ctx);
    }

    /// <summary>401 mit dem Hinweis, wo OAuth beginnt (RFC 9728); mit einem Ausweis, der nicht mehr gilt, <c>invalid_token</c>.</summary>
    private static async Task Refuse(HttpContext ctx, bool hadToken)
    {
        var root = AiAccess.PublicRoot(ctx.Request);
        /* Kopfzeilen sind ASCII — die Beschreibung englisch, die polnische steht im Körper. */
        var error = hadToken ? ", error=\"invalid_token\", error_description=\"The connection or access link was revoked, has expired, or its creator no longer leads the area.\"" : "";
        ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
        ctx.Response.Headers.WWWAuthenticate = $"Bearer resource_metadata=\"{root}/.well-known/oauth-protected-resource/mcp\", scope=\"{Scope}\"{error}";
        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(new { error = hadToken ? "invalid_token" : "unauthorized", message = "Połącz Recreatio przez OAuth albo podaj link dostępu dla AI." });
    }

    /// <summary>Wo der Mensch die Bereiche einer Verbindung verwaltet (in der App — öffnet nur, wer angemeldet ist).</summary>
    public static string ManageUrl(IConfiguration config) => $"{AiMcpTools.AppOrigin(config)}/#/workspace/account/{ManageStep}";

    /// <summary>Der Schritt der Seite „Dostęp dla AI" im Konto (frontend: aiAccess/AiConnections.tsx).</summary>
    public const string ManageStep = "dostep-ai";
}

/// <summary>
/// Die Werkzeuge — nur lesend. Jedes, das Inhalte liest, öffnet die freigegebenen Links für die Dauer des
/// Aufrufs; die Formate der Importe (2026-10-28, <c>list_import_formats</c>, <c>get_import_format</c>) brauchen keinen Behälter.
/// Fehler sagen, was los ist: <c>not_found</c> (kein solcher Eintrag in diesem Zugang),
/// <c>unauthorized</c> (kein Link gilt mehr), <c>rate_limited</c>, <c>not_ready</c> (ein Behälter
/// hat noch keine Abschrift).
/// </summary>
[McpServerToolType]
public sealed partial class AiMcpTools
{
    internal static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        /* Keine Felder weglassen: das Ausgabeschema verlangt jedes, auch wenn es null ist. */
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.Never,
        TypeInfoResolver = new System.Text.Json.Serialization.Metadata.DefaultJsonTypeInfoResolver()
    };

    private const int MaxRelated = 60;

    /* -- Ergebnisse ---------------------------------------------------------------------------- */

    public sealed record KindCount(string Kind, string Name, int Entries);
    /* 2026-11-03 — SnapshotCurrent: ob der Odpis den heutigen Stand des Zbiór trägt; ChangedAt: wann der Zbiór zuletzt geändert wurde. */
    public sealed record CollectionInfo(string Id, string Part, string PartName, string Name, string Area, int Entries, string? SnapshotMadeAt, bool Ready, IReadOnlyList<KindCount> Kinds, int Texts, bool? SnapshotCurrent = null, string? ChangedAt = null, int TextsNotReadable = 0, string? TextsNote = null);
    public sealed record CollectionsResult(IReadOnlyList<CollectionInfo> Collections, string AccessExpiresAt, string Note);
    public sealed record CollectionSchema(string Id, string Name, string Part, string Area, JsonArray Kinds);
    public sealed record SchemaResult(IReadOnlyList<CollectionSchema> Collections);
    /* 2026-11-05 (Prompt 23, D6/D7) — Ref: der bleibende Name („@bosko/turyn"); mit includeData die Daten und je genannter Kennung ihr Name (Names). */
    public sealed record SearchHit(string Id, string Title, string Kind, string? Type, string? Key, string Collection, string Area, string Snippet, string Url,
        string? Ref = null, JsonObject? Data = null, IReadOnlyDictionary<string, string>? Names = null, string? CollectionId = null, string? State = null);
    public sealed record SearchResult(string? Query, string Match, int Total, int Offset, int Limit, int? NextOffset, IReadOnlyList<SearchHit> Results, string? Note);
    /*
      2026-11-05 (Prompt 24) — CollectionId/Collection: in welchem Zbiór das Ziel liegt (bei einem Verweis in eine andere Baza: wie
      sie heisst). CrossBase: ein Verweis „@@name:@ziel" in eine ANDERE Baza wiedzy; State: ok, outside (unter diesem Namen ist mit
      diesem Zugang keine Baza geteilt) oder broken (das Ziel gibt es dort nicht mehr); Label: der eigene Wortlaut aus dem Zapis.
      2026-12-26 — Binds: true, wenn er bindet (Voraussetzung oder "covers"); sonst fehlt es (ein Angebot).
    */
    public sealed record LinkInfo(string Field, string Id, string? Title, string? Kind, string? Locator, bool Outside, string? Url, string? Ref = null,
        string? CollectionId = null, string? Collection = null, bool CrossBase = false, string? State = null, string? Label = null, bool? Binds = null);
    public sealed record EntryResult(
        string Id, string Title, string Kind, string KindId, IReadOnlyList<string> Kinds, string? Type, string? Key, string? Tell,
        string Collection, string CollectionId, string Part, string Area, string? UpdatedAt, string Url,
        JsonObject Data, JsonArray Schema, IReadOnlyList<LinkInfo> Links, IReadOnlyList<LinkInfo> LinkedFrom, string Text,
        IReadOnlyList<TextRef> FullTexts, string? Ref = null, IReadOnlyDictionary<string, string>? Names = null, string? State = null);
    /* 2026-10-24 — vollständige Texte der Werke. */
    public sealed record TextRef(string TextId, string Collection, int Parts, int Words);
    public sealed record TextPartInfo(string Key, string Label, double Order, string? First, string? Last, string? Pages, int Blocks, int Words);
    public sealed record TextInfo(string TextId, string WorkId, string WorkTitle, string? WorkKey, string Collection, string CollectionId, string Area, string Scheme, int Words, IReadOnlyList<TextPartInfo> Parts, string Url,
        bool Readable = true, string? Reason = null, long? Bytes = null, long? Limit = null);
    public sealed record TextsResult(IReadOnlyList<TextInfo> Texts, string? Note);
    public sealed record TextBlockInfo(int Index, string Type, string? Loc, string? Place, string? Pages, string Text, List<string>? Labels = null, List<string>? Within = null,
        [property: Description("With words = true: the words of the block in order; word n (counted from 1) is the n-th of the list. Marks in brackets, footnotes and formulas are no words.")] List<string>? Words = null);
    public sealed record TextReadResult(
        string TextId, string WorkId, string WorkTitle, string Part, string PartLabel, string? Locator, bool Found,
        int? FirstBlock, int? LastBlock, int? NextStart, IReadOnlyList<TextBlockInfo> Blocks, string Text, string? Note, string Url);
    public sealed record TextHit(string TextId, string WorkId, string WorkTitle, string Part, string PartLabel, int Block, string? Place, string? Pages, string Snippet, string Url);
    public sealed record TextSearchResult(string Query, int Total, int Offset, int Limit, int? NextOffset, IReadOnlyList<TextHit> Results, string? Note,
        int? TextsSearched = null, int? TextsTotal = null, int? ContinueFromText = null, IReadOnlyList<string>? NotReadable = null);
    public sealed record RelatedNode(string Id, string Title, string Kind, string? Type, string Collection, string Url, int Depth, string? Text, JsonObject? Data, string? CollectionId = null);
    /* 2026-11-05 (Prompt 24) — CrossBase: die Kante ist ein Verweis in eine andere Baza wiedzy; 2026-12-26 — Binds: true, wenn er bindet, sonst ein Angebot. */
    public sealed record RelatedEdge(string From, string To, string Field, string? Locator, bool CrossBase = false, bool? Binds = null);
    public sealed record RelatedResult(string Root, IReadOnlyList<RelatedNode> Nodes, IReadOnlyList<RelatedEdge> Edges, int OutsideReferences, bool Truncated);
    public sealed record DocHit(string Id, string Title, string Url);
    public sealed record DocHits(IReadOnlyList<DocHit> Results);
    public sealed record Document(string Id, string Title, string Text, string Url, IReadOnlyDictionary<string, string> Metadata);

    /* -- Öffnen ---------------------------------------------------------------------------------- */

    /// <summary>Alle freigegebenen Links dieses Aufrufs, offen und als einer.</summary>
    internal static async Task<AiAccess.Opened> OpenAsync(IHttpContextAccessor http, Db db, IConfiguration config, CancellationToken ct)
    {
        var ctx = http.HttpContext ?? throw new McpException("unauthorized: brak kontekstu żądania.");
        var secrets = ctx.Items[AiMcp.SecretsKey] as List<string> ?? [];
        var ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "?";
        var opened = new List<AiAccess.Opened>();
        var limited = false;
        foreach (var secret in secrets)
        {
            var (one, problem) = await AiAccess.OpenLinkAsync(db, secret, ip, "", ct);
            if (one is not null) opened.Add(one);
            else if (problem == AiAccess.LinkProblem.TooManyRequests) limited = true;
        }
        if (opened.Count == 0)
            throw new McpException(limited
                ? "rate_limited: za dużo zapytań na minutę — spróbuj za chwilę."
                : ctx.Items[AiMcpConnections.ConnectionKey] is AiMcpConnections.Opened
                    ? $"no_areas: this connection has no working area right now (none added, removed, or their links expired). The user adds or renews areas in Recreatio — {AiMcp.ManageUrl(config)} — no reconnection is needed; call list_collections again afterwards."
                    : "unauthorized: żaden z udostępnionych linków już nie działa (usunięty, wygasły albo jego twórca nie prowadzi już grupy). Połącz Recreatio ponownie.");
        var all = AiAccess.Opened.Combine(opened);
        foreach (var o in opened) o.Dispose();
        var app = AppOrigin(config);
        all.UrlOf = item => AppUrl(app, item);
        return all;
    }

    /// <summary>Wo die App liegt (für Adressen der Einträge): <c>Api:App</c>, sonst der erste Ursprung aus <c>Api:Origins</c>.</summary>
    internal static string AppOrigin(IConfiguration config) =>
        (config["Api:App"] ?? (config["Api:Origins"] ?? "https://recreatio.pl").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).FirstOrDefault() ?? "https://recreatio.pl").TrimEnd('/');

    /// <summary>Der Eintrag in der App — öffnet ihn nur, wer seinen Bereich liest.</summary>
    internal static string AppUrl(string app, AiAccess.Item item) => item.From.Part switch
    {
        "liturgy" => $"{app}/#/workspace/library/{Ids.ToText(item.From.LibraryId)}/resource/{item.Id}",
        "books" => $"{app}/#/workspace/library/{Ids.ToText(item.From.LibraryId)}/{item.Id}",
        "writing" => $"{app}/#/workspace/scriptorium/{Ids.ToText(item.From.LibraryId)}/{item.Id}",
        "studio" => $"{app}/#/workspace/cantorium/{Ids.ToText(item.From.LibraryId)}/{item.Id}",
        "orbis" => $"{app}/#/workspace/orbis/{Ids.ToText(item.From.LibraryId)}",
        _ => $"{app}/#/workspace/knowledge/{Ids.ToText(item.From.LibraryId)}/wpisy/{item.Id}"
    };

    private static AiAccess.Item Find(AiAccess.Opened o, string id) =>
        (id.TrimStart().StartsWith("@@", StringComparison.Ordinal) ? o.GetCross(id) : o.Get(id))
        ?? throw new McpException(id.TrimStart().StartsWith("@@", StringComparison.Ordinal)
            ? $"not_found: „{id}” nie wskazuje wpisu w udostępnionej bazie wiedzy (ta baza nie jest udostępniona temu dostępowi albo nie ma w niej takiego wpisu). Zobacz list_collections."
            : $"not_found: w udostępnionych zbiorach nie ma wpisu o id ani kluczu „{id}”. Szukaj przez search_entries.");

    private static LinkInfo LinkOf(AiAccess.Opened o, AiAccess.Link l) => !l.Outside && o.Get(l.Id) is AiAccess.Item to
        ? new LinkInfo(l.Field, to.Id, to.Title, to.KindName, l.Locator, false, o.Url(to), RefOf(to), Ids.ToText(to.From.LibraryId), to.From.Name)
        : new LinkInfo(l.Field, l.Id, null, null, null, true, null);

    /// <summary>
    /// 2026-11-05 (Prompt 24) — EIN VERWEIS IN EINE ANDERE BAZA als Link: das Ziel mit seinem Titel und der Baza, in der es liegt
    /// (Id: seine Kennung; eine Erzählung: ihr „@name"); Ref: der Verweis, wie er geschrieben steht. Zerwany:
    /// nur die Baza. Nicht geteilt oder unbekannt: nur der Verweis selbst (2026-12-26: auch nicht der Name, den die verweisende für sie trägt).
    /// </summary>
    private static LinkInfo CrossLinkOf(AiAccess.Opened o, AiAccess.CrossTarget t) => t switch
    {
        { Item: AiAccess.Item to } => new LinkInfo(t.Cross.Field, to.Id, to.Title, to.KindName, null, false, o.Url(to), t.Cross.Text,
            Ids.ToText(to.From.LibraryId), to.From.Name, true, "ok", t.Cross.Label, BindsOf(t)),
        { FlowRef: string fr } => new LinkInfo(t.Cross.Field, fr, t.FlowName, "flow", null, false, null, t.Cross.Text,
            t.World.LibraryId is Guid g ? Ids.ToText(g) : null, t.World.Name, true, "ok", t.Cross.Label, BindsOf(t)),
        _ => new LinkInfo(t.Cross.Field, t.Cross.Text, null, null, null, true, null, t.Cross.Text,
            t.World.LibraryId is Guid g ? Ids.ToText(g) : null, t.World.Name, true, t.State, t.Cross.Label, BindsOf(t))
    };

    private static bool? BindsOf(AiAccess.CrossTarget t) => t.Cross.Binds ? true : null;

    /// <summary>2026-11-05 (Prompt 23, D7) — der bleibende Name eines Eintrags als „@name" (aus dem Import), sonst <c>null</c>.</summary>
    internal static string? RefOf(AiAccess.Item item) => string.IsNullOrWhiteSpace(item.Ref) ? null : "@" + item.Ref.TrimStart('@');

    /// <summary>
    /// 2026-11-05 (Prompt 23, D6/D7) — DIE NAMEN NEBEN DEN KENNUNGEN: jede Kennung, die in den Daten steht (ein Wert, ein Wert in
    /// einer Liste, <c>value</c> eines Verweises mit Stelle), mit dem bleibenden Namen ihres Eintrags — die Daten selbst bleiben,
    /// wie sie gespeichert sind. Leer: keine genannte Kennung hat einen Namen.
    /// </summary>
    public static Dictionary<string, string> NamesIn(JsonElement data, Func<string, string?> refOf)
    {
        var found = new Dictionary<string, string>(StringComparer.Ordinal);
        void Walk(JsonElement e, int depth)
        {
            if (depth > 12) return;
            switch (e.ValueKind)
            {
                case JsonValueKind.String:
                    var s = e.GetString() ?? "";
                    if (s.Length >= 8 && s.Length <= 64 && !found.ContainsKey(s) && !s.Contains(' ') && refOf(s) is string name) found[s] = name;
                    break;
                case JsonValueKind.Array:
                    foreach (var x in e.EnumerateArray()) Walk(x, depth + 1);
                    break;
                case JsonValueKind.Object:
                    foreach (var p in e.EnumerateObject()) Walk(p.Value, depth + 1);
                    break;
            }
        }
        Walk(data, 0);
        return found;
    }

    private static IReadOnlyDictionary<string, string>? NamesOf(AiAccess.Opened o, AiAccess.Item item)
    {
        var names = NamesIn(item.Data, id => o.Get(id) is AiAccess.Item to && string.Equals(to.Id, id, StringComparison.OrdinalIgnoreCase) ? RefOf(to) : null);
        return names.Count == 0 ? null : names;
    }

    private static JsonObject ObjectOf(JsonElement e) => e.ValueKind == JsonValueKind.Object ? JsonNode.Parse(e.GetRawText())!.AsObject() : [];
    private static JsonArray ArrayOf(JsonElement e) => e.ValueKind == JsonValueKind.Array ? JsonNode.Parse(e.GetRawText())!.AsArray() : [];

    /// <summary>
    /// Die Arten eines Eintrags mit ihren Feldern. 2026-12-06 — <paramref name="mode"/>: <c>filled</c> (Vorgabe) nur die Felder, die in
    /// seinen Daten einen Wert haben (ein Pytanie hat ~70 Felder für 13 Formen — ganz waren das ~15 000 Tokens je get_entry),
    /// <c>full</c> alle (wie bis dahin), <c>none</c> keine (die Arten stehen in get_schema).
    /// </summary>
    internal static JsonArray SchemaOf(AiAccess.Item item, string mode = "filled")
    {
        if (mode == "none") return [];
        var kinds = item.Kinds.Length > 0 ? item.Kinds : [item.Kind];
        var list = item.From.Kinds.ValueKind == JsonValueKind.Array
            ? item.From.Kinds.EnumerateArray().Where(k => k.TryGetProperty("id", out var id) && id.ValueKind == JsonValueKind.String && kinds.Contains(id.GetString())).ToList()
            : [];
        if (mode == "full") return new JsonArray(list.Select(k => (JsonNode?)JsonNode.Parse(k.GetRawText())).ToArray());
        bool Filled(JsonElement field) =>
            field.TryGetProperty("key", out var key) && key.ValueKind == JsonValueKind.String && item.Data.ValueKind == JsonValueKind.Object
            && item.Data.TryGetProperty(key.GetString()!, out var v) && v.ValueKind switch
            {
                JsonValueKind.Null or JsonValueKind.Undefined => false,
                JsonValueKind.String => v.GetString() is { Length: > 0 },
                JsonValueKind.Array => v.GetArrayLength() > 0,
                JsonValueKind.Object => v.EnumerateObject().Any(),
                _ => true
            };
        var output = new JsonArray();
        foreach (var k in list)
        {
            var kind = new JsonObject();
            foreach (var p in k.EnumerateObject())
                kind[p.Name] = p.Name == "fields" && p.Value.ValueKind == JsonValueKind.Array
                    ? new JsonArray(p.Value.EnumerateArray().Where(Filled).Select(f => (JsonNode?)JsonNode.Parse(f.GetRawText())).ToArray())
                    : JsonNode.Parse(p.Value.GetRawText());
            output.Add(kind);
        }
        return output;
    }

    /// <summary>Was <c>get_entry</c> als <c>schema</c> versteht: filled (Vorgabe), full oder none.</summary>
    internal static string SchemaMode(string? schema) => (schema ?? "").Trim().ToLowerInvariant() switch
    {
        "full" or "all" or "true" => "full",
        "none" or "no" or "off" or "false" => "none",
        _ => "filled"
    };

    /* -- Werkzeuge --------------------------------------------------------------------------------- */

    [McpServerTool(Name = "list_collections", Title = "Zbiory Recreatio", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("List the collections the user authorized: Libraries (sources: works, quotes, persons), Scriptoria (own texts, deliveries, projects), knowledge bases (Cogita) and Cantoria (recording sessions — their notes: get_cantorium_sessions). For each: id, area, number of entries, the kinds of entries with counts, and when its snapshot was made. Call this first.")]
    public static async Task<CollectionsResult> ListCollections(IHttpContextAccessor http, Db db, IConfiguration config, CancellationToken cancellationToken)
    {
        /* 0138 — eine Verbindung ohne geltenden Bereich: eine leere Liste mit dem Weg, einen hinzuzufügen (kein Fehler). */
        if (http.HttpContext?.Items[AiMcpConnections.ConnectionKey] is AiMcpConnections.Opened { Secrets.Count: 0 } empty)
            return new CollectionsResult([], empty.Expires.ToString("O"),
                $"This connection has no working area right now. The user adds areas (or renews expired ones) in Recreatio: {AiMcp.ManageUrl(config)} — no reconnection is needed; they appear here at the next call.");
        using var o = await OpenAsync(http, db, config, cancellationToken);
        var collections = o.Parts.Select(p => new CollectionInfo(
                Ids.ToText(p.LibraryId), p.Part, AiAccess.PartLabel(p.Part), p.Name, p.AreaName, p.Part == "orbis" ? AiOrbisTools.TowersIn(p) : p.Items.Count, p.MadeAt, true,
                p.Part == "orbis" ? AiOrbisTools.KindsIn(p) : p.Items.GroupBy(i => (i.Kind, i.KindName)).Select(g => new KindCount(g.Key.Kind, g.Key.KindName, g.Count())).OrderByDescending(k => k.Entries).ToList(), p.Texts.Count(t => t.Readable),
                p.Current, p.ChangedAt, p.Texts.Count(t => !t.Readable), TextsNoteOf(p)))
            .Concat(o.Missing.Select(m => new CollectionInfo(Ids.ToText(m.Library), m.Part, AiAccess.PartLabel(m.Part), AiAccess.PartLabel(m.Part), m.Area, 0, null, false, [], 0)))
            .ToList();
        return new CollectionsResult(collections, o.Expires.ToString("O"),
            "Ready = false: the collection's snapshot is not built yet — it is built right after the collection is created, after every import, and when someone who writes there opens it in Recreatio (the work view shows the AI state and has „Refresh for the AI now”); a snapshot made with an older snapshot format is rebuilt the same way. Its entries are not missing, only not yet readable here. SnapshotCurrent = false: the collection changed after the snapshot was made (ChangedAt) — what you read here is the state at SnapshotMadeAt; the browser of someone who writes there rebuilds it (right after an import, otherwise within a minute of the last change while the app is open). Texts = readable full texts of works stored in the collection (read them with list_texts / read_text); TextsNotReadable = texts that exist but cannot be read here (list_texts says why, with sizes) — each text stands on its own, one large book never hides the others. Areas the user adds to this connection in Recreatio appear here at the next call, without reconnecting; get_access_overview shows the authorized areas, their hierarchy and permissions.");
    }

    [McpServerTool(Name = "get_schema", Title = "Rodzaje wpisów", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("The entry types (kinds) of the authorized collections with their fields: key, label, type (line, text, markup, blocks, ref, refs, number, date, choice …), what a field means (says), reference targets (to: kind ids), multiplicity (multi) and options. Use it to interpret entry data. Optionally limit to one collection (id or name).")]
    public static async Task<SchemaResult> GetSchema(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Collection id or name; empty for all.")] string? collection = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        var parts = o.Parts.Where(p => string.IsNullOrWhiteSpace(collection)
            || string.Equals(Ids.ToText(p.LibraryId), collection.Trim(), StringComparison.OrdinalIgnoreCase)
            || AiAccess.Fold(p.Name) == AiAccess.Fold(collection)).ToList();
        if (parts.Count == 0 && !string.IsNullOrWhiteSpace(collection))
            throw new McpException($"not_found: nie ma udostępnionego zbioru „{collection}”. Zobacz list_collections.");
        return new SchemaResult(parts.Select(p => new CollectionSchema(Ids.ToText(p.LibraryId), p.Name, p.Part, p.AreaName,
            ArrayOf(p.Kinds))).ToList());
    }

    [McpServerTool(Name = "search_entries", Title = "Szukaj wpisów", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Search or list entries. All words must occur (in title, key, kind or content); case and Polish letters do not matter; words of 1–2 characters count only as whole words, and entries where the words stand together (\"J 21\" in \"J 21,15-17\") come first. Without a query it lists everything in a stable order. Filter by collection (id, name, a knowledge base's lasting name such as \"historia\", or books/writing/knowledge/liturgy) — several at once with collections (or a comma-separated collection) — or by a group of worlds (group: its id or name, get_knowledge_setup), and kind (kind id or name, e.g. Komentarz, Cytat, Kazanie). Page with offset/limit until nextOffset is null.")]
    public static async Task<SearchResult> SearchEntries(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Words to find; empty to list all.")] string? query = null,
        [Description("Collection id, name, lasting name of a knowledge base, or books / writing / knowledge; several separated by commas.")] string? collection = null,
        [Description("Kind id or name, e.g. Komentarz.")] string? kind = null,
        [Description("Results per page, 1–50 (default 20); with includeData up to 200.")] int limit = 20,
        [Description("How many results to skip.")] int offset = 0,
        [Description("Also return each entry's full data as stored, with the lasting names (\"@…\") of the entries its ids name (names: id → \"@name\") — read a whole kind (e.g. kind=question) in a few pages of up to 200 (default false).")] bool includeData = false,
        [Description("Several collections at once (each an id, name, lasting name or part), e.g. [\"fizyka\", \"historia\"] — results from all of them, each hit names its collection.")] string[]? collections = null,
        [Description("Only the knowledge bases that say they belong to this group of worlds (its id or name, as get_knowledge_setup lists it) — among those shared with this access.")] string? group = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return SearchOf(o, query, collection, collections, kind, limit, offset, includeData, group);
    }

    /// <summary>
    /// 2026-11-05 (Prompt 24) — der Kern von <c>search_entries</c> (ohne Link prüfbar): ein Zbiór oder mehrere — <c>collections</c>,
    /// oder <c>collection</c> mit Kommas, wenn er als Ganzes keinen Zbiór nennt.
    /// </summary>
    public static SearchResult SearchOf(AiAccess.Opened o, string? query, string? collection, string[]? collections, string? kind, int limit, int offset, bool includeData, string? group = null)
    {
        limit = Math.Clamp(limit, 1, includeData ? 200 : 50);
        offset = Math.Max(0, offset);
        var terms = AiAccess.Terms(query);
        var wanted = new List<string>();
        if (!string.IsNullOrWhiteSpace(collection))
        {
            var whole = collection.Trim();
            var one = o.Items.Any(i => AiAccess.InPart(i, whole));
            wanted.AddRange(one || !whole.Contains(',') ? [whole] : whole.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries));
        }
        if (collections is not null) wanted.AddRange(collections.Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()));
        var members = string.IsNullOrWhiteSpace(group) ? null : GroupMembers(o, group);
        var (found, all) = AiAccess.FindIn(members is null ? o.Items : o.Items.Where(i => members.Contains(i.From)), query, wanted, kind);
        var page = found.Skip(offset).Take(limit).Select(i => new SearchHit(i.Id, i.Title, i.KindName, i.TypeName, i.Key, i.From.Name, i.From.AreaName,
            AiAccess.Snippet(i.Plain, terms), o.Url(i), RefOf(i), includeData ? DataOf(i.Data) : null, includeData ? NamesOf(o, i) : null, Ids.ToText(i.From.LibraryId), i.State)).ToList();
        return new SearchResult(terms.Count == 0 ? null : query!.Trim(), terms.Count == 0 ? "list" : all ? "all words" : "some words (nothing had all of them)",
            found.Count, offset, limit, offset + limit < found.Count ? offset + limit : null, page,
            o.Missing.Count == 0 ? null : $"{o.Missing.Count} collection(s) have no snapshot yet; their entries are not searchable now.");
    }

    [McpServerTool(Name = "get_entry", Title = "Wpis", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("One complete entry by id, citation key, lasting name (\"@bosko/turyn\", also \"@<id>\") or a reference into another knowledge base (\"@@historia:@historia/rewolucja\"): its data exactly as stored (references are ids), its lasting name (ref) and the lasting names of the ids in its data (names: id → \"@name\" — the same names as get_knowledge_setup and the import), the meaning of its fields (schema: by default only the fields that have a value in this entry; schema = \"full\" for every field of its kinds, \"none\" to leave it out — get_schema has all kinds), its outgoing references with the field they come from and their locator (links, each with its ref and collection), the entries that refer to it (linkedFrom), and a readable text rendering with titles in place of ids. Links with crossBase = true point into ANOTHER knowledge base (value \"@@handle:@name\"): with binds = true the target there is needed first (a field with \"prerequisite\": \"up\") or proved by a right answer (\"covers\"), otherwise it is an offer to read on — collection names that base, state is ok, outside (no base of that name is shared with this access; nothing more is said about it) or broken (the target no longer exists there). In Library and Scriptorium, state says whether the entry is finished (\"finished\": on the shelf) or still being built (\"building\": in the workshop — a draft of a new version, a text not yet ready).")]
    public static async Task<EntryResult> GetEntry(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Entry id (UUID), citation key, lasting name (\"@name\") or \"@@base:@name\".")] string id,
        [Description("Which field definitions to return in schema: filled (default) = only the fields that have a value in this entry, full = every field of its kinds (large for questions), none = no schema.")] string? schema = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return EntryOf(o, id, schema);
    }

    /// <summary>Der Kern von <c>get_entry</c> — ohne Link prüfbar. <paramref name="schema"/>: filled (Vorgabe), full, none (<see cref="SchemaMode"/>).</summary>
    public static EntryResult EntryOf(AiAccess.Opened o, string id, string? schema = null)
    {
        var item = Find(o, id);
        return new EntryResult(item.Id, item.Title, item.KindName, item.Kind, item.Kinds.Length > 0 ? item.Kinds : [item.Kind], item.TypeName, item.Key, item.Tell,
            item.From.Name, Ids.ToText(item.From.LibraryId), item.From.Part, item.From.AreaName, item.UpdatedAt, o.Url(item),
            DataOf(item.Data), SchemaOf(item, SchemaMode(schema)),
            [.. o.LinksOf(item).Select(l => LinkOf(o, l)), .. o.CrossLinksOf(item).Select(t => CrossLinkOf(o, t))],
            [.. o.Backlinks(item).Take(100).Select(b => new LinkInfo(b.Link.Field, b.From.Id, b.From.Title, b.From.KindName, b.Link.Locator, false, o.Url(b.From), RefOf(b.From), Ids.ToText(b.From.From.LibraryId), b.From.From.Name)),
             .. o.CrossBacklinks(item).Take(100).Select(b => new LinkInfo(b.Target.Cross.Field, b.From.Id, b.From.Title, b.From.KindName, null, false, o.Url(b.From), RefOf(b.From),
                 Ids.ToText(b.From.From.LibraryId), b.From.From.Name, true, "ok", b.Target.Cross.Label, BindsOf(b.Target)))],
            AiAccess.Render(item, o),
            o.Texts.Where(t => t.Work == item.Id).Select(t => new TextRef(t.Id, t.From.Name, t.Parts.Count, t.Parts.Sum(x => x.Words))).ToList(),
            RefOf(item), NamesOf(o, item), item.State);
    }

    [McpServerTool(Name = "get_related", Title = "Powiązane wpisy", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Follow references from an entry to reconstruct a network, e.g. a comment with its grounds and objections and theirs in turn. Breadth-first up to depth 1–3; direction out (what it refers to), in (what refers to it) or both; optionally only some fields (e.g. [\"grounds\", \"objections\"]). Returns nodes with their readable text and collection, and the edges with field and locator. References into other knowledge bases (\"@@base:@name\") are followed too when that base is shared — such edges have crossBase = true (they bind only in a field with \"prerequisite\": \"up\", in a story's \"needs\" and in \"covers\", then binds = true; elsewhere they are offers). References outside the authorization are only counted.")]
    public static async Task<RelatedResult> GetRelated(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Entry id (UUID), citation key, lasting name or \"@@base:@name\" to start from.")] string id,
        [Description("How many steps to follow, 1–3 (default 2).")] int depth = 2,
        [Description("out, in or both (default out).")] string direction = "out",
        [Description("Only follow these fields (field keys); empty for all.")] string[]? fields = null,
        [Description("Also return each node's raw data (default false).")] bool includeData = false,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return RelatedOf(o, id, depth, direction, fields, includeData);
    }

    /// <summary>Der Kern von <c>get_related</c> — ohne Link prüfbar; 2026-11-05 (Prompt 24) auch über Verweise in andere Bazy.</summary>
    public static RelatedResult RelatedOf(AiAccess.Opened o, string id, int depth, string direction, string[]? fields, bool includeData)
    {
        var root = Find(o, id);
        depth = Math.Clamp(depth, 1, 3);
        var outward = direction is "out" or "both" || string.IsNullOrWhiteSpace(direction);
        var inward = direction is "in" or "both";
        var only = fields is { Length: > 0 } ? new HashSet<string>(fields, StringComparer.OrdinalIgnoreCase) : null;

        var nodes = new List<RelatedNode>();
        var edges = new List<RelatedEdge>();
        var seen = new Dictionary<string, int> { [root.Id] = 0 };
        var queue = new Queue<AiAccess.Item>([root]);
        var outside = 0;
        var truncated = false;
        nodes.Add(Node(root, 0));
        while (queue.Count > 0)
        {
            var at = queue.Dequeue();
            var level = seen[at.Id];
            if (level >= depth) continue;
            var steps = new List<(AiAccess.Item To, RelatedEdge Edge)>();
            if (outward)
            {
                foreach (var l in o.LinksOf(at))
                {
                    if (only is not null && !only.Contains(l.Field)) continue;
                    if (l.Outside || o.Get(l.Id) is not AiAccess.Item to) { outside++; continue; }
                    steps.Add((to, new RelatedEdge(at.Id, to.Id, l.Field, l.Locator)));
                }
                foreach (var t in o.CrossLinksOf(at))
                {
                    if (only is not null && !only.Contains(t.Cross.Field)) continue;
                    if (t.Item is not AiAccess.Item to) { outside++; continue; }
                    steps.Add((to, new RelatedEdge(at.Id, to.Id, t.Cross.Field, null, true, BindsOf(t))));
                }
            }
            if (inward)
            {
                foreach (var (from, l) in o.Backlinks(at))
                {
                    if (only is not null && !only.Contains(l.Field)) continue;
                    steps.Add((from, new RelatedEdge(from.Id, at.Id, l.Field, l.Locator)));
                }
                foreach (var (from, t) in o.CrossBacklinks(at))
                {
                    if (only is not null && !only.Contains(t.Cross.Field)) continue;
                    steps.Add((from, new RelatedEdge(from.Id, at.Id, t.Cross.Field, null, true, BindsOf(t))));
                }
            }
            foreach (var (to, edge) in steps)
            {
                if (!edges.Contains(edge)) edges.Add(edge);
                if (seen.ContainsKey(to.Id)) continue;
                if (nodes.Count >= MaxRelated) { truncated = true; continue; }
                seen[to.Id] = level + 1;
                nodes.Add(Node(to, level + 1));
                queue.Enqueue(to);
            }
        }
        return new RelatedResult(root.Id, nodes, edges, outside, truncated);

        RelatedNode Node(AiAccess.Item item, int at) => new(item.Id, item.Title, item.KindName, item.TypeName, item.From.Name, o.Url(item), at,
            AiAccess.Render(item, o), includeData ? DataOf(item.Data) : null, Ids.ToText(item.From.LibraryId));
    }


    /* -- 2026-10-24: die vollständigen Texte der Werke ------------------------------------------------- */

    private const int MaxTextBlocks = 200;

    /* 2026-10-27 — Seiten einer Serie („12*", „3'") so, wie sie im Buch stehen (`AiAccess.PageWord`). */
    private static string PagesText(int? from, int? to) => from is not int f ? "" : to is not int t || t == f ? $"s. {AiAccess.PageWord(f)}" : $"s. {AiAccess.PageWord(f)}–{AiAccess.PageWord(t)}";
    private static string? PagesOf(int[]? pages) => pages is { Length: 2 } ? PagesText(pages[0], pages[1]) : null;

    /// <summary>Wo der Czytnik der App den Text (an dieser Stelle) aufschlägt — nur für den, der die Bibliothek liest.</summary>
    private static string ReaderUrl(IConfiguration config, AiAccess.TextDoc text, string? place = null) =>
        $"{AppOrigin(config)}/#/workspace/library/{Ids.ToText(text.From.LibraryId)}/{text.Work}/tekst{(string.IsNullOrWhiteSpace(place) ? "" : "/" + Uri.EscapeDataString(place))}";

    private static AiAccess.TextDoc FindText(AiAccess.Opened o, string text)
    {
        var found = o.Text(text);
        if (found is not null) return found.Readable ? found : throw new McpException($"unreadable: {AiAccess.UnreadableWhy(found)} — „{o.WorkTitle(found)}” ({found.Id}).");
        /* 2026-11-22 (0145) — ein Werk eines Behälters im alten Format, dessen Texte zusammen zu gross waren: kein not_found. */
        var omitted = o.Parts.Where(p => p.TextsOmitted).ToList();
        if (omitted.Count > 0 && o.Get(text) is AiAccess.Item work && omitted.Any(p => p.LibraryId == work.From.LibraryId))
            throw new McpException($"unreadable: the work „{work.Title}” may have a full text in „{work.From.Name}”, but that collection's snapshot is in the old format, where all its full texts were too large together. The next snapshot rebuild (any change in the collection, or \"Odśwież\" in Dostęp dla AI) makes every text readable on its own.");
        throw new McpException($"not_found: w udostępnionych zbiorach nie ma pełnego tekstu „{text}” (podaj id tekstu albo id / klucz dzieła). Zobacz list_texts.");
    }

    /// <summary>
    /// 2026-11-22 (0145) — WAS EIN BEHÄLTER ÜBER SEINE TEXTE SAGT: welche Werke (mit Grössen) nicht lesbar sind und warum —
    /// oder im alten Format, dass alle zusammen zu gross waren. `null`: alles lesbar.
    /// </summary>
    private static string? TextsNoteOf(AiAccess.Snapshot p)
    {
        if (p.TextsOmitted) return $"Full texts of „{p.Name}” are not readable: its snapshot is still in the old format (all texts in one file, which became too large). The next rebuild converts it — then every text is stored and read on its own (one large book never hides the others).";
        var bad = p.Texts.Where(t => !t.Readable).ToList();
        if (bad.Count == 0) return null;
        return $"In „{p.Name}” {bad.Count} of {p.Texts.Count} full texts are not readable here: " + string.Join("; ", bad.Take(12).Select(t => $"{t.WorkTitle ?? t.Work} ({t.Reason}, {t.Words} words / {t.Bytes} bytes)")) + (bad.Count > 12 ? $"; … +{bad.Count - 12}" : "") + ". All other texts are readable.";
    }

    /// <summary>2026-11-22 (0145) — die Blöcke eines Teils holen; was nicht geht, wird ein klarer Fehler dieses Textes.</summary>
    private static async Task EnsureOrSay(AiAccess.TextDoc t, AiAccess.TextPart p, CancellationToken ct)
    {
        try { await AiAccess.EnsureAsync(t, p, ct); }
        catch (AiAccess.TextUnavailable e) { throw new McpException($"unreadable: {e.Message}"); }
    }

    private static TextBlockInfo BlockWithWords(AiAccess.TextBlock b) => BlockOf(b) with { Words = AiAccess.WordsOf(b) };

    private static TextBlockInfo BlockOf(AiAccess.TextBlock b) => new(b.Index, b.Type, b.Loc, b.At, b.PageFrom is null ? null : PagesText(b.PageFrom, b.PageTo), b.Text,
        b.Labels.Count == 0 ? null : b.Labels, b.Within.Count == 0 ? null : b.Within);

    [McpServerTool(Name = "list_texts", Title = "Pełne teksty", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("List the full texts of works in the authorized collections (a book, an article, the Bible, a Church document…): the work, how places are written in it (scheme: pages, bible, numbered, aquinas, decimal, sections, outline), and its parts with their first and last place and pages. A work entry (get_entry) also names its full texts. Every text is listed with readable (true/false), reason (too_large, excluded = switched off by the owner, not_uploaded), bytes and the limit that applies — each text is stored and read on its own, so one large book never hides the others. Filter by collection or work (id or citation key).")]
    public static async Task<TextsResult> ListTexts(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Collection id or name; empty for all.")] string? collection = null,
        [Description("Work id or citation key; empty for all.")] string? work = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        var texts = o.Texts.Where(t => string.IsNullOrWhiteSpace(collection)
                || string.Equals(Ids.ToText(t.From.LibraryId), collection.Trim(), StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(t.From.Name) == AiAccess.Fold(collection))
            .Where(t => string.IsNullOrWhiteSpace(work) || o.Text(work) == t || t.Work == work.Trim().ToLowerInvariant())
            .Select(t => new TextInfo(t.Id, t.Work, o.WorkTitle(t), t.WorkKey ?? o.Get(t.Work)?.Key, t.From.Name, Ids.ToText(t.From.LibraryId), t.From.AreaName, t.Scheme,
                t.Words,
                t.Parts.Select(p => new TextPartInfo(p.Key, p.Label, p.Order, p.First, p.Last, PagesOf(p.Pages), p.BlockCount, p.Words)).ToList(),
                ReaderUrl(config, t), t.Readable, t.Readable ? null : t.Reason, t.From.Version >= 2 ? t.Bytes : null, t.From.Version >= 2 ? t.Limit : null))
            .ToList();
        var notes = o.Parts.Where(p => string.IsNullOrWhiteSpace(collection) || string.Equals(Ids.ToText(p.LibraryId), collection.Trim(), StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(p.Name) == AiAccess.Fold(collection))
            .Select(TextsNoteOf).OfType<string>().ToList();
        return new TextsResult(texts, notes.Count == 0 ? null : string.Join(" ", notes));
    }

    [McpServerTool(Name = "read_text", Title = "Czytaj tekst", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Read a full text exactly as transcribed. Either by place (locator) — written as in the work: \"J 21,15\", a whole unit \"J 21\", a range \"J 21,15-17\" or \"I, q. 2, a. 3 - I, q. 2, a. 3, ad 1\", \"nr 24\", \"2.0121\", \"§ 43\", or pages \"s. 45-47\" (also pages of a separately numbered part, written as printed: \"s. 12*\", \"s. 3'\", \"s. (7)\", \"s. A12\") — or part by part (part key from list_texts, start block, limit). Each block carries its place (place), its own number (loc) and pages; [s. 46] marks a page break, [^3] a footnote reference, word[?] an uncertain reading, […] a gap; formulas are LaTeX in $…$ and $$…$$ (a literal dollar is \\$). In textbooks the locator may also be a label as printed — \"Twierdzenie 2.3\", \"Lemat 4.1\", \"(2.4)\" for an equation, \"Rys. 1.2\" — which returns the whole statement with its content; blocks of a statement carry \"within\" (definition, theorem, proof …), numbered blocks carry \"labels\". With words = true every block of running text also lists its words, numbered from 1 — stable for this edition: a text lab names a segment as {\"work\", \"loc\", \"words\": [first, last]} by these numbers (guide-kits). Page with nextStart.")]
    public static async Task<TextReadResult> ReadText(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Text id, or the work's id or citation key.")] string text,
        [Description("A place in the work, e.g. J 21,15-17, nr 24, s. 45. Empty to read a part from a block.")] string? locator = null,
        [Description("Part key (from list_texts); with a locator it limits the search to this part.")] string? part = null,
        [Description("First block to read when reading part by part (default 0).")] int start = 0,
        [Description("Blocks to return, 1–200 (default 40).")] int limit = 40,
        [Description("Also list the numbered words of each block (for the segments of a text lab).")] bool words = false,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        Func<AiAccess.TextBlock, TextBlockInfo> shape = words ? BlockWithWords : BlockOf;
        var t = FindText(o, text);
        limit = Math.Clamp(limit, 1, MaxTextBlocks);
        var parts = string.IsNullOrWhiteSpace(part) ? t.Parts : t.Parts.Where(p => string.Equals(p.Key, part.Trim(), StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(p.Label) == AiAccess.Fold(part)).ToList();
        if (parts.Count == 0) throw new McpException($"not_found: ten tekst nie ma części „{part}”. Części: {string.Join(", ", t.Parts.Select(p => p.Key))}.");
        if (!string.IsNullOrWhiteSpace(locator))
        {
            foreach (var p in parts)
            {
                /* 2026-11-22 (0145) — Teil für Teil holen, bis die Stelle da ist (nur die Stücke dieses Textes). */
                await EnsureOrSay(t, p, cancellationToken);
                if (AiAccess.Locate(p, locator, t.Scheme) is not (int first, int last)) continue;
                var end = Math.Min(last, first + MaxTextBlocks - 1);
                var shown = p.Blocks.Skip(first).Take(end - first + 1).ToList();
                return new TextReadResult(t.Id, t.Work, o.WorkTitle(t), p.Key, p.Label, locator.Trim(), true, first, end, end < last ? end + 1 : null,
                    shown.Select(shape).ToList(), AiAccess.RenderBlocks(shown),
                    end < last ? $"The place spans {last - first + 1} blocks; read on with part=\"{p.Key}\" and start={end + 1}." : null,
                    ReaderUrl(config, t, locator.Trim()));
            }
            return new TextReadResult(t.Id, t.Work, o.WorkTitle(t), "", "", locator.Trim(), false, null, null, null, [], "",
                $"The place „{locator}” is not in this text. Places are written as in the text; its parts: {string.Join("; ", t.Parts.Select(p => $"{p.Key} ({p.Label}): {p.First ?? "?"} – {p.Last ?? "?"}{(PagesOf(p.Pages) is string pg ? ", " + pg : "")}"))}. Try a whole unit, pages, or search_text.",
                ReaderUrl(config, t));
        }
        var at = parts[0];
        await EnsureOrSay(t, at, cancellationToken);
        start = Math.Clamp(start, 0, Math.Max(0, at.Blocks.Count - 1));
        var page = at.Blocks.Skip(start).Take(limit).ToList();
        var next = start + page.Count < at.Blocks.Count ? start + page.Count : (int?)null;
        var following = next is null ? t.Parts.SkipWhile(p => p != at).Skip(1).FirstOrDefault() : null;
        return new TextReadResult(t.Id, t.Work, o.WorkTitle(t), at.Key, at.Label, null, true, page.Count == 0 ? null : start, page.Count == 0 ? null : start + page.Count - 1, next,
            page.Select(shape).ToList(), AiAccess.RenderBlocks(page),
            next is null ? following is null ? "End of the text." : $"End of this part; the next part is „{following.Key}” ({following.Label})." : null,
            ReaderUrl(config, t, page.FirstOrDefault(b => b.At is not null)?.At));
    }

    [McpServerTool(Name = "search_text", Title = "Szukaj w tekstach", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Search the words of full texts (all words must occur in one block; case and Polish letters do not matter; blocks where the words stand together come first; formulas match by LaTeX command or by symbol: \"\\\\frac\", \"alpha\", \"∫\"). Returns the place, pages and a snippet of each block; read around it with read_text (locator = place). Optionally only one text (text id or work id / key) or one collection.")]
    public static async Task<TextSearchResult> SearchText(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Words to find.")] string query,
        [Description("Text id or work id / citation key; empty for all texts.")] string? text = null,
        [Description("Collection id or name; empty for all.")] string? collection = null,
        [Description("Results per page, 1–50 (default 20).")] int limit = 20,
        [Description("How many results to skip.")] int offset = 0,
        [Description("Continue a search over many texts from this text (the ContinueFromText of the previous answer), when the previous call stopped at its reading budget.")] int fromText = 0,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        limit = Math.Clamp(limit, 1, 50);
        offset = Math.Max(0, offset);
        var all = string.IsNullOrWhiteSpace(text) ? o.Texts.ToList() : [FindText(o, text)];
        if (!string.IsNullOrWhiteSpace(collection))
            all = all.Where(t => string.Equals(Ids.ToText(t.From.LibraryId), collection.Trim(), StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(t.From.Name) == AiAccess.Fold(collection)).ToList();
        /* 2026-11-22 (0145) — Text für Text, Stücke erst bei Bedarf, mit einem Budget; ein Text, der nicht geht, nimmt den anderen nichts. */
        var (searched, notReadable, stoppedAt) = await LoadForSearchAsync(all, Math.Max(0, fromText), cancellationToken);
        var found = AiAccess.SearchTexts(searched, query);
        var terms = AiAccess.Terms(query);
        var page = found.Skip(offset).Take(limit).Select(f => new TextHit(f.Text.Id, f.Text.Work, o.WorkTitle(f.Text), f.Part.Key, f.Part.Label, f.Block.Index, f.Block.At,
            f.Block.PageFrom is null ? null : PagesText(f.Block.PageFrom, f.Block.PageTo), AiAccess.Snippet(f.Block.Text, terms), ReaderUrl(config, f.Text, f.Block.At))).ToList();
        var note = all.Count == 0 ? "The authorized collections hold no full texts."
            : stoppedAt is int stop ? $"Searched texts {Math.Max(0, fromText) + 1}–{stop} of {all.Count} (the reading budget of one call was reached); call again with fromText={stop} for the rest."
            : null;
        return new TextSearchResult(query.Trim(), found.Count, offset, limit, offset + limit < found.Count ? offset + limit : null, page, note,
            searched.Count, all.Count, stoppedAt, notReadable.Count == 0 ? null : notReadable);
    }

    /// <summary>
    /// Die Texte zum Durchsuchen bereitstellen: ab `from`, jeder ganz oder gar nicht, bis das Budget des Aufrufs erreicht ist
    /// (dann `StoppedAt` = der Index des ersten nicht durchsuchten). Nicht lesbare Texte stehen mit ihrem Grund in `NotReadable`.
    /// </summary>
    public static async Task<(List<AiAccess.TextDoc> Searched, List<string> NotReadable, int? StoppedAt)> LoadForSearchAsync(IReadOnlyList<AiAccess.TextDoc> all, int from, CancellationToken ct)
    {
        var searched = new List<AiAccess.TextDoc>();
        var notReadable = new List<string>();
        for (var i = from; i < all.Count; i += 1)
        {
            var t = all[i];
            if (!t.Readable) { notReadable.Add($"{t.WorkTitle ?? t.Work}: {AiAccess.UnreadableWhy(t)}"); continue; }
            try
            {
                foreach (var p in t.Parts) await AiAccess.EnsureAsync(t, p, ct);
                searched.Add(t);
            }
            catch (AiAccess.TextUnavailable e) when (e.Message.StartsWith("budget:", StringComparison.Ordinal))
            {
                if (searched.Count == 0) { notReadable.Add($"{t.WorkTitle ?? t.Work}: larger than one call can read — search it alone (text=\"{t.Id}\")."); continue; }
                return (searched, notReadable, i);
            }
            catch (AiAccess.TextUnavailable e) { notReadable.Add($"{t.WorkTitle ?? t.Work}: {e.Message}"); }
        }
        return (searched, notReadable, null);
    }

    /// <summary>Ein Treffer im Text für die Standardsuche: <c>text:&lt;tekst&gt;:&lt;teil&gt;:&lt;block&gt;</c>.</summary>
    private static string TextHitId(AiAccess.TextDoc t, AiAccess.TextPart p, AiAccess.TextBlock b) => $"text:{t.Id}:{p.Key}:{b.Index}";

    /* -- Die Standardwerkzeuge für Recherche und Firmenwissen in ChatGPT ------------------------------- */

    [McpServerTool(Name = "search", Title = "Szukaj (standard)", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Standard search over all authorized Recreatio collections and the pages of the authorized areas: entries, passages of full texts and pages (id, title, url) for a query. Use fetch to read one.")]
    public static async Task<DocHits> Search(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Search words.")] string query,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        var (found, _) = AiAccess.Find(o.Items, query, null, null);
        var hits = found.Take(20).Select(i => new DocHit(i.Id, $"{i.Title} ({i.KindName}, {i.From.Name})", o.Url(i))).ToList();
        /* 2026-10-24 — und Stellen der vollständigen Texte (fetch liest die ganze Einheit). */
        var (searchable, _, _) = await LoadForSearchAsync(o.Texts.ToList(), 0, cancellationToken);
        foreach (var f in AiAccess.SearchTexts(searchable, query).Take(Math.Max(5, 20 - hits.Count)))
            hits.Add(new DocHit(TextHitId(f.Text, f.Part, f.Block), $"{o.WorkTitle(f.Text)}{(f.Block.At is null ? "" : ", " + f.Block.At)} (pełny tekst)", ReaderUrl(config, f.Text, f.Block.At)));
        /* 2026-11-15 — und die Seiten der freigegebenen Bereiche (fetch liest sie als Text: „page:<Pfad>"). */
        hits.AddRange(await PageHitsAsync(http, db, config, query, Math.Max(5, 25 - hits.Count), cancellationToken));
        return new DocHits(hits);
    }

    [McpServerTool(Name = "fetch", Title = "Pobierz wpis (standard)", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Standard fetch: the full readable text of one entry by id (from search), with its references and the entries referring to it; for a page (id \"page:<path>\") its title, lead and the words of each module.")]
    public static async Task<Document> Fetch(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Entry id from search.")] string id,
        CancellationToken cancellationToken = default)
    {
        if (id.StartsWith("page:", StringComparison.Ordinal)) return await FetchPageAsync(http, db, config, id, cancellationToken);
        using var o = await OpenAsync(http, db, config, cancellationToken);
        if (id.StartsWith("text:", StringComparison.Ordinal)) return await FetchPassageAsync(o, config, id, cancellationToken);
        var item = Find(o, id);
        var metadata = new Dictionary<string, string>
        {
            ["kind"] = item.KindName,
            ["collection"] = item.From.Name,
            ["part"] = AiAccess.PartLabel(item.From.Part),
            ["area"] = item.From.AreaName
        };
        if (item.TypeName is not null) metadata["type"] = item.TypeName;
        if (item.Key is not null) metadata["key"] = item.Key;
        if (item.UpdatedAt is not null) metadata["updatedAt"] = item.UpdatedAt;
        if (item.State is not null) metadata["state"] = item.State;
        return new Document(item.Id, item.Title, AiAccess.Render(item, o), o.Url(item), metadata);
    }

    /// <summary>Ein Treffer im Text, ganz: die Einheit seiner Stelle (oder die Blöcke um ihn), mit Werk und Stelle.</summary>
    private static async Task<Document> FetchPassageAsync(AiAccess.Opened o, IConfiguration config, string id, CancellationToken ct)
    {
        var bits = id.Split(':');
        if (bits.Length != 4 || !int.TryParse(bits[3], out var index)) throw new McpException($"not_found: nieczytelny identyfikator „{id}”.");
        var t = FindText(o, bits[1]);
        var p = t.Parts.FirstOrDefault(x => x.Key == bits[2]) ?? throw new McpException($"not_found: nie ma części „{bits[2]}”.");
        await EnsureOrSay(t, p, ct);
        if (index < 0 || index >= p.Blocks.Count) throw new McpException($"not_found: nie ma bloku {index}.");
        var block = p.Blocks[index];
        var unit = block.At is null ? null : AiAccess.Locate(p, block.At, t.Scheme);
        var (first, last) = unit is (int a, int b) && b - a < 60 ? (a, b) : (Math.Max(0, index - 3), Math.Min(p.Blocks.Count - 1, index + 3));
        var shown = p.Blocks.Skip(first).Take(last - first + 1).ToList();
        var metadata = new Dictionary<string, string> { ["work"] = o.WorkTitle(t), ["part"] = p.Label, ["collection"] = t.From.Name, ["kind"] = "pełny tekst" };
        if (block.At is not null) metadata["place"] = block.At;
        if (block.PageFrom is not null) metadata["pages"] = PagesText(block.PageFrom, block.PageTo);
        return new Document(id, $"{o.WorkTitle(t)}{(block.At is null ? "" : ", " + block.At)}", AiAccess.RenderBlocks(shown), ReaderUrl(config, t, block.At), metadata);
    }

    /* -- 2026-10-28: die Formate der JSON-Importe (ImportFormats.cs) ----------------------------------
     *
     * Was ein Assistent für den Import VORBEREITEN kann — dieselben Beschreibungen, die in der App neben jedem
     * Import stehen. Nichts geht von hier hinein: importiert wird in der App, vom Menschen, nach der Vorschau.
     * Kein Behälter wird dafür geöffnet; die Tür (ein gültiger Link) gilt wie für alles unter /mcp.
     */

    public sealed record ImportFormatLine(string Id, string Group, string Title, string What, string Where, int Size, int Parts);
    public sealed record ImportFormatsResult(string About, IReadOnlyList<ImportFormatLine> Formats, IReadOnlyList<ImportFormats.Contextual> Contextual, string Next);
    public sealed record ImportFormatPart(string Id, string Title, string What, string Where, int Part, int Parts, int? NextPart, IReadOnlyList<ImportFormats.ContentsLine> Contents, string Text);

    /* -- 2026-10-30: was das Lernen einer Baza wiedzy steuert ------------------------------------------ */

    public sealed record SetupSection(string Name, int Items, int Chars);
    public sealed record KnowledgeSetupResult(
        string CollectionId, string Collection, string Area, string? SnapshotMadeAt, string? Readers,
        IReadOnlyList<SetupSection> Sections, string? Section, int Offset, int? NextOffset, bool Complete,
        JsonObject Document, JsonObject? Cards, string Note, bool SnapshotCurrent = true, string? ChangedAt = null, JsonArray? Landscapes = null,
        string? Handle = null, IReadOnlyList<WorldInfo>? Worlds = null, JsonArray? Tags = null,
        /* 2026-12-26 — ihr Platz unter den anderen Bazy dieses Zugangs (AiMcp.Worlds.cs). */
        IReadOnlyList<WorldGroupInfo>? Groups = null, SharedWorld? Home = null, IReadOnlyList<SharedWorld>? CameFrom = null, IReadOnlyList<SharedWorld>? MovedTo = null);

    /// <summary>
    /// 2026-11-05 (Prompt 24) — eine andere Baza, auf die diese verweist („worlds" ihrer Ustawienia): ihr Name in Verweisen
    /// ("@@handle:@ziel"), ihre Kennung und wie sie heisst. 2026-12-26: nicht geteilt — nur der Name aus dem Inhalt dieser Baza (Id und Name null).
    /// </summary>
    public sealed record WorldInfo(string Handle, string? Id, string? Name, bool? Shared);

    /// <summary>Wie viele Zeichen ein Ergebnis höchstens trägt — darüber kommt es abschnitts- und stückweise.</summary>
    public const int SetupBudget = 60_000;

    /// <summary>Die Abschnitte des Kurses (Schlüssel wie im Export) und ihre polnischen Namen aus der App.</summary>
    private static readonly (string Key, string Alias)[] SetupKeys =
    [
        ("settings", "ustawienia"), ("kinds", "rodzaje"), ("templates", "szablony"), ("revisions", "powtórki"), ("views", "widoki"),
        ("flows", "przebiegi"), ("collections", "zbiory"), ("anchors", "wejścia"), ("forms", "formularze"),
        ("looks", "wygląd"), ("rules", "zasady"), ("values", "wartości"),
        /* 2026-12-20 — the base's drawings and the kits of their scenes (guide-visuals, guide-kits). */
        ("graphics", "grafiki"), ("kits", "zestawy"),
        /* 2026-12-11 (Schichten) — Medien, Odcinki, Arkusze, Zajęcia (guide-layers; knowledge-base, Teil „Warstwy"). */
        ("media", "nagrania"), ("episodes", "odcinki"), ("worksheets", "arkusze"), ("classSessions", "zajecia"),
        /* 2026-11-03 (H) — kein Abschnitt des Exports: die feste Karte jedes Krajobraz (Zellen, Bereiche, Werte — ohne Höhen). */
        ("landscapes", "krajobrazy"),
        /* 2026-12-27 — the boards (guide-boards); with where they were said: get_boards. */
        ("boards", "tablice"),
        /* 2026-11-22 (A5) — kein Abschnitt des Exports: die Tags der Welt mit Hierarchie und Türmen (`wmExport.ts` `tagsForAi`). */
        ("tags", "tagi")
    ];

    /// <summary>
    /// 2026-12-11 — die Abschnitte der Schichten: mit ihnen kommt <c>cards.scopes</c> (Kontext und Besitzer der gebundenen Fragen);
    /// 2026-12-13 (Geschichten) — dazu <c>cards.episodeMedia</c> (je Odcinek die Medien seiner Schritte, aiSnapshot.ts <c>episodeMediaForAi</c>).
    /// </summary>
    private static readonly HashSet<string> LayerSections = ["media", "episodes", "worksheets", "classSessions"];

    /// <summary>2026-12-13 — was <c>cards</c> einem Abschnitt der Schichten mitgibt (und <c>episodeMedia</c> auch dem Abschnitt <c>flows</c>).</summary>
    private static readonly string[] LayerCardKeys = ["scopes", "episodeMedia"];

    /// <summary>
    /// 2026-10-31 — NIE ETWAS VOM LERNEN EINES MENSCHEN, auch wenn eine Abschrift es trüge (ein anderer Stand der Seite):
    /// dieselben Schlüssel wie <c>PRIVATE_KEYS</c> in <c>cogita/json.ts</c> fallen weg; die Schlüssel unter „fields" sind
    /// Feldnamen (Bau) und bleiben. Einstellungen nur mit ihren Bau-Schlüsseln.
    /// </summary>
    public static readonly HashSet<string> Private = ["marks", "correctness", "knowness", "dueAt", "progress", "learners", "accountId", "answeredAt"];
    /* 2026-11-05 (Prompt 24) — dazu der bleibende Name der Baza (handle) und die Bazy, auf die sie verweist (worlds); 2026-12-04 die Wiedza wynikająca (implied). */
    private static readonly HashSet<string> SettingsKept = ["ref", "sources", "dependencies", "tags", "motivation", "offline", "joinPage", "handle", "worlds", "groups", "levelsSetup", "implied", "audience", "description"];

    public static void Scrub(JsonNode? node, bool named = false)
    {
        if (node is JsonArray list) { foreach (var one in list) Scrub(one); return; }
        if (node is not JsonObject obj) return;
        foreach (var key in obj.Select(kv => kv.Key).ToList())
            if (!named && Private.Contains(key)) obj.Remove(key);
        foreach (var (key, value) in obj.ToList()) Scrub(value, !named && key == "fields" && value is JsonObject);
        if (obj["settings"] is JsonArray settings)
            foreach (var one in settings.OfType<JsonObject>())
                foreach (var key in one.Select(kv => kv.Key).Where(k => !SettingsKept.Contains(k)).ToList()) one.Remove(key);
    }

    internal static string? ReadersText(string? readers, string area) => readers switch
    {
        "members" => $"Czytają ją członkowie grupy „{area}” (i ci, którym dali link albo miejsce).",
        "everyone" => $"Grupa „{area}” jest jawna: każdy czyta całą bazę.",
        "members-until-opened" => $"Grupa „{area}” jest jawna, ale ta baza nie jest jeszcze otwarta — czytają ją tylko członkowie grupy.",
        _ => null
    };

    [McpServerTool(Name = "get_knowledge_setup", Title = "Ustawienia nauki bazy wiedzy", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Everything that steers learning in a knowledge base (Cogita), in exactly the shape of its export \"recreatio.cogita.course\" with lasting names (\"@…\") — directly comparable with the import format (get_import_format knowledge-base): card templates (name, kinds, direction, full graph, tests with weights), revisions (full graph: source, learning, filter.when, strategy with all settings), views (mode, steps, group/matrix, columns, sort, outline), flows in full (steps and exits, goals, \"unit\", \"presentation\"), the LAYERS (guide-layers; knowledge-base part \"Warstwy\"): media (files with mime, duration, package path), episodes (narrative layer: kind audio/video/story, towers, needs / introduces (towers a learner must know first, towers it explains), segments with media or from/to and links {towers, groups, slides}, markers at seconds, checkpoints, questions placed at a time or after a segment — or, since 2026-12-13, \"flow\": the @name of the flow the episode is played through, checkpoints \"after\" a step of that flow, \"pause\"; such a flow carries \"use\": \"episode\" and its steps the story keys audio, music, video, image + alt, sync/syncFile, at, links — guide-stories part 12), worksheets (shared data, phases with purpose review/core/application, tasks with steps, final, formula, hints, solution, selfCheck — and, for problem-solving workspaces, brief, resources, methods, findings, deliverable and task needs/uses/methods/content/complete/weight; guide-workspaces) and classSessions (only in older worlds, not built any more — a lesson is a story played with a teacher; items: slides, flow, episode, worksheet, question), plus cards.scopes = how many questions per scope (base, narrative, worksheet, class) and, per owner (\"@episode\", \"@worksheet\", \"@session\"), its context-bound questions (orphans = bound questions whose owner is missing) — context-bound questions count for their group but are never asked outside their owner, and cards.episodeMedia = per episode its media summary (episode, name, kind, flow, longFile, steps, withAudio, withoutAudio, withSync, syncCoverage 0–1, declared = declared media it names, withFile = of those with their file attached, notAttached = declared media still waiting for their file (media are optional — the owner attaches files later; a missing file is only an info), duration in seconds known so far, unknownDuration, images, videos, music, missing — also given with the sections episodes, media and flows), collections, anchors, forms, the schema (kinds), looks, rules, values and settings (audience = for whom and for what the world is built: read it first; sources = libraries used, dependencies, offline, motivation, handle = the base's lasting name, worlds = other knowledge bases it links to). Also top-level handle (how other bases name this one: \"@@handle:@name\") and worlds (each with shared = readable through this access). Plus: how many cards each template actually makes (cards), who reads the base (readers) and, the TAGS of the world (tags: every tag with ref, name, parents, level, towers = towers carrying it, towersBelow = all towers below it across all levels; only the base's own tags, plus a tag of a source the base's settings name when a tower of this world lies below it — marked with from = that source — read this list BEFORE tagging and reuse existing tags; a tag is set by a reference field with \"tag\": \"up\", a tag's own tag fields name its parents, a subtag may have several parents) and, for every view in mode \"landscape\", its fixed world of regions (landscapes: levels, regions with name, parent, level, topic count and the centre of its area, every topic with its one fixed place [q, r] on the single map of all topics — the topics of a region lie together as one area; no heights; the same for every learner; a view with \"style\": \"world\" instead gives the world map: every place at [x, y], home, the paths as lines with their stops, and the interchange stations). Entries are not included (search_entries / get_entry; an \"@name\" is accepted as id). No learner progress and no answers. The data is a snapshot built in the browser of someone who writes in the base — 45 s after the last change while a tab is open, and right after an import; SnapshotCurrent = false (and a note starting with STALE SNAPSHOT) means the base changed after it was made. Large bases come in sections: without section it returns everything if it fits, otherwise an overview with the sections; then ask per section (also \"landscapes\" and \"tags\") and page with nextOffset.")]
    public static async Task<KnowledgeSetupResult> GetKnowledgeSetup(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Knowledge base id, name or lasting name (handle, e.g. historia); may be empty when only one knowledge base is authorized.")] string? collection = null,
        [Description("Only one section: templates, revisions, views, flows, media, episodes, worksheets, classSessions, collections, anchors, forms, settings, kinds, looks, rules, values, graphics, kits (kinds of parts of scenes and how they behave), landscapes, tags (Polish names work too: odcinki, arkusze, zajecia). Empty: everything when it fits, otherwise an overview.")] string? section = null,
        [Description("With a section: how many of its items to skip (from nextOffset).")] int offset = 0,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        var bases = o.Parts.Where(p => p.Part == "knowledge").ToList();
        AiAccess.Snapshot p;
        if (string.IsNullOrWhiteSpace(collection))
        {
            if (bases.Count == 1) p = bases[0];
            else if (bases.Count == 0)
                throw new McpException(o.Missing.Any(m => m.Part == "knowledge")
                    ? "not_ready: odpis bazy wiedzy nie jest jeszcze zbudowany (powstaje, gdy ktoś, kto pisze w grupie, otworzy Recreatio)."
                    : "not_found: wśród udostępnionych zbiorów nie ma bazy wiedzy. Zobacz list_collections.");
            else throw new McpException($"ambiguous: udostępniono kilka baz wiedzy — podaj collection: {string.Join(", ", bases.Select(b => $"„{b.Name}” ({Ids.ToText(b.LibraryId)})"))}.");
        }
        else
        {
            var wanted = collection.Trim();
            var any = o.Parts.FirstOrDefault(x => string.Equals(Ids.ToText(x.LibraryId), wanted, StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(x.Name) == AiAccess.Fold(wanted)
                    || (x.Part == "knowledge" && x.Handle is string h && wanted.TrimStart('@').ToLowerInvariant() == h))
                ?? throw new McpException($"not_found: nie ma udostępnionego zbioru „{collection}”. Zobacz list_collections.");
            if (any.Part != "knowledge") throw new McpException($"not_found: „{any.Name}” to {AiAccess.PartLabel(any.Part)}, nie baza wiedzy — get_knowledge_setup czyta tylko bazy wiedzy.");
            p = any;
        }
        return SetupOf(p, section, offset, o);
    }

    /// <summary>Der Kern von <c>get_knowledge_setup</c> — ohne Link und Netz prüfbar (<c>Api.Tests/AiAccessChecks.cs</c>).</summary>
    /// <param name="o">Der geöffnete Zugang: nur seine Bazy werden genannt; ohne ihn keine.</param>
    public static KnowledgeSetupResult SetupOf(AiAccess.Snapshot p, string? section, int offset, AiAccess.Opened? o = null) =>
        o is null ? SetupIn(p, section, offset, null) : SetupIn(p, section, offset, o) with
        {
            Groups = GroupsShown(o, p) is { Count: > 0 } groups ? groups : null,
            Home = AiAccess.HomeOf(p) is Guid home && o.Shared(home) is AiAccess.Snapshot h ? SharedWorldOf(h) : null,
            CameFrom = NullIfNone(o.SharedOf(p, "from").Select(SharedWorldOf).ToList()),
            MovedTo = NullIfNone(o.SharedOf(p, "movedTo").Select(SharedWorldOf).ToList())
        };

    private static KnowledgeSetupResult SetupIn(AiAccess.Snapshot p, string? section, int offset, AiAccess.Opened? o)
    {
        /* 2026-11-05 (Prompt 24) — wie diese Baza in Verweisen heisst, und auf welche anderen sie verweist. */
        var handle = p.Handle;
        IReadOnlyList<WorldInfo>? worlds = o is not null && WorldsShown(o, p) is { Count: > 0 } shown ? shown : null;
        if (p.Setup.ValueKind != JsonValueKind.Object || !p.Setup.TryGetProperty("course", out var courseEl) || courseEl.ValueKind != JsonValueKind.Object)
            throw new McpException($"not_ready: odpis bazy „{p.Name}” powstał przed 2026-10-30 i nie niesie jeszcze ustawień nauki. Odświeży się po następnej zmianie w bazie albo po otwarciu panelu „Dostęp dla AI” przez kogoś, kto w niej pisze.");

        var course = JsonNode.Parse(courseEl.GetRawText())!.AsObject();
        Scrub(course);
        OnlySharedNames(course, o);
        /* 2026-11-03 (H) — die feste Karte jedes Widoku „landscape" (aus der Struktur allein; nichts vom Lernen). */
        var landscapes = p.Setup.TryGetProperty("landscapes", out var landEl) && landEl.ValueKind == JsonValueKind.Array ? JsonNode.Parse(landEl.GetRawText())!.AsArray() : null;
        if (landscapes is not null) Scrub(landscapes);
        /* 2026-11-22 (A5) — die Tags der Welt (nur Bau: Namen, obere Tags, Ebene, Zahl der Türme). */
        var tags = p.Setup.TryGetProperty("tags", out var tagsEl) && tagsEl.ValueKind == JsonValueKind.Array ? JsonNode.Parse(tagsEl.GetRawText())!.AsArray() : null;
        if (tags is not null) Scrub(tags);
        var cards = p.Setup.TryGetProperty("cards", out var cardsEl) && cardsEl.ValueKind == JsonValueKind.Object ? ObjectOf(cardsEl) : null;
        var readers = ReadersText(p.Setup.TryGetProperty("readers", out var r) && r.ValueKind == JsonValueKind.String ? r.GetString() : null, p.AreaName);

        var sections = course.Where(kv => kv.Value is JsonArray).Select(kv => new SetupSection(kv.Key, ((JsonArray)kv.Value!).Count, kv.Value!.ToJsonString(Json).Length)).ToList();
        if (landscapes is not null) sections.Add(new SetupSection("landscapes", landscapes.Count, landscapes.ToJsonString(Json).Length));
        if (tags is not null) sections.Add(new SetupSection("tags", tags.Count, tags.ToJsonString(Json).Length));
        JsonObject Header() => new() { ["format"] = course["format"]?.DeepClone(), ["version"] = course["version"]?.DeepClone(), ["name"] = course["name"]?.DeepClone() };
        /* 2026-11-03 — ein Odpis älter als die letzte Änderung sagt es, bevor jemand aus ihm schliesst, ein Import fehle. */
        var stale = p.Current ? "" : $"STALE SNAPSHOT: made at {p.MadeAt}, but the knowledge base changed after that (last change {p.ChangedAt}) — anything saved since is not visible here yet; the snapshot is rebuilt by the browser of someone who writes there (right after an import). ";
        var about = stale + "Document = the knowledge base's export \"recreatio.cogita.course\" WITHOUT entities, in the same shape and with the same lasting names: \"@name\" is an entry's, kind's or document's name from an import (its \"ref\"), otherwise its id — compare with get_import_format knowledge-base. Flows come in full (graph, goals, unit, presentation). Read entries named by \"@…\" with get_entry (id = \"@name\"). Cards = how many cards each template makes now, counted with only the sources inside this authorization; problems = why some entries make none. Landscapes = the fixed world of each view in mode \"landscape\" (the same for every learner since it comes from structure alone): regions built from the prerequisite connections (groups of about 5–12 topics, level by level until 7–20 remain on top; a view with \"nest\" uses the owner's nodes), levels = how many region levels (0: the top shows topics), regions = {key, name, parent, level (1: it holds topics), topics (count), at [q, r] — its place on the map above}, topics = [q, r, \"@topic\", region key] — each topic's place on its region's map (axial hex grid; every map is a fan in front of the learner, distance = depth in the prerequisite chain on that level), top = the keys of the top level — no heights, no bands. A view with \"style\": \"world\" (the world map, guide-world-map) comes instead as {view, name, style: \"world\", home [x, y], places = [x, y, \"@place\", \"@block\" or null] in ground units (a pillar's radius is 28), lines = [{flow, name, stops, deepening, branches}], stations} — the positions every learner sees, no heights. Tags = the world's tags [{ref \"@tag\", name, parents [\"@tag\"], level (0: no parent; else the longest way from a top tag), towers (towers carrying the tag itself, with their block's tags), towersBelow (all towers below it across all levels)}] — a reference field with \"tag\": \"up\" sets them; read them before tagging and reuse them. Episodes (stories), worksheets (laboratories) and the classSessions of older worlds are layers over the same towers and question groups (guide-layers): they reference towers, groups (plain group names), slides, flows and questions by lasting names and never copy them; a question with \"scope\" narrative/worksheet/class and \"owner\" (shown in cards.scopes, also with these sections) counts for its group but is asked only in its owner; media items name their file in a ZIP package (\"package\"). An episode with \"flow\" is played through that flow (marked \"use\": \"episode\"; not a tower path, never a map line); cards.episodeMedia says per episode how many of its steps have audio and sync, which declared media still wait for their file (files are optional and attached later), the total duration and which media are named but not declared. Handle = this base's lasting name in references from other bases (\"@@handle:@name\"); worlds = the other knowledge bases it links to (handle, id, name); shared = false: under that handle no base is shared with this access, and nothing more is said about it. Such a link binds in a field with \"prerequisite\": \"up\", in \"needs\" of a story, in the \"review\" phases of a laboratory and in \"covers\" of a question; elsewhere it is an offer; it never changes this base's heights, order or groups. Groups = the groups of worlds this base says it belongs to, with their members among the bases shared with this access; home = the base this one is an addition to; cameFrom / movedTo = the worlds it was cut from, and those that parts of it went to (a reference to such a part leads on there) — each only when that base is shared too. A home never says that others add to it. In settings, worlds lists only the shared ones: an import adds to the list and takes nothing away. No learner progress or answers are included. The snapshot is built in the browser of someone who writes in the base: 45 s after the last change while a tab is open (and right after an import); SnapshotCurrent = false means it is older than the last change.";

        if (string.IsNullOrWhiteSpace(section))
        {
            var whole = course.ToJsonString(Json).Length + (landscapes?.ToJsonString(Json).Length ?? 0) + (tags?.ToJsonString(Json).Length ?? 0);
            if (whole <= SetupBudget)
                return new KnowledgeSetupResult(Ids.ToText(p.LibraryId), p.Name, p.AreaName, p.MadeAt, readers, sections, null, 0, null, true, course, cards, about, p.Current, p.ChangedAt, landscapes, handle, worlds, tags);
            var overview = Header();
            if (course["settings"] is JsonArray settings && settings.ToJsonString(Json).Length <= SetupBudget / 2) overview["settings"] = settings.DeepClone();
            /* 2026-11-22 (A5) — die Tags auch im Überblick, wenn sie passen: wer taggt, liest sie zuerst. */
            var tagsShown = tags is not null && tags.ToJsonString(Json).Length <= SetupBudget / 4 ? tags : null;
            return new KnowledgeSetupResult(Ids.ToText(p.LibraryId), p.Name, p.AreaName, p.MadeAt, readers, sections, null, 0, null, false, overview, cards,
                $"The whole setup has {whole} characters — too much for one answer. Ask per section (section = one of Sections) and continue with nextOffset. {about}", p.Current, p.ChangedAt, null, handle, worlds, tagsShown);
        }

        var asked = AiAccess.Fold(section);
        var key = SetupKeys.FirstOrDefault(k => AiAccess.Fold(k.Key) == asked || AiAccess.Fold(k.Alias) == asked).Key
            ?? throw new McpException($"not_found: nie ma części „{section}”. Części: {string.Join(", ", SetupKeys.Select(k => k.Key))}.");
        var items = key == "landscapes" ? landscapes ?? [] : key == "tags" ? tags ?? [] : course[key] as JsonArray ?? [];
        if (offset < 0) offset = 0;
        var picked = new JsonArray();
        var used = 0;
        var at = offset;
        for (; at < items.Count; at++)
        {
            var size = items[at]?.ToJsonString(Json).Length ?? 4;
            if (picked.Count > 0 && used + size > SetupBudget) break;
            picked.Add(items[at]?.DeepClone());
            used += size;
        }
        var doc = Header();
        if (key != "landscapes" && key != "tags") doc[key] = picked;
        int? next = at < items.Count ? at : null;
        /* 2026-12-11 (Schichten) — zu Odcinki, Arkusze, Zajęcia (und Medien) der Kontext und Besitzer jeder gebundenen Frage (cards.scopes);
           2026-12-13 (Geschichten) — dazu die Medien je Odcinek (cards.episodeMedia), die auch zu den Abläufen (flows). */
        JsonObject? sectionCards = key == "templates" ? cards : null;
        if (sectionCards is null && cards is not null && (LayerSections.Contains(key) || key == "flows"))
        {
            var picked2 = new JsonObject();
            foreach (var k in LayerCardKeys)
                if ((key != "flows" || k == "episodeMedia") && cards[k] is JsonNode v) picked2[k] = v.DeepClone();
            if (picked2.Count > 0) sectionCards = picked2;
        }
        return new KnowledgeSetupResult(Ids.ToText(p.LibraryId), p.Name, p.AreaName, p.MadeAt, readers, sections, key, offset, next, offset == 0 && next is null, doc,
            sectionCards, about, p.Current, p.ChangedAt, key == "landscapes" ? picked : null, handle, worlds, key == "tags" ? picked : null);
    }

    [McpServerTool(Name = "list_import_formats",Title = "Formaty importu JSON", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("The JSON formats the user can import into Recreatio — read this before preparing data for an import (every part of the app: a liturgical collection (Liturgia), Library entries, a work with its full text, quotes, a knowledge base with questions and revisions, an Orbis world with its regions and towers, Scriptorium texts and plans, a page with its modules, a form and its list of entries, an area, a calendar's appointments, schemes and plans, masses and their intentions, tasks, bookings, a conversation, contacts, roles, the registry, lamps, one's own data and progress, addresses and domains), plus ready knowledge-base schemes and guides for AI. For each: id, what it is for, where in the app it is imported, size and number of parts. Read one with get_import_format. Nothing is written from here: the user pastes the JSON in the app, sees the list of changes with warnings and confirms. Check a document before handing it over with check_import (the same preview, run on the server: changes, deletions, all errors and warnings at once).")]
    public static ImportFormatsResult ListImportFormats()
    {
        var all = ImportFormats.All;
        return new ImportFormatsResult(
            all.About,
            all.Formats.Select(f => new ImportFormatLine(f.Id, f.Group, f.Title, f.What, f.Where, f.Size, f.Parts.Count)).ToList(),
            all.Contextual,
            "Read a format with get_import_format (format = id). Long ones come in parts: part 1 carries the contents (which part describes what), continue with nextPart.");
    }

    [McpServerTool(Name = "get_import_format", Title = "Format importu JSON", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("One import format exactly as the app describes it next to its import: the document's keys, what each means, what the import does with it, rules and examples — or a ready scheme / a guide for AI (ids from list_import_formats). Long formats come in parts: part 1 also returns the contents (headings with the part they are in, e.g. every module kind of a page); continue with nextPart until it is null. When the document is written, check it with check_import before the user imports it.")]
    public static ImportFormatPart GetImportFormat(
        [Description("Format id from list_import_formats, e.g. library, liturgy, work-with-text, knowledge-base, orbis-world, orbis-region, orbis-tower, orbis-filter, orbis-story, guide-orbis, scriptorium, page, form, calendar, masses, tasks, bookings, chat, contacts, roles, guide-book, scheme-fakty.")] string format,
        [Description("Part to read, from 1 (default 1).")] int part = 1)
    {
        var found = ImportFormats.Find(format)
            ?? throw new McpException($"not_found: nie ma formatu „{format}” — wszystkie podaje list_import_formats.");
        if (part < 1 || part > found.Parts.Count)
            throw new McpException($"not_found: format „{found.Id}” ma części 1–{found.Parts.Count}.");
        return new ImportFormatPart(found.Id, found.Title, found.What, found.Where, part, found.Parts.Count,
            part < found.Parts.Count ? part + 1 : null, part == 1 ? found.Contents : [], found.Parts[part - 1]);
    }
}