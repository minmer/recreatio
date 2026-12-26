using System.Text.Json;
using System.Text.RegularExpressions;

namespace Api;

/// <summary>
/// 2026-11-05 (Prompt 24) — VERWEISE IN ANDERE BAZY WIEDZY („Inne światy", <c>frontend/src/app/cogita/worlds.ts</c>).
/// <code>
///   Wert        "@@&lt;name der Baza&gt;:&lt;@bleibender Name oder Kennung&gt;", z. B. "@@historia:@historia/rewolucja-1688" — ein
///               ganzer Feldwert (Odwołanie mit "external": true), im Zapis [[Rewolucja 1688|@@historia:@historia/rewolucja-1688]]
///               oder als Abstecher {"type": "detour", "config": {"flow": "@@historia:@historia/f/rewolucja"}}
///   Name        jede Baza nennt sich in ihren Ustawienia ("handle": "historia"); welche anderen sie kennt, steht dort unter
///               "worlds" ([{"id", "handle", "name"}]). Aufgelöst wird zuerst über die "worlds" der Baza, in der der Verweis
///               steht, sonst über eine geteilte Baza, die sich selbst so nennt
///   Stand       ok — das Ziel liegt in einer Baza dieses Zugangs; outside — unter diesem Namen ist mit diesem Zugang keine Baza
///               geteilt; broken — die andere Baza ist geteilt, aber das Ziel gibt es dort nicht (mehr)
///   Regeln      ein Angebot zum Weiterlesen — ausser in den Feldern, die BINDEN (2026-12-26, <see cref="CrossRef.Binds"/>): ein
///               Verweisfeld mit "prerequisite": "up", "needs" und "covers" einer Frage
/// </code>
///
/// <para>
/// <b>2026-12-26 — MEHRERE WELTEN</b> (documentation/COGITA-WORLDS.md, 4e). Was eine Baza über ihren Platz unter den anderen sagt, steht in
/// ihrer Abschrift unter <c>setup.world</c> (<c>frontend/src/app/cogita/worlds/aiWorld.ts</c>): Gruppen, Zuhause, woher sie stammt, wohin
/// Teile gingen, was sie anderswo braucht. <b>Niemand bekommt diesen Teil, wie er ist</b>: jede Antwort nennt nur Bazy DIESES Zugangs. Eine
/// nicht geteilte und eine unbekannte sind nicht zu unterscheiden — kein Name, keine Kennung, keine Zahl —, und ein Zuhause sagt nie, dass es
/// eine Ergänzung hat. Eine geschnittene Welt führt weiter ("movedTo"), solange die neue mit geteilt ist.
/// </para>
/// </summary>
public static partial class AiAccess
{
    /// <summary>Ein ganzer Wert als Verweis in eine andere Baza.</summary>
    private static readonly Regex CrossValue = new(@"^@@([a-z0-9][a-z0-9_-]{0,39}):(\S+)$", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    /// <summary>Ein Verweis in eine andere Baza im Zapis: [[Wort|@@historia:@…]].</summary>
    public static readonly Regex CrossMarkup = new(@"\[\[([^\]|]*)\|@@([a-z0-9][a-z0-9_-]{0,39}):([^\]\s]+)\]\]", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    /// <summary>2026-12-26 — der Anfang eines Verweises, irgendwo in einem Dokument.</summary>
    private static readonly Regex CrossAnywhere = new("@@([a-z0-9][a-z0-9_-]{0,39}):", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    /// <summary>Ein Verweis in eine andere Baza, wie er in den Daten steht: Feld, Name der Baza, Ziel dort, der eigene Wortlaut.</summary>
    /// <param name="Binds">2026-12-26 — er bindet: was hier steht, setzt das Ziel voraus, oder eine richtige Antwort beweist es dort ("covers").</param>
    public sealed record CrossRef(string Field, string Handle, string Ref, string? Label, bool Binds = false)
    {
        /// <summary>Wie er geschrieben wird: "@@historia:@historia/…".</summary>
        public string Text => $"@@{Handle}:{Ref}";
    }

    /// <summary>Ein Text als ganzer Verweis in eine andere Baza — sonst <c>null</c>.</summary>
    public static (string Handle, string Ref)? CrossOf(string? text)
    {
        if (text is null) return null;
        var m = CrossValue.Match(text.Trim());
        return m.Success ? (m.Groups[1].Value.ToLowerInvariant(), m.Groups[2].Value) : null;
    }

    /// <summary>
    /// 2026-12-26 — BINDET dieses Feld über die Grenze einer Welt? Wie `bindsOutside` (frontend cogita/worlds/outerRefs.ts): ein Verweisfeld mit
    /// "prerequisite": "up"; an einer Frage auch "covers" (und "needs", falls die Abschrift die Felder der Frage nicht trägt).
    /// </summary>
    public static bool BindsOutside(Item item, string field)
    {
        string[] kinds = item.Kinds.Length > 0 ? item.Kinds : [item.Kind];
        if (field is "covers" or "needs" && kinds.Contains("question")) return true;
        return item.From.Field(kinds, field) is JsonElement f && Str(f, "type") == "ref" && Str(f, "prerequisite") == "up";
    }

    /// <summary>Alle Verweise eines Eintrags in andere Bazy — jeder (Name, Ziel) einmal, mit dem Feld, in dem er zuerst steht; eines, das bindet, geht vor.</summary>
    public static List<CrossRef> CrossRefsOf(Item item)
    {
        var found = new List<CrossRef>();
        void Add(string field, string handle, string target, string? label)
        {
            handle = handle.ToLowerInvariant();
            var at = found.FindIndex(c => c.Handle == handle && c.Ref == target);
            if (at >= 0 && found[at].Binds) return;
            var binds = label is null && BindsOutside(item, field);
            if (at >= 0 && !binds) return;
            var one = new CrossRef(field, handle, target, string.IsNullOrWhiteSpace(label) ? null : label.Trim(), binds);
            if (at >= 0) found[at] = one; else found.Add(one);
        }
        void Walk(string field, JsonElement e, int depth)
        {
            if (depth > 14) return;
            switch (e.ValueKind)
            {
                case JsonValueKind.String:
                    var s = e.GetString() ?? "";
                    if (!s.Contains("@@", StringComparison.Ordinal)) break;
                    if (CrossOf(s) is (string h, string r)) { Add(field, h, r, null); break; }
                    foreach (Match m in CrossMarkup.Matches(s)) Add(field, m.Groups[2].Value, m.Groups[3].Value, m.Groups[1].Value);
                    break;
                case JsonValueKind.Array:
                    foreach (var one in e.EnumerateArray()) Walk(field, one, depth + 1);
                    break;
                case JsonValueKind.Object:
                    foreach (var p in e.EnumerateObject()) if (!p.Name.StartsWith('_')) Walk(field, p.Value, depth + 1);
                    break;
            }
        }
        if (item.Data.ValueKind == JsonValueKind.Object)
            foreach (var p in item.Data.EnumerateObject())
                if (!p.Name.StartsWith('_')) Walk(p.Name, p.Value, 0);
        return found;
    }

    /* -- Die Namen der Bazy ------------------------------------------------------------------------ */

    /// <summary>Eine andere Baza, wie eine Baza sie in ihren Ustawienia nennt ("worlds").</summary>
    public sealed record WorldName(Guid Id, string Handle, string Name);

    private static readonly Regex HandlePattern = new("^[a-z0-9][a-z0-9_-]{0,39}$", RegexOptions.CultureInvariant);

    private static string? HandleText(string? raw)
    {
        var h = raw?.Trim().TrimStart('@').ToLowerInvariant();
        return h is not null && HandlePattern.IsMatch(h) ? h : null;
    }

    /// <summary>Die Ustawienia einer Baza aus ihrer Abschrift (der Kurs ohne Einträge: <c>setup.course.settings</c>).</summary>
    private static IEnumerable<JsonElement> SettingsOf(Snapshot s)
    {
        if (s.Setup.ValueKind != JsonValueKind.Object) yield break;
        if (s.Setup.TryGetProperty("course", out var course) && course.ValueKind == JsonValueKind.Object
            && course.TryGetProperty("settings", out var list) && list.ValueKind == JsonValueKind.Array)
            foreach (var one in list.EnumerateArray()) if (one.ValueKind == JsonValueKind.Object) yield return one;
    }

    /// <summary>Wie eine Baza für Verweise heisst ("handle" ihrer Ustawienia) — <c>null</c>: sie nennt sich nicht.</summary>
    public static string? HandleOf(Snapshot s)
    {
        foreach (var one in SettingsOf(s)) if (HandleText(Str(one, "handle")) is string h) return h;
        return s.Setup.ValueKind == JsonValueKind.Object ? HandleText(Str(s.Setup, "handle")) : null;
    }

    /// <summary>Die anderen Bazy, auf die eine Baza verweist ("worlds" ihrer Ustawienia), jeder Name einmal.</summary>
    public static List<WorldName> WorldsOf(Snapshot s)
    {
        var out_ = new List<WorldName>();
        foreach (var one in SettingsOf(s))
        {
            if (!one.TryGetProperty("worlds", out var list) || list.ValueKind != JsonValueKind.Array) continue;
            foreach (var w in list.EnumerateArray())
            {
                if (HandleText(Str(w, "handle")) is not string h || !Guid.TryParse(Str(w, "id"), out var id) || out_.Any(x => x.Handle == h)) continue;
                out_.Add(new WorldName(id, h, Str(w, "name") ?? h));
            }
        }
        return out_;
    }

    /* -- 2026-12-26: der Platz unter den anderen (setup.world) ------------------------------------- */

    /// <summary>Eine Gruppe von Welten, wie eine Baza sie nennt ("groups"): Kennung, Name, seit wann er so heisst.</summary>
    public sealed record GroupName(string Id, string Name, string At);

    /// <summary>Der Teil der Abschrift über andere Welten — <c>null</c>: sie steht für sich, oder die Abschrift ist älter.</summary>
    internal static JsonElement? WorldPart(Snapshot s) =>
        s.Setup.ValueKind == JsonValueKind.Object && s.Setup.TryGetProperty("world", out var w) && w.ValueKind == JsonValueKind.Object ? w : null;

    private static List<Guid> IdsIn(Snapshot s, string name) =>
        WorldPart(s) is JsonElement w && w.TryGetProperty(name, out var list) && list.ValueKind == JsonValueKind.Array
            ? list.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.String && Guid.TryParse(x.GetString(), out var id) ? id : Guid.Empty).Where(x => x != Guid.Empty).Distinct().ToList()
            : [];

    /// <summary>Das Zuhause, das eine Ergänzung nennt.</summary>
    public static Guid? HomeOf(Snapshot s) => WorldPart(s) is JsonElement w && Guid.TryParse(Str(w, "home"), out var id) ? id : null;

    public static List<GroupName> GroupsOf(Snapshot s)
    {
        var found = new List<GroupName>();
        if (WorldPart(s) is JsonElement w && w.TryGetProperty("groups", out var list) && list.ValueKind == JsonValueKind.Array)
            foreach (var g in list.EnumerateArray())
                if (Str(g, "id") is { Length: > 0 } id && Str(g, "name") is { Length: > 0 } name && found.All(x => x.Id != id)) found.Add(new GroupName(id, name, RealTime(Str(g, "at"))));
        return found;
    }

    /// <summary>Eine Zeit, die noch gar nicht war (mehr als einen Tag voraus) oder keine ist, zählt nicht: sonst hiesse eine Gruppe für alle und immer, wie EINE Welt sagt (wie `groupsIn`).</summary>
    private static string RealTime(string? at) =>
        DateTimeOffset.TryParse(at, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeUniversal, out var t) && t <= DateTimeOffset.UtcNow.AddDays(1) ? at! : "";

    /// <summary>Wohin ein Name aus einer Baza zeigt: die Baza und ihr Name — ohne beides, wenn unter ihm keine geteilt ist.</summary>
    public sealed record WorldAt(string Handle, Guid? LibraryId, string? Name, Snapshot? Snap);

    /// <summary>Wohin ein Verweis zeigt: Stand (ok / outside / broken), die Baza, das Ziel (ein Eintrag oder eine Erzählung).</summary>
    public sealed record CrossTarget(CrossRef Cross, string State, WorldAt World, Item? Item, string? FlowRef, string? FlowName)
    {
        public bool Ok => State == "ok";
    }

    /// <summary>Ein Ziel in einer Baza: Kennung, bleibender Name ("@name" oder ohne "@") oder Schlüssel.</summary>
    public static Item? ItemIn(Snapshot s, string token)
    {
        var wanted = token.Trim();
        var bare = wanted.TrimStart('@');
        return s.Items.FirstOrDefault(i => string.Equals(i.Id, bare, StringComparison.OrdinalIgnoreCase))
            ?? s.Items.FirstOrDefault(i => i.Ref is not null && string.Equals(i.Ref.TrimStart('@'), bare, StringComparison.Ordinal))
            ?? s.Items.FirstOrDefault(i => i.Key is not null && string.Equals(i.Key, bare, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>Eine Erzählung (Ablauf) einer Baza nach ihrem Namen im Kurs ("@historia/f/…") — ihr Name, sonst <c>null</c>.</summary>
    public static (string Ref, string Name)? FlowIn(Snapshot s, string token)
    {
        if (s.Setup.ValueKind != JsonValueKind.Object || !s.Setup.TryGetProperty("course", out var course) || course.ValueKind != JsonValueKind.Object
            || !course.TryGetProperty("flows", out var flows) || flows.ValueKind != JsonValueKind.Array) return null;
        var bare = token.Trim().TrimStart('@');
        foreach (var f in flows.EnumerateArray())
        {
            var r = Str(f, "ref")?.TrimStart('@');
            if (r is not null && string.Equals(r, bare, StringComparison.Ordinal)) return ("@" + r, Str(f, "name") ?? r);
        }
        return null;
    }

    public sealed partial class Opened
    {
        private readonly Dictionary<string, List<CrossTarget>> crossOut = [];
        private Dictionary<string, List<(Item From, CrossTarget Target)>>? crossIn;

        /// <summary>Die Baza dieses Zugangs mit dieser Kennung — <c>null</c>: nicht geteilt (oder es gibt sie nicht).</summary>
        public Snapshot? Shared(Guid id) => Parts.FirstOrDefault(p => p.Part == "knowledge" && p.LibraryId == id);

        /// <summary>
        /// Welche Baza ein Name aus der Baza <paramref name="from"/> meint: ihr eigener Name sie selbst; dann ihre "worlds" (und die des
        /// Dokuments, <paramref name="also"/>); sonst eine geteilte Baza, die sich so nennt. 2026-12-26: ist sie nicht geteilt, ist die
        /// Antwort dieselbe wie bei einem unbekannten Namen — auch der Name, den die verweisende für sie trägt, wird nicht gesagt.
        /// </summary>
        public WorldAt WorldOf(Snapshot? from, string handle, IReadOnlyDictionary<string, Guid>? also = null)
        {
            handle = handle.Trim().TrimStart('@').ToLowerInvariant();
            if (from is not null && HandleOf(from) == handle) return new WorldAt(handle, from.LibraryId, from.Name, from);
            var named = also is not null && also.TryGetValue(handle, out var id) ? id : from is null ? null : WorldsOf(from).FirstOrDefault(w => w.Handle == handle)?.Id;
            var snap = named is Guid one ? Shared(one) : Parts.FirstOrDefault(p => p.Part == "knowledge" && HandleOf(p) == handle);
            return snap is null ? new WorldAt(handle, null, null, null) : new WorldAt(handle, snap.LibraryId, snap.Name, snap);
        }

        /// <summary>
        /// 2026-12-26 — WO DAS ZIEL JETZT STEHT: in dieser Baza, sonst dort, wohin sie Teile abgegeben hat ("movedTo"), nach bleibendem Namen
        /// oder Kennung — nur, soweit die neue geteilt ist. Sonst <c>null</c>, ohne ein Wort darüber.
        /// </summary>
        private (Snapshot At, Item? Item, (string Ref, string Name)? Flow)? Standing(Snapshot snap, string target, HashSet<Guid>? seen = null)
        {
            if (ItemIn(snap, target) is Item item) return (snap, item, null);
            if (FlowIn(snap, target) is (string, string) flow) return (snap, null, flow);
            if (!(seen ??= []).Add(snap.LibraryId)) return null;
            foreach (var id in IdsIn(snap, "movedTo"))
                if (!seen.Contains(id) && Shared(id) is Snapshot next && Standing(next, target, seen) is { } found) return found;
            return null;
        }

        /// <summary>Wohin ein Verweis aus einem Eintrag (oder aus einem Dokument für diese Baza) zeigt.</summary>
        public CrossTarget Resolve(Snapshot? from, CrossRef c, IReadOnlyDictionary<string, Guid>? also = null)
        {
            var world = WorldOf(from, c.Handle, also);
            if (world.Snap is not Snapshot snap) return new CrossTarget(c, "outside", world, null, null, null);
            if (Standing(snap, c.Ref) is not { } found) return new CrossTarget(c, "broken", world, null, null, null);
            if (found.At != snap) world = new WorldAt(world.Handle, found.At.LibraryId, found.At.Name, found.At);
            return new CrossTarget(c, "ok", world, found.Item, found.Flow?.Ref, found.Flow?.Name);
        }

        /// <summary>
        /// 2026-12-26 — DIE GRUPPEN unter den Bazy dieses Zugangs (wie `groupsIn`, frontend cogita/worlds/groups.ts): der Name ist der jüngste
        /// unter den geteilten Mitgliedern; eine Ergänzung ist kein Mitglied. Ob es weitere gibt, sagt niemand.
        /// </summary>
        public List<(GroupName Group, List<Snapshot> Members)> Groups()
        {
            var found = new List<(GroupName Group, List<Snapshot> Members)>();
            foreach (var p in Parts.Where(p => p.Part == "knowledge" && HomeOf(p) is null))
                foreach (var g in GroupsOf(p))
                {
                    var at = found.FindIndex(x => x.Group.Id == g.Id);
                    if (at < 0) { found.Add((g, [p])); continue; }
                    found[at].Members.Add(p);
                    var newer = string.CompareOrdinal(g.At, found[at].Group.At);
                    if (newer > 0 || newer == 0 && string.CompareOrdinal(g.Name, found[at].Group.Name) < 0) found[at] = (g, found[at].Members);
                }
            return found;
        }

        /// <summary>Woher Teile einer Baza stammen und wohin Teile gingen — nur die geteilten.</summary>
        public List<Snapshot> SharedOf(Snapshot p, string name) => IdsIn(p, name).Select(Shared).OfType<Snapshot>().Where(x => x != p).ToList();

        /// <summary>Welche anderen Bazy eine Baza in ihrem Inhalt nennt, ohne dass unter dem Namen eine geteilt wäre: nur der Name aus dem Inhalt selbst.</summary>
        public List<string> HandlesOutside(Snapshot p)
        {
            var found = new SortedSet<string>(StringComparer.Ordinal);
            foreach (var item in p.Items) foreach (var c in CrossLinksOf(item)) found.Add(c.Cross.Handle);
            if (p.Setup.ValueKind == JsonValueKind.Object && p.Setup.TryGetProperty("course", out var course))
                foreach (Match m in CrossAnywhere.Matches(course.GetRawText())) found.Add(m.Groups[1].Value.ToLowerInvariant());
            return found.Where(h => WorldOf(p, h).Snap is null).ToList();
        }

        /// <summary>Alle Verweise eines Eintrags in andere Bazy, aufgelöst.</summary>
        public List<CrossTarget> CrossLinksOf(Item item)
        {
            if (!crossOut.TryGetValue(item.Id, out var found))
                crossOut[item.Id] = found = CrossRefsOf(item).Select(c => Resolve(item.From, c)).ToList();
            return found;
        }

        /// <summary>Wer aus einer (anderen) Baza dieses Zugangs auf einen Eintrag verweist.</summary>
        public List<(Item From, CrossTarget Target)> CrossBacklinks(Item item)
        {
            if (crossIn is null)
            {
                crossIn = [];
                foreach (var one in Items)
                    foreach (var t in CrossLinksOf(one))
                    {
                        if (t.Item is not Item to || to.Id == one.Id) continue;
                        if (!crossIn.TryGetValue(to.Id, out var list)) crossIn[to.Id] = list = [];
                        list.Add((one, t));
                    }
            }
            return crossIn.TryGetValue(item.Id, out var back) ? back : [];
        }

        /// <summary>
        /// Ein Eintrag nach einem Verweis "@@name:@ziel" (als Kennung eines Werkzeugs): der Name gilt in jeder Baza dieses
        /// Zugangs — als ihr eigener oder als einer ihrer "worlds". <c>null</c>: keine geteilte Baza heisst so, oder das Ziel fehlt.
        /// </summary>
        public Item? GetCross(string text)
        {
            if (CrossOf(text) is not (string handle, string target)) return null;
            foreach (var from in Parts.Where(p => p.Part == "knowledge"))
                if (WorldOf(from, handle).Snap is Snapshot snap && Standing(snap, target)?.Item is Item item) return item;
            return null;
        }
    }

    /// <summary>Der Zapis mit Verweisen in andere Bazy als lesbarer Text: „Wort [→ Historia: Rewolucja 1688]".</summary>
    internal static string CrossMarkupText(string text, Snapshot from, Opened o) =>
        CrossMarkup.Replace(text, m =>
        {
            var t = o.Resolve(from, new CrossRef("", m.Groups[2].Value.ToLowerInvariant(), m.Groups[3].Value, m.Groups[1].Value));
            return $"{m.Groups[1].Value} [→ {CrossTitle(t)}]";
        });

    /// <summary>Wie ein Verweis in eine andere Baza in einem Text heisst.</summary>
    internal static string CrossTitle(CrossTarget t) => t.State switch
    {
        "ok" => $"{t.World.Name}: {t.Item?.Title ?? t.FlowName} (inny świat{(t.Cross.Binds ? "" : ", oferta")})",
        "broken" => $"{t.World.Name}: (zerwany odnośnik — nie ma tam „{t.Cross.Ref}”)",
        _ => $"„{t.Cross.Handle}”: (baza poza tym dostępem)"
    };
}
