using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// THE DESCRIPTION OF AN ENTRY, and publishing it (0170).
///
/// <para>
/// A description is readable text at the service, like the name of a group: whoever is to decide must be able to read it before they belong
/// to anything. So it holds no data of people. The questions themselves are ordinary questions of an ordinary form that lies in the person
/// part; the description says of each of them what it is for, where the answer goes, and whether the others in the group will see it.
/// </para>
///
/// <para>
/// <b>A published version is never changed.</b> Somebody agreed to exactly this text. A new one is written beside it, and it may never lead
/// answers that were already given to more people than before (<see cref="WiderThan"/>): for that there is a new question.
/// </para>
/// </summary>
public static partial class Entry
{
    internal const int MaxEntries = 40;
    internal const int MaxDocBytes = 20 * 1024;
    internal const int MaxLabel = 200;
    internal const int MaxPurpose = 400;
    internal const int MaxHelp = 2000;
    internal const int MaxOptions = 30;
    internal const int MaxPartRoles = 32;

    /// <summary>One protected part, and the roles that read it.</summary>
    internal sealed record DocPart(Guid AreaId, string Part, string Key, IReadOnlyList<Guid> Readers);

    /// <summary>How long an answer is needed: until a day, or until an appointment of the group is over.</summary>
    internal sealed record DocUntil(string? Day, Guid? After);

    /// <summary>
    /// One thing the group asks for. <c>Kind</c> and <c>Identity</c> come from the question itself; its options and the words of a consent
    /// are written here a second time, because in the form they are sealed for whoever is inside already. <c>About</c>: whom the answer is
    /// about when a whole group enters (Entry.Group.cs) — its name, who leads it, the group; <c>null</c>: a person.
    /// </summary>
    internal sealed record DocEntry(
        Guid Id, string Kind, string Identity, string Label, string? Help, IReadOnlyList<string>? Options, string Purpose,
        bool Required, string? When, Guid Kept, bool Shown, DocUntil? Until, Guid? Replaces, string? About = null);

    internal sealed record Doc(string Who, IReadOnlyList<Guid> Roles, IReadOnlyList<DocPart> Parts, IReadOnlyList<DocEntry> Entries, IReadOnlyList<Guid>? Members)
    {
        internal DocPart PartOf(DocEntry entry) => Parts.First(p => p.AreaId == entry.Kept);

        /// <summary>What is asked of whoever comes: a person, a whole group, a member of a group (Entry.Group.cs).</summary>
        internal IReadOnlyList<DocEntry> AskedOf(Comes who) => who switch
        {
            Comes.Person => [.. Entries.Where(e => e.About is null)],
            Comes.Group => [.. Entries.Where(e => e.About is not null)],
            _ => [.. Entries.Where(e => Members?.Contains(e.Id) == true)]
        };
    }

