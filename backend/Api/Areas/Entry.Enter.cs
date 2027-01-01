using System.Collections.Concurrent;
using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// ENTERING A DESCRIBED GROUP (0170, GROUP-RULES.md, section 1): the answers, the yes or no to showing the name, and the access itself are one
/// step. Either all of it is there afterwards or nothing.
///
/// <para>
/// <b>What everybody gets.</b> A place in the person part (<c>app.access</c>) with their own answers, so they can read and correct them; an
/// entry (<c>app.group_person</c>); a line in the log of what they agreed to. The group itself opens by the way they came:
/// </para>
/// <code>
///   a link, with an account      the person takes the role of the link (Roles.RedeemOfAsync, the same as "add to my account")
///   a link, without one          the place takes the role of the link; its key comes sealed from the browser that enters
///   no link, but asking is open  nothing yet: somebody who lets people in does it (GrantAsync, or LetInAsync for a place)
///   in the group already         nothing changes, only the answers are there now
///   by hand                      whoever lets people in fills it in for somebody; that person is asked about the name themselves
///   a whole group                the role of those who lead it takes the place of the person, by a link or by asking (Entry.Group.cs)
/// </code>
///
/// <para>
/// <b>What was read must still be true.</b> The overview carries a stamp of what it said: the version, where each answer goes, who sees what,
/// who is responsible for the data. It is worked out once more under the lock, and if anything of it is different the answer is
/// <c>changed</c> and nothing is written. The typed answers stay in the page.
/// </para>
/// </summary>
public static partial class Entry
{
    internal const int MaxValue = 64 * 1024;

    /// <summary>
    /// So many may wait to be let in at the same time; an address that takes requests is open to everybody. Whoever asks with an account and
    /// whoever asks without one are counted apart: requests nobody has to put a name to never take the places of the others.
    /// </summary>
    internal const int MaxWaiting = 300;
    internal const int MaxNamelessWaiting = 200;

    /// <summary>Requests without an account from one address in an hour, for one group: a whole hall behind one address, but not one machine for everybody.</summary>
    internal const int MaxFromOneAddress = 40;
    private static readonly ConcurrentDictionary<string, List<DateTimeOffset>> Asked = new();

    /// <summary>What one address has asked in the last hour, in memory only. Empty lists go.</summary>
    internal static bool AskedTooMuch(string from, DateTimeOffset now, bool count = false)
    {
        if (Asked.Count > 2000)
            foreach (var (key, had) in Asked)
                lock (had) if (had.Count == 0 || had[^1] < now.AddHours(-1)) Asked.TryRemove(key, out _);
        var times = Asked.GetOrAdd(from, _ => []);
        lock (times)
        {
            times.RemoveAll(t => t < now.AddHours(-1));
            if (count) times.Add(now);
            return times.Count >= MaxFromOneAddress;
        }
    }

    /// <summary>The place of whoever enters, made in their browser: only the hash of its link arrives here.</summary>
    public sealed record EnterSeat(string? SeatId, string? TokenSha256, string? SeatKeySealed, string? SeatKeyForIntake,
        string? LinkSealed = null, string? OwnNameSealed = null);

    /// <summary>Which person of the account enters, and the key of the place sealed for them.</summary>
    public sealed record EnterHolder(string? RoleId, string? SeatKeySealed);

    /// <summary>The way in: the proof of a link; with an account also what adding it to the account takes, without one the key of its role for the place.</summary>
    public sealed record EnterLink(string? Proof, string? RoleKeySealed = null, Roles.EdgeProof? Edge = null, string? GrantSealedBlob = null,
        string? SignGrantSealedBlob = null);

    /// <summary>By hand: in the name of which of my roles, and which role with its key the place gets.</summary>
    public sealed record EnterOffice(string? ByRoleId, string? RoleId, string? RoleKeySealed);

    /// <summary><c>GroupId</c>: not a person enters but this whole group, and the holder is the role of those who lead it (Entry.Group.cs).</summary>
    public sealed record EnterRequest(int Version, string? Stamp, IReadOnlyList<Form.ValueIn>? Values, EnterSeat? Seat, EnterHolder? Holder = null,
        bool Agreed = false, EnterLink? Link = null, EnterOffice? Office = null, string? GroupId = null);

    /// <summary><c>Rule</c>: refused because of a rule between two people; the answer is written by <see cref="ContactRules"/>.</summary>
    internal sealed record Entered(int Status, string? Code = null, string? Error = null, Guid Registration = default, Guid Seat = default,
        bool LetIn = false, Guid? Invitation = null, Guid? Form = null, ContactRules.Standing Rule = default);

    private static Entered Not(int status, string error, string? code = null) => new(status, code, error);

