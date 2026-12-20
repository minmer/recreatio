using System.Text.Json;
using Api;
using ModelContextProtocol;

/// <summary>
/// 2026-12-06 — DIE LAGE EINES RYSUNEK IM DIENST (MCP <c>check_drawing</c>): der Schritt einer Folie aus der Abschrift (Ablauf,
/// Schritt, Grafik, gezeigter Eintrag), das gebündelte TypeScript (drawingLayout.ts) mit Jint auf einem schlecht und einem gut
/// gelegten Bild, und die Form der Antwort. Braucht ein ImportCheck.js, das <c>recreatioDrawingCheck</c> kennt
/// (<c>node scripts/import-check-bundle.mjs</c> in frontend/).
/// </summary>
internal static class DrawingChecks
{
    private const string Bad = """
        { "size": [300, 200],
          "vars": [{ "name": "k", "value": 0.8, "min": 0, "max": 5, "step": 0.1 }],
          "controls": [{ "type": "slider", "var": "k" }],
          "elements": [
            { "type": "frame", "x": 40, "y": 30, "w": 250, "h": 130, "view": [0, 0, 5, 5], "axes": { "x": "time t [s]", "y": "distance s [m]" },
              "children": [{ "type": "plot", "fn": "k*u", "from": 0, "to": 5, "stroke": "accent", "width": 3 }] },
            { "type": "text", "x": 60, "y": 18, "anchor": "start", "size": 12, "text": "Distance chart" },
            { "type": "text", "x": 160, "y": 100, "size": 14, "text": "Uniform motion" },
            { "type": "text", "x": 160, "y": 106, "size": 14, "text": "v = {k} m/s" } ] }
        """;

    private const string Good = """
        { "size": [340, 250],
          "vars": [ { "name": "A", "value": 1, "min": 0.2, "max": 1.5, "step": 0.1, "unit": "m", "label": "Amplitude A" } ],
          "controls": [{ "type": "slider", "var": "A" }],
          "elements": [
            { "type": "frame", "x": 40, "y": 34, "w": 284, "h": 170, "view": [0, -2, 10, 2], "axes": { "x": "x [m]", "y": "y [m]" }, "clip": true,
              "children": [{ "type": "plot", "fn": "A*sin(2*pi*u/4)", "from": 0, "to": 10, "samples": 120, "stroke": "accent", "width": 3 }] } ] }
        """;

    private static string Snapshot => """
        { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69309", "part": "knowledge", "name": "Fale", "madeAt": "2026-12-06T10:00:00Z",
          "kinds": [ { "id": "0199cccc-0000-7000-8000-000000000001", "name": "Slajd" } ],
          "entries": [
            { "id": "0199cccc-0000-7000-8000-000000000011", "kind": "0199cccc-0000-7000-8000-000000000001", "kinds": ["0199cccc-0000-7000-8000-000000000001"], "title": "Fala", "ref": "fiz/s/fala",
              "data": { "tytul": "Fala", "tekst": "WORDS" } }
          ],
          "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Fale",
            "graphics": [ { "ref": "@fiz/g/wykres", "name": "Wykres", "drawing": BAD } ],
            "flows": [ { "ref": "@fiz/f/fala", "name": "Fala", "look": "slides", "start": "s1",
              "graph": { "nodes": [ { "id": "s1", "type": "show", "x": 0, "y": 0, "config": { "of": "@fiz/s/fala", "drawing": "@fiz/g/wykres" } } ], "edges": [] } } ] } } }
        """.Replace("BAD", Bad).Replace("WORDS", string.Join(' ', Enumerable.Range(1, 80).Select(i => $"word{i}")));

