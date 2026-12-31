using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WHOEVER IS IN A DESCRIBED GROUP (0170, GROUP-RULES.md, sections 3, 5 and 7): the others who agreed to be seen, one's own answers, and
/// being asked once when the description changes.
///
/// <code>
///   GET  /area/{id}/entry/members     who may be seen here by name, and how many people there are   (also /seat/{token}/entry/{id}/…)
///   GET  /area/{id}/entry/mine        my own answers, and what is new since I was asked last
///   POST /area/{id}/entry/answers     new or corrected answers, together with a yes, a no, or neither
///   POST /area/{id}/entry/shown       what the others see of me, sealed with the key of the group
/// </code>
///
/// <para>
/// <b>Nobody is shut out for not answering.</b> A new question of the description is asked once; "no" writes down that it was asked and
/// changes nothing else. A question that replaces another one does not take the old answer along: the person's own browser seals it for the
/// new readers, or it stays where it was, for those who could read it before.
/// </para>
/// </summary>
public static partial class Entry
{
    private static void MapAgree(WebApplication app)
    {
        app.MapGet("/area/{id:guid}/entry/members", (HttpContext ctx, Db db, Guid id) => MembersAsync(ctx, db, null, id));
        app.MapGet("/seat/{token}/entry/{id:guid}/members", (HttpContext ctx, Db db, string token, Guid id) => MembersAsync(ctx, db, token, id));
        app.MapGet("/area/{id:guid}/entry/mine", (HttpContext ctx, Db db, Guid id) => MineAsync(ctx, db, null, id));
        app.MapGet("/seat/{token}/entry/{id:guid}/mine", (HttpContext ctx, Db db, string token, Guid id) => MineAsync(ctx, db, token, id));
        app.MapPost("/area/{id:guid}/entry/answers", (HttpContext ctx, Db db, Guid id, AnswersRequest body) => AnswersAsync(ctx, db, null, id, body));
        app.MapPost("/seat/{token}/entry/{id:guid}/answers", (HttpContext ctx, Db db, string token, Guid id, AnswersRequest body) => AnswersAsync(ctx, db, token, id, body));
        app.MapPost("/area/{id:guid}/entry/shown", (HttpContext ctx, Db db, Guid id, ShownRequest body) => ShownAsync(ctx, db, null, id, body));
    }

    /* -- The others ----------------------------------------------------------- */