    private const string ChangedWords = "W opisie tej grupy coś się właśnie zmieniło. Zobacz go jeszcze raz — Twoje odpowiedzi zostały.";
    private const string OtherGroup = "Ta rola prowadzi jeszcze do innej grupy, która zadaje własne pytania. Napisz o tym prowadzącym.";
    private const string FullWords = "Na odpowiedź czeka tu już bardzo wiele osób. Spróbuj później.";
    /// <summary>Not how many are waiting: how many came from one place (<see cref="MaxFromOneAddress"/>).</summary>
    private const string AddressWords = "Z Twojej sieci wysłano w ostatniej godzinie bardzo wiele próśb. Spróbuj za godzinę albo użyj linku od prowadzących.";
    private const string SharedPerson = "Tę osobę ma jeszcze ktoś inny albo prowadzi do niej link. Czytałby tę grupę bez pytań. Wejdź jako osoba, którą masz tylko Ty.";
    private const string ClosedWords = "Ta grupa nikogo teraz nie przyjmuje.";

    private static void MapEnter(WebApplication app)
    {
        app.MapPost("/area/{id:guid}/entry", EnterAsync);
        app.MapPost("/area/{id:guid}/entry/agree", (HttpContext ctx, Db db, Guid id, AgreeRequest body) => AgreeAsync(ctx, db, null, id, body));
        app.MapPost("/area/{id:guid}/entry/leave", (HttpContext ctx, Db db, Guid id, LeaveRequest body) => LeaveAsync(ctx, db, null, id, body));
        app.MapPost("/seat/{token}/entry/{id:guid}/agree", (HttpContext ctx, Db db, string token, Guid id, AgreeRequest body) => AgreeAsync(ctx, db, token, id, body));
        app.MapPost("/seat/{token}/entry/{id:guid}/leave", (HttpContext ctx, Db db, string token, Guid id, LeaveRequest body) => LeaveAsync(ctx, db, token, id, body));
        app.MapPost("/seat/{token}/entry/{id:guid}/shown", (HttpContext ctx, Db db, string token, Guid id, ShownRequest body) => ShownAsync(ctx, db, token, id, body));
        app.MapGet("/workspace/area/{id:guid}/entry/people", PeopleAsync);
        app.MapPost("/workspace/area/{id:guid}/entry/let-in", LetInAsync);
        app.MapPost("/workspace/invite/{id:guid}/asks", LinkAsksFromNowAsync);
    }

    /* -- What the overview promised ----------------------------------------- */