    private static readonly JsonSerializerOptions DocJson = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        /* Readable in the database too: these are words for people. */
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.Create(System.Text.Unicode.UnicodeRanges.All)
    };

    /// <summary>The same description always gives the same text: so "nothing changed" can be seen.</summary>
    internal static string Text(Doc doc) => JsonSerializer.Serialize(new
    {
        v = 1,
        who = doc.Who,
        roles = doc.Roles.Select(Ids.ToText),
        parts = doc.Parts.Select(p => new { areaId = Ids.ToText(p.AreaId), part = p.Part, key = p.Key, readers = p.Readers.Select(Ids.ToText) }),
        entries = doc.Entries.Select(e => new
        {
            id = Ids.ToText(e.Id), kind = e.Kind, identity = e.Identity, label = e.Label, help = e.Help, options = e.Options, purpose = e.Purpose,
            required = e.Required, when = e.When, kept = Ids.ToText(e.Kept), shown = e.Shown, until = UntilJson(e.Until),
            replaces = e.Replaces is { } r ? Ids.ToText(r) : null, about = e.About
        }),
        members = doc.Members?.Select(Ids.ToText)
    }, DocJson);

    private static object? UntilJson(DocUntil? until) =>
        until is null ? null : until.Day is { } day ? day : new { after = Ids.ToText(until.After!.Value) };

    /// <summary>A version as it was stored — checked when it was published, so here it only has to be read.</summary>
    internal static Doc Stored(string text)
    {
        using var json = JsonDocument.Parse(text);
        return Read(json.RootElement, out var doc, stored: true) is { } wrong ? throw new InvalidOperationException(wrong) : doc!;
    }

    /* -- Reading a description ---------------------------------------------- */

    /// <summary>What is wrong with the text itself (all 400) — or <c>null</c>, and then it is in <paramref name="doc"/>.</summary>
    internal static string? Read(JsonElement json, out Doc? doc, bool stored = false)
    {
        doc = null;
        if (json.ValueKind != JsonValueKind.Object) return "Brakuje opisu wejścia.";
        if (Int(json, "v") != 1) return "Ten opis pochodzi z nowszej aplikacji.";

        var who = String(json, "who");
        if (who is not ("persons" or "groups" or "both")) return "Kto wchodzi: persons, groups albo both.";

        if (Guids(json, "roles", MaxPartRoles) is not { } roles) return "Nieczytelna lista ról.";

        var parts = new List<DocPart>();
        if (Items(json, "parts") is not { Count: > 0 and <= 16 } partItems) return "Opis potrzebuje chronionej części grupy.";
        foreach (var item in partItems)
        {
            if (Id(item, "areaId") is not { } area || String(item, "part") is not { } part || !PartKinds.Contains(part)
                || String(item, "key") is not { } key || !IsKey(key) || Guids(item, "readers", MaxPartRoles) is not { Count: > 0 } readers)
                return "Nieczytelna chroniona część grupy.";
            if (part != Extra && key != part) return "Nieczytelna chroniona część grupy.";
            if (part == Extra && key is Person or Leaders) return "Nieczytelna chroniona część grupy.";
            if (parts.Any(p => p.AreaId == area || p.Key == key)) return "Ta sama część grupy występuje dwa razy.";
            parts.Add(new DocPart(area, part, key, readers));
        }
        if (parts.All(p => p.Part != Person)) return "Opis potrzebuje chronionej części grupy.";

        var entries = new List<DocEntry>();
        if (Items(json, "entries") is not { } entryItems) return "Brakuje listy pytań.";
        if (entryItems.Count > MaxEntries) return $"Najwyżej {MaxEntries} pytań.";
        foreach (var item in entryItems)
        {
            if (Id(item, "id") is not { } id || entries.Any(e => e.Id == id)) return "Nieczytelne pytanie.";
            if (Id(item, "kept") is not { } kept || parts.All(p => p.AreaId != kept)) return "Odpowiedź trafia zawsze do chronionej części tej grupy.";

            var label = String(item, "label")?.Trim() ?? "";
            var purpose = String(item, "purpose")?.Trim() ?? "";
            if (label.Length is 0 or > MaxLabel) return "Każde pytanie potrzebuje krótkiej nazwy.";
            if (purpose.Length is 0 or > MaxPurpose) return "Przy każdym pytaniu trzeba napisać, po co ono jest.";

            var help = String(item, "help")?.Trim();
            if (help?.Length > MaxHelp) return "Za długi tekst przy pytaniu.";
            var options = Items(item, "options") is { Count: > 0 } given ? given.Select(o => o.ValueKind == JsonValueKind.String ? o.GetString()!.Trim() : "").ToList() : null;
            if (options is not null && (options.Count > MaxOptions || options.Any(o => o.Length is 0 or > MaxLabel))) return "Nieczytelne odpowiedzi do wyboru.";

            if (Bool(item, "required") is not { } required || Bool(item, "shown") is not { } shown) return "Nieczytelne pytanie.";
            var when = String(item, "when");
            if (when is not (null or "minor")) return "Nieznany warunek pytania.";

            if (!TryUntil(item, out var until)) return "Nieczytelna data przy pytaniu.";
            var replaces = Id(item, "replaces");
            if (Has(item, "replaces") && replaces is null) return "Nieczytelne pytanie.";

            var about = String(item, "about");
            if (about is not (null or AboutName or AboutLead or AboutGroup)) return "Nieczytelne pytanie.";

            entries.Add(new DocEntry(id, stored ? String(item, "kind") ?? "line" : "", stored ? String(item, "identity") ?? "none" : "",
                label, string.IsNullOrEmpty(help) ? null : help, options, purpose, required, when, kept, shown, until, replaces, about));
        }

        List<Guid>? members = null;
        if (Has(json, "members"))
        {
            members = Guids(json, "members", MaxEntries);
            if (members is null || members.Any(m => entries.All(e => e.Id != m))) return "Nieczytelna lista danych o członkach.";
            /* Nothing is asked about them: there is one way to say it. */
            if (members.Count == 0) members = null;
        }

        var made = new Doc(who, roles, parts, entries, members);
        if (!stored && Encoding.UTF8.GetByteCount(Text(made)) > MaxDocBytes) return "Ten opis jest za długi.";
        doc = made;
        return null;
    }

    private static bool Has(JsonElement json, string name) => json.TryGetProperty(name, out var v) && v.ValueKind != JsonValueKind.Null;
    private static string? String(JsonElement json, string name) => json.ValueKind == JsonValueKind.Object && json.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    private static int? Int(JsonElement json, string name) => json.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n) ? n : null;
    private static bool? Bool(JsonElement json, string name) => json.TryGetProperty(name, out var v) && v.ValueKind is JsonValueKind.True or JsonValueKind.False ? v.GetBoolean() : null;
    private static Guid? Id(JsonElement json, string name) => Guid.TryParse(String(json, name), out var id) && id != Guid.Empty ? id : null;
    private static List<JsonElement>? Items(JsonElement json, string name) =>
        json.ValueKind == JsonValueKind.Object && json.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array ? [.. v.EnumerateArray()] : null;

    private static List<Guid>? Guids(JsonElement json, string name, int max)
    {
        if (Items(json, name) is not { } items || items.Count > max) return null;
        var ids = new List<Guid>();
        foreach (var item in items)
        {
            if (item.ValueKind != JsonValueKind.String || !Guid.TryParse(item.GetString(), out var id) || id == Guid.Empty || ids.Contains(id)) return null;
            ids.Add(id);
        }
        return ids;
    }

    private static bool IsKey(string text) => text.Length is > 0 and <= 32 && text.All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9' or '-');

    private static bool TryUntil(JsonElement item, out DocUntil? until)
    {
        until = null;
        if (!Has(item, "until")) return true;
        if (String(item, "until") is { } day)
        {
            if (!DateOnly.TryParseExact(day, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) return false;
            until = new DocUntil(day, null);
            return true;
        }
        if (Id(item.GetProperty("until"), "after") is not { } after) return false;
        until = new DocUntil(null, after);
        return true;
    }

    /* -- What the group really has ------------------------------------------ */

    internal sealed record Field(Guid Id, Guid AreaId, string Kind, string Identity, bool Required);

    /// <summary>The questions the form asks today (<c>null</c>: it is no form of the person part).</summary>
    internal static async Task<List<Field>?> FieldsAsync(SqlConnection connection, Guid form, Guid personPart, CancellationToken ct, SqlTransaction? tx = null, bool withRemoved = false)
    {
        await using var cmd = new SqlCommand($"""
            SELECT 1 FROM app.module WHERE id = @form AND kind = N'form' AND area_id = @part AND extends_id IS NULL;
            SELECT id, area_id, kind, identity_role, is_required FROM app.slug_field
             WHERE part_id = @form {(withRemoved ? "" : "AND removed_at IS NULL")} ORDER BY position, created_at;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@form", form);
        cmd.Parameters.AddWithValue("@part", personPart);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return null;
        await reader.NextResultAsync(ct);
        var fields = new List<Field>();
        while (await reader.ReadAsync(ct))
            fields.Add(new Field(reader.GetGuid(0), reader.GetGuid(1), reader.GetString(2), reader.GetString(3), reader.GetBoolean(4)));
        return fields;
    }

    /// <summary>
    /// The questions a published description asks, as they lie in its form today — also one that was taken out of the form since: until the next
    /// version is published, the description stands as it is, and whatever changes in the form is work on the next one.
    /// </summary>
    internal static async Task<List<Field>> DescribedFieldsAsync(SqlConnection connection, Guid form, Guid personPart, Doc doc, CancellationToken ct, SqlTransaction? tx = null) =>
        (await FieldsAsync(connection, form, personPart, ct, tx, withRemoved: true) ?? []).Where(f => doc.Entries.Any(e => e.Id == f.Id)).ToList();

    /// <summary>
    /// The questions a form may ask when it belongs to a described group: those of the published version. <c>null</c>: an ordinary form, or the
    /// group has published nothing yet. <paramref name="ever"/>: those of every version, for what was answered before.
    /// <paramref name="of"/>: only what is asked of a person, of a group, or of a member of a group.
    /// </summary>
    internal static async Task<HashSet<Guid>?> AskedAsync(SqlConnection connection, Guid form, CancellationToken ct, bool ever = false, Comes? of = null)
    {
        if (!await Schema.EntriesAsync(connection, ct)) return null;
        await using var cmd = new SqlCommand($"""
            SELECT v.doc FROM app.group_entry e JOIN app.group_entry_version v ON v.area_id = e.area_id {(ever ? "" : "AND v.version = e.version")}
             WHERE e.form_id = @form AND e.version > 0;
            """, connection);
        cmd.Parameters.AddWithValue("@form", form);
        HashSet<Guid>? asked = null;
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var doc = Stored(reader.GetString(0));
            (asked ??= []).UnionWith((of is { } whom ? doc.AskedOf(whom) : doc.Entries).Select(e => e.Id));
        }
        return asked;
    }

    /// <summary>
    /// The roles that can open something in this group: with a certificate, with a key, or with an envelope of its intake. Union on purpose:
    /// whoever has one of them is a reader. Roles that were taken back are none.
    /// </summary>
    internal static string DirectReaders(string areas) => $"""
        SELECT c.scope_id AS area_id, c.subject_role_id AS role_id
          FROM app.certificate c JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
         WHERE c.scope_kind = N'area' AND c.scope_id IN ({areas}) AND c.capability IN (N'read', N'write', N'admin')
           AND c.revoked_at IS NULL AND c.expires_at > @now
        UNION
        SELECT g.key_ref, g.role_id
          FROM app.key_grant g JOIN app.role r ON r.id = g.role_id AND r.revoked_at IS NULL
         WHERE g.key_kind = N'epoch' AND g.key_ref IN ({areas}) AND g.destroyed_at IS NULL
        UNION
        SELECT i.area_id, i.sealed_for_role_id
          FROM app.intake i JOIN app.role r ON r.id = i.sealed_for_role_id AND r.revoked_at IS NULL
         WHERE i.area_id IN ({areas})
        UNION
        SELECT h.area_id, h.role_id
          FROM app.intake_holder h JOIN app.role r ON r.id = h.role_id AND r.revoked_at IS NULL
         WHERE h.area_id IN ({areas})
        """;

    internal static async Task<HashSet<Guid>> ReadersAsync(SqlConnection connection, Guid area, DateTimeOffset now, CancellationToken ct, SqlTransaction? tx = null)
    {
        await using var cmd = new SqlCommand($"SELECT DISTINCT x.role_id FROM ({DirectReaders("@area")}) x;", connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        cmd.Parameters.AddWithValue("@now", now);
        var roles = new HashSet<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) roles.Add(reader.GetGuid(0));
        return roles;
    }

    internal sealed record VersionRow(int Version, DateTimeOffset MadeAt, string Doc);

    /// <summary>All published descriptions, the oldest first.</summary>
    internal static async Task<List<VersionRow>> VersionsAsync(SqlConnection connection, Guid group, CancellationToken ct, SqlTransaction? tx = null)
    {
        await using var cmd = new SqlCommand(
            "SELECT version, made_at, doc FROM app.group_entry_version WHERE area_id = @group ORDER BY version;", connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        var rows = new List<VersionRow>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) rows.Add(new VersionRow(reader.GetInt32(0), reader.GetDateTimeOffset(1), reader.GetString(2)));
        return rows;
    }

    /// <summary>One published description; <c>null</c>: there is none with this number.</summary>
    internal static async Task<Doc?> DocAsync(SqlConnection connection, Guid group, int version, CancellationToken ct, SqlTransaction? tx = null)
    {
        await using var cmd = new SqlCommand("SELECT doc FROM app.group_entry_version WHERE area_id = @group AND version = @version;", connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@version", version);
        return await cmd.ExecuteScalarAsync(ct) is string text ? Stored(text) : null;
    }

    /// <summary>The description that holds now; <c>null</c>: none was published.</summary>
    internal static async Task<Doc?> NewestAsync(SqlConnection connection, Guid group, CancellationToken ct, SqlTransaction? tx = null)
    {
        await using var cmd = new SqlCommand("SELECT TOP 1 doc FROM app.group_entry_version WHERE area_id = @group ORDER BY version DESC;", connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        return await cmd.ExecuteScalarAsync(ct) is string text ? Stored(text) : null;
    }

    /// <summary>
    /// A QUESTION THAT WAS PUBLISHED KEEPS ITS MEANING: the answers to it were given to these words, and what the others see stands under them. So
    /// the words of a question, and those of a consent, are only corrected, never exchanged: whoever publishes says so (<paramref name="confirmed"/>),
    /// the change is small (<see cref="Correction"/>), and everybody is told the new wording. Anything else is a new question (<c>replaces</c>).
    /// </summary>
    internal static Refusal? Rewords(Doc next, IReadOnlyList<Doc> before, IReadOnlySet<Guid> confirmed)
    {
        foreach (var entry in next.Entries)
        {
            if (before.LastOrDefault(d => d.Entries.Any(e => e.Id == entry.Id))?.Entries.First(e => e.Id == entry.Id) is not { } last) continue;
            var words = new List<(string Old, string New)> { (last.Label, entry.Label) };
            if (last.Kind == "consent") words.Add((last.Help ?? "", entry.Help ?? ""));
            words.RemoveAll(w => w.Old == w.New);
            if (words.Count == 0) continue;
            if (words.Any(w => !Correction(w.Old, w.New)))
                return new("meaning", $"Pytanie „{last.Label}” zostało już opublikowane i zachowuje swoje znaczenie. Zamiast zmieniać jego słowa, dodaj nowe pytanie, które je zastępuje.");
            if (!confirmed.Contains(entry.Id))
                return new("reworded", $"Zmieniły się słowa pytania „{last.Label}”. Jeśli to tylko poprawka pisowni, potwierdź to — wszyscy zobaczą nowe brzmienie.");
        }
        return null;
    }

    /// <summary>
    /// Is this the same question, only spelled better? As many words as before, and each word that is different has four letters or more, before and
    /// now, and only one slip in it (<see cref="Slip"/>). No number changes, and no word that turns a sentence round or limits it. An answer somebody gave
    /// stands under the new words, so everything else is a new question. The same rule as the browser (`description.ts`).
    /// </summary>
    internal static bool Correction(string before, string now)
    {
        var (old, words) = (WordsOf(before), WordsOf(now));
        if (old.Count != words.Count || !old.SelectMany(w => w.Where(char.IsDigit)).SequenceEqual(words.SelectMany(w => w.Where(char.IsDigit)))) return false;
        return old.Zip(words).All(w => w.First == w.Second
            || (w.First.Count(char.IsLetter) >= 4 && w.Second.Count(char.IsLetter) >= 4 && !Turns(w.First) && !Turns(w.Second)
                && w.First != "un" + w.Second && w.Second != "un" + w.First && Slip(w.First, w.Second)));
    }

    /// <summary>The words without the marks between and in them, in small letters: a comma, an apostrophe or a capital letter more says nothing else.</summary>
    private static List<string> WordsOf(string text) =>
        [.. text.Normalize(System.Text.NormalizationForm.FormC).ToLowerInvariant().Split(null as char[]).SelectMany(w => w.Split('/', '-', '\u2013', '\u2014'))
            .Select(w => new string([.. w.Where(char.IsLetterOrDigit)])).Where(w => w.Length > 0)];

    /// <summary>Words that turn a sentence round or limit it, in the languages of the app. The browser has the same list.</summary>
    private static readonly HashSet<string> Turning = new(StringComparer.Ordinal)
    {
        "nicht", "nichts", "nie", "niemals", "niemand", "nirgends", "nein", "ohne", "nur", "weder", "noch", "außer", "ausser", "höchstens", "mindestens", "allein", "alleine", "bloß", "bloss", "kaum", "immer", "nimmer", "juni", "juli",
        "not", "no", "never", "none", "nobody", "nothing", "neither", "nor", "cannot", "without", "only", "except", "unless", "alone", "most", "least", "hardly", "june", "july",
        "dont", "doesnt", "didnt", "cant", "couldnt", "wont", "wouldnt", "isnt", "arent", "wasnt", "werent", "hasnt", "havent", "hadnt", "mustnt", "shouldnt", "neednt",
        "nigdy", "nikt", "nic", "niczego", "żaden", "żadna", "żadne", "żadnych", "żadnego", "żadnej", "ani", "bez", "brak", "tylko", "jedynie", "wyłącznie", "oprócz", "poza", "chyba", "sam", "sama", "samo", "sami", "same", "samodzielnie", "najwyżej", "najmniej"
    };

    private static bool Turns(string word) => Turning.Contains(word) || word.StartsWith("kein", StringComparison.Ordinal);

    /// <summary>One letter was put in, left out or changed, or two neighbours changed places: that is a slip. Two letters make Monday of Sunday.</summary>
    private static bool Slip(string before, string now)
    {
        var (from, least) = (0, Math.Min(before.Length, now.Length));
        while (from < least && before[from] == now[from]) from++;
        var end = 0;
        while (end < least - from && before[^(end + 1)] == now[^(end + 1)]) end++;
        var (old, other) = (before[from..^end], now[from..^end]);
        return (old.Length <= 1 && other.Length <= 1) || (old.Length == 2 && other.Length == 2 && old[0] == other[1] && old[1] == other[0]);
    }

    /// <summary>
    /// The roles one gets by entering, of every version there was. Whoever came by an earlier one goes on taking part with the role they got: that
    /// a newer description gives another one makes nobody lead the group.
    /// </summary>
    internal static async Task<IReadOnlyList<Guid>> NamedRolesAsync(SqlConnection connection, Guid group, CancellationToken ct, SqlTransaction? tx = null) =>
        [.. (await VersionsAsync(connection, group, ct, tx)).SelectMany(v => Stored(v.Doc).Roles).Distinct()];

    /// <summary>
    /// DOES THIS DESCRIPTION LEAD ANSWERS THAT WERE ALREADY GIVEN TO MORE PEOPLE? A question that was asked before keeps its part, and a part
    /// keeps its readers or loses some. Whatever shall reach more people is a new question (<c>replaces</c>) in a new part: then each person
    /// decides. <c>null</c>: it does not.
    /// </summary>
    internal static string? WiderThan(Doc next, IReadOnlyList<Doc> before)
    {
        foreach (var part in next.Parts)
        {
            if (before.LastOrDefault(d => d.Parts.Any(p => p.AreaId == part.AreaId)) is not { } last) continue;
            var had = last.Parts.First(p => p.AreaId == part.AreaId);
            if (had.Part != part.Part || had.Key != part.Key) return "Ta część grupy nazywa się już inaczej.";
            if (part.Readers.Any(r => !had.Readers.Contains(r)))
                return "Tę część grupy czytaliby teraz także inni niż do tej pory. Załóż dla nich nową część i nowe pytanie.";
        }
        foreach (var entry in next.Entries)
        {
            var had = before.SelectMany(d => d.Entries).LastOrDefault(e => e.Id == entry.Id);
            if (had is not null && had.Kept != entry.Kept)
                return $"Odpowiedzi na pytanie „{entry.Label}” zostają tam, gdzie są. Załóż nowe pytanie, które je zastąpi.";
        }
        return null;
    }

    /* -- Publishing --------------------------------------------------------- */

    /// <summary>
    /// <paramref name="Base"/>: the version the browser started from; 0 for the first one. <paramref name="Reworded"/>: the published questions
    /// in whose words only the spelling was corrected (<see cref="Rewords"/>).
    /// </summary>
    public sealed record PublishRequest(int Base, JsonElement Doc, IReadOnlyList<string>? Reworded = null);

    internal sealed record Published(int Status, string? Code, string? Error, int Version, bool Changed);

    private static Published No(int status, string error, string? code = null) => new(status, code, error, 0, false);

    private static async Task PublishAsync(HttpContext ctx, Db db, Guid id, PublishRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OnAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }

        var done = await PublishOfAsync(connection, who.Value.AccountId, id, body, ctx.RequestAborted);
        if (done.Error is not null) { await Fail(ctx, done.Status, done.Error, done.Code); return; }
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), version = done.Version, changed = done.Changed });
    }

    /// <summary>PUBLISH A DESCRIPTION — without HTTP, for the checks too. Everything is looked at under the lock of the group's entry.</summary>
    internal static async Task<Published> PublishOfAsync(SqlConnection connection, Guid accountId, Guid group, PublishRequest body, CancellationToken ct)
    {
        var mine = await Workspace.RolesOfAsync(connection, accountId, ct);
        var caller = new Caller(accountId, mine);
        if (!await Area.MayAsync(connection, caller, group, Capability.Admin, ct)) return No(StatusCodes.Status404NotFound, NoGroup);

        if (await PartOfAsync(connection, group, ct) is not null)
            return No(StatusCodes.Status409Conflict, "To chroniona część grupy — wejście opisuje się przy grupie.", "part");
        if (await KindAsync(connection, group, ct) == "class")
            return No(StatusCodes.Status409Conflict, "Klasa pyta tak jak dotąd — bez opisu wejścia.", "class");

        if (Read(body.Doc, out var read) is { } wrong) return No(StatusCodes.Status400BadRequest, wrong);
        var doc = read!;

        var parts = await PartsAsync(connection, group, ct);
        foreach (var part in parts)
        {
            if (!await Area.MayAsync(connection, caller, part.AreaId, Capability.Admin, ct))
                return No(StatusCodes.Status403Forbidden, "Opis publikuje ten, kto prowadzi grupę i wszystkie jej chronione części.");
        }

        /* 0129: whoever collects data says who answers for it — for the group, and for a part that has somebody of its own. */
        foreach (var area in parts.Select(p => p.AreaId).Prepend(group))
        {
            if (await Controllers.OfAreaAsync(connection, area, ct) is null) return No(StatusCodes.Status409Conflict, Controllers.Nobody, "controller");
        }

        foreach (var role in doc.Roles)
        {
            var reach = await Workspace.ClosureAsync(connection, [role], ct);
            if (reach.Count == 0 || !await Area.MayAsync(connection, new Caller(null, reach), group, Capability.Read, ct))
                return No(StatusCodes.Status409Conflict, "Opis daje rolę, która nie prowadzi do tej grupy.", "role");
        }

        var by = mine.OrderBy(r => r.Depth == 1 && r.Kind == "person" ? 0 : r.IsPersonal ? 1 : 2).First().Id;

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        /* Whoever is just coming in without questions is in before this, or is asked. */
        await EntryGate.LockAsync(connection, tx, ct, always: true);
        var result = await PublishUnderLockAsync(connection, tx, group, by, body.Base, doc, (body.Reworded ?? []).Select(r => Guid.TryParse(r, out var one) ? one : Guid.Empty).ToHashSet(), ct);
        if (result.Error is null) await tx.CommitAsync(ct); else await tx.RollbackAsync(ct);
        return result;
    }

    private static async Task<Published> PublishUnderLockAsync(
        SqlConnection connection, SqlTransaction tx, Guid group, Guid by, int from, Doc doc, IReadOnlySet<Guid> reworded, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        if (await StateAsync(connection, group, ct, tx, alone: true) is not { } state || state.FormId is not { } form)
            return No(StatusCodes.Status409Conflict, "Ta grupa nie ma jeszcze pytań do opisu.", "form");
        if (state.Version != from)
            return No(StatusCodes.Status409Conflict, "Ktoś opublikował tymczasem inny opis — zobacz go i spróbuj jeszcze raz.", "changed");

        /* Every part of the group, and nothing else — with exactly the readers it has at this moment. */
        var parts = await PartsAsync(connection, group, ct, tx);
        if (!parts.Select(p => (p.AreaId, p.Part)).ToHashSet().SetEquals(doc.Parts.Select(p => (p.AreaId, p.Part))))
            return No(StatusCodes.Status409Conflict, "Opis wymienia inne części, niż ma ta grupa.", "parts");
        foreach (var part in doc.Parts)
        {
            if (!(await ReadersAsync(connection, part.AreaId, now, ct, tx)).SetEquals(part.Readers))
                return No(StatusCodes.Status409Conflict, "Chronioną część grupy czyta teraz ktoś inny, niż mówi opis — zobacz go jeszcze raz.", "readers");
        }

        /* Whoever comes through a form of the group itself would read it past the description. */
        await using (var seats = new SqlCommand("SELECT COUNT(*) FROM app.area WHERE id = @group AND seat_level <> N'own';", connection, tx))
        {
            seats.Parameters.AddWithValue("@group", group);
            if ((int)(await seats.ExecuteScalarAsync(ct))! > 0)
                return No(StatusCodes.Status409Conflict,
                    "Kto wypełni formularz tej grupy, czyta ją dziś od razu. Najpierw ustaw w ustawieniach grupy, że widzi tylko swoje.", "seats");
        }

        if ((await TiesAsync(connection, tx, group, ct)).Count > 0) return No(StatusCodes.Status409Conflict, TiedForms, "tied");

        /* A form that gives a role or makes a small group for each person gives more than the description says. */
        if (await FormGivesAsync(connection, tx, form, ct))
            return No(StatusCodes.Status409Conflict, FormGives, "gives");

        /* Each question of the form exactly once, and as the form asks it. */
        var person = parts.First(p => p.Part == Person).AreaId;
        if (await FieldsAsync(connection, form, person, ct, tx) is not { } fields)
            return No(StatusCodes.Status409Conflict, "Ta grupa nie ma jeszcze pytań do opisu.", "form");
        if (!fields.Select(f => f.Id).ToHashSet().SetEquals(doc.Entries.Select(e => e.Id)))
            return No(StatusCodes.Status409Conflict, "Opis musi mówić o każdym pytaniu formularza — i tylko o nich.", "fields");
        var entries = new List<DocEntry>();
        foreach (var entry in doc.Entries)
        {
            var field = fields.First(f => f.Id == entry.Id);
            if (field.Required != entry.Required || field.AreaId != entry.Kept)
                return No(StatusCodes.Status409Conflict, $"Pytanie „{entry.Label}” wygląda w formularzu inaczej niż w opisie.", "fields");
            if (field.Kind == "choice" && entry.Options is null)
                return No(StatusCodes.Status409Conflict, $"Przy pytaniu „{entry.Label}” brakuje odpowiedzi do wyboru.", "fields");
            if (field.Kind == "consent" && entry.Help is null)
                return No(StatusCodes.Status409Conflict, $"Przy pytaniu „{entry.Label}” brakuje treści zgody.", "fields");
            entries.Add(entry with { Kind = field.Kind, Identity = field.Identity });
        }
        doc = doc with { Entries = entries };
        if (GroupsRefusal(doc) is { } about) return No(StatusCodes.Status409Conflict, about.Error, about.Code);

        var before = (await VersionsAsync(connection, group, ct, tx)).Select(v => (v.Version, v.Doc, Read: Stored(v.Doc))).ToList();
        if (WiderThan(doc, [.. before.Select(b => b.Read)]) is { } wider) return No(StatusCodes.Status409Conflict, wider, "wider");
        if (entries.Any(e => e.Replaces is { } old && (old == e.Id || before.All(b => b.Read.Entries.All(x => x.Id != old)))))
            return No(StatusCodes.Status409Conflict, "Nowe pytanie zastępuje takie, którego nigdy nie było.", "fields");

        if (Rewords(doc, [.. before.Select(b => b.Read)], reworded) is { } other) return No(StatusCodes.Status409Conflict, other.Error, other.Code);

        /* Nothing new: nobody is asked a second time about the same words. */
        var text = Text(doc);
        if (Encoding.UTF8.GetByteCount(text) > MaxDocBytes) return No(StatusCodes.Status400BadRequest, "Ten opis jest za długi.");
        if (before.Count > 0 && before[^1].Doc == text) return new Published(StatusCodes.Status200OK, null, null, state.Version, false);

        await using var cmd = new SqlCommand("""
            INSERT INTO app.group_entry_version (area_id, version, doc, made_at, made_by_role_id) VALUES (@group, @version, @doc, @now, @by);
            UPDATE app.group_entry SET version = @version WHERE area_id = @group;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@version", state.Version + 1);
        cmd.Parameters.AddWithValue("@doc", text);
        cmd.Parameters.AddWithValue("@now", now);
        cmd.Parameters.AddWithValue("@by", by);
        await cmd.ExecuteNonQueryAsync(ct);
        if (before.Count > 0) await HideLessShownAsync(connection, tx, group, before[^1].Read, doc, ct);
        return new Published(StatusCodes.Status200OK, null, null, state.Version + 1, true);
    }

    /* -- A form tied to a conversation (app.audience_form) -- */

    internal static readonly Refusal Tied = new("tied",
        "Rozmowę tej grupy czytają tylko ci, którzy weszli do grupy — formularz nie może jej nikomu otworzyć. Kto chce napisać do prowadzących, robi to przez „Napisz do nas”.");
    private const string TiedForms = "Kto wypełnił jeden z formularzy, czyta rozmowę tej grupy, choć do niej nie wszedł. Najpierw odłącz te formularze od rozmowy.";

    /// <summary>May a form be tied to a conversation of this group? Not if the group describes how one enters it, and never in a protected part.</summary>
    internal static async Task<Refusal?> TiedRefusalAsync(SqlConnection connection, SqlTransaction tx, Guid area, CancellationToken ct) =>
        await PartOfAsync(connection, area, ct, tx) is not null || await DescribedAsync(connection, area, ct, tx) ? Tied : null;

    /// <summary>The forms that open a conversation of the group or of one of its parts to whoever filled them in.</summary>
    internal static async Task<List<(Guid Chat, Guid Area, Guid Form)>> TiesAsync(SqlConnection connection, SqlTransaction? tx, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT c.id, c.area_id, f.module_id FROM app.chat c JOIN app.audience_form f ON f.subject_kind = N'chat' AND f.subject_id = c.id
             WHERE c.kind IN (N'area', N'channel') AND (c.area_id = @group OR c.area_id IN (SELECT area_id FROM app.group_part WHERE group_id = @group))
             ORDER BY f.added_at, f.module_id;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        var ties = new List<(Guid, Guid, Guid)>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) ties.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2)));
        return ties;
    }

    private const string FormGives = "Formularz z tymi pytaniami daje też rolę albo zakłada grupy dla osób. Kto wchodzi przez opis, dostaje tylko to, co mówi opis — najpierw to wyłącz.";

    private static async Task<bool> FormGivesAsync(SqlConnection connection, SqlTransaction? tx, Guid form, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(await Schema.VirtualAreasAsync(connection, ct, tx)
            ? "SELECT CASE WHEN EXISTS (SELECT 1 FROM app.module_role WHERE module_id = @form) OR EXISTS (SELECT 1 FROM app.virtual_area WHERE module_id = @form) THEN 1 ELSE 0 END;"
            : "SELECT CASE WHEN EXISTS (SELECT 1 FROM app.module WHERE id = @form AND member_role_id IS NOT NULL) THEN 1 ELSE 0 END;", connection, tx);
        cmd.Parameters.AddWithValue("@form", form);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    /// <summary>The form of a published description gives no role of its own and makes no small groups. <c>null</c>: an ordinary form.</summary>
    internal static async Task<Refusal?> GivesNothingAsync(SqlConnection connection, Guid form, CancellationToken ct) =>
        await IsEntryFormAsync(connection, form, ct) ? new Refusal("gives", FormGives) : null;

    private static async Task<string?> KindAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT kind FROM app.area_profile WHERE area_id = @group;", connection);
        cmd.Parameters.AddWithValue("@group", group);
        return await cmd.ExecuteScalarAsync(ct) as string;
    }

    /* -- Working on it ------------------------------------------------------ */

    public sealed record DraftRequest(string? FormId = null, string? Asking = null);

    /// <summary>
    /// Which form asks the questions, and who may ask to be let in: <c>no</c>, <c>ask</c> (somebody lets them in) or <c>open</c> (whoever
    /// answers is in). The form lies in the person part, where only administrators change it; after the first description it stays the same.
    /// </summary>
    private static async Task DraftAsync(HttpContext ctx, Db db, Guid id, DraftRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OnAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }

        var done = await DraftOfAsync(connection, who.Value.AccountId, id, body, ctx.RequestAborted);
        if (done.Error is not null) { await Fail(ctx, done.Status, done.Error, done.Code); return; }
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), version = done.Version });
    }

    internal static async Task<Published> DraftOfAsync(SqlConnection connection, Guid accountId, Guid group, DraftRequest body, CancellationToken ct)
    {
        if (!await Area.MayAsync(connection, accountId, group, Capability.Admin, ct)) return No(StatusCodes.Status404NotFound, NoGroup);
        if (body.Asking is not (null or "no" or "ask" or "open")) return No(StatusCodes.Status400BadRequest, "Prośba o przyjęcie: no, ask albo open.");
        Guid? form = null;
        if (body.FormId is not null)
        {
            if (!Guid.TryParse(body.FormId, out var parsed)) return No(StatusCodes.Status400BadRequest, "Nieczytelny identyfikator.");
            form = parsed;
        }

        var person = (await PartsAsync(connection, group, ct)).FirstOrDefault(p => p.Part == Person);
        if (person is null) return No(StatusCodes.Status409Conflict, "Ta grupa nie ma jeszcze chronionych części.", "parts");
        var leads = await Area.MayAsync(connection, accountId, person.AreaId, Capability.Admin, ct);

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (await StateAsync(connection, group, ct, tx, alone: true) is not { } state)
            return No(StatusCodes.Status409Conflict, "Ta grupa nie ma jeszcze chronionych części.", "parts");
        if (form is { } wanted && wanted != state.FormId)
        {
            if (state.Version > 0) return No(StatusCodes.Status409Conflict, "Pytania tej grupy leżą już w innym formularzu.", "form");
            if (!leads)
                return No(StatusCodes.Status403Forbidden, "Opis publikuje ten, kto prowadzi grupę i wszystkie jej chronione części.");
            if (await FieldsAsync(connection, wanted, person.AreaId, ct, tx) is null)
                return No(StatusCodes.Status409Conflict, "Pytania leżą w tej części grupy, którą widzą tylko administratorzy.", "form");
        }

        await using var cmd = new SqlCommand("""
            UPDATE app.group_entry SET form_id = COALESCE(@form, form_id), asking = COALESCE(@asking, asking) WHERE area_id = @group;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.Add("@form", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)form ?? DBNull.Value;
        cmd.Parameters.Add("@asking", System.Data.SqlDbType.NVarChar, 8).Value = (object?)body.Asking ?? DBNull.Value;
        await cmd.ExecuteNonQueryAsync(ct);
        await tx.CommitAsync(ct);
        return new Published(StatusCodes.Status200OK, null, null, state.Version, false);
    }

    /// <summary>
    /// The description as whoever leads the group works on it: the parts with their readers, the questions, the newest version, and who sees
    /// what today (so the preview counts real people). A part somebody cannot open is named without its id.
    /// </summary>
    private static async Task SettingsAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var ct = ctx.RequestAborted;
        if (!await OnAsync(connection, ct) || !await Area.MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ct))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, NoGroup);
            return;
        }

        var now = DateTimeOffset.UtcNow;
        var state = await StateAsync(connection, id, ct);
        var rows = await PartsAsync(connection, id, ct);
        var versions = await VersionsAsync(connection, id, ct);
        var doc = versions.Count > 0 ? Stored(versions[^1].Doc) : null;

        var opens = new HashSet<Guid>();
        foreach (var part in rows)
            if (await Area.MayAsync(connection, who.Value.AccountId, part.AreaId, Capability.Read, ct)) opens.Add(part.AreaId);

        var extra = 0;
        var parts = new List<object>();
        var keys = new Dictionary<Guid, string>();
        foreach (var part in rows)
        {
            var key = doc?.Parts.FirstOrDefault(p => p.AreaId == part.AreaId)?.Key ?? (part.Part == Extra ? $"extra-{++extra}" : part.Part);
            keys[part.AreaId] = key;
            var mine = opens.Contains(part.AreaId);
            parts.Add(new
            {
                part = part.Part, key,
                areaId = mine ? Ids.ToText(part.AreaId) : null,
                readers = mine ? (await ReadersAsync(connection, part.AreaId, now, ct)).Select(Ids.ToText).Order() : null
            });
        }

        var person = rows.FirstOrDefault(p => p.Part == Person);
        var fields = state?.FormId is { } form && person is not null ? await FieldsAsync(connection, form, person.AreaId, ct) : null;
        var controller = await Controllers.OfAreaAsync(connection, id, ct);
        var seen = await SeenAsync(connection, id, rows, now, ct);

        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id),
            described = state is { Version: > 0 },
            isClass = await KindAsync(connection, id, ct) == "class",
            version = state?.Version ?? 0,
            asking = state?.Asking ?? "no",
            formId = state?.FormId is { } f ? Ids.ToText(f) : null,
            controller = Controllers.Json(controller),
            parts,
            fields = fields?.Select(x => new { id = Ids.ToText(x.Id), areaId = opens.Contains(x.AreaId) ? Ids.ToText(x.AreaId) : null, kind = x.Kind, identity = x.Identity, required = x.Required }),
            /* Raw: whoever leads the group publishes from it again. */
            doc = doc is null || rows.Any(p => !opens.Contains(p.AreaId)) ? (JsonElement?)null : JsonSerializer.Deserialize<JsonElement>(versions[^1].Doc),
            versions = versions.Select(v => new { version = v.Version, madeAt = v.MadeAt }),
            places = PlacesJson(seen, keys, numbers: true),
            nameFor = await NameForAsync(connection, id, await PersonsAsync(connection, who.Value.AccountId, ct), ct),
            past = await PastAsync(connection, new Caller(who.Value.AccountId, await Workspace.RolesOfAsync(connection, who.Value.AccountId, ct)), id, state?.FormId, ct)
        });
    }
}
