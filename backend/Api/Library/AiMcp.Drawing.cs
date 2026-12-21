using System.ComponentModel;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-12-06 (Pilot @fiz/f/fala: Texte übereinander, Achsentitel auf der Kurve, Bedienung über den Rand des Telefons; der
/// bauende Assistent sah das Bild nicht) — DIE LAGE EINES RYSUNEK, ohne Browser: <c>check_drawing</c> legt ein Bild so, wie die
/// App es auf einer Folie zeichnet, für Telefon hoch, Telefon quer und Desktop, bei den Anfangswerten, Minimum und Maximum jedes
/// Schiebers, am Ende einer Simulation und zu zwei Zeiten — und sagt, wo jeder Text, jede Zahl und jeder Titel der Achsen, jedes
/// Teil und jedes Element der Bedienung steht und was daran nicht stimmt. Gerechnet von demselben TypeScript wie die Warnungen
/// des Imports (<c>frontend/src/app/pages/motion/drawingLayout.ts</c>, gebündelt in <c>ImportCheck.js</c>, mit Jint).
/// Ein Bild (PNG) kann der Dienst nicht machen — dafür ist die Vorschau im Browser da (frontend/mcp, <c>preview_drawing</c>).
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record CheckDrawingResult(
        bool Ok, string Summary, string Note, string? Collection, string? Flow, string? Step, bool? SnapshotCurrent,
        int ProblemCount, IReadOnlyList<string> Problems, JsonNode? Layout, long Milliseconds, JsonNode? Trial = null);

    internal static readonly string[] DrawingDevices = ["phone", "phone-landscape", "desktop"];

    private const string DrawingNote =
        "GEOMETRY, NOT A PICTURE: the server has no browser, so it cannot render an image — it lays the drawing out the way the app does and " +
        "returns boxes (for a picture use the local preview MCP: preview_drawing). Units: boxes of the drawing (layout.cases[].boxes) are in the " +
        "drawing's own units (\"size\", y downwards); layout.viewBox is what the SVG shows (the drawing plus the room axis numbers and titles of a " +
        "frame need outside it); per device (layout.devices[]) unitPx = CSS px per unit, drawingPx = the drawn size after the player fits the " +
        "drawing above the bar \"Wstecz / Dalej\", controls = the boxes of the controls under (or, on a phone held sideways, beside) the drawing " +
        "in CSS px. Texts: \"x\",\"y\" of a text name its anchor and the MIDDLE of the line (dominant-baseline central), default anchor middle; " +
        "width estimated from the font size and the characters (narrow 0.3 em, wide m/w 0.85, capitals 0.66, digits 0.56, others 0.53, bold +7 %), " +
        "height one font size. Axis titles stand OUTSIDE the plot area (x title right-aligned below the tick numbers, y title above the plot at " +
        "the y axis); tick numbers are drawn above the curves with a halo. Value sets (layout.cases, label in brackets): start; min and max of " +
        "every slider/number/choice/toggle variable (\"k = 5\" — so each toggle is tested on and off); every button with \"set\" pressed once " +
        "(\"press: <label>\", values = what changed; at most 6); a simulation shortly after its start, halfway and at its end (\"sim-start\" " +
        "= 1/10 of the run, at most 1 s; \"sim-half\"; \"sim-end\"; values = t), STARTED THE WAY A PERSON STARTS IT: its \"run\"/\"toggle\" " +
        "button — without one, when the simulation stops again after one or two steps (e.g. \"until\": \"go == 0\"), the first button with " +
        "\"set\" or toggle that makes it run; a drawing with \"predict\" is released first; a looping simulation at t = 1 and 3 s (\"sim-1s\", " +
        "\"sim-3s\"); time = 1 and 3 s when the drawing reads time. At most 24 value sets: the slider ends fill what start, buttons, simulation " +
        "and time leave (at most 12 sliders); a note names what was left out. " +
        "Problems: text.overlap, text.axisTitle, element.outsideDrawing (a slide cuts it off), element.outsideFrame (beyond the plot area of a " +
        "frame with axes, or cut by a clipped frame), controls.phone (the controls press the drawing under 2/3 of its size on a 390×844 phone), " +
        "text.small (under 11 px on a phone), slide.longText (a slide with controls and more than 60 words), name.builtin (an own name in vars, " +
        "let, sim.state, a \"set\", controls var, drag or a world kind's props/let/state is a reserved one — the app DROPS that definition " +
        "silently: t, time, step, i, n, u, px, py, edits, nthings, held, tries are built in (expressions read the built-in value); isroot, " +
        "depth, index, selected, nchildren, can exist only for the things of a world (elsewhere \"unknown name\"); children, descendants, " +
        "siblings, others, things, parent, root, outer, self are words of worlds; \"at\" is the JSON place, the message suggests a new name), " +
        "question.answerShown (only with question: a text of the picture shows the asked value — the expected number, a right option, an accepted answer). " +
        "With question the picture stands where a card shows it (layout.place = card: as wide as the options, at most 45 % of the screen high, controls under it; " +
        "option: one of two columns of options, at most 9rem high, still — no controls). " +
        "Not laid out: things of a world, traces, motions. The same problems (without text.small; without running the simulation) appear as " +
        "warnings of check_import for every slide with a drawing, name.builtin first. " +
        "Trial (only with run): the scene COMPUTED, not drawn. begin = as the learner finds it, solution = with the author's \"solved\" (a question's sceneTask.solved, or \"solved\" " +
        "of the drawing), steps = the scene's own steps one after the other when they do something (\"do\"), 2 s each. Each run: seconds (how far it got), values (per expression: now and, " +
        "over time, min, max, avg, period — period only when it swings), events (t, the part's id, the state it went into or left, damage), state (the whole: short, open, floating, singular or a word of the kit), " +
        "marks (right / wrong / open for every place, field, connection, part and the order), counts, goal, problems. reachable = the solution reaches the goal with every element right AND the untouched scene does not.";

    [McpServerTool(Name = "check_drawing", Title = "Sprawdź układ rysunku", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Check the LAYOUT of a drawing (the \"drawing\" of a slide — a show step of a flow —, a graphic, an interactive question or a page animation) without a browser: it is laid out exactly as the app draws it, for a phone (390×844), a phone held sideways (844×390) and a desktop (1280×800), at the start values, at the minimum and maximum of every slider and toggle, after pressing every button that sets values, and for a simulation shortly after its start, halfway and at its end — started like a person starts it (its run button, or the button/toggle without which it stops at once; a looping one at t = 1 and 3 s); at most 24 value sets. It returns per device and per tested value set the boxes of every text, tick number, axis title, shape, frame and control, plus the problems: two texts overlap, a text lies on an axis title, an element leaves the drawing or its frame, more controls than fit on a phone screen with the drawing, texts under 11 px on a phone, a slide with controls and a long text (> 60 words), an own name (vars, let, sim.state, set …) that is a built-in or reserved one (name.builtin — the app drops that definition silently). The server cannot render an IMAGE (no browser) — it returns geometry; the local preview MCP (preview_drawing) shows a picture. Give the drawing as JSON (object or text) — or collection + flow (\"@name\") + step (step id) to check the drawing of a stored slide from the knowledge base's AI snapshot (with its graphic, the shown entry's field and the slide text) — or question (the data of a question with \"drawing\" or \"optionDrawings\", optionally option = n) to check the picture of a question where a card shows it, with its drawn parameters and the problem question.answerShown when the picture shows the asked value as text. Run it after writing a drawing and fix every problem before handing it over.")]
    public static async Task<CheckDrawingResult> CheckDrawing(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("The drawing: a JSON object (size, vars, controls, sim, elements …) or a string with its JSON text. Leave it out to check a stored slide (collection + flow + step).")] JsonElement? drawing = null,
        [Description("A stored slide: the knowledge base (id, name or handle; empty when only one is authorized).")] string? collection = null,
        [Description("A stored slide: the flow — its lasting name (\"@…\"), id or name.")] string? flow = null,
        [Description("A stored slide: the id of the show step in the flow's graph.")] string? step = null,
        [Description("A question instead (2026-12-10): its \"data\" (form, prompt, options, params, let, drawing, optionDrawings …). The picture above the question is laid out where a card shows it (a phone: at most 45 % of the screen high, as wide as the options), with the drawn values of \"params\"/\"let\" filled in (a fixed draw), plus the problem question.answerShown when a text of the picture shows the asked value.")] JsonElement? question = null,
        [Description("With question: lay out the picture of this option instead (1-based, the place in \"options\" as written; shown still, two options per row).")] int? option = null,
        [Description("phone, phone-landscape or desktop (default: all three).")] string? device = null,
        [Description("Optional values instead of the start values: {\"name\": number} (also \"time\").")] JsonElement? vars = null,
        [Description("At most so many boxes per value set (default 300, 0 = only the problems and the device summaries).")] int maxBoxes = 300,
        [Description("Language of the messages: pl (default), en or de.")] string? language = null,
        [Description("Kits the drawing names (2026-12-20): a list of kit documents, as they stand in \"kits\" of a knowledge-base import ([{\"ref\":\"lab/led\",\"name\":…,\"kinds\":[…]}]) — a scene reaches one with \"world\": {\"kits\": [\"@lab/led\"]}. Not needed for the kits of the app (electronics, heat, solutions, concepts, board, network) nor for a kit written inside the drawing. With collection the kits stored in that base are known as well.")] JsonElement? kits = null,
        [Description("RUN THE SCENE (2026-12-20; drawings with a world of kits — circuits, solutions, boards …): so many seconds of its own time, at most 120 — a number, or {\"seconds\": 6, \"after\": 1, \"measure\": [\"period(led1.i)\", \"c1.u\"], \"goal\": \"max(led1.i) <= 0.02\"}. after: values over time count only from there; measure: what to report (default: the scene's readouts and oscilloscopes, else what flows through and stands across every part); goal: a condition to test (default: the question's own). With question: its sceneTask gives run, after, goal and solved. The answer is in Trial; without run nothing is computed over time.")] JsonElement? run = null,
        CancellationToken cancellationToken = default)
    {
        var lang = ImportCheck.LanguageOf(language);
        string body;
        /* 2026-12-21 — the words of a text lab: only when it names places in the Library */
        string? labTexts = null;
        string? name = null, flowName = null, stepId = null;
        bool? current = null;
        if (drawing is { ValueKind: JsonValueKind.Object or JsonValueKind.String } d)
        {
            body = $"\"drawing\":{d.GetRawText()}" + await KitsOfAsync(collection);
            labTexts = await TextsOfAsync(d.GetRawText());
        }
        else if (question is { ValueKind: JsonValueKind.Object } q)
        {
            body = $"\"question\":{q.GetRawText()}" + (option is int n && n > 0 ? $",\"option\":{n}" : "") + await KitsOfAsync(collection);
            labTexts = await TextsOfAsync(q.GetRawText());
        }
        else
        {
            if (string.IsNullOrWhiteSpace(flow) || string.IsNullOrWhiteSpace(step))
                throw new McpException("invalid: give drawing (the JSON of a drawing), question (the data of a question with a picture) — or collection + flow + step to check a stored slide.");
            using var o = await OpenAsync(http, db, config, cancellationToken);
            var p = KnowledgeBaseFor(o, collection)
                ?? throw new McpException("not_found: no knowledge base given — several (or none) are authorized. Give collection (see list_collections).");
            (body, flowName, stepId) = StepDrawingInput(p, flow, step);
            /* before the kits: those carry no texts */
            labTexts = await LabTextsJsonAsync(o, LabTextNeeds([$"{{{body}}}"]), cancellationToken);
            body += KitsInput(p, kits);
            name = p.Name;
            current = p.Current;
        }
        var devices = string.IsNullOrWhiteSpace(device) ? DrawingDevices
            : DrawingDevices.Contains(device.Trim().ToLowerInvariant()) ? [device.Trim().ToLowerInvariant()]
            : throw new McpException("invalid: device is phone, phone-landscape or desktop (or empty for all three).");
        var input = new StringBuilder("{").Append(body)
            .Append(",\"lang\":").Append(JsonSerializer.Serialize(lang))
            .Append(",\"devices\":").Append(JsonSerializer.Serialize(devices))
            .Append(",\"maxBoxes\":").Append(Math.Clamp(maxBoxes, 0, 2000));
        if (vars is { ValueKind: JsonValueKind.Object } v) input.Append(",\"vars\":").Append(v.GetRawText());
        if (run is { ValueKind: JsonValueKind.Object or JsonValueKind.Number } r) input.Append(",\"run\":").Append(r.GetRawText());
        if (labTexts is not null) input.Append(",\"labTexts\":").Append(labTexts);
        input.Append('}');
        if (input.Length > ImportCheck.MaxDocument) throw new McpException("invalid: the drawing is too large.");

        ImportCheck.Outcome outcome;
        try
        {
            outcome = await ImportCheck.RunDrawingAsync(input.ToString(), lang, cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
        catch (ImportCheck.BusyException busy) { throw new McpException(busy.Message); }
        catch (Exception e) when (e is not McpException)
        {
            throw new McpException($"check_failed: the layout check did not run ({e.GetType().Name}: {e.Message}).");
        }
        return DrawingResultOf(outcome.Json, name, flowName, stepId, current, outcome.Milliseconds);

        async Task<string?> TextsOfAsync(string json)
        {
            var needs = LabTextNeeds([json]);
            if (needs.Count == 0) return null;
            using var o = await OpenAsync(http, db, config, cancellationToken);
            return await LabTextsJsonAsync(o, needs, cancellationToken);
        }

        /* 2026-12-20 — the kits beside a drawing: those given, then those of the base that was named. */
        async Task<string> KitsOfAsync(string? from)
        {
            if (string.IsNullOrWhiteSpace(from)) return KitsInput(null, kits);
            using var o = await OpenAsync(http, db, config, cancellationToken);
            return KitsInput(KnowledgeBaseFor(o, from), kits);
        }
    }

    /// <summary>2026-12-20 — the kits a scene may name: the given ones first, then those of the base (<c>setup.course.kits</c>) — as a piece of the input for the script.</summary>
    public static string KitsInput(AiAccess.Snapshot? p, JsonElement? given)
    {
        var all = new List<string>();
        if (given is { ValueKind: JsonValueKind.Array } g) all.AddRange(g.EnumerateArray().Where(k => k.ValueKind == JsonValueKind.Object).Select(k => k.GetRawText()));
        else if (given is { ValueKind: JsonValueKind.Object } one) all.Add(one.GetRawText());
        if (p is { } s && s.Setup.ValueKind == JsonValueKind.Object && s.Setup.TryGetProperty("course", out var c) && c.ValueKind == JsonValueKind.Object
            && c.TryGetProperty("kits", out var own) && own.ValueKind == JsonValueKind.Array)
            all.AddRange(own.EnumerateArray().Where(k => k.ValueKind == JsonValueKind.Object).Select(k => k.GetRawText()));
        return all.Count == 0 ? "" : $",\"kits\":[{string.Join(',', all)}]";
    }

    /// <summary>
    /// Der Schritt einer gespeicherten Folie aus der Abschrift: der Ablauf (<c>setup.course.flows</c>: bleibender Name, Kennung oder
    /// Name), sein Schritt (<c>graph.nodes[].id</c>), die Grafiken der Baza und die Daten des gezeigten Eintrags (<c>of</c>/<c>explain</c>) —
    /// als Eingabe für das Skript (<c>"step":…,"graphics":…,"entity":…</c>; die Kits dazu: <see cref="KitsInput"/>). Ohne Netz prüfbar (<c>Api.Tests</c>).
    /// </summary>
    public static (string Body, string Flow, string Step) StepDrawingInput(AiAccess.Snapshot p, string flow, string step)
    {
        var course = p.Setup.ValueKind == JsonValueKind.Object && p.Setup.TryGetProperty("course", out var c) && c.ValueKind == JsonValueKind.Object ? c : default;
        if (course.ValueKind != JsonValueKind.Object || !course.TryGetProperty("flows", out var flows) || flows.ValueKind != JsonValueKind.Array)
            throw new McpException($"not_found: the AI snapshot of „{p.Name}” carries no flows.");
        var want = flow.Trim();
        var bare = want.TrimStart('@');
        JsonElement found = default;
        foreach (var f in flows.EnumerateArray())
        {
            if (f.ValueKind != JsonValueKind.Object) continue;
            var r = CheckText(f, "ref").TrimStart('@');
            if (string.Equals(r, bare, StringComparison.OrdinalIgnoreCase) || string.Equals(CheckText(f, "id"), want, StringComparison.OrdinalIgnoreCase)
                || string.Equals(CheckText(f, "name"), want, StringComparison.OrdinalIgnoreCase)) { found = f; break; }
        }
        if (found.ValueKind != JsonValueKind.Object) throw new McpException($"not_found: no flow „{flow}” in „{p.Name}” (use its lasting name \"@…\", see get_knowledge_setup).");
        JsonElement node = default;
        if (found.TryGetProperty("graph", out var graph) && graph.TryGetProperty("nodes", out var nodes) && nodes.ValueKind == JsonValueKind.Array)
            foreach (var n in nodes.EnumerateArray())
                if (n.ValueKind == JsonValueKind.Object && CheckText(n, "id") == step.Trim()) { node = n; break; }
        if (node.ValueKind != JsonValueKind.Object) throw new McpException($"not_found: the flow „{CheckText(found, "name")}” has no step „{step}”.");
        var cfg = node.TryGetProperty("config", out var conf) && conf.ValueKind == JsonValueKind.Object ? conf : default;
        if (cfg.ValueKind != JsonValueKind.Object || !cfg.TryGetProperty("drawing", out var dr) || dr.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
            throw new McpException($"not_found: the step „{step}” of „{CheckText(found, "name")}” has no drawing.");
        /* Der gezeigte Eintrag: "of" (sonst "explain") — sein bleibender Name oder seine Kennung. */
        var of = CheckText(cfg, "of");
        if (of.Length == 0) of = CheckText(cfg, "explain");
        var ofBare = of.TrimStart('@');
        var shown = of.Length == 0 ? null : p.Items.FirstOrDefault(x => x.Id == of || (x.Ref is not null && string.Equals(x.Ref.TrimStart('@'), ofBare, StringComparison.OrdinalIgnoreCase)));
        var sb = new StringBuilder();
        sb.Append("\"step\":").Append(cfg.GetRawText());
        sb.Append(",\"graphics\":").Append(course.TryGetProperty("graphics", out var g) && g.ValueKind == JsonValueKind.Array ? g.GetRawText() : "[]");
        if (shown is not null && shown.Data.ValueKind == JsonValueKind.Object) sb.Append(",\"entity\":").Append(shown.Data.GetRawText());
        return (sb.ToString(), CheckText(found, "name"), step.Trim());
    }

    /// <summary>Das Ergebnis des Skripts als Antwort — ohne Link und Netz prüfbar (<c>Api.Tests</c>).</summary>
    public static CheckDrawingResult DrawingResultOf(string json, string? collection, string? flow, string? step, bool? current, long ms)
    {
        var layout = JsonNode.Parse(json);
        var problems = new List<string>();
        if (layout?["problems"] is JsonArray list)
            foreach (var p in list)
                if (p?["message"]?.GetValue<string>() is string m)
                    problems.Add(p["device"]?.GetValue<string>() is string dev ? $"[{dev}] {m}" : m);
        /* 2026-12-20 — the scene run: its own answer beside the layout; what is wrong with it counts as a problem. */
        JsonNode? trial = null;
        if (layout is JsonObject whole && whole.TryGetPropertyValue("trial", out var made)) { whole.Remove("trial"); trial = made; }
        if (trial?["problems"] is JsonArray own)
            foreach (var p in own)
                if (p?.GetValue<string>() is string m) problems.Add($"[run] {m}");
        var error = layout?["error"]?.GetValue<string>();
        var ok = error is null && problems.Count == 0;
        var where = step is null ? "the drawing" : $"the drawing of step „{step}” in „{flow}”";
        var summary = error is not null ? $"NOT A DRAWING — {error}"
            : (ok ? $"OK — {where} has no layout problem on the tested devices and values."
            : $"{problems.Count} problem(s) in {where} — fix them and check again.")
            + (trial?["reachable"] is JsonValue reach ? reach.GetValue<bool>() ? " RUN: the solution reaches the goal." : " RUN: the task cannot be solved as written." : "");
        var note = DrawingNote + (current == false ? " STALE SNAPSHOT: the knowledge base changed after its AI snapshot was made — the stored drawing may be older." : "");
        return new CheckDrawingResult(ok, summary, note, collection, flow, step, current, problems.Count, problems, layout, ms, trial);
    }
}