    /// <summary>
    /// A stamp of everything the overview says about who sees what. How many take part changes all the time and nobody decides by it; who
    /// leads, who helps and who stands outside is named in the sentences and belongs to it. Whoever is not told the numbers gets a stamp of what
    /// they are told, only <c>more</c>: another one would betray the rest, and would change where their page does not.
    /// </summary>
    internal static string StampOf(int version, IReadOnlyList<Seen> seen, IReadOnlyDictionary<Guid, string> keys, IReadOnlyDictionary<Guid, Guid> kept,
        Controllers.Info? controller, bool numbers)
    {
        var text = new System.Text.StringBuilder().Append(version).Append('|').Append(controller?.Id).Append(':').Append(controller?.Version);
        for (var i = 0; i < seen.Count; i++)
        {
            var s = seen[i];
            text.Append('|').Append(Ids.ToText(s.AreaId));
            if (!numbers) { text.Append(MoreOf(s, i == 0 ? "group" : keys.GetValueOrDefault(s.AreaId) ?? "extra") ? '+' : '-'); continue; }
            /* That somebody takes part in the group itself is no news to anybody; that they read a part is. */
            text.Append(s.Others > 0 ? 'o' : '-').Append(i > 0 && s.Members > 0 ? 'm' : '-').Append(s.Leaders > 0 ? 'l' : '-')
                .Append(s.Links > 0 ? 'k' : '-').Append(s.Everybody ? 'e' : '-').Append(s.Ai ? 'a' : '-')
                .Append(s.Administrators).Append(',').Append(s.Leaders).Append(',').Append(s.Others);
        }
        foreach (var (field, area) in kept.OrderBy(k => k.Key)) text.Append('|').Append(Ids.ToText(field)).Append('>').Append(Ids.ToText(area));
        return Base64Url.Encode(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(text.ToString())).AsSpan(0, 16).ToArray());
    }

    /// <summary>May somebody enter by the questions right now: the form is there, open, not blocked, and somebody is responsible for the data?</summary>
    internal static async Task<bool> OpenAsync(SqlConnection connection, State state, Controllers.Info? controller, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (state.FormId is not { } form || controller is null) return false;
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN EXISTS (SELECT 1 FROM app.module m WHERE m.id = @form AND m.closed_at IS NULL
                                        AND NOT EXISTS (SELECT 1 FROM app.takedown t WHERE t.item_kind = N'form' AND t.item_id = m.id)) THEN 1 ELSE 0 END;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@form", form);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    /// <summary>The public keys the answers are sealed for, by the key of each part.</summary>
    private static async Task<Dictionary<string, string>> IntakeKeysAsync(SqlConnection connection, Doc doc, CancellationToken ct)
    {
        var keys = new Dictionary<string, string>();
        foreach (var part in doc.Parts)
            if (await Intake.PublicKeyAsync(connection, part.AreaId, ct) is { } key) keys[part.Key] = Base64Url.Encode(key);
        return keys;
    }

    /* -- Reading the request ------------------------------------------------ */

    private sealed record Wanted(EnterRequest Body, Guid Seat, byte[] Token, byte[] ForLink, byte[] ForIntake, byte[]? LinkSealed, byte[]? OwnName,
        List<(Guid Field, byte[] Sealed, byte[] Wrapped, byte[]? ForSeat)> Values, Guid? Holder, byte[]? HolderKey, byte[]? Proof, byte[]? RoleKey,
        Guid? OfficeBy, Guid? OfficeRole, Guid? Group);

    private static string? ReadEnter(EnterRequest body, out Wanted? wanted)
    {
        wanted = null;
        const string unreadable = "Nieczytelne dane wejścia.";
        if (body.Seat is not { } seat || !Guid.TryParse(seat.SeatId, out var seatId) || seatId == Guid.Empty
            || !Base64Url.TryDecode(seat.TokenSha256 ?? "", out var token) || token.Length != 32
            || Seat.Envelope(seat.SeatKeySealed) is not { } forLink || Seat.Envelope(seat.SeatKeyForIntake) is not { } forIntake) return unreadable;
        if (!Envelope(seat.LinkSealed, out var linkSealed)) return unreadable;
        byte[]? ownName = null;
        if (!string.IsNullOrWhiteSpace(seat.OwnNameSealed) && (ownName = Names.Blob(seat.OwnNameSealed)) is null) return unreadable;

        if (ReadValues(body.Values, out var values) is { } bad) return bad;

        Guid? holder = null;
        byte[]? holderKey = null;
        if (body.Holder is { } h)
        {
            if (!Guid.TryParse(h.RoleId, out var role) || Seat.Envelope(h.SeatKeySealed) is not { } key) return unreadable;
            (holder, holderKey) = (role, key);
        }

        byte[]? proof = null, roleKey = null;
        if (body.Link is { } link)
        {
            if (!Base64Url.TryDecode(link.Proof ?? "", out proof) || proof.Length != 32) return "Nieczytelny link albo podpis.";
            if (holder is null && (roleKey = Seat.Envelope(link.RoleKeySealed)) is null) return unreadable;
        }

        Guid? by = null, given = null;
        if (body.Office is { } office)
        {
            if (holder is not null || body.Link is not null) return unreadable;
            if (!Guid.TryParse(office.ByRoleId, out var byRole) || !Guid.TryParse(office.RoleId, out var role) || (roleKey = Seat.Envelope(office.RoleKeySealed)) is null)
                return unreadable;
            (by, given) = (byRole, role);
        }

        Guid? comes = null;
        if (body.GroupId is not null)
        {
            /* A group enters by those who lead it, with an account. */
            if (holder is null || !Guid.TryParse(body.GroupId, out var small) || small == Guid.Empty) return unreadable;
            comes = small;
        }

        wanted = new Wanted(body, seatId, token, forLink, forIntake, linkSealed, ownName, values, holder, holderKey, proof, roleKey, by, given, comes);
        return null;
    }

    /// <summary>The answers as they are sent: each question once, each sealed. <c>null</c>: read.</summary>
    private static string? ReadValues(IReadOnlyList<Form.ValueIn>? sent, out List<(Guid Field, byte[] Sealed, byte[] Wrapped, byte[]? ForSeat)> values)
    {
        values = [];
        if (sent is { Count: > MaxEntries }) return $"Najwyżej {MaxEntries} pytań.";
        foreach (var one in sent ?? [])
        {
            if (one is null || !Guid.TryParse(one.FieldId, out var field) || values.Any(v => v.Field == field)
                || !Base64Url.TryDecode(one.Sealed ?? "", out var sealedValue) || sealedValue.Length is 0 or > MaxValue
                || !Base64Url.TryDecode(one.WrappedKey ?? "", out var wrapped) || wrapped.Length is 0 or > 4096
                || !Envelope(one.SeatKeySealed, out var forSeat)) return "Nieczytelna zapieczętowana odpowiedź.";
            values.Add((field, sealedValue, wrapped, forSeat));
        }
        return null;
    }

    /// <summary>An envelope that may be left out, but not be unreadable.</summary>
    private static bool Envelope(string? text, out byte[]? bytes)
    {
        bytes = null;
        return string.IsNullOrWhiteSpace(text) || (bytes = Seat.Envelope(text)) is not null;
    }

    /// <summary>
    /// Is what was read still true? With the numbers for whoever has a way in, without them for a stranger: both are true, and which one the
    /// page got is its own affair.
    /// </summary>
    private static async Task<bool> PromisedAsync(SqlConnection connection, Guid group, State state, Doc doc, IReadOnlyList<PartRow> parts, IReadOnlyList<Field> fields, string? stamp,
        DateTimeOffset now, CancellationToken ct, SqlTransaction tx)
    {
        var controller = await Controllers.OfAreaAsync(connection, group, ct, tx: tx);
        var seen = await SeenAsync(connection, group, parts, now, ct, tx);
        var kept = fields.ToDictionary(f => f.Id, f => f.AreaId);
        var keys = doc.Parts.ToDictionary(p => p.AreaId, p => p.Key);
        return stamp == StampOf(state.Version, seen, keys, kept, controller, true) || stamp == StampOf(state.Version, seen, keys, kept, controller, false);
    }

    /* -- Entering ------------------------------------------------------------ */

    private static async Task EnterAsync(HttpContext ctx, Db db, Push push, Guid id, EnterRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OnAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, NoGroup); return; }
        var account = (await Auth.WhoAsync(ctx, db))?.AccountId;
        /* A stranger without an account and without a link; only what is written down counts, not a forgotten answer. */
        var from = account is null && body.Link is null ? $"{id:N}:{ctx.Connection.RemoteIpAddress}" : null;
        if (from is not null && AskedTooMuch(from, DateTimeOffset.UtcNow)) { await Fail(ctx, StatusCodes.Status429TooManyRequests, AddressWords, "address"); return; }

        var done = await EnterOfAsync(connection, account, id, body, ctx.RequestAborted);
        if (await ContactRules.RefusedAsync(ctx, done.Rule)) return;
        if (done.Error is not null) { await Fail(ctx, done.Status, done.Error, done.Code); return; }
        if (from is not null) AskedTooMuch(from, DateTimeOffset.UtcNow, count: true);

        if (done.Invitation is { } link) push.Link(link, account);
        else if (!done.LetIn && done.Form is { } form) push.Form(form);
        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id), registrationId = Ids.ToText(done.Registration), seatId = Ids.ToText(done.Seat), letIn = done.LetIn
        });
    }

    /// <summary>The core, without HTTP — for the checks too. <paramref name="account"/> is <c>null</c> for a browser nobody is signed in on.</summary>
    internal static async Task<Entered> EnterOfAsync(SqlConnection connection, Guid? account, Guid group, EnterRequest body, CancellationToken ct)
    {
        if (ReadEnter(body, out var read) is { } wrong) return Not(StatusCodes.Status400BadRequest, wrong);
        var wanted = read!;

        var mine = account is { } a ? await Workspace.RolesOfAsync(connection, a, ct) : [];
        if (wanted.Holder is { } self && !mine.Any(r => r.Id == self && (wanted.Group is null ? r.Kind == "person" : r.Kind is not ("person" or "account"))))
            return wanted.Group is null ? Not(StatusCodes.Status403Forbidden, "To nie jest Twoja osoba.") : NotLeading;
        if (wanted.OfficeBy is { } by && (mine.All(r => r.Id != by) || mine.All(r => r.Id != wanted.OfficeRole)
                || !await Area.MayAsync(connection, new Caller(account, mine), group, Capability.Certify, ct)))
            return Not(StatusCodes.Status403Forbidden, "Tu nikogo nie wpuszczasz.");
        var person = account is { } b ? await Roles.PersonRoleAsync(connection, null, b, ct) : null;
        var linkRole = wanted.Proof is { } proof ? await Roles.LinkRoleAsync(connection, null, SHA256.HashData(proof), ct) : null;

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        try
        {
            var done = await EnterUnderLockAsync(connection, tx, account, person, mine, group, wanted, linkRole, ct);
            if (done.Error is null && !done.Rule.Any) await tx.CommitAsync(ct); else await tx.RollbackAsync(ct);
            return done;
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            /* The place, its link, the edge or the entry is there already: the same step sent twice. */
            if (tx.Connection is not null) await tx.RollbackAsync(ct);
            return Not(StatusCodes.Status409Conflict, "To już zostało wysłane.", "already");
        }
    }

    private static async Task<Entered> EnterUnderLockAsync(SqlConnection connection, SqlTransaction tx, Guid? account, Guid? person,
        List<Workspace.RoleRow> mine, Guid group, Wanted wanted, Guid? linkRole, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;

        /* First of all the lock: from here on nobody publishes and nobody else comes in. */
        var gate = await EntryGate.WatchAsync(connection, tx, group,
            [.. new[] { linkRole, wanted.OfficeRole }.Where(r => r is not null).Select(r => r!.Value)], ct);
        if (gate is null || await StateAsync(connection, group, ct, tx) is not { Version: > 0 } state || await DocAsync(connection, group, state.Version, ct, tx) is not { } doc)
            return Not(StatusCodes.Status404NotFound, NoGroup);

        /* The same step once more, because its answer never arrived: whatever has changed since, it is done. */
        if (await SentBeforeAsync(connection, tx, group, wanted, ct)) return Not(StatusCodes.Status409Conflict, "To już zostało wysłane.", "already");

        /* -- Is there a way in at all? The answer to a stranger stays the 404 of a group that does not exist. */
        if (wanted.Proof is not null && linkRole is null) return Not(StatusCodes.Status404NotFound, "Takiego linku nie ma.");
        /* The same words as for a link that does not exist: whether the group exists is not said to whoever has a link to another one. A link that
           makes somebody lead a group that is in here is no way in either: it is for an account, and leads into that group. */
        if (linkRole is { } leads && (!await EntryGate.ReachesAsync(connection, tx, leads, group, ct) || (await EntryGate.NeedAccountAsync(connection, tx, [leads], ct)).Count > 0))
            return Not(StatusCodes.Status404NotFound, "Takiego linku nie ma.");
        var inside = wanted.Holder is { } holder && await EntryGate.ReachesAsync(connection, tx, holder, group, ct);
        /* A link that has ended says so before anything about the group does. */
        if (linkRole is not null && !inside && await Roles.LinkEndedAsync(connection, tx, SHA256.HashData(wanted.Proof!), ct) is { } ended)
            return Not(StatusCodes.Status410Gone, ended);
        var known = linkRole is not null || wanted.OfficeBy is not null || inside;
        if (!known && state.Asking == "no") return Not(StatusCodes.Status404NotFound, NoGroup);
        if (WhoRefusal(doc, wanted.Group is not null) is { } others) return Not(StatusCodes.Status409Conflict, others.Error, others.Code);
        if (wanted.Group is { } small && await GroupRefusalAsync(connection, tx, group, small, wanted.Holder!.Value, ct) is { } wrongGroup) return wrongGroup;
        var asked = doc.AskedOf(wanted.Group is null ? Comes.Person : Comes.Group);

        /* -- What was read is still what is true. */
        var controller = await Controllers.OfAreaAsync(connection, group, ct, tx: tx);
        if (!await OpenAsync(connection, state, controller, ct, tx)) return Not(StatusCodes.Status409Conflict, ClosedWords, "closed");
        var parts = await PartsAsync(connection, group, ct, tx);
        var personPart = parts.First(p => p.Part == Person).AreaId;
        var fields = await DescribedFieldsAsync(connection, state.FormId!.Value, personPart, doc, ct, tx);
        if (wanted.Body.Version != state.Version || !await PromisedAsync(connection, group, state, doc, parts, fields, wanted.Body.Stamp, now, ct, tx))
            return Not(StatusCodes.Status409Conflict, ChangedWords, "changed");

        /* -- The answers: to the questions of the description, and all that are needed. */
        foreach (var value in wanted.Values)
            if (asked.All(e => e.Id != value.Field) || fields.All(f => f.Id != value.Field))
                return Not(StatusCodes.Status400BadRequest, "Odpowiedź na pole, którego tu nie ma.");
        if (asked.FirstOrDefault(e => e.Required && e.When is null && fields.Any(f => f.Id == e.Id) && wanted.Values.All(v => v.Field != e.Id)) is { } missing)
            return Not(StatusCodes.Status400BadRequest, $"Brakuje odpowiedzi: {missing.Label}.", "missing");

        /* -- One entry for each person. One that waits, or one from before they left, makes room for the new one. */
        if (wanted.Holder is { } entering)
        {
            if (await LiveEntryAsync(connection, tx, group, entering, ct) is { } had)
            {
                if (inside && had.LetIn) return Not(StatusCodes.Status409Conflict, wanted.Group is null ? "Ta osoba już tu należy." : GroupIsIn, "already");
                if (!known) return Not(StatusCodes.Status409Conflict, "Ta prośba już czeka na odpowiedź.", "waiting");
                await CloseAsync(connection, tx, [had.Registration], now, ct);
            }
            if (!known && await AskedOftenAsync(connection, tx, group, entering, mine, ct))
                return Not(StatusCodes.Status409Conflict, "O to miejsce nie można już poprosić ponownie.", "enough");
        }
        if (!known && await WaitingAsync(connection, tx, group, wanted.Holder is not null, ct) >= (wanted.Holder is null ? MaxNamelessWaiting : MaxWaiting))
            return Not(StatusCodes.Status429TooManyRequests, FullWords, "full");

        /* -- A rule between two people (Chat/ContactRules.cs): asked as at the other ways in. */
        if (!known && account is { } asker)
        {
            var rule = await ContactRules.LeadersAsync(connection, tx, asker, group, ct, hold: true);
            if (rule.Any) return new Entered(StatusCodes.Status409Conflict, Rule: rule);
        }

        /* -- The access. */
        Guid? invitation = null;
        if (linkRole is { } role && !inside)
        {
            if (wanted.Holder is { } redeemer)
            {
                var link = wanted.Body.Link!;
                var redeem = Roles.ReadRedeem(new Roles.RedeemRequest(link.Proof, Ids.ToText(redeemer), link.Edge, link.GrantSealedBlob, link.SignGrantSealedBlob), out var step);
                if (redeem is not null) return Not(StatusCodes.Status400BadRequest, redeem);
                if (person is null) return Not(StatusCodes.Status403Forbidden, "Nie masz jeszcze roli osobistej.");
                /* Each person for themselves: a parent and a child of one account come by the same link. */
                var redeemed = await Roles.RedeemOfAsync(connection, tx, account!.Value, person.Value, step!, ct, each: true, group: wanted.Group is not null);
                if (redeemed.Rule.Any) return new Entered(StatusCodes.Status409Conflict, Rule: redeemed.Rule);
                if (redeemed.Error is not null) return Not(redeemed.Status, redeemed.Error, redeemed.Code);
                invitation = redeemed.Id;
            }
            else
            {
                var used = await Roles.UseLinkAsync(connection, tx, SHA256.HashData(wanted.Proof!), ct);
                if (used.Error is not null) return Not(used.Status, used.Error);
                if (account is { } signedIn)
                {
                    var rule = await ContactRules.LinkAsync(connection, tx, used.Id, signedIn, ct, hold: true);
                    if (rule.Any) return new Entered(StatusCodes.Status409Conflict, Rule: rule);
                }
                invitation = used.Id;
            }
        }
        if (wanted.OfficeRole is { } given && !doc.Roles.Contains(given))
            return Not(StatusCodes.Status409Conflict, "Kto wchodzi przez opis, dostaje jedną z ról, które opis wymienia.", "role");

        /* -- And everything that belongs to it. */
        var shows = wanted.Body.Agreed && wanted.OfficeBy is null && asked.Any(e => e.Shown);
        var registration = Ids.NewId();
        await WriteEntryAsync(connection, tx, group, personPart, state, wanted, registration, wanted.Holder is null ? invitation : null, linkRole, shows, shows && ShowsName(doc, wanted.Group is null ? Comes.Person : Comes.Group), now, ct);

        /* Whoever has just read the page was told who answers for the data; whoever was entered by somebody else was not. */
        if (wanted.OfficeBy is null && ControllerMark(controller) is { } told) await TellAsync(connection, tx, registration, told, ct);

        if (await gate.RefusalAsync(ct) is { } no)
            /* Not another group but this one: somebody else holds the person who enters. */
            return wanted.Holder is not null && wanted.Group is null && gate.RefusedBy == group ? Not(StatusCodes.Status409Conflict, SharedPerson, "shared") : no.Code == EntryGate.Code ? Not(StatusCodes.Status409Conflict, OtherGroup, "other") : Not(StatusCodes.Status409Conflict, no.Error, no.Code);
        return new Entered(StatusCodes.Status200OK, Registration: registration, Seat: wanted.Seat, LetIn: known, Invitation: invitation, Form: state.FormId);
    }

    private static async Task WriteEntryAsync(SqlConnection connection, SqlTransaction tx, Guid group, Guid personPart, State state, Wanted wanted,
        Guid registration, Guid? invitation, Guid? linkRole, bool shows, bool showsName, DateTimeOffset now, CancellationToken ct, Guid? through = null)
    {
        /* 0171 — the link of whoever comes themselves is theirs from the beginning. Of somebody who was entered by hand nobody has seen it: they get one made. */
        var links = Schema.PersonalLinksKnown;
        await using (var cmd = new SqlCommand($"""
            INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, seat_key_for_intake, epoch, own_name_sealed, origin, created_by_role_id, created_at,
                                    link_sealed, invitation_id{(links ? ", link_own_at, link_mark" : "")})
            SELECT @seat, a.id, @token, @forLink, @forIntake, a.current_epoch, @ownName, @origin, @by, @now, @linkSealed, @invitation{(links ? ", CASE WHEN @office = 0 THEN @now END, @token" : "")}
              FROM app.area a WHERE a.id = @part;

            /* Whoever has just typed it does not have to look through it once more; what somebody else filled in, they do. */
            INSERT INTO app.registration (id, part_id, access_id, role_id, submitted_at, by_office, confirmed_at)
            VALUES (@id, @form, @seat, @person, @now, @office, CASE WHEN @office = 0 THEN @now END);

            INSERT INTO app.group_person (registration_id, area_id, access_id, role_id, by_role_id, version, asked_version, agreed_version, created_at, group_id, through_id)
            VALUES (@id, @group, @seat, @person, @by, @version, @asked, @agreed, @now, @comes, @through);

            IF @office = 0
                INSERT INTO app.group_agreement (id, registration_id, version, agreed, at) VALUES (@log, @id, @version, @yes, @now);

            /* A name from before the questions stays only if they say so now. What a member sends says nothing about a name they have there themselves. */
            IF @person IS NOT NULL AND @name = 0 AND @through IS NULL
                DELETE FROM app.area_member_name WHERE area_id = @group AND role_id = @person;

            IF @person IS NOT NULL
                INSERT INTO app.access_holder (access_id, role_id, added_by_role_id, since, seat_key_sealed) VALUES (@seat, @person, @person, @now, @holderKey);

            IF @role IS NOT NULL
                INSERT INTO app.access_role (access_id, role_id, module_id, key_sealed, granted_at, sealed_at, sealed_by_role_id)
                VALUES (@seat, @role, NULL, @roleKey, @now, @now, COALESCE(@by, @role));
            """, connection, tx))
        {
            var office = wanted.OfficeBy is not null;
            cmd.Parameters.AddWithValue("@seat", wanted.Seat);
            cmd.Parameters.AddWithValue("@part", personPart);
            cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = wanted.Token;
            cmd.Parameters.AddBlob("@forLink", wanted.ForLink);
            cmd.Parameters.AddBlob("@forIntake", wanted.ForIntake);
            cmd.Parameters.AddBlob("@ownName", wanted.OwnName);
            cmd.Parameters.AddBlob("@linkSealed", links ? null : wanted.LinkSealed);
            cmd.Parameters.AddWithValue("@origin", office ? "office" : "self");
            cmd.Parameters.Add("@by", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)wanted.OfficeBy ?? DBNull.Value;
            cmd.Parameters.Add("@invitation", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)invitation ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@id", registration);
            cmd.Parameters.AddWithValue("@form", state.FormId!.Value);
            cmd.Parameters.Add("@person", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)wanted.Holder ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@office", office);
            cmd.Parameters.Add("@comes", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)wanted.Group ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@group", group);
            cmd.Parameters.AddWithValue("@version", state.Version);
            /* Filled in by somebody else: the person themselves has not been asked yet. */
            cmd.Parameters.AddWithValue("@asked", office ? 0 : state.Version);
            cmd.Parameters.Add("@agreed", System.Data.SqlDbType.Int).Value = shows ? state.Version : DBNull.Value;
            /* A member of a group shows nothing to anybody there; what they agreed to is that it is sent. */
            cmd.Parameters.AddWithValue("@yes", shows || through is not null);
            cmd.Parameters.Add("@through", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)through ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@name", showsName);
            cmd.Parameters.AddWithValue("@log", Ids.NewId());
            cmd.Parameters.AddWithValue("@now", now);
            cmd.Parameters.AddBlob("@holderKey", wanted.HolderKey);
            /* The place opens the group only for whoever comes without an account; an account opens it itself. */
            cmd.Parameters.Add("@role", System.Data.SqlDbType.UniqueIdentifier).Value = wanted.Holder is null ? (object?)(wanted.OfficeRole ?? linkRole) ?? DBNull.Value : DBNull.Value;
            cmd.Parameters.AddBlob("@roleKey", wanted.RoleKey);
            await cmd.ExecuteNonQueryAsync(ct);
        }

        foreach (var (field, sealedValue, wrapped, forSeat) in wanted.Values)
        {
            await using var add = new SqlCommand("""
                INSERT INTO app.registration_value (registration_id, field_id, value_sealed, wrapped_key, seat_key_sealed) VALUES (@id, @field, @value, @wrapped, @seat);
                """, connection, tx);
            add.Parameters.AddWithValue("@id", registration);
            add.Parameters.AddWithValue("@field", field);
            add.Parameters.AddBlob("@value", sealedValue);
            add.Parameters.AddBlob("@wrapped", wrapped);
            add.Parameters.AddBlob("@seat", forSeat);
            await add.ExecuteNonQueryAsync(ct);
        }
    }

    /* -- What there is already ----------------------------------------------- */

    /// <summary>Asked with the secret of the place: whoever has it made the place.</summary>
    private static async Task<bool> SentBeforeAsync(SqlConnection connection, SqlTransaction tx, Guid group, Wanted wanted, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT TOP 1 1 FROM app.group_person e JOIN app.access s ON s.id = e.access_id
             WHERE e.area_id = @group AND e.access_id = @seat AND e.ended_at IS NULL AND s.token_sha256 = @token;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@seat", wanted.Seat);
        cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = wanted.Token;
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    internal sealed record LiveEntry(Guid Registration, Guid Seat, Guid? Role, bool LetIn, int Version, int AskedVersion, int? AgreedVersion, Guid? Group)
    {
        /// <summary>As what it came: a person or a whole group. Each is asked and shown something else (<see cref="Doc.AskedOf"/>).</summary>
        internal Comes Comes => Group is null ? Comes.Person : Comes.Group;
    }

    private const string LiveEntryColumns = "registration_id, access_id, role_id, let_in_at, version, asked_version, agreed_version, group_id";

    private static LiveEntry LiveEntryOf(SqlDataReader r) =>
        new(r.GetGuid(0), r.GetGuid(1), r.IsDBNull(2) ? null : r.GetGuid(2), !r.IsDBNull(3), r.GetInt32(4), r.GetInt32(5), r.IsDBNull(6) ? null : r.GetInt32(6),
            r.IsDBNull(7) ? null : r.GetGuid(7));

    /// <summary>The entry of this person in the group, or of this place. Held until the end of a transaction, if there is one.</summary>
    internal static async Task<LiveEntry?> LiveEntryAsync(SqlConnection connection, SqlTransaction? tx, Guid group, Guid roleOrSeat, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT TOP 1 {LiveEntryColumns} FROM app.group_person {(tx is null ? "" : "WITH (UPDLOCK)")}
             WHERE area_id = @group AND ended_at IS NULL AND through_id IS NULL AND (role_id = @who OR access_id = @who) ORDER BY created_at DESC;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@who", roleOrSeat);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? LiveEntryOf(reader) : null;
    }

    /// <summary>A "no" has to stay one: as often as at a group without questions (<c>Form.Ask</c>), counted with the requests that were put aside.</summary>
    private static async Task<bool> AskedOftenAsync(SqlConnection connection, SqlTransaction tx, Guid group, Guid person, List<Workspace.RoleRow> mine, CancellationToken ct)
    {
        /* For a group its role stands beside the persons: whoever asks in its name asks as themselves too. */
        var persons = mine.Where(r => r.Kind == "person").Select(r => r.Id).Take(500).Append(person).Distinct().ToList();
        await using var cmd = new SqlCommand($"""
            SELECT ISNULL(SUM(CASE WHEN role_id = @person THEN 1 ELSE 0 END), 0), COUNT(*) FROM app.group_person
             WHERE area_id = @group AND let_in_at IS NULL AND through_id IS NULL AND role_id IN ({string.Join(", ", persons.Select((_, i) => $"@p{i}"))});
            """, connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@person", person);
        for (var i = 0; i < persons.Count; i++) cmd.Parameters.AddWithValue($"@p{i}", persons[i]);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        return reader.GetInt32(0) >= Form.MaxAsks || reader.GetInt32(1) >= Form.MaxAsksOfAccount;
    }

    private static async Task<int> WaitingAsync(SqlConnection connection, SqlTransaction tx, Guid group, bool account, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"SELECT COUNT(*) FROM app.group_person WHERE area_id = @group AND ended_at IS NULL AND let_in_at IS NULL AND through_id IS NULL AND role_id IS {(account ? "NOT NULL" : "NULL")};", connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        return (int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    /// <summary>What the overview says to somebody about their own entry.</summary>
    internal static async Task<List<object>> OwnEntriesAsync(SqlConnection connection, Guid group, IReadOnlyCollection<Guid> who, CancellationToken ct)
    {
        var found = new List<object>();
        var docs = who.Count == 0 ? [] : (await VersionsAsync(connection, group, ct)).ToDictionary(v => v.Version, v => Stored(v.Doc));
        foreach (var chunk in who.Distinct().Chunk(500))
        {
            var ids = string.Join(", ", chunk.Select((_, i) => $"@w{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT {LiveEntryColumns},
                       CASE WHEN name_sealed IS NOT NULL OR EXISTS (SELECT 1 FROM app.area_member_name n WHERE n.area_id = e.area_id AND n.role_id = e.role_id) THEN 1 ELSE 0 END
                  FROM app.group_person e
                 WHERE area_id = @group AND ended_at IS NULL AND through_id IS NULL AND (role_id IN ({ids}) OR access_id IN ({ids})) ORDER BY created_at;
                """, connection);
            cmd.Parameters.AddWithValue("@group", group);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@w{i}", chunk[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var e = LiveEntryOf(reader);
                found.Add(new
                {
                    registrationId = Ids.ToText(e.Registration), seatId = Ids.ToText(e.Seat), roleId = e.Role is { } r ? Ids.ToText(r) : null, letIn = e.LetIn,
                    version = e.Version, askedVersion = e.AskedVersion, agreed = e.AgreedVersion is not null, named = reader.GetInt32(8) == 1, @group = e.Group is not null,
                    allowed = AllowedOf(docs, e.AgreedVersion, e.Comes)
                });
            }
        }
        return found;
    }
}