    public static async Task RunAsync(Action<bool, string> check)
    {
        /* 1. Der Schritt einer Folie aus der Abschrift: Ablauf beim bleibenden Namen, Schritt, die Grafik und der gezeigte Eintrag. */
        using var snapDoc = JsonDocument.Parse(Snapshot);
        var snap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69309"), "knowledge", snapDoc.RootElement)!;
        var (body, flow, step) = AiMcpTools.StepDrawingInput(snap, "@fiz/f/fala", "s1");
        check(flow == "Fala" && step == "s1", $"the flow by its lasting name, the step by its id: {flow} / {step}");
        check(body.Contains("\"step\":") && body.Contains("@fiz/g/wykres") && body.Contains("\"graphics\":[") && body.Contains("\"entity\":") && body.Contains("word80"),
            "the input carries the step, the graphics of the base and the shown entry");
        var missing = false;
        try { AiMcpTools.StepDrawingInput(snap, "@fiz/f/fala", "nope"); } catch (McpException e) { missing = e.Message.StartsWith("not_found", StringComparison.Ordinal); }
        check(missing, "an unknown step is not_found");

        /* 2. Die Form der Antwort (ohne Jint). */
        var shaped = AiMcpTools.DrawingResultOf("""{ "ok": false, "problems": [ { "code": "text.overlap", "message": "A and B overlap", "a": "A", "b": "B", "at": "start" }, { "code": "controls.phone", "message": "too many", "a": "", "at": "start", "device": "phone" } ], "devices": [], "cases": [] }""",
            null, null, null, null, 3);
        check(!shaped.Ok && shaped.ProblemCount == 2 && shaped.Problems[1] == "[phone] too many" && shaped.Note.Contains("GEOMETRY, NOT A PICTURE"), $"result shape: {shaped.Summary}");

        /* 3. Mit Jint: ein schlecht gelegtes Bild — Texte übereinander, ein Text auf dem Achsentitel, eine Kurve über den Rahmen. */
        ImportCheck.Outcome bad;
        try
        {
            bad = await ImportCheck.RunDrawingAsync($$"""{"drawing":{{Bad}},"lang":"en","devices":["phone","phone-landscape","desktop"],"maxBoxes":50}""", "en", CancellationToken.None);
        }
        catch (Exception e)
        {
            check(false, $"the layout check runs in Jint — is ImportCheck.js rebuilt (node scripts/import-check-bundle.mjs)? {e.GetType().Name}: {e.Message}");
            return;
        }
        var r = AiMcpTools.DrawingResultOf(bad.Json, null, null, null, null, bad.Milliseconds);
        check(r.Problems.Any(p => p.Contains("Uniform motion") && p.Contains("overlap")), $"two texts overlap: {string.Join(" | ", r.Problems)}");
        check(r.Problems.Any(p => p.Contains("Distance chart") && p.Contains("axis title")), "a text on an axis title");
        check(r.Problems.Any(p => p.Contains("plot area") && p.Contains("k = 5")), "a curve beyond its frame, at the slider maximum");
        var devices = r.Layout?["devices"]?.AsArray().Select(d => d?["device"]?.GetValue<string>()).ToList() ?? [];
        check(devices.SequenceEqual(["phone", "phone-landscape", "desktop"]), $"per device: {string.Join(",", devices)}");
        var cases = r.Layout?["cases"]?.AsArray().Select(c => c?["label"]?.GetValue<string>()).ToList() ?? [];
        check(cases.SequenceEqual(["start", "k = 0", "k = 5"]), $"per value set: {string.Join(",", cases)}");
        check(r.Layout?["cases"]?[0]?["boxes"]?.AsArray().Any(b => b?["kind"]?.GetValue<string>() == "axisTitle") == true, "boxes include the axis titles");
        check(bad.Milliseconds < 30_000, $"in time ({bad.Milliseconds} ms)");

        /* 4. Ein gut gelegtes Bild: kein Problem. */
        var good = AiMcpTools.DrawingResultOf((await ImportCheck.RunDrawingAsync($$"""{"drawing":{{Good}},"lang":"en","devices":["phone"],"maxBoxes":0}""", "en", CancellationToken.None)).Json, null, null, null, null, 0);
        check(good.Ok, $"a good drawing is clean: {string.Join(" | ", good.Problems)}");

        /* 5. Die Folie aus der Abschrift: die Grafik der Baza, der lange Text neben der Bedienung. */
        var slide = AiMcpTools.DrawingResultOf((await ImportCheck.RunDrawingAsync($$"""{{{body}},"lang":"en","devices":["phone"],"maxBoxes":0}""", "en", CancellationToken.None)).Json, "Fale", flow, step, true, 0);
        check(slide.Problems.Any(p => p.Contains("words")) && slide.Problems.Any(p => p.Contains("overlap")), $"the stored slide: its graphic and its long text: {string.Join(" | ", slide.Problems)}");

        /* 6. 2026-12-10 — the picture of a question: laid out on the card, the answer written on it is reported (question.answerShown). */
        const string leaking = """
            { "form": "number", "prompt": "How long is the arrow?", "answers": ["5"], "unit": "cm",
              "drawing": { "size": [200, 120], "elements": [ { "type": "arrow", "x": 20, "y": 100, "x2": 120, "y2": 100, "head": 8 }, { "type": "text", "x": 150, "y": 20, "size": 14, "text": "5 cm" } ] } }
            """;
        var q = AiMcpTools.DrawingResultOf((await ImportCheck.RunDrawingAsync($$"""{"question":{{leaking}},"lang":"en","devices":["phone"],"maxBoxes":0}""", "en", CancellationToken.None)).Json, null, null, null, null, 0);
        check(!q.Ok && q.Problems.Any(p => p.Contains("5 cm") && p.Contains("answer")), $"a question's picture that shows its answer: {string.Join(" | ", q.Problems)}");
        check(q.Layout?["place"]?.GetValue<string>() == "card", "a question's picture is laid out on the card");
        const string options = """
            { "form": "one", "prompt": "Which arrow points up?", "options": ["up", "down"], "correct": [0],
              "optionDrawings": [ { "size": [120, 120], "elements": [ { "type": "arrow", "x": 60, "y": 100, "x2": 60, "y2": 20, "head": 8 } ] }, null ] }
            """;
        var o = AiMcpTools.DrawingResultOf((await ImportCheck.RunDrawingAsync($$"""{"question":{{options}},"option":1,"lang":"en","devices":["phone"],"maxBoxes":0}""", "en", CancellationToken.None)).Json, null, null, null, null, 0);
        check(o.Ok && o.Layout?["place"]?.GetValue<string>() == "option", $"the picture of option 1: {o.Summary}");

        /* 7. 2026-12-20 — a scene COMPUTED: a circuit of the app's kit, run for a second; measures, the state of a part, the goal reached by "solved" only. */
        const string lamp = """
            { "form": "interactive", "prompt": "Make the diode light.",
              "drawing": { "size": [320, 220], "elements": [ { "type": "world" } ],
                "world": { "kits": ["electronics"], "things": [
                  { "id": "bat", "kind": "battery", "x": 40, "y": 110, "turn": 270 }, { "id": "led", "kind": "led", "x": 260, "y": 110, "turn": 90 },
                  { "id": "w1", "kind": "wire", "a": "led.cathode", "b": "bat.minus" } ], "parts": [ { "kind": "resistor", "prop": "R", "values": [150] } ] } },
              "sceneTask": { "kind": "build", "run": 1, "goal": "led.i > 0.005 && !happened(any(things, damaged))",
                "solved": { "add": [ { "id": "r", "kind": "resistor", "set": { "R": 150 }, "at": [150, 30] } ], "connect": [ ["bat.plus", "r.a"], ["r.b", "led.anode"] ] } } }
            """;
        var ran = AiMcpTools.DrawingResultOf((await ImportCheck.RunDrawingAsync($$"""{"question":{{lamp}},"run":{"seconds":1,"measure":["led.i"]},"lang":"en","devices":["phone"],"maxBoxes":0}""", "en", CancellationToken.None)).Json, null, null, null, null, 0);
        check(ran.Trial?["reachable"]?.GetValue<bool>() == true && ran.Summary.Contains("reaches the goal"), $"a scene in time: the solution lights the diode, the beginning does not: {ran.Summary} {string.Join(" | ", ran.Problems)}");
        check(ran.Layout is System.Text.Json.Nodes.JsonObject bare && !bare.ContainsKey("trial"), "the run stands beside the layout, not in it");
        check(ran.Trial?.ToJsonString().Contains("led.i") == true, $"the asked value is measured: {ran.Trial?.ToJsonString()[..Math.Min(400, ran.Trial.ToJsonString().Length)]}");

        /* 8. An own kit beside the drawing ("@lab/…"): known with "kits", missing without. */
        const string tank = """
            [ { "ref": "lab/tank", "name": "Tank", "kinds": [ { "name": "tank", "label": "Tank", "box": [60, 40], "caption": "{fmt(h, 1)} cm",
                "state": [ { "name": "h", "value": 10, "rate": "-0.5*h" } ], "shapes": [ { "type": "rect", "x": "=x-30", "y": "=y-20", "w": 60, "h": 40, "stroke": "ink" } ] } ] } ]
            """;
        const string tankScene = """{ "size": [200, 120], "elements": [ { "type": "world" } ], "world": { "kits": ["@lab/tank"], "things": [ { "id": "t1", "kind": "tank", "x": 100, "y": 50 } ] } }""";
        using var kits = JsonDocument.Parse(tank);
        var given = AiMcpTools.KitsInput(null, kits.RootElement);
        check(given.StartsWith(",\"kits\":[{", StringComparison.Ordinal) && AiMcpTools.KitsInput(null, null) == "", "the given kits travel beside the drawing");
        var own = AiMcpTools.DrawingResultOf((await ImportCheck.RunDrawingAsync($$"""{"drawing":{{tankScene}}{{given}},"run":{"seconds":2,"measure":["t1.h"]},"lang":"en","devices":["phone"],"maxBoxes":0}""", "en", CancellationToken.None)).Json, null, null, null, null, 0);
        check(own.Trial is not null && own.Ok && own.Trial.ToJsonString().Contains("3.6"), $"an own kit runs: h = 10·e^(−0.5·2) = 3.68: {string.Join(" | ", own.Problems)} {own.Trial?.ToJsonString()}");
        var without = AiMcpTools.DrawingResultOf((await ImportCheck.RunDrawingAsync($$"""{"drawing":{{tankScene}},"lang":"en","devices":["phone"],"maxBoxes":0}""", "en", CancellationToken.None)).Json, null, null, null, null, 0);
        check(!without.Ok && without.Problems.Any(p => p.Contains("lab/tank")), $"a kit nobody knows is named: {string.Join(" | ", without.Problems)}");
    }
}
