using System.Collections.Concurrent;
using System.ComponentModel;
using System.Text.Json;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-11-22 (Eigentümer, „Gute Welten", I2) — DIE KONTROLLE EINER WELT, nur lesend: was eine Baza wiedzy nach dem Leitfaden
/// <c>guide-good-world</c> noch braucht — je Baza, Turm und Pfad ein Befund mit Code, Gewicht (must / should / info), dem Eintrag
/// mit seinem bleibenden Namen und einem Satz, was ihn behebt. Sie blockiert nie einen Import.
///
/// <para>
/// <b>Derselbe Code wie in der App</b> (Wiedza → „Do zrobienia" → „Kontrola świata"): <c>frontend/src/app/cogita/worldChecks.ts</c>.
/// 2026-12-06 — der Browser, der die Abschrift baut, rechnet ihn mit (aiSnapshot.ts, <c>setup.worldChecks</c>, alle drei Sprachen;
/// ~1 s je Sprache für 10 000 Einträge); hier wird nur gelesen, gefiltert und geblättert (<see cref="WorldChecksOfSnapshot"/>).
/// Eine ältere Abschrift ohne Befunde: gebündelt in <c>ImportCheck.js</c> mit Jint (<see cref="ImportCheck.RunWorldChecksAsync"/>) —
/// nur bis <see cref="WorldChecksServerMaxEntries"/> Einträge (eine grössere lief in Zeitgrenzen und aus dem Speicher); das
/// Ergebnis bleibt je Abschrift und Sprache eine Weile liegen, damit Seiten (<c>offset</c>) nicht jedes Mal neu rechnen.
/// </para>
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record WorldCheckRef(string Id, string Name, string Label);
    public sealed record WorldFindingInfo(string Code, string Weight, string Message, string Fix, WorldCheckRef? Entity, WorldCheckRef? Tower, WorldCheckRef? Path, string? Step);
    public sealed record WorldCodeCount(string Code, string Weight, int Count);
    public sealed record WorldChecksResult(
        string Collection, string CollectionId, bool? SnapshotCurrent, string? MadeAt, string Note,
        int Towers, int Paths, int Questions, int Slides, int FeedbackOpen,
        int Must, int Should, int Info, IReadOnlyList<WorldCodeCount> Codes,
        int Total, int Offset, int? Next, IReadOnlyList<WorldFindingInfo> Findings, long Milliseconds, bool Cached);

    /// <summary>Höchstens so viele Befunde je Antwort (die übrigen mit <c>offset</c>).</summary>
    private const int WorldChecksMax = 300;
    private const int WorldChecksDefault = 100;
    private static readonly TimeSpan WorldChecksKeep = TimeSpan.FromMinutes(15);
    private static readonly ConcurrentDictionary<string, (DateTime At, string Json, long Ms)> WorldChecksMemo = new();
    private static readonly ConcurrentDictionary<string, Lazy<Task<ImportCheck.Outcome>>> WorldChecksRunning = new();

    private const string WorldChecksNote =
        "World checks of the guide guide-good-world (read it first: get_import_format guide-good-world): findings per base, tower and path — code, weight " +
        "(must: the app does not work as intended; should: a rule of the guide is broken; info: a suggestion), the entity with its lasting name (as an import " +
        "uses it), its tower and path, the step of the path, and how to fix it. Nothing is blocked: the owner can import anyway — treat the list as your to-do list " +
        "next to get_feedback. Codes: world.* (linear: the towers form one line like a text; oneLevel: no levels of detail; noThreads: no order across the source — no character or topic threads; dimensions: info, what the world has), question.* (flash, untaught, noTower, noFeedback, noExplanation: a form without options has no \"explanation\", noExplainSlide: a tower question names no slide in \"explain\", classInTower, noCovers: info, from 12 questions none names \"covers\" yet — a challenge asks every question), tower.* (noCore, longestCorrect, longConquest: one conquest run still asks more than 12 questions — one per variant group or ungrouped question; put variants of a step into one \"group\"), slide.long, path.* " +
        "(severalTowers, slidesInRow, questionsInRow, longClosing, noQuestions, noOpening: a self-study path does not open with the introductory choice (\"of\" + \"hold\"), wrongSameAsRight: a wrong answer leads where a right one does — no help, helpRepeatsMain: help shows a main-path slide), line.ticket, fork.*, mistakeTag.*, tag.*, levels.standard, feedback.open, " +
        "flow.preview and preview.* (the import preview's own messages for the whole base), map.* (the world map's notes for authors; since 2026-12-11 map.cardsWithoutSlide " +
        "is reported only for towers where no slide of the tower's story unit precedes a question group at all — a group is taught by its unit's slides as a whole — and the rest is ONE world-level info line; " +
        "map.lineStartsMid only when the mid start is on the main way, help steps excluded, the rest aggregated), and layer.* — the layers of guide-layers (episodes, worksheets, class sessions, media; " +
        "context-bound questions with \"scope\" narrative/worksheet/class): must — layer.boundNoOwner (a bound question without \"owner\": name its episode/worksheet/session), layer.otherOwner (an episode, worksheet or session names a question bound to another owner: remove it there or change its \"owner\"), layer.ownerMismatch " +
        "(the owner is missing or of another kind than the scope: narrative → episode, worksheet → worksheet, class → class session), layer.boundNoGroup (no \"group\": put it into the group of its base principle), " +
        "layer.boundNoBase (its group has no base question: write a base variant with other data), layer.markerPastEnd (a marker after the medium's duration, checked only when the file is attached: correct \"at\"), layer.mediaMissing / " +
        "layer.mediaUnreadable (a medium that is not declared at all, a segment or audio/video episode without any medium, or an attached file that cannot be opened: declare it / attach the file again), layer.linkGone (a link to a tower, group, slide, question or medium that no " +
        "longer exists: relink or remove it); should — layer.checkpointEmpty (a checkpoint with no groups: link segments/markers before it), layer.checkpointUnlinked (its groups are linked nowhere earlier), " +
        "layer.baseChanged (since the episode/worksheet/session was saved a linked group lost members or a linked tower's cards changed by at least 25 %: re-read the story against the base and save it again), " +
        "layer.boundInBaseFlow (a base flow step names a bound question, which is skipped there: ask a base member); info — layer.mediaNoFile (a declared medium whose file is not attached yet: attach it later by importing the same JSON with the file), layer.unlinked (a segment or marker links nothing). " +
        "story.* (2026-12-13) — episodes played through a flow (episode \"flow\", the flow \"use\": \"episode\"; guide-stories part 12; such a flow is no tower path, so path.*, line.ticket, fork.*, mistakeTag.* and the map line checks never name it): " +
        "must — story.flowMissing (the episode's \"flow\" names no flow: fix the @name or add the flow), story.unreachable (a step no way leads to: add an edge or remove the step), story.choiceNoWayOn (every option of a choice loops back to it: let one option lead on), " +
        "story.otherOwner (a question step names a narrative question of another episode: change its \"owner\" or the question; must, but it does not block an import — the player skips that step), story.checkpointStep (a checkpoint's \"after\" names no step of the flow: use a step id), " +
        "story.mediaMissing (a step, slide, speaker or the episode names a medium that is not declared in \"media\" at all: declare it), story.mediaUnreadable (an attached file cannot be read: attach it again), " +
        "story.pastEnd (\"at\" or a sync span after the medium's end, checked only when the file and its duration are known: correct the times or the file), story.syncOrder (sync spans not increasing: order them); " +
        "should — story.imageNoAlt (an image without \"alt\": say what it shows), story.longListening (an audio episode with more than about 6 minutes of audio without a question, choice or prediction: add one), story.wrongNowhere (a question's \"wrong\" exit leads nowhere: a reaction slide and a way on), " +
        "story.syncUnmatched (a sync span does not match the slide text: align the text with the recording), story.mediaKind (an image under \"audio\", audio under \"image\" …: name a medium of the right kind), " +
        "story.questionRepeated (the same question can be asked twice in the same form — an edge back to its step, also \"retry\" or \"onWrong\" with \"then\": \"retry\", or two steps naming it: in a story a second try asks a DIFFERENT question of the same group — another variant, said by another character, or easier step by step — and after the second failure the story resolves it), " +
        "story.choiceWayOnTaken (every way on from a choice can also loop back to it; in an episode flow every choice is \"once\" by default — options already taken are struck out and disabled when the learner returns, all open again once all are taken — so on return the way on is already taken: let it lead on without returning, or set \"once\": false); " +
        "info — story.mediaNoFile (a declared medium whose file is not attached yet — the story is read anyway and listen mode plays the steps that have audio: attach the file later by importing the same JSON with it), " +
        "story.vtt (a \"syncFile\" whose VTT is not attached yet or gave no spans: attach it), story.noAudio (spoken steps without audio in an audio episode), story.musicNeverStops (music started and never stopped: \"music\": null where it should end), story.branchNoRejoin (a branch that never rejoins the main way). Intentional story structures — a dead-end option returning to its choice (struck out afterwards), a second try with another question of the same group, reaction slides, rejoining branches — give no finding; " +
        "workspace.* (2026-12-13) — problem-solving workspaces (worksheets with brief, resources, methods, findings, task needs, deliverable; guide-workspaces): " +
        "must — workspace.cycle (tasks need each other in a circle: break it), workspace.unknownNeed (\"needs\" names no task and no finding: fix the id, \"task:\" / \"finding:\" disambiguate), workspace.unknownResource (\"uses\" or a resource item names no resource), " +
        "workspace.unknownMethod (\"methods\" names no method), workspace.unknownFinding (a content item or the deliverable names no finding), workspace.duplicateId (the same id twice among tasks, findings, resources, methods: rename one), " +
        "workspace.reservedId (an id starts with ~ or contains |: rename it), workspace.findingNoTask (a finding without an existing producing \"task\"), workspace.findingNoValue (a finding with no question, no value and no item naming it: add a question or a \"value\"), " +
        "workspace.findingElsewhere (an item of one task claims a finding of another task: move the item or change the finding's \"task\"), workspace.questionMissing (a content question that does not exist: fix the @name or write it), workspace.passageInvalid (a Library passage of a resource, a method source or an evidence value has no \"work\", or its \"work\" is an entry of this base that is not a work: name the Library work); " +
        "should — workspace.deliverableEmpty (a deliverable with no findings, no content and no own text), workspace.findingForm (the question's form does not fit the finding's type, e.g. a number finding asked by a choice), workspace.taskEmpty (a task of a workspace with no content and no question), workspace.resourceEmpty (a resource that shows nothing: give it text, a table, values, a passage, a medium, a graphic or slides); " +
        "info — workspace.findingUnused (a finding nothing needs and the deliverable does not assemble). Links of resources, methods and content that point nowhere are layer.linkGone, foreign-owner questions layer.otherOwner, resource media layer.mediaNoFile (info) / layer.mediaUnreadable (must). An old worksheet without the new keys never gets a workspace.* finding. " +
        "Evidence, criteria and assembly (2026-12-13, guide-workspaces 15): must — workspace.unreachable (a task or the deliverable can never open: it waits on a cycle, an empty task or a finding without an existing task — fix what it waits on), workspace.fromUnknown (\"from\"/\"conflicts\" names nothing of this workspace and is no @name or passage), " +
        "workspace.fromCycle (findings rest on each other in a circle through \"from\"), workspace.criterionUnknown (a criterion names a finding, item, question, card or section that does not exist), workspace.criterionInvalid (a criterion that cannot be assessed: no condition, \"range\"/\"grade\" without \"finding\", from > to, \"keywords\" without a finding outside a deliverable with \"write\", \"assembled\"/\"before\" without deliverable sections), " +
        "workspace.criteriaImpossible (\"minimum\" above the number of criteria, or \"score\" with all weights 0); should — workspace.fromLater (a finding rests on what the learner has only later: let its task need it), workspace.fromMissing (an interpretation or conclusion without \"from\"), workspace.statusUnknown (\"status\" not hypothesis/observation/fact/interpretation/conclusion or an alias), " +
        "workspace.restsOnHypotheses (a conclusion resting only on hypotheses), workspace.sectionInvalid (a deliverable section that can never be filled: min > max, an unknown \"accepts\", too few fitting cards); info — workspace.conflictOpen (contradicting findings no interpretation or conclusion weighs — fine when left open on purpose). " +
        "Learning path of a task (2026-12-13, only tasks with \"teach\", guide-workspaces): should — workspace.teachTowerUnknown (\"teach.remove\" names something that is not a topic of this base — a topic is an entry with base questions about it; groups as \"group:<name>\"), workspace.teachGroupUnknown (a group the task relies on has no base question: the path cannot teach it — add one or remove the group), " +
        "workspace.teachGivesAnswer (the path kept out base questions of the task's group with the same answer, or slides showing a {{finding:…}} — give them another value: the path teaches the method, not the answer); info — workspace.teachNothing (a topic of the path has no flow, explanation slide or base question to go through, or the task asks something but no topic is derived), workspace.teachCycle (the prerequisites of the path go in a circle). " +
        "Labs (2026-12-14, guide-workspaces): must — workspace.statementPlaceholder (a finding's statement uses a {{…}} other than {{value}}, {{finding:<id>}}, {{material:<id>}}, or any other text — brief with its lists, orientation, methods, hints, content, feedback, result — one other than {{finding:<id>}}, {{material:<id>}}; the learner would see nothing there), workspace.materialUnknown ({{material:x}}, a shared \"@<worksheet>#<resource>\" or a question item's \"uses\" names no material — shared ones are looked up among the worksheets of the base); should — workspace.findingNoStatement (a yes/no or choice finding without \"statement\": the notebook would show only the raw answer — write a self-contained, qualified sentence, optionally statementIfRight/statementIfWrong), workspace.imageNoAlt (an image of the brief, a task, a content item or a method without \"alt\"); images that point nowhere are layer.linkGone, image media without file layer.mediaNoFile (info). " +
        "narrative questions asked in their own episode flow are not layer.boundInBaseFlow. Context-bound questions are " +
        "never question.noTower, question.untaught, question.flash or question.noExplainSlide because of their scope. The findings are " +
        "computed together with the base's AI snapshot in the browser of someone who writes there (rebuilt 45 s after a change while such a tab is open, and " +
        "right after an import) — they are the state of MadeAt; when SnapshotCurrent is false, run it again after the snapshot is rebuilt. Filter with weight, code (exact or a prefix such as \"tower.\"), entity; page with offset.";

    [McpServerTool(Name = "get_world_checks", Title = "Kontrola świata", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Check a knowledge base (a Cogita world) against the guide for good worlds (guide-good-world) — exactly as the app computes it (one implementation): every finding with code, weight (must / should / info), the entity with its lasting name, its tower and path (and step), the message and a fix hint. Checks: first whether the world is many-dimensional, not a text (world.linear, world.oneLevel, world.noThreads, and world.dimensions as info — levels of detail, blocks, deepenings, overviews, stories through several towers, tags across parts, joining towers), flash questions (the app must grade every question), questions no slide teaches in their prerequisite chain, questions belonging to no tower, one/many options without feedback, towers without a key question (core), class questions (votes, predictions: 'use': 'lesson' or asked as 'predict') that sit in a tower instead of only in teaching paths, help after a wrong answer that shows a slide of the main path again (import warning repeatsMain), the correct option longest in more than 30 % of a tower's choice questions or always at the same position, slides over ~130 words, paths through more than one tower, forks in a self-study path (path.roads: one way is normal, two or three an exception), more than 3 slides or 2 questions in a row, a path that repeats itself at its end (path.repeatsAtEnd: a block of questions, a question or group asked again, a review step), stories that do not say what they need or introduce (story.noNeeds, story.needsBoth, story.needsGap), leftover question paths (paths.retired), line tickets requiring more than the first tower, fork labels over 32 / hints over 100 characters, error tags without help in the path, map tags and error tags used once or nearly duplicated, conquest levels different from the recommended standard (info), open feedback items, plus the import preview's messages for the whole base and the world map's notes for authors (map.cardsWithoutSlide per tower only where no slide of its story unit precedes a question group, the rest one info line; map.lineStartsMid only on the main way), and the layers (guide-layers: episodes, worksheets, class sessions, media — layer.* codes: bound questions without owner, group or base member, markers past the media end, missing or unreadable media, links to things that no longer exist, empty or unlinked checkpoints, base changed since authoring, bound questions in base flows, unlinked segments) and workspaces (guide-workspaces — workspace.* codes: cycles, unknown needs/resources/methods/findings, duplicate or reserved ids, findings without a producing task or value, missing questions, invalid library passages, empty resources and deliverables, question forms that do not fit a finding). Never blocks anything. Run it before you start improving a world and again after the owner's import. The findings are computed in the browser together with the base's AI snapshot (the same code as the app, the state of SnapshotMadeAt, all three languages) — the server only filters and pages them, so it works for bases of any size; for an older snapshot without them the server computes them itself only for small bases (up to 3000 entries), otherwise the tool says how to get the snapshot rebuilt.")]
    public static async Task<WorldChecksResult> GetWorldChecks(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Knowledge base id, name or handle; empty when only one knowledge base is authorized.")] string? collection = null,
        [Description("Only these weights: must, should, info (comma-separated).")] string? weight = null,
        [Description("Only this code (exact, e.g. tower.noCore) or codes starting with it (e.g. \"tower.\").")] string? code = null,
        [Description("Only findings about this entity, tower or path: its id, lasting name (\"@…\") or a part of its label.")] string? entity = null,
        [Description("Skip so many findings (paging; the result says the next offset).")] int offset = 0,
        [Description("At most so many findings (default 100, at most 300).")] int limit = WorldChecksDefault,
        [Description("Language of the messages: pl (default), en or de.")] string? language = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        var p = KnowledgeBaseFor(o, collection)
            ?? throw new McpException("not_found: no knowledge base given — several (or none) are authorized. Give collection (see list_collections).");
        var media = await MediaStatesAsync(db, p, cancellationToken);
        return await WorldChecksFor(p, weight, code, entity, offset, limit, language, cancellationToken, media,
            () => LabTextsJsonAsync(o, LabTextNeeds(p.Items.Select(x => x.Data.ValueKind == JsonValueKind.Object && x.Data.TryGetProperty("drawing", out var _) ? x.Data.GetRawText() : null).Append(GraphicsOf(p))), cancellationToken));
    }

    /// <summary>
    /// 2026-12-11 (Schichten, DECISIONS 32 / P6-5) — die Medien-Dokumente der Abschrift (<c>setup.course.media</c>: <c>id</c> und
    /// <c>file.file</c>) mit ihrer Datei IN DIESER Bibliothek. Eine Datei einer anderen Bibliothek bleibt aussen vor (dort fragt der
    /// Dienst nicht nach).
    /// </summary>
    public static List<(string DocId, Guid File)> MediaFilesOf(AiAccess.Snapshot p)
    {
        var list = new List<(string, Guid)>();
        if (p.Setup.ValueKind != JsonValueKind.Object || !p.Setup.TryGetProperty("course", out var course) || course.ValueKind != JsonValueKind.Object
            || !course.TryGetProperty("media", out var media) || media.ValueKind != JsonValueKind.Array) return list;
        var own = Ids.ToText(p.LibraryId);
        foreach (var m in media.EnumerateArray())
        {
            if (m.ValueKind != JsonValueKind.Object || !m.TryGetProperty("id", out var idEl) || idEl.ValueKind != JsonValueKind.String) continue;
            if (!m.TryGetProperty("file", out var file) || file.ValueKind != JsonValueKind.Object) continue;
            if (!file.TryGetProperty("file", out var fileEl) || fileEl.ValueKind != JsonValueKind.String) continue;
            if (file.TryGetProperty("library", out var lib) && lib.ValueKind == JsonValueKind.String && lib.GetString() != own) continue;
            try { list.Add((idEl.GetString()!, Ids.Parse(fileEl.GetString()!))); } catch (FormatException) { /* keine Kennung: nicht zu prüfen */ }
        }
        return list;
    }

    /// <summary>
    /// 2026-12-11 — ob die Zeile <c>app.library_file</c> jedes Mediums da ist: <c>ok</c> oder <c>missing</c> je Dokument (für
    /// <c>layer.mediaMissing</c>). Öffnen kann der Dienst die Datei nicht (kein Schlüssel) — „unlesbar" sagt nur der Browser.
    /// </summary>
    public static async Task<Dictionary<string, string>?> MediaStatesAsync(Db db, AiAccess.Snapshot p, CancellationToken ct)
    {
        var files = MediaFilesOf(p);
        if (files.Count == 0) return null;
        var there = new HashSet<Guid>();
        await using var connection = await db.OpenAsync(ct);
        foreach (var chunk in files.Select(f => f.File).Distinct().Chunk(500))
        {
            await using var cmd = new Microsoft.Data.SqlClient.SqlCommand(
                $"SELECT id FROM app.library_file WHERE library_id = @library AND id IN ({string.Join(",", chunk.Select((_, i) => $"@f{i}"))});", connection);
            cmd.Parameters.AddWithValue("@library", p.LibraryId);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@f{i}", chunk[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) there.Add(reader.GetGuid(0));
        }
        return files.ToDictionary(f => f.DocId, f => there.Contains(f.File) ? "ok" : "missing");
    }

    /// <summary>Der Kern von <c>get_world_checks</c> für eine geöffnete Abschrift — ohne Link prüfbar (<c>Api.Tests</c>).</summary>
    /// <param name="media">2026-12-11 — der Zustand der Dateien je Medien-Dokument (<see cref="MediaStatesAsync"/>); nur wenn der Dienst selbst rechnet.</param>
    public static async Task<WorldChecksResult> WorldChecksFor(AiAccess.Snapshot p, string? weight = null, string? code = null, string? entity = null,
        int offset = 0, int limit = WorldChecksDefault, string? language = null, CancellationToken cancellationToken = default,
        IReadOnlyDictionary<string, string>? media = null, Func<Task<string?>>? labTexts = null)
    {
        var mediaJson = media is null || media.Count == 0 ? null : JsonSerializer.Serialize(media);
        var lang = ImportCheck.LanguageOf(language);

        /* 2026-12-06 — mit der Abschrift im Browser gerechnet (aiSnapshot.ts, setup.worldChecks): nur lesen, filtern, blättern. */
        var inSnapshot = p.Setup.ValueKind == JsonValueKind.Object && p.Setup.TryGetProperty("worldChecks", out var wc) && wc.ValueKind == JsonValueKind.Object ? wc : default;
        if (inSnapshot.ValueKind == JsonValueKind.Object && inSnapshot.TryGetProperty("findings", out var listed) && listed.ValueKind == JsonValueKind.Array)
            return WorldChecksOfSnapshot(inSnapshot, lang, p.Name, Ids.ToText(p.LibraryId), p.Current, p.MadeAt, weight, code, entity, offset, limit);
        var failedInBrowser = inSnapshot.ValueKind == JsonValueKind.Object && inSnapshot.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.String ? err.GetString() : null;

        /*
          Ohne Befunde in der Abschrift (eine ältere Abschrift, oder die Kontrolle scheiterte im Browser): mit Jint im Dienst — nur
          für kleine Bazy. Eine grosse (Science: ~10 000 Einträge) lief hier in Zeitgrenzen, Bad Gateway und OutOfMemory.
        */
        if (p.Items.Count > WorldChecksServerMaxEntries) throw new McpException(NoChecksMessage(p, failedInBrowser));
        var key = $"{Ids.ToText(p.LibraryId)}|{p.MadeAt}|{lang}|{mediaJson}";
        var cached = WorldChecksMemo.TryGetValue(key, out var had) && DateTime.UtcNow - had.At < WorldChecksKeep;
        string json;
        long ms;
        if (cached) { json = had.Json; ms = had.Ms; }
        else
        {
            ImportCheck.Outcome outcome;
            /* read here, while this access is open (the calculation below may outlive the request) */
            var labTextsJson = labTexts is null ? null : await labTexts();
            /* 2026-11-22 — dieselbe Abschrift in derselben Sprache rechnet nur EINMAL zugleich: wer währenddessen fragt, wartet auf
               dieselbe Rechnung (sonst legt jede gleichzeitige Anfrage ihre eigene Maschine mit der ganzen Baza in den Speicher). */
            var run = WorldChecksRunning.GetOrAdd(key, k => new Lazy<Task<ImportCheck.Outcome>>(async () =>
            {
                try
                {
                    var baseJson = ImportCheck.BaseJsonOf(p);
                    if (baseJson.Length > WorldChecksServerMaxChars) throw new McpException(NoChecksMessage(p, failedInBrowser));
                    return await ImportCheck.RunWorldChecksAsync(baseJson, lang, CancellationToken.None, mediaJson, labTextsJson);
                }
                finally { WorldChecksRunning.TryRemove(k, out var _); }
            }));
            try
            {
                outcome = await run.Value.WaitAsync(cancellationToken);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
            catch (ImportCheck.BusyException busy) { throw new McpException(busy.Message); }
            catch (Exception e) when (e is not McpException)
            {
                throw new McpException($"check_failed: the world check did not run ({e.GetType().Name}: {e.Message}).");
            }
            json = outcome.Json;
            ms = outcome.Milliseconds;
            foreach (var old in WorldChecksMemo.Where(kv => DateTime.UtcNow - kv.Value.At >= WorldChecksKeep).Select(kv => kv.Key).ToList()) WorldChecksMemo.TryRemove(old, out _);
            if (WorldChecksMemo.Count > 32) WorldChecksMemo.Clear();
            WorldChecksMemo[key] = (DateTime.UtcNow, json, ms);
        }
        return WorldChecksOf(json, p.Name, Ids.ToText(p.LibraryId), p.Current, p.MadeAt, weight, code, entity, offset, limit, ms, cached,
            failedInBrowser is null ? ComputedOnServer : $"{ComputedOnServer} (The browser's own run failed when the snapshot was made: {failedInBrowser})");
    }

    /// <summary>
    /// 2026-12-06 — so gross darf eine Baza sein, deren Abschrift keine Befunde trägt, damit der Dienst sie selbst rechnet (Jint):
    /// ~4500 Einträge brauchten ~12 s und Hunderte MB; eine mit ~10 000 lief in Zeitgrenzen und aus dem Speicher.
    /// </summary>
    public const int WorldChecksServerMaxEntries = 3000;
    /// <summary>Dazu höchstens so viele Zeichen Abschrift (Einträge mit langen Daten).</summary>
    public const int WorldChecksServerMaxChars = 12 * 1024 * 1024;

    private const string ComputedInBrowser =
        " SOURCE: computed in the browser of someone who writes in the base together with its AI snapshot (MadeAt; Milliseconds = the time there, for all languages) — the same code as the app; the findings are the state of MadeAt.";
    private const string ComputedOnServer =
        " SOURCE: computed on the server from the AI snapshot (this snapshot predates world checks in snapshots; the next rebuild carries them).";

    /// <summary>Was ein Assistent hört, wenn eine grosse Baza (noch) keine Befunde in ihrer Abschrift hat.</summary>
    internal static string NoChecksMessage(AiAccess.Snapshot p, string? failedInBrowser) =>
        failedInBrowser is not null
            ? $"check_failed: the world check of „{p.Name}” failed in the browser when its AI snapshot was made ({failedInBrowser}), and the base is too large ({p.Items.Count} entries) to compute it on the server. Tell the owner; after a fix in the app the next snapshot carries the findings."
            : $"snapshot_without_checks: the AI snapshot of „{p.Name}” (made {p.MadeAt ?? "?"}) does not carry the world checks yet, and the base is too large ({p.Items.Count} entries; the server computes them itself only up to {WorldChecksServerMaxEntries}). " +
              "Ask the owner to open the base's area in Recreatio once — tab „Dostęp” (AI access) rebuilds old snapshots, or „Odśwież teraz” / Refresh now — or to make any change in the base; the rebuilt snapshot carries the findings. Then call get_world_checks again.";

    /// <summary>Der Kern von <c>get_world_checks</c> — aus dem JSON des Skripts (Jint), ohne Link prüfbar (<c>Api.Tests</c>).</summary>
    public static WorldChecksResult WorldChecksOf(string json, string collection, string collectionId, bool? current, string? madeAt,
        string? weight = null, string? code = null, string? entity = null, int offset = 0, int limit = WorldChecksDefault, long ms = 0, bool cached = false, string? source = null)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        static WorldCheckRef? R(JsonElement f, string name) =>
            f.TryGetProperty(name, out var r) && r.ValueKind == JsonValueKind.Object ? new WorldCheckRef(CheckText(r, "id"), CheckText(r, "name"), CheckText(r, "label")) : null;
        var all = new List<WorldFindingInfo>();
        if (root.TryGetProperty("findings", out var list) && list.ValueKind == JsonValueKind.Array)
            foreach (var f in list.EnumerateArray())
                all.Add(new WorldFindingInfo(CheckText(f, "code"), CheckText(f, "weight"), CheckText(f, "message"), CheckText(f, "fix"), R(f, "entity"), R(f, "tower"), R(f, "path"), CheckText(f, "step") is { Length: > 0 } step ? step : null));
        root.TryGetProperty("size", out var size);
        return PageOf(all, size, collection, collectionId, current, madeAt, weight, code, entity, offset, limit, ms, cached, source ?? "");
    }

    /// <summary>
    /// 2026-12-06 — DIE BEFUNDE AUS DER ABSCHRIFT (<c>setup.worldChecks</c>, aiSnapshot.ts <c>worldChecksForAi</c>): Sätze je Sprache in
    /// <c>texts</c> (an derselben Stelle derselbe Satz in jeder Sprache), Dinge in <c>refs</c> (<c>[Kennung, Name, Etikett]</c>), ein
    /// Befund nennt beides mit seiner Stelle. Die Sprache: die gewählte, sonst Englisch, sonst die erste der Abschrift.
    /// </summary>
    public static WorldChecksResult WorldChecksOfSnapshot(JsonElement checks, string lang, string collection, string collectionId, bool? current, string? madeAt,
        string? weight = null, string? code = null, string? entity = null, int offset = 0, int limit = WorldChecksDefault)
    {
        var texts = checks.TryGetProperty("texts", out var t) && t.ValueKind == JsonValueKind.Object ? t : default;
        JsonElement words = default;
        var used = lang;
        foreach (var l in new[] { lang, "en" }.Concat(texts.ValueKind == JsonValueKind.Object ? texts.EnumerateObject().Select(x => x.Name) : []))
            if (texts.ValueKind == JsonValueKind.Object && texts.TryGetProperty(l, out var w) && w.ValueKind == JsonValueKind.Array) { words = w; used = l; break; }
        var sentences = words.ValueKind == JsonValueKind.Array ? words.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.String ? x.GetString() ?? "" : "").ToArray() : [];
        var refs = checks.TryGetProperty("refs", out var r) && r.ValueKind == JsonValueKind.Array
            ? r.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.Array && x.GetArrayLength() == 3
                ? new WorldCheckRef(x[0].GetString() ?? "", x[1].GetString() ?? "", x[2].GetString() ?? "") : null).ToArray()
            : [];
        string Sentence(JsonElement f, string name) => f.TryGetProperty(name, out var v) && v.TryGetInt32(out var i) && i >= 0 && i < sentences.Length ? sentences[i] : "";
        WorldCheckRef? Ref(JsonElement f, string name) => f.TryGetProperty(name, out var v) && v.TryGetInt32(out var i) && i >= 0 && i < refs.Length ? refs[i] : null;
        var all = new List<WorldFindingInfo>();
        if (checks.TryGetProperty("findings", out var list) && list.ValueKind == JsonValueKind.Array)
            foreach (var f in list.EnumerateArray())
                if (f.ValueKind == JsonValueKind.Object)
                    all.Add(new WorldFindingInfo(CheckText(f, "code"), CheckText(f, "weight"), Sentence(f, "message"), Sentence(f, "fix"), Ref(f, "entity"), Ref(f, "tower"), Ref(f, "path"), CheckText(f, "step") is { Length: > 0 } step ? step : null));
        checks.TryGetProperty("size", out var size);
        var ms = checks.TryGetProperty("ms", out var m) && m.TryGetInt64(out var n) ? n : 0;
        var source = ComputedInBrowser
            + (used != lang ? $" The snapshot has no messages in \"{lang}\"; they are in \"{used}\"." : "")
            + (checks.TryGetProperty("dropped", out var d) && d.TryGetInt32(out var dropped) && dropped > 0 ? $" {dropped} more findings did not fit into the snapshot (the last ones, info first)." : "");
        return PageOf(all, size, collection, collectionId, current, madeAt, weight, code, entity, offset, limit, ms, true, source);
    }

    private static string CheckText(JsonElement e, string name) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";

    /// <summary>Filter, Seiten und Zahlen — für beide Herkünfte gleich.</summary>
    private static WorldChecksResult PageOf(List<WorldFindingInfo> all, JsonElement size, string collection, string collectionId, bool? current, string? madeAt,
        string? weight, string? code, string? entity, int offset, int limit, long ms, bool cached, string source)
    {
        static int N(JsonElement e, string name) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.TryGetInt32(out var n) ? n : 0;
        var weights = (weight ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Select(w => w.ToLowerInvariant()).ToHashSet();
        var wantCode = (code ?? "").Trim();
        var wantEntity = (entity ?? "").Trim();
        bool Hits(WorldCheckRef? r) => r is not null && (string.Equals(r.Id, wantEntity, StringComparison.OrdinalIgnoreCase)
            || string.Equals(r.Name, wantEntity, StringComparison.OrdinalIgnoreCase) || string.Equals(r.Name, "@" + wantEntity.TrimStart('@'), StringComparison.OrdinalIgnoreCase)
            || (wantEntity.Length >= 3 && AiAccess.Fold(r.Label).Contains(AiAccess.Fold(wantEntity), StringComparison.Ordinal)));
        var chosen = all.Where(f => (weights.Count == 0 || weights.Contains(f.Weight))
            && (wantCode.Length == 0 || string.Equals(f.Code, wantCode, StringComparison.OrdinalIgnoreCase) || (wantCode.EndsWith('.') && f.Code.StartsWith(wantCode, StringComparison.OrdinalIgnoreCase)) || f.Code.StartsWith(wantCode + ".", StringComparison.OrdinalIgnoreCase))
            && (wantEntity.Length == 0 || Hits(f.Entity) || Hits(f.Tower) || Hits(f.Path))).ToList();

        var skip = Math.Max(0, offset);
        var take = Math.Clamp(limit <= 0 ? WorldChecksDefault : limit, 1, WorldChecksMax);
        var page = chosen.Skip(skip).Take(take).ToList();
        var next = skip + page.Count < chosen.Count ? skip + page.Count : (int?)null;
        var codes = all.GroupBy(f => (f.Code, f.Weight)).Select(g => new WorldCodeCount(g.Key.Code, g.Key.Weight, g.Count())).ToList();
        var note = WorldChecksNote + source + (current == false ? " STALE SNAPSHOT: the knowledge base changed after its AI snapshot was made — the findings may miss the newest changes." : "");
        return new WorldChecksResult(collection, collectionId, current, madeAt, note,
            N(size, "towers"), N(size, "paths"), N(size, "questions"), N(size, "slides"), N(size, "feedbackOpen"),
            all.Count(f => f.Weight == "must"), all.Count(f => f.Weight == "should"), all.Count(f => f.Weight == "info"), codes,
            chosen.Count, skip, next, page, ms, cached);
    }
}