    /// <summary>
    /// For whoever reads the group. By name: whoever agreed, whoever leads or helps and wrote their own name down, and oneself. Everybody else
    /// is only part of the number. Whoever may change something in the group is told the same; what they see besides stands in their part.
    /// </summary>
    private static async Task MembersAsync(HttpContext ctx, Db db, string? token, Guid id)
    {
        var ct = ctx.RequestAborted;
        await using var connection = await db.OpenAsync(ct);
        IReadOnlyCollection<Guid>? self = null;
        if (await OnAsync(connection, ct))
        {
            if (token is not null)
            {
                /* A place that waits to be let in belongs to the group already, but does not read it yet. */
                if (await Seat.LiveSeatAsync(connection, token, gated: true, ct) is { } seat && await SeatReadsAsync(connection, seat.Id, id, ct)) self = [seat.Id];
            }
            else
            {
                var caller = await Callers.OfAsync(ctx, db, connection);
                if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
                if (await Area.MayAsync(connection, caller, id, Capability.Read, ct)) self = caller.AccountId is { } account ? await PersonsAsync(connection, account, ct) : [];
            }
        }
        if (self is null || !await DescribedAsync(connection, id, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(await MembersOfAsync(connection, id, self, ct));
    }

    private static async Task<bool> SeatReadsAsync(SqlConnection connection, Guid seat, Guid group, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN EXISTS (SELECT 1 FROM app.access_role_area WHERE access_id = @seat AND area_id = @group)
                          OR EXISTS (SELECT 1 FROM app.access_grant WHERE access_id = @seat AND area_id = @group) THEN 1 ELSE 0 END;
            """, connection);
        cmd.Parameters.AddWithValue("@seat", seat);
        cmd.Parameters.AddWithValue("@group", group);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    internal static async Task<object> MembersOfAsync(SqlConnection connection, Guid group, IReadOnlyCollection<Guid> self, CancellationToken ct)
    {
        var leading = await EntryGate.LeadingAsync(connection, group, ct);
        var groups = await LeadingHereAsync(connection, group, ct);
        var people = new List<object>();
        var named = new HashSet<Guid>();
        await using (var cmd = new SqlCommand("""
            SELECT e.registration_id, e.access_id, e.role_id, e.agreed_version, e.shown_epoch, e.shown_sealed,
                   CASE WHEN e.role_id IS NULL THEN e.name_sealed ELSE n.name_sealed END, CASE WHEN e.role_id IS NULL THEN e.shown_epoch ELSE n.epoch END,
                   CASE WHEN e.group_id IS NULL THEN 0 ELSE 1 END
              FROM app.group_person e LEFT JOIN app.area_member_name n ON n.area_id = e.area_id AND n.role_id = e.role_id
             WHERE e.area_id = @group AND e.ended_at IS NULL AND e.let_in_at IS NOT NULL AND e.through_id IS NULL;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@group", group);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                Guid seat = reader.GetGuid(1);
                Guid? role = reader.IsDBNull(2) ? null : reader.GetGuid(2);
                var me = self.Contains(role ?? seat);
                var agreed = !reader.IsDBNull(3);
                if (role is { } known) named.Add(known);
                if (!me && !agreed) continue;
                people.Add(new
                {
                    /* The numbers are part of the labels the seals are bound to; they open nothing (GroupEnterChecks, the matrix). */
                    registrationId = Ids.ToText(reader.GetGuid(0)), seatId = role is null ? Ids.ToText(seat) : null, roleId = role is { } r ? Ids.ToText(r) : null, me, agreed,
                    /* The name of a whole group: not one of the people that are counted, and how many of them it stands for. */
                    @group = reader.GetInt32(8) == 1, people = reader.GetInt32(8) == 1 && role is { } g && groups.TryGetValue(g, out var many) ? many : (int?)null,
                    leads = role is { } w && leading.Contains(w),
                    nameSealed = agreed && !reader.IsDBNull(6) ? Base64Url.Encode((byte[])reader[6]) : null, nameEpoch = agreed && !reader.IsDBNull(7) ? reader.GetInt32(7) : (int?)null,
                    shownSealed = agreed && !reader.IsDBNull(5) ? Base64Url.Encode((byte[])reader[5]) : null, shownEpoch = agreed && !reader.IsDBNull(4) ? reader.GetInt32(4) : (int?)null
                });
            }
        }
        /* Whoever leads came without the questions; only they themselves can have written this name (NameRefusalAsync). */
        await using (var cmd = new SqlCommand("""
            SELECT n.role_id, n.name_sealed, n.epoch FROM app.area_member_name n JOIN app.role r ON r.id = n.role_id AND r.kind = N'person' AND r.revoked_at IS NULL
             WHERE n.area_id = @group;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@group", group);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var role = reader.GetGuid(0);
                if (named.Contains(role) || !leading.Contains(role)) continue;
                people.Add(new
                {
                    registrationId = (string?)null, seatId = (string?)null, roleId = Ids.ToText(role), me = self.Contains(role), agreed = true, @group = false, people = (int?)null, leads = true,
                    nameSealed = Base64Url.Encode((byte[])reader[1]), nameEpoch = (int?)reader.GetInt32(2), shownSealed = (string?)null, shownEpoch = (int?)null
                });
            }
        }
        /* Whoever only reads the conversation does not belong to the group. */
        var there = (await SeenAsync(connection, group, [], DateTimeOffset.UtcNow, ct))[0];
        var total = there.People - there.Others;
        /* Whether everybody who leads is among them: only then a page may promise their names. And for whom the caller could write one. */
        var nameless = await NamelessLeadersAsync(connection, group, ct);
        return new { areaId = Ids.ToText(group), total, people, leadersNamed = nameless.Count == 0, nameFor = await NameForAsync(connection, group, self, ct, nameless) };
    }

    /// <summary>Who leads the group and has not written down the name the others see.</summary>
    private static async Task<HashSet<Guid>> NamelessLeadersAsync(SqlConnection connection, Guid group, CancellationToken ct)
    {
        var leading = await EntryGate.LeadingAsync(connection, group, ct);
        await using var cmd = new SqlCommand("SELECT role_id FROM app.area_member_name WHERE area_id = @group;", connection);
        cmd.Parameters.AddWithValue("@group", group);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) leading.Remove(reader.GetGuid(0));
        return leading;
    }

    /// <summary>
    /// The person of the caller who leads this group and has no name there yet: they are asked for the one they show, and write it themselves
    /// (<see cref="NameRefusalAsync"/>). <c>null</c>: nobody is asked. Whoever answered the questions has said there whether their name is shown.
    /// </summary>
    private static async Task<string?> NameForAsync(SqlConnection connection, Guid group, IReadOnlyCollection<Guid> self, CancellationToken ct, HashSet<Guid>? nameless = null)
    {
        foreach (var person in (nameless ?? await NamelessLeadersAsync(connection, group, ct)).Where(self.Contains))
            if ((await OwnEntriesAsync(connection, group, [person], ct)).Count == 0) return Ids.ToText(person);
        return null;
    }

    /* -- Oneself --------------------------------------------------------------- */

    private static async Task MineAsync(HttpContext ctx, Db db, string? token, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await SelfAsync(ctx, db, connection, token) is not { } self) return;
        if (await MineOfAsync(connection, id, self, ctx.RequestAborted) is not { } mine) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(mine);
    }

    /// <summary>
    /// The entries of these persons or this place with their answers, each sealed for them. <c>news</c>: what they have not been asked about
    /// yet, so that nobody has to look for the difference. <c>null</c>: no entry here.
    /// </summary>
    internal static async Task<object?> MineOfAsync(SqlConnection connection, Guid group, IReadOnlyCollection<Guid> self, CancellationToken ct)
    {
        var entries = new List<(LiveEntry Entry, byte[]? HolderKey, byte[]? Shown, int? Epoch)>();
        foreach (var chunk in self.Distinct().Chunk(500))
        {
            var ids = string.Join(", ", chunk.Select((_, i) => $"@w{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT {LiveEntryColumns}, (SELECT TOP 1 h.seat_key_sealed FROM app.access_holder h WHERE h.access_id = e.access_id AND h.role_id = e.role_id AND h.until IS NULL), shown_sealed, shown_epoch
                  FROM app.group_person e
                 WHERE area_id = @group AND ended_at IS NULL AND through_id IS NULL AND (role_id IN ({ids}) OR access_id IN ({ids})) ORDER BY created_at;
                """, connection);
            cmd.Parameters.AddWithValue("@group", group);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@w{i}", chunk[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                entries.Add((LiveEntryOf(reader), reader.IsDBNull(8) ? null : (byte[])reader[8], reader.IsDBNull(9) ? null : (byte[])reader[9], reader.IsDBNull(10) ? null : reader.GetInt32(10)));
        }
        if (entries.Count == 0) return null;

        var docs = (await VersionsAsync(connection, group, ct)).ToDictionary(v => v.Version, v => Stored(v.Doc));
        if (docs.Count == 0) return null;
        var now = ControllerMark(await Controllers.OfAreaAsync(connection, group, ct));
        var found = new List<object>();
        foreach (var (entry, holderKey, shown, epoch) in entries)
        {
            /* A person is told what is asked of a person, those who lead a group what is asked about the group. */
            Doc? Asked(Doc? doc) => doc is null ? null : doc with { Entries = doc.AskedOf(entry.Comes) };
            var newest = Asked(docs[docs.Keys.Max()])!;
            var values = new List<object>();
            var answered = new HashSet<Guid>();
            await using (var cmd = new SqlCommand("SELECT field_id, value_sealed, seat_key_sealed FROM app.registration_value WHERE registration_id = @id;", connection))
            {
                cmd.Parameters.AddWithValue("@id", entry.Registration);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct))
                {
                    answered.Add(reader.GetGuid(0));
                    values.Add(new { fieldId = Ids.ToText(reader.GetGuid(0)), @sealed = Base64Url.Encode((byte[])reader[1]), seatKeySealed = reader.IsDBNull(2) ? null : Base64Url.Encode((byte[])reader[2]) });
                }
            }
            var cleared = await ClearedAsync(connection, entry.Registration, ct);
            var asked = Asked(docs.GetValueOrDefault(entry.AskedVersion));
            found.Add(new
            {
                registrationId = Ids.ToText(entry.Registration), seatId = Ids.ToText(entry.Seat), roleId = entry.Role is { } r ? Ids.ToText(r) : null, letIn = entry.LetIn,
                version = entry.Version, askedVersion = entry.AskedVersion, agreed = entry.AgreedVersion is not null, @group = entry.Group is not null,
                /* An account opens its place with the key of its person. */
                seatKeySealed = holderKey is null ? null : Base64Url.Encode(holderKey),
                values, cleared = cleared.Select(Ids.ToText),
                /* What the others may see: only what the version they said yes to had shown. */
                mayShow = (entry.AgreedVersion is { } yes ? Asked(docs.GetValueOrDefault(yes))?.Entries.Where(e => e.Shown).Select(e => Ids.ToText(e.Id)) : null) ?? [],
                allowed = AllowedOf(docs, entry.AgreedVersion, entry.Comes),
                shownSealed = shown is null ? null : Base64Url.Encode(shown), shownEpoch = epoch,
                news = NewsOf(asked, newest, answered, cleared, entry.AskedVersion > 0 && now is not null && await ToldAsync(connection, entry.Registration, ct) != now ? now : null),
                /* Answers to questions that are not asked any more: they are still there, so they are named. */
                older = answered.Where(a => newest.Entries.All(e => e.Id != a)).Select(a =>
                {
                    var last = docs.OrderByDescending(d => d.Key).Select(d => (Doc: d.Value, Entry: d.Value.Entries.FirstOrDefault(e => e.Id == a))).FirstOrDefault(x => x.Entry is not null);
                    return last.Entry is null ? null : new { id = Ids.ToText(a), label = last.Entry.Label, kind = last.Entry.Kind, identity = last.Entry.Identity, kept = last.Doc.PartOf(last.Entry).Key };
                }).Where(x => x is not null)
            });
        }
        /* Whoever leads the group can write notes about people here: said, so that somebody can ask for theirs. */
        var state = await StateAsync(connection, group, ct);
        var leaders = (await PartsAsync(connection, group, ct)).FirstOrDefault(p => p.Part == Leaders);
        var notes = state?.FormId is { } form && leaders is not null && await NotesAsync(connection, form, leaders.AreaId, ct) is not null;
        return new { areaId = Ids.ToText(group), version = docs.Keys.Max(), notes, entries = found };
    }

    /// <summary>
    /// What somebody lets the others see, in the words they said yes to: a new wording needs a new yes before anything stands under it, and what
    /// is shown for the first time is not among it before they were asked.
    /// </summary>
    private static List<object> AllowedOf(IReadOnlyDictionary<int, Doc> docs, int? agreed, Comes comes) =>
        agreed is { } yes && docs.GetValueOrDefault(yes) is { } doc ? [.. doc.AskedOf(comes).Where(e => e.Shown).Select(e => new { id = Ids.ToText(e.Id), label = e.Label })] : [];

    /// <summary>
    /// What a description says that one from before did not. <paramref name="asked"/> <c>null</c>: this person was never asked.
    /// <code>
    ///   added       a new question
    ///   shown       the others would see it from now on, or under other words than before: needs a new yes
    ///   purpose     what the answer is for
    ///   wording     the question itself, only its spelling (<see cref="Rewords"/>); with the words from before
    ///   details     its help, the words of a consent, the answers to choose from
    ///   required    could be left out before, is needed now
    ///   until       kept longer than was said, or without an end; shorter is nothing to ask about
    ///   controller  who answers for the data: <paramref name="controller"/> is the new one, <c>null</c>: the same as before
    /// </code>
    /// </summary>
    internal static News NewsOf(Doc? asked, Doc newest, IReadOnlySet<Guid> answered, IReadOnlySet<Guid> cleared, string? controller = null)
    {
        var both = asked is null ? [] : newest.Entries.Select(e => (New: e, Old: asked.Entries.FirstOrDefault(o => o.Id == e.Id))).Where(x => x.Old is not null).ToList();
        List<string> Where(Func<DocEntry, DocEntry, bool> differs) => [.. both.Where(x => differs(x.New, x.Old!)).Select(x => Ids.ToText(x.New.Id))];
        return new News(
            Added: [.. newest.Entries.Where(e => asked?.Entries.Any(o => o.Id == e.Id) != true && !answered.Contains(e.Id) && !cleared.Contains(e.Id)).Select(e => Ids.ToText(e.Id))],
            Shown: [.. newest.Entries.Where(e => e.Shown && asked?.Entries.Any(o => o.Id == e.Id && o.Shown && o.Label == e.Label) != true).Select(e => Ids.ToText(e.Id))],
            Purpose: Where((e, o) => o.Purpose != e.Purpose),
            Wording: [.. both.Where(x => x.New.Label != x.Old!.Label).Select(x => new Reworded(Ids.ToText(x.New.Id), x.Old!.Label))],
            Details: Where((e, o) => (o.Help ?? "") != (e.Help ?? "") || !(o.Options ?? []).SequenceEqual(e.Options ?? [])),
            Required: Where((e, o) => e.Required && (!o.Required || (o.When is not null && e.When is null))),
            Until: Where((e, o) => Later(o.Until, e.Until)),
            Controller: controller is not null);
    }

    internal sealed record Reworded(string Id, string Before);

    /// <summary>As the browser reads it (<see cref="NewsOf"/>).</summary>
    internal sealed record News(
        IReadOnlyList<string> Added, IReadOnlyList<string> Shown, IReadOnlyList<string> Purpose, IReadOnlyList<Reworded> Wording,
        IReadOnlyList<string> Details, IReadOnlyList<string> Required, IReadOnlyList<string> Until, bool Controller)
    {
        /// <summary>Is there anything at all?</summary>
        internal bool Any => Controller || Added.Count + Shown.Count + Purpose.Count + Wording.Count + Details.Count + Required.Count + Until.Count > 0;
    }

    /// <summary>
    /// Is an answer kept longer than was said? An end that is gone is later than any; one that is new is earlier. Two days are compared; between a
    /// day and an appointment, or two appointments, nobody can say: then it is told.
    /// </summary>
    internal static bool Later(DocUntil? before, DocUntil? now) =>
        before is not null && (now is null || (before.Day is { } was && now.Day is { } day ? string.CompareOrdinal(day, was) > 0 : before != now));

    /// <summary>Who answers for the data, as it is remembered that somebody was told: another one, or the same with other words.</summary>
    internal static string? ControllerMark(Controllers.Info? controller) => controller is null ? null : $"{Ids.ToText(controller.Id)}:{controller.Version}";

    private static async Task<string?> ToldAsync(SqlConnection connection, Guid registration, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT told_controller FROM app.group_person WHERE registration_id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", registration);
        return await cmd.ExecuteScalarAsync(ct) as string;
    }

    /// <summary>Noted: this person has read who answers for the data now. In the transaction that writes the rest.</summary>
    private static async Task TellAsync(SqlConnection connection, SqlTransaction tx, Guid registration, string mark, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("UPDATE app.group_person SET told_controller = @mark WHERE registration_id = @id;", connection, tx);
        cmd.Parameters.AddWithValue("@id", registration);
        cmd.Parameters.AddWithValue("@mark", mark);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>The questions whose answer was deleted because it was not needed any more: this person is not asked again.</summary>
    internal static async Task<HashSet<Guid>> ClearedAsync(SqlConnection connection, Guid registration, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT field_id FROM app.group_cleared WHERE registration_id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", registration);
        var fields = new HashSet<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) fields.Add(reader.GetGuid(0));
        return fields;
    }

    /* -- Answering later -------------------------------------------------------- */

    /// <summary>
    /// <c>Version</c> and <c>Stamp</c>: the description that was read. <c>Agreed</c>: whether the others may see what it shows; left out, that
    /// stays as it was. <c>Values</c>: new or corrected answers; whatever is not named stays. <c>Controller</c>: who answers for the data on the
    /// page that was read (<see cref="ControllerMark"/>); left out, the person is told again.
    /// </summary>
    public sealed record AnswersRequest(string? RegistrationId, int Version, string? Stamp, bool? Agreed = null, IReadOnlyList<Form.ValueIn>? Values = null, string? Controller = null);

    private static async Task AnswersAsync(HttpContext ctx, Db db, string? token, Guid id, AnswersRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await SelfAsync(ctx, db, connection, token) is not { } self) return;
        if (!Guid.TryParse(body.RegistrationId, out var registration)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator."); return; }
        if (await AnswersOfAsync(connection, self, id, registration, body, ctx.RequestAborted) is { } wrong)
        {
            await Fail(ctx, wrong.Status, wrong.Error!, wrong.Code);
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { registrationId = Ids.ToText(registration), saved = body.Values?.Count ?? 0 });
    }

    /// <summary>All of it or nothing. <c>null</c>: done.</summary>
    internal static async Task<Entered?> AnswersOfAsync(SqlConnection connection, IReadOnlyCollection<Guid> self, Guid group, Guid registration, AnswersRequest body, CancellationToken ct)
    {
        if (ReadValues(body.Values, out var values) is { } unreadable) return Not(StatusCodes.Status400BadRequest, unreadable);
        if (values.Any(v => v.ForSeat is null)) return Not(StatusCodes.Status400BadRequest, "Nieczytelna zapieczętowana odpowiedź.");

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        /* Nobody publishes meanwhile: an answer goes only where its question lies in the text that was read. */
        await EntryGate.LockAsync(connection, tx, ct, always: true);
        if (await OwnAsync(connection, tx, self, group, registration, ct) is not { } entry
            || await StateAsync(connection, group, ct, tx) is not { Version: > 0, FormId: { } form } state || await DocAsync(connection, group, state.Version, ct, tx) is not { } doc)
            return Not(StatusCodes.Status404NotFound, NoGroup);
        var now = DateTimeOffset.UtcNow;
        var parts = await PartsAsync(connection, group, ct, tx);
        var fields = await DescribedFieldsAsync(connection, form, parts.First(p => p.Part == Person).AreaId, doc, ct, tx);
        if (body.Version != state.Version || (values.Count > 0 && !await PromisedAsync(connection, group, state, doc, parts, fields, body.Stamp, now, ct, tx)))
            return Not(StatusCodes.Status409Conflict, ChangedWords, "changed");
        if (body.Controller is { } told)
        {
            if (!string.Equals(told, ControllerMark(await Controllers.OfAreaAsync(connection, group, ct, tx: tx)), StringComparison.OrdinalIgnoreCase)) return Not(StatusCodes.Status409Conflict, ChangedWords, "changed");
            await TellAsync(connection, tx, registration, told.ToLowerInvariant(), ct);
        }

        foreach (var value in values)
        {
            if (doc.AskedOf(entry.Comes).All(e => e.Id != value.Field) || fields.All(f => f.Id != value.Field))
                return Not(StatusCodes.Status400BadRequest, "Odpowiedź na pole, którego tu nie ma.");
            await using var cmd = new SqlCommand("""
                SELECT CASE WHEN f.self_edit = 0 AND EXISTS (SELECT 1 FROM app.registration_value v WHERE v.registration_id = @id AND v.field_id = f.id) THEN 1 ELSE 0 END
                  FROM app.slug_field f WHERE f.id = @field;
                """, connection, tx);
            cmd.Parameters.AddWithValue("@id", registration);
            cmd.Parameters.AddWithValue("@field", value.Field);
            if (await cmd.ExecuteScalarAsync(ct) is not 0) return Not(StatusCodes.Status403Forbidden, "Tej odpowiedzi nie można poprawić samodzielnie — napisz do prowadzących.");
        }

        foreach (var (field, sealedValue, wrapped, forSeat) in values)
        {
            await using var cmd = new SqlCommand("""
                DELETE FROM app.value_check WHERE registration_id = @id AND field_id = @field;
                DELETE FROM app.registration_value WHERE registration_id = @id AND field_id = @field;
                DELETE FROM app.group_cleared WHERE registration_id = @id AND field_id = @field;
                INSERT INTO app.registration_value (registration_id, field_id, value_sealed, wrapped_key, seat_key_sealed) VALUES (@id, @field, @value, @wrapped, @seat);
                """, connection, tx);
            cmd.Parameters.AddWithValue("@id", registration);
            cmd.Parameters.AddWithValue("@field", field);
            cmd.Parameters.AddBlob("@value", sealedValue);
            cmd.Parameters.AddBlob("@wrapped", wrapped);
            cmd.Parameters.AddBlob("@seat", forSeat);
            await cmd.ExecuteNonQueryAsync(ct);
        }

        if (body.Agreed is { } agreed)
        {
            if (await SayAsync(connection, tx, group, entry, state, doc, body.Version, agreed, now, ct) is { } no) return no;
        }
        else
        {
            await using var cmd = new SqlCommand("UPDATE app.group_person SET asked_version = @version WHERE registration_id = @id AND asked_version < @version;", connection, tx);
            cmd.Parameters.AddWithValue("@id", registration);
            cmd.Parameters.AddWithValue("@version", state.Version);
            await cmd.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct);
        return null;
    }

    /// <summary>
    /// The new description shows the others less than the one before: what they could see of it is gone at the same moment, not when the browser
    /// of each person comes by. That browser writes down again what is still shown.
    /// </summary>
    private static async Task HideLessShownAsync(SqlConnection connection, SqlTransaction tx, Guid group, Doc before, Doc after, CancellationToken ct)
    {
        var gone = before.Entries.Where(e => e.Shown && after.Entries.All(a => a.Id != e.Id || !a.Shown)).ToList();
        if (gone.Count == 0) return;
        await using var cmd = new SqlCommand(HideSql(gone, "e.area_id = @group"), connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>The answers a name is made of.</summary>
    internal static readonly string[] NameParts = ["given_name", "surname", "nickname"];
}
