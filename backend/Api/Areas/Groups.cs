using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// EINE GRUPPE IN EINEM ZUG — Bereich, Art, Rollen, Halter, Zugänge, Namen, Links, Kalender, Rozmowy und das Dokument
/// der Wspólnota: eine Anfrage, EINE Transaktion, alles oder nichts.
///
/// <para>
/// <b>Jedes Stück ist genau der Körper seines Endpunkts</b> und wird genau so geprüft, mit denselben Antworten
/// (<see cref="Area"/> anlegen und Zugang geben, <see cref="Profiles"/>, <see cref="Roles"/> anlegen, Halter, Links,
/// <see cref="Chat"/> Namen und Rozmowy, <see cref="Calendar"/>, das Dokument). Was die Gruppe selbst anlegt, gilt
/// dabei als schon da: öffentliche Schlüssel, Kanten und Zertifikate kommen aus der Anfrage. Erst wenn alles stimmt,
/// wird geschrieben — und geht dabei etwas schief, bleibt nichts stehen.
/// </para>
///
/// <para>
/// <b>Die Stücke berühren nur, was die Gruppe anlegt:</b> den neuen Bereich und die neuen Rollen. Der Browser macht
/// weiter alle Schlüssel, Siegel und Unterschriften; der Dienst prüft und legt ab. Alle Kennungen kommen aus dem
/// Browser — auch die eines Kalenders, die sonst der Dienst würfelt: Rozmowa und Dokument nennen ihn nicht, aber der
/// Browser soll vor dem Absenden wissen, was entsteht.
/// </para>
/// </summary>
public static class Groups
{
    private const int MaxRoles = 64;
    private const int MaxHolders = 64;
    private const int MaxGrants = 64;
    private const int MaxNames = 64;
    private const int MaxInvites = 32;
    private const int MaxCalendars = 8;
    private const int MaxChats = 8;
    private const int MaxParts = 4;

    public static void Map(WebApplication app) => app.MapPost("/workspace/groups", CreateAsync);

    /// <summary>Ein Halter: <see cref="Roles.HolderRequest"/> und die Rolle, die er hält (beim Endpunkt im Pfad).</summary>
    public sealed record HolderItem(
        string RoleId, string HolderRoleId, string GrantSealedBlob, Roles.EdgeProof Edge, string? EdgeKind = null,
        string? SignGrantSealedBlob = null, Roles.RoleActProof? Act = null)
    {
        internal Roles.HolderRequest ToRequest() => new(HolderRoleId, GrantSealedBlob, Edge, EdgeKind, SignGrantSealedBlob, Act);
    }

    /// <summary>Ein Kalender: <see cref="Calendar.CreateRequest"/> und seine Kennung aus dem Browser.</summary>
    public sealed record CalendarItem(
        string CalendarId, string AreaId, string Title, string? TimeZone, bool? Create = null,
        string? Description = null, string? ItemKind = null, string? VisibilityAreaId = null,
        int? DurationMinutes = null, Calendar.BookingRules? Booking = null)
    {
        internal Calendar.CreateRequest ToRequest() =>
            new(AreaId, Title, TimeZone, Create, Description, ItemKind, VisibilityAreaId, DurationMinutes, Booking);
    }

    /// <summary>
    /// 0170 — a protected part of the new group: a group of its own below it, with its grants, its intake (sealed for one role that leads it,
    /// and one more envelope for each other role that shall open the answers) and its small document. Everything is checked with the functions
    /// of the endpoints, as the rest is.
    /// </summary>
    public sealed record PartItem(
        string Part,
        global::Api.Area.CreateRequest? Area,
        IReadOnlyList<global::Api.Area.GrantRequest>? Grants,
        PartIntake? Intake,
        global::Api.Area.SetupRequest? Setup = null);

    public sealed record PartIntake(string PublicKey, string PrivateSealed, string SealedForRoleId, IReadOnlyList<PartHolder>? Holders = null);

    public sealed record PartHolder(string RoleId, string PrivateSealed);

    /// <summary>Die Rozmowy sind <see cref="Chat.CreateRequest"/> selbst — ihre Kennung kam schon immer aus dem Browser.</summary>
    public sealed record CreateRequest(
        global::Api.Area.CreateRequest? Area,
        string? Kind = null,
        IReadOnlyList<global::Api.Roles.CreateRequest>? Roles = null,
        IReadOnlyList<HolderItem>? Holders = null,
        IReadOnlyList<global::Api.Area.GrantRequest>? Grants = null,
        IReadOnlyList<Chat.NameRequest>? Names = null,
        IReadOnlyList<global::Api.Roles.InviteRequest>? Invites = null,
        IReadOnlyList<CalendarItem>? Calendars = null,
        IReadOnlyList<Chat.CreateRequest>? Chats = null,
        global::Api.Area.SetupRequest? Setup = null,
        IReadOnlyList<PartItem>? Parts = null);

    internal readonly record struct No(int Status, string Error);

    private static No Bad(string error) => new(StatusCodes.Status400BadRequest, error);

    private const string AreaTaken = "Taka grupa już istnieje.";
    private const string GrantTaken = "Ta rola ma już ten klucz.";

    /* -- Der Endpunkt ------------------------------------------------------- */

    private static async Task CreateAsync(HttpContext ctx, Db db, CreateRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var ct = ctx.RequestAborted;
        var now = DateTimeOffset.UtcNow;
        await using var connection = await db.OpenAsync(ct);

        /* Erst alles prüfen — gelesen wird ausserhalb der Transaktion, geschrieben wird noch nichts. */
        var plan = new Plan();
        if (await CheckAsync(connection, who.Value.AccountId, body, plan, now, ct) is { } no)
        {
            await Fail(ctx, no.Status, no.Error);
            return;
        }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        string? taken;
        try
        {
            taken = await WriteAsync(connection, tx, plan, who.Value.AccountId, now, ct);
        }
        catch
        {
            await tx.RollbackAsync(CancellationToken.None);
            throw;
        }

        if (taken is not null)
        {
            await tx.RollbackAsync(ct);
            await Fail(ctx, StatusCodes.Status409Conflict, taken);
            return;
        }

        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(plan.AreaId),
            roleIds = plan.RoleSteps.Select(r => Ids.ToText(r.Id)),
            inviteIds = plan.InviteSteps.Select(i => Ids.ToText(i.Id)),
            calendarIds = plan.CalendarSteps.Select(c => Ids.ToText(c.Id)),
            chatIds = plan.ChatSteps.Select(c => Ids.ToText(c.Id)),
            /* 0170: a service that does not know the parts leaves this out, and then the browser says that they are missing. */
            partIds = plan.PartSteps.Select(p => Ids.ToText(p.AreaId))
        });
    }

    /* -- Was geprüft ist ---------------------------------------------------- */

    private sealed class Plan
    {
        public Guid AreaId;
        public Guid IssuerId;
        public Guid Person;
        public Guid? ParentId;
        public string Name = string.Empty;
        public byte[] Wrapped = [];
        public byte[] IssuerKey = [];
        public List<(CertificateRecord Record, byte[] Signature)> AreaCertificates = [];
        public string? Kind;

        /* Der Graph von vorher und was die Gruppe hinzufügt — so sehen die Prüfungen ihn. */
        public List<Roles.RoleRow> AllRoles = [];
        public List<Roles.EdgeRow> AllEdges = [];
        public HashSet<Guid> Reachable = [];
        public readonly HashSet<Guid> Fresh = [];
        public List<(Guid Role, Guid By)> LinkCreators = [];

        /* Alle Zertifikate des neuen Bereichs: die des Anlegens und die der Zugänge. */
        public readonly List<(CertificateRecord Record, byte[] Signature)> Certificates = [];

        public readonly List<(Guid Id, string Kind, Guid Holder, Guid Edge, DateTimeOffset At, Roles.CreateRequest Body)> RoleSteps = [];
        public readonly List<(Guid Id, Guid Holder, Guid Edge, string EdgeKind, DateTimeOffset At, Roles.HolderRequest Body, Roles.VerifiedAct Act)> HolderSteps = [];
        public readonly List<(Guid Subject, byte[] Wrapped, CertificateRecord Record, byte[] Signature)> GrantSteps = [];
        public readonly List<(Guid Role, byte[] Name, int Epoch, Guid By)> NameSteps = [];
        public readonly List<(Guid Id, Guid Role, Guid Creator, Roles.InviteRequest Body, Roles.VerifiedAct Act)> InviteSteps = [];
        public readonly List<(Guid Id, string Title, string Zone,
            (string? Description, string? Kind, Guid? Visibility, bool VisibilityGiven, int? Duration)? Rules,
            (Calendar.BookingRules Rules, string Mode, string Approval, Guid? Audience)? Booking)> CalendarSteps = [];
        public readonly List<(Guid Id, string Kind, string Policy, string? Pair, Guid AsRole, Guid? Seat)> ChatSteps = [];
        public (int Epoch, byte[] Blob, Guid? Role)? Setup;
        public readonly List<PartStep> PartSteps = [];

        public ILookup<Guid, Guid> Creators() => LinkCreators.ToLookup(p => p.Role, p => p.By);

        /// <summary>Wie <c>Chat.HoldingAsync</c> — über die Zertifikate, die der neue Bereich mit der Gruppe bekommt.</summary>
        public List<Guid> Holding(IEnumerable<Guid> roles, string[] capabilities) =>
            roles.Distinct()
                 .Where(r => Certificates.Any(c => c.Record.SubjectRoleId == r && capabilities.Contains(Capabilities.ToText(c.Record.Capability))))
                 .ToList();

        /// <summary>Wie <c>Area.MayAsync</c> für den neuen Bereich: decken meine Rollen dort die Stufe?</summary>
        public bool May(Capability needed) =>
            Capabilities.CoversAny(
                Certificates.Where(c => Reachable.Contains(c.Record.SubjectRoleId)).Select(c => c.Record.Capability), needed);
    }

    private static async Task<No?> CheckAsync(
        SqlConnection connection, Guid accountId, CreateRequest body, Plan plan, DateTimeOffset now, CancellationToken ct)
    {
        if (Limits(body) is { } over) return over;
        if (await CheckAreaAsync(connection, accountId, body, plan, now, ct) is { } area) return area;

        if (body.Kind is not null)
        {
            var kind = body.Kind.Trim();
            if (!Profiles.Kinds.Contains(kind)) return Bad(Profiles.KindError);
            plan.Kind = kind;
        }

        var person = await Roles.PersonRoleAsync(connection, null, accountId, ct);
        if (person is null) return new No(StatusCodes.Status403Forbidden, "Nie masz jeszcze roli osobistej.");
        plan.Person = person.Value;

        var (roles, edges) = await Roles.GraphAsync(connection, null, ct);
        plan.AllRoles = roles;
        plan.AllEdges = edges;
        plan.Reachable = RoleGraph.Reachable(plan.Person, Roles.Held(edges));
        plan.LinkCreators = [.. (await Roles.LinkCreatorsAsync(connection, null, ct)).SelectMany(g => g.Select(by => (g.Key, by)))];

        return CheckRoles(body, plan)
            ?? CheckHolders(body, plan, now)
            ?? CheckGrants(body, plan, now)
            ?? await CheckNamesAsync(body, plan)
            ?? CheckInvites(body, plan, now)
            ?? await CheckCalendarsAsync(connection, accountId, body, plan, ct)
            ?? await CheckChatsAsync(connection, body, plan, ct)
            ?? await CheckSetupAsync(connection, body, plan, ct)
            ?? await CheckPartsAsync(connection, body, plan, now, ct);
    }

    private static No? Limits(CreateRequest body) =>
        Over(body.Roles, MaxRoles, "roles") ?? Over(body.Holders, MaxHolders, "holders") ?? Over(body.Grants, MaxGrants, "grants")
        ?? Over(body.Names, MaxNames, "names") ?? Over(body.Invites, MaxInvites, "invites")
        ?? Over(body.Calendars, MaxCalendars, "calendars") ?? Over(body.Chats, MaxChats, "chats") ?? Over(body.Parts, MaxParts, "parts");

    private static No? Over<T>(IReadOnlyList<T>? list, int max, string name) =>
        list is null ? null
        : list.Count > max ? Bad($"Za dużo naraz: „{name}” najwyżej {max}.")
        : list.Any(x => x is null) ? Bad($"Pusty element w „{name}”.")
        : null;

    /// <summary>Eine Kennung aus dem Browser, wie sie in den Etiketten steht: klein geschrieben, mit Strichen.</summary>
    private static bool TryNewId(string? text, out Guid id) =>
        Guid.TryParse(text, out id) && id != Guid.Empty && Ids.ToText(id) == text;

    /// <summary>Freiwillige Felder: fehlen dürfen sie, unlesbar sein nicht (sonst fiele es erst beim Schreiben auf).</summary>
    private static string? Unreadable(params (string? Value, string Name)[] fields)
    {
        foreach (var (value, name) in fields)
        {
            if (value is null) continue;
            try { Base64Url.Decode(value); }
            catch (FormatException) { return $"Nieczytelne pole „{name}”."; }
        }
        return null;
    }

    /* -- Die Stücke, je wie ihr Endpunkt ------------------------------------ */

    /// <summary>Wie <c>Area.CreateAsync</c>.</summary>
    private static async Task<No?> CheckAreaAsync(
        SqlConnection connection, Guid accountId, CreateRequest body, Plan plan, DateTimeOffset now, CancellationToken ct)
    {
        if (body.Area is null) return Bad("Brakuje danych nowej grupy.");

        /* „Tylko ja" (0054) legt die Oberfläche allein an — eine Gruppe ist es nie. */
        if (body.Area.Personal == true) return Bad("Grupa osób nie może być prywatna.");

        var wrong = Area.ReadCreate(body.Area, out plan.Name, out plan.AreaId, out plan.IssuerId, out plan.ParentId, out plan.Wrapped);
        if (wrong is not null) return Bad(wrong);

        var (status, refused, issuer) = await Area.CreatorAsync(connection, accountId, plan.IssuerId, plan.ParentId, ct);
        if (refused is not null) return new No(status, refused);
        plan.IssuerKey = issuer!;

        var unproven = Area.CheckProofs(body.Area.Certificates, plan.AreaId, plan.IssuerId, plan.IssuerKey, now, out var records);
        if (unproven is not null) return Bad(unproven);

        plan.AreaCertificates = records;
        plan.Certificates.AddRange(records);
        return null;
    }

    /// <summary>Wie <c>Roles.CreateAsync</c> — der Halter ist die Rolle, die den Bereich anlegt, oder eine neue davor.</summary>
    private static No? CheckRoles(CreateRequest body, Plan plan)
    {
        foreach (var item in body.Roles ?? [])
        {
            var wrong = Roles.ReadCreate(item, out var roleId, out var holderId, out var edgeId, out var kind, out var createdAt)
                ?? Unreadable((item.DisplayNameSealed, "displayNameSealed"), (item.SignGrantSealedBlob, "signGrantSealedBlob"));
            if (wrong is not null) return Bad(wrong);

            if (holderId != plan.IssuerId && !plan.Fresh.Contains(holderId))
                return Bad("Rolę w grupie prowadzi rola, która zakłada tę grupę, albo rola z tej samej grupy.");

            var holder = plan.AllRoles.FirstOrDefault(r => r.Id == holderId);
            if (holder is null || !plan.Reachable.Contains(holderId))
                return new No(StatusCodes.Status403Forbidden, Roles.NotYours);

            if (plan.AllRoles.Any(r => r.Id == roleId)) return new No(StatusCodes.Status409Conflict, Roles.RoleExists);

            /* Das Konto hält nur Personen (0040) — es hält hier nichts: der Anleger ist nie das Konto (Area.CreatorAsync). */

            if (!Roles.VerifyEdge(holder.SignPublic, edgeId, holderId, roleId, holderId, createdAt,
                    Base64Url.Decode(item.Edge.Signature), Roles.HoldsEdge))
                return Bad(Roles.EdgeUnsigned);

            plan.AllRoles.Add(new Roles.RoleRow(roleId, kind, null, Base64Url.Decode(item.WrapPublicKey),
                Base64Url.Decode(item.SignPublicKey), null, null, createdAt, item.SignGrantSealedBlob is null ? (byte)0 : (byte)1));
            plan.AllEdges.Add(new Roles.EdgeRow(edgeId, holderId, roleId, holderId, Roles.HoldsEdge, createdAt, null));
            plan.Reachable.Add(roleId);
            plan.Fresh.Add(roleId);
            plan.RoleSteps.Add((roleId, kind, holderId, edgeId, createdAt, item));
        }
        return null;
    }

    /// <summary>Wie <c>Roles.AddHolderAsync</c> — beide Rollen sind neu.</summary>
    private static No? CheckHolders(CreateRequest body, Plan plan, DateTimeOffset now)
    {
        foreach (var item in body.Holders ?? [])
        {
            if (!Guid.TryParse(item.RoleId, out var id)) return Bad("Nieczytelny identyfikator.");

            var request = item.ToRequest();
            var wrong = Roles.ReadHolder(request, out var holderId, out var edgeId, out var edgeKind, out var createdAt)
                ?? Unreadable((request.SignGrantSealedBlob, "signGrantSealedBlob"));
            if (wrong is not null) return Bad(wrong);

            if (!plan.Fresh.Contains(id) || !plan.Fresh.Contains(holderId))
                return Bad("W grupie obie role — trzymana i trzymająca — powstają w tej samej grupie.");

            var holder = plan.AllRoles.FirstOrDefault(r => r.Id == holderId);
            if (holder is null || !plan.Reachable.Contains(holderId) || !plan.Reachable.Contains(id))
                return new No(StatusCodes.Status403Forbidden, Roles.NotYours);

            /*
             * Konto (0040) und „Tylko ja" (2026-12-25) treffen neue Rollen nicht: keine ist ein Konto, und was sie
             * erreichen, legt nur die Gruppe an — darunter ist kein eigener Bereich.
             */

            var links = Roles.Held(plan.AllEdges);
            var bad = Roles.CheckNewEdge(plan.AllEdges, links, holder, id, edgeId, edgeKind, createdAt, request.Edge.Signature, out var status);
            if (bad is not null) return new No(status, bad);

            var unsigned = Roles.CheckSignedAct(request.Act, "add-holder", id, Roles.ActSubject.Add(holderId, edgeKind, edgeId), now,
                plan.Person, Roles.SignersOf(id, plan.Creators(), links), plan.Reachable, plan.AllRoles, out status, out var act);
            if (unsigned is not null) return new No(status, unsigned);

            plan.AllEdges.Add(new Roles.EdgeRow(edgeId, holderId, id, holderId, edgeKind, createdAt, null));
            plan.HolderSteps.Add((id, holderId, edgeId, edgeKind, createdAt, request, act!));
        }
        return null;
    }

    /// <summary>Wie <c>Area.GrantAsync</c> — im Namen der Rolle, die anlegt, für neue Rollen, in Epoche 1.</summary>
    private static No? CheckGrants(CreateRequest body, Plan plan, DateTimeOffset now)
    {
        foreach (var item in body.Grants ?? [])
        {
            var wrong = Area.ReadGrant(item, out var subjectId, out var issuerId, out var certificateId, out var capability,
                out var wrapped, out var signature);
            if (wrong is not null) return Bad(wrong);

            if (issuerId != plan.IssuerId) return new No(StatusCodes.Status403Forbidden, "W imieniu tej roli nic nie wystawisz.");

            /* Auch kein Konto (0040): neue Rollen sind keins. */
            if (!plan.Fresh.Contains(subjectId)) return Bad("Klucz grupy dostaje tylko rola z tej samej grupy.");

            // DARF: ohne `certify` lässt hier niemand jemanden herein — auch was eben hereinkam, zählt.
            if (!plan.May(Capability.Certify)) return new No(StatusCodes.Status403Forbidden, "Tu nikogo nie wpuszczasz.");
            if (!Area.MayGiveAsync(capability, needed => Task.FromResult(plan.May(needed))).Result) return new No(StatusCodes.Status403Forbidden, Area.GivesTooMuch);

            /* „Tylko ja" ist eine Gruppe nie (CheckAreaAsync). Ein neuer Bereich hat nur die erste Epoche. */
            if (item.Epoch != 1) return Bad("Nowa grupa ma tylko epokę 1.");

            var unproven = Area.CheckGrantCertificate(item, plan.AreaId, subjectId, issuerId, certificateId, capability,
                plan.IssuerKey, signature, now, out var record);
            if (unproven is not null) return Bad(unproven);

            /* ux_key_grant_one und die Kennung des Zertifikats — dort fiele es sonst erst beim Schreiben auf. */
            if (plan.GrantSteps.Any(g => g.Subject == subjectId) || plan.Certificates.Any(c => c.Record.Id == certificateId))
                return new No(StatusCodes.Status409Conflict, GrantTaken);

            plan.Certificates.Add((record!, signature));
            plan.GrantSteps.Add((subjectId, wrapped, record!, signature));
        }
        return null;
    }

    /// <summary>Wie <c>Chat.NameAsync</c> — im neuen Bereich.</summary>
    private static async Task<No?> CheckNamesAsync(CreateRequest body, Plan plan)
    {
        foreach (var item in body.Names ?? [])
        {
            var wrong = Chat.ReadName(item, out var roleId, out var byRole, out var name);
            if (wrong is not null) return Bad(wrong);

            if (!plan.Reachable.Contains(byRole)) return new No(StatusCodes.Status403Forbidden, Chat.NameNotMine);

            /* 0095 — wer über eine Rolle hereinkommt, steht auch im Bereich: über die Kanten von vorher und die neuen. */
            var reach = RoleGraph.Reachable(roleId, Roles.Held(plan.AllEdges)).ToList();
            var refused = await Chat.MayNameAsync(roleId, byRole, reach, (roles, caps) => Task.FromResult(plan.Holding(roles, caps)));
            if (refused is { } no) return new No(no.Status, no.Error);

            plan.NameSteps.Add((roleId, name, item.Epoch, byRole));
        }
        return null;
    }

    /// <summary>Wie <c>Roles.CreateInviteAsync</c> — nur aus einer neuen Rolle.</summary>
    private static No? CheckInvites(CreateRequest body, Plan plan, DateTimeOffset now)
    {
        foreach (var item in body.Invites ?? [])
        {
            var wrong = Roles.CheckInvite(item);
            if (wrong is not null) return Bad(wrong);

            var id = Guid.Parse(item.InvitationId!);
            var roleId = Guid.Parse(item.RoleId!);
            if (!plan.Fresh.Contains(roleId)) return Bad("Link w grupie daje tylko rolę z tej samej grupy.");
            if (!plan.Reachable.Contains(roleId)) return new No(StatusCodes.Status403Forbidden, Roles.InviteNotLed);

            /* „Tylko ja" (2026-12-25): eine neue Rolle erreicht nur, was die Gruppe anlegt. */

            var unsigned = Roles.CheckSignedAct(item.Act, "make-link", roleId, Roles.ActSubject.Invite(id), now, plan.Person,
                Roles.SignersOf(roleId, plan.Creators(), Roles.Held(plan.AllEdges)), plan.Reachable, plan.AllRoles,
                out var status, out var act);
            if (unsigned is not null) return new No(status, unsigned);

            /* Doppelte Kennung oder doppelter Link: ux_invitation_token beim Schreiben, wie beim Endpunkt. */
            var creator = Roles.CreatorOf(roleId, plan.AllEdges, plan.Reachable, plan.Person);
            plan.LinkCreators.Add((roleId, creator));
            plan.InviteSteps.Add((id, roleId, creator, item, act!));
        }
        return null;
    }

    /// <summary>Wie <c>Calendar.CreateAsync</c> — im neuen Bereich, mit der Kennung aus dem Browser.</summary>
    private static async Task<No?> CheckCalendarsAsync(
        SqlConnection connection, Guid accountId, CreateRequest body, Plan plan, CancellationToken ct)
    {
        foreach (var item in body.Calendars ?? [])
        {
            if (!TryNewId(item.CalendarId, out var id)) return Bad("Nieczytelny identyfikator kalendarza.");

            var request = item.ToRequest();
            var wrong = Calendar.ReadCalendar(request, out var title, out var areaId, out var zone);
            if (wrong is not null) return Bad(wrong);

            if (areaId != plan.AreaId) return Bad("Kalendarz zakładany z grupą musi należeć do tej nowej grupy.");
            if (!plan.May(Capability.Write)) return new No(StatusCodes.Status404NotFound, "Takiej grupy nie ma.");

            if (request.Create != true)
            {
                /* 0054 — den Terminarz gibt es einmal; der Endpunkt gäbe den ersten zurück, statt einen zweiten anzulegen. */
                if (plan.CalendarSteps.Count > 0) return new No(StatusCodes.Status409Conflict, "Terminarz tej grupy jest już zakładany.");
                plan.CalendarSteps.Add((id, title, zone, null, null));
                continue;
            }

            var unruled = Calendar.CheckRules(request.Description, request.ItemKind, request.VisibilityAreaId, request.DurationMinutes,
                out var rules);
            if (unruled is not null) return Bad(unruled);

            if (rules.Visibility is { } v
                && !(v == plan.AreaId ? plan.May(Capability.Write) : await Area.MayAsync(connection, accountId, v, Capability.Write, ct)))
                return new No(StatusCodes.Status403Forbidden, Calendar.VisibilityNotWritable);

            (Calendar.BookingRules, string, string, Guid?)? booking = null;
            if (request.Booking is not null)
            {
                var unbooked = Calendar.CheckBooking(request.Booking, out var mode, out var approval, out var audience);
                if (unbooked is not null) return Bad(unbooked);
                booking = (request.Booking, mode, approval, audience);
            }

            plan.CalendarSteps.Add((id, title, zone, rules, booking));
        }
        return null;
    }

    /// <summary>Wie <c>Chat.CreateAsync</c> — im neuen Bereich.</summary>
    private static async Task<No?> CheckChatsAsync(SqlConnection connection, CreateRequest body, Plan plan, CancellationToken ct)
    {
        foreach (var item in body.Chats ?? [])
        {
            if (!TryNewId(item.ChatId, out _)) return Bad("Nieczytelny identyfikator rozmowy.");

            var wrong = Chat.ReadChat(item, out var chatId, out var areaId, out var asRole, out var policy);
            if (wrong is not null) return Bad(wrong);

            if (areaId != plan.AreaId) return Bad("Rozmowa zakładana z grupą musi należeć do tej nowej grupy.");

            var kind = item.Kind;
            if (!plan.Reachable.Contains(asRole)) return new No(StatusCodes.Status403Forbidden, Chat.ChatNotMine);
            if (!plan.Holding([asRole], Chat.NeededFor(kind)).Contains(asRole))
                return new No(StatusCodes.Status403Forbidden, Chat.NotHolding(kind));

            /* 0129 — der neue Bereich hat noch keinen Datensatz: es gilt der nächste oben (Controllers.OfAreaAsync). */
            if (ChatRules.RequiresController(kind)
                && (plan.ParentId is not { } parent || await Controllers.OfAreaAsync(connection, parent, ct) is null))
                return new No(StatusCodes.Status409Conflict, Controllers.Nobody);

            /* 0062 — Notatki liegen im eigenen Bereich, und das ist eine Gruppe nie. */
            if (kind == "self") return Bad(Chat.SelfOnlyOwn);

            if (kind == "channel" && plan.ChatSteps.Any(c => c.Kind is "group" or "direct" or "self"))
                return new No(StatusCodes.Status409Conflict, Chat.ChannelBesideOwn);

            Guid? seatId = null;
            if (kind == "seat")
            {
                if (!Guid.TryParse(item.SeatId, out var wanted)) return Bad(Chat.NoSeat);
                if (!await Audience.MayMeetAsync(connection, wanted, plan.AreaId, ct)) return new No(StatusCodes.Status404NotFound, Chat.SeatNotMet);
                if (plan.ChatSteps.Any(c => c.Seat == wanted)) return new No(StatusCodes.Status409Conflict, Chat.ChatExists);
                seatId = wanted;
            }

            string? pair = null;
            if (kind == "direct")
            {
                if (!Guid.TryParse(item.WithRoleId, out var with) || with == asRole) return Bad(Chat.DirectNeedsTwo);
                if (!plan.Holding([with], Chat.NeededFor("area")).Contains(with))
                    return new No(StatusCodes.Status409Conflict, Chat.DirectNotInArea);

                pair = Chat.PairOf(asRole, with);
                if (plan.ChatSteps.Any(c => c.Pair == pair) || await PairTakenAsync(connection, pair, ct))
                    return new No(StatusCodes.Status409Conflict, Chat.ChatExists);
            }

            /* Ein Bereich, eine Rozmowa und ein Kanał (uq_chat_area, uq_chat_channel) — auch innerhalb der Gruppe. */
            if (seatId is null && plan.ChatSteps.Any(c => c.Seat is null && (c.Kind == "channel") == (kind == "channel")))
                return new No(StatusCodes.Status409Conflict, kind == "channel" ? Chat.AreaHasChannel : Chat.AreaHasChat);

            plan.ChatSteps.Add((chatId, kind, policy, pair, asRole, seatId));
        }
        return null;
    }

    private static async Task<bool> PairTakenAsync(SqlConnection connection, string pair, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT id FROM app.chat WHERE pair_key = @pair;", connection);
        cmd.Parameters.AddWithValue("@pair", pair);
        return await cmd.ExecuteScalarAsync(ct) is Guid;
    }

    /// <summary>Wie <c>Area.SetSetupAsync</c> — der neue Bereich hat noch keine Fassung.</summary>
    private static async Task<No?> CheckSetupAsync(SqlConnection connection, CreateRequest body, Plan plan, CancellationToken ct)
    {
        if (body.Setup is null) return null;

        if (Area.ReadSetup(body.Setup, out var blob, out var roleId) is { } wrong) return new No(wrong.Status, wrong.Error);
        if (!plan.May(Capability.Admin)) return new No(StatusCodes.Status403Forbidden, Area.SetupNotAdmin);
        if (!await Area.SetupTablesAsync(connection, ct)) return new No(StatusCodes.Status503ServiceUnavailable, Area.NoSetupTables);
        if (body.Setup.KeepPrevious == true && !await Area.SetupKeepsAsync(connection, null, ct))
            return new No(StatusCodes.Status503ServiceUnavailable, Area.NoKeptColumn);
        if ((body.Setup.Version ?? 0) != 0) return new No(StatusCodes.Status409Conflict, Area.SetupConflict);

        plan.Setup = (body.Setup.Epoch, blob, roleId);
        return null;
    }

    /* -- 0170: the protected parts ------------------------------------------ */

    /// <summary>One part, checked and ready to be written.</summary>
    internal sealed record PartStep(
        Guid AreaId, string Part, string Name, byte[] Wrapped, List<(CertificateRecord Record, byte[] Signature)> Certificates,
        List<(Guid Subject, byte[] Wrapped, CertificateRecord Record, byte[] Signature)> Grants,
        byte[] IntakePublic, byte[] IntakePrivate, Guid IntakeRole, List<(Guid Role, byte[] Private)> IntakeHolders,
        (int Epoch, byte[] Blob, Guid? Role)? Setup);

    private static async Task<No?> CheckPartsAsync(
        SqlConnection connection, CreateRequest body, Plan plan, DateTimeOffset now, CancellationToken ct)
    {
        if (body.Parts is not { Count: > 0 } parts) return null;
        if (!Entry.Live || !await Schema.EntriesAsync(connection, ct))
            return new No(StatusCodes.Status503ServiceUnavailable, "Grupy z chronionymi częściami jeszcze nie działają.");

        /* A class asks what it asks today: no description, no parts. */
        if (plan.Kind == "class") return new No(StatusCodes.Status409Conflict, "Klasa nie ma chronionych części.");
        if (parts.All(p => p.Part != Entry.Person)) return Bad("Chroniona część z danymi osób jest zawsze.");
        if (!await Area.SetupTablesAsync(connection, ct)) return new No(StatusCodes.Status503ServiceUnavailable, Area.NoSetupTables);

        foreach (var item in parts)
        {
            if (item.Part != Entry.Extra && plan.PartSteps.Any(p => p.Part == item.Part)) return Bad("Ta sama część grupy występuje dwa razy.");

            /* The person part is for whoever leads the group, the leaders' part for whoever may change something in it. */
            bool Fits(Guid role) => item.Part switch
            {
                Entry.Person => plan.Holding([role], ["admin"]).Count > 0,
                Entry.Leaders => plan.Holding([role], Audience.Writers).Count > 0,
                _ => true
            };
            var wrong = CheckPart(item, plan.AreaId, plan.IssuerId, plan.IssuerKey, role => plan.Fresh.Contains(role) && Fits(role), now, out var step);
            if (wrong is not null) return wrong;

            var ids = step!.Certificates.Concat(step.Grants.Select(g => (g.Record, g.Signature))).Select(c => c.Record.Id).ToList();
            var taken = plan.Certificates.Select(c => c.Record.Id)
                .Concat(plan.PartSteps.SelectMany(p => p.Certificates.Select(c => c.Record.Id).Concat(p.Grants.Select(g => g.Record.Id)))).ToHashSet();
            if (ids.Any(taken.Contains) || ids.Distinct().Count() != ids.Count) return new No(StatusCodes.Status409Conflict, GrantTaken);
            if (step.AreaId == plan.AreaId || plan.PartSteps.Any(p => p.AreaId == step.AreaId)) return new No(StatusCodes.Status409Conflict, AreaTaken);
            plan.PartSteps.Add(step);
        }
        return null;
    }

    /// <summary>
    /// One part of a group — as <c>Area.CreateAsync</c>, <c>Area.GrantAsync</c>, <c>Intake</c> and <c>Area.SetSetupAsync</c> check their
    /// bodies. <paramref name="mayRead"/>: may this role get the key of this part?
    /// </summary>
    internal static No? CheckPart(
        PartItem item, Guid groupId, Guid issuerId, byte[] issuerKey, Func<Guid, bool> mayRead, DateTimeOffset now, out PartStep? step)
    {
        step = null;
        if (!Entry.PartKinds.Contains(item.Part)) return Bad("Nieznana część grupy.");
        if (item.Area is null) return Bad("Brakuje danych nowej grupy.");
        if (item.Area.Personal == true) return Bad("Grupa osób nie może być prywatna.");

        var wrong = Area.ReadCreate(item.Area, out var name, out var areaId, out var roleId, out var parentId, out var wrapped);
        if (wrong is not null) return Bad(wrong);
        if (!TryNewId(item.Area.AreaId, out _)) return Bad("Nieczytelny identyfikator.");
        if (parentId != groupId) return Bad("Chroniona część leży w grupie, do której należy.");
        if (roleId != issuerId) return new No(StatusCodes.Status403Forbidden, "W imieniu tej roli nic nie wystawisz.");

        var unproven = Area.CheckProofs(item.Area.Certificates, areaId, issuerId, issuerKey, now, out var certificates);
        if (unproven is not null) return Bad(unproven);

        if (Over(item.Grants, MaxGrants, "grants") is { } over) return over;
        var grants = new List<(Guid Subject, byte[] Wrapped, CertificateRecord Record, byte[] Signature)>();
        foreach (var grant in item.Grants ?? [])
        {
            wrong = Area.ReadGrant(grant, out var subjectId, out var by, out var certificateId, out var capability, out var key, out var signature);
            if (wrong is not null) return Bad(wrong);
            if (by != issuerId) return new No(StatusCodes.Status403Forbidden, "W imieniu tej roli nic nie wystawisz.");
            if (subjectId == issuerId || !mayRead(subjectId)) return Bad("Ta rola nie czyta tej części grupy.");
            if (grant.Epoch != 1) return Bad("Nowa grupa ma tylko epokę 1.");
            unproven = Area.CheckGrantCertificate(grant, areaId, subjectId, by, certificateId, capability, issuerKey, signature, now, out var record);
            if (unproven is not null) return Bad(unproven);
            if (!Area.MayGiveAsync(capability, needed => Task.FromResult(Capabilities.CoversAny(certificates.Select(c => c.Record.Capability), needed))).Result)
                return new No(StatusCodes.Status403Forbidden, Area.GivesTooMuch);
            if (grants.Any(g => g.Subject == subjectId)) return new No(StatusCodes.Status409Conflict, GrantTaken);
            grants.Add((subjectId, key, record!, signature));
        }

        /* Answers are sealed for the intake, so without one nobody could enter; and only whoever reads the part gets an envelope of it. */
        bool Reads(Guid role) => role == issuerId || grants.Any(g => g.Subject == role);
        if (item.Intake is null) return Bad("Chroniona część potrzebuje klucza przyjmowania.");
        byte[] publicKey;
        try { publicKey = Base64Url.Decode(item.Intake.PublicKey ?? string.Empty); }
        catch (FormatException) { return Bad("Nieczytelny klucz."); }
        if (publicKey.Length == 0 || Seat.Envelope(item.Intake.PrivateSealed) is not { } privateKey
            || !Guid.TryParse(item.Intake.SealedForRoleId, out var intakeRole)) return Bad("Nieczytelny klucz.");
        if (!Reads(intakeRole)) return Bad("Ta rola nie czyta tej części grupy.");

        if (Over(item.Intake.Holders, MaxGrants, "holders") is { } many) return many;
        var holders = new List<(Guid, byte[])>();
        foreach (var holder in item.Intake.Holders ?? [])
        {
            if (!Guid.TryParse(holder.RoleId, out var role) || Seat.Envelope(holder.PrivateSealed) is not { } envelope) return Bad("Nieczytelny klucz.");
            if (!Reads(role)) return Bad("Ta rola nie czyta tej części grupy.");
            if (role == intakeRole || holders.Any(h => h.Item1 == role)) return new No(StatusCodes.Status409Conflict, "Ta rola ma już klucz przyjmowania.");
            holders.Add((role, envelope));
        }

        (int, byte[], Guid?)? setup = null;
        if (item.Setup is not null)
        {
            if (Area.ReadSetup(item.Setup, out var blob, out var setupRole) is { } unread) return new No(unread.Status, unread.Error);
            if ((item.Setup.Version ?? 0) != 0) return new No(StatusCodes.Status409Conflict, Area.SetupConflict);
            setup = (item.Setup.Epoch, blob, setupRole);
        }

        step = new PartStep(areaId, item.Part, name, wrapped, certificates, grants, publicKey, privateKey, intakeRole, holders, setup);
        return null;
    }

    /// <summary>Write one checked part, in the caller's transaction. A unique column that is taken throws, as everywhere here.</summary>
    internal static async Task WritePartAsync(
        SqlConnection connection, SqlTransaction tx, PartStep part, Guid groupId, Guid issuerId, DateTimeOffset now, CancellationToken ct)
    {
        await Area.InsertAreaAsync(connection, tx, part.AreaId, part.Name, groupId, null, issuerId, part.Wrapped, part.Certificates, now, ct);
        await Entry.InsertPartAsync(connection, tx, part.AreaId, groupId, part.Part, now, ct);
        foreach (var g in part.Grants)
        {
            await Area.GrantKeyAsync(connection, tx, g.Subject, part.AreaId, 1, g.Wrapped, issuerId, now, ct);
            await Area.InsertCertificateAsync(connection, tx, g.Record, g.Signature, ct);
        }
        await Intake.InsertAsync(connection, tx, part.AreaId, part.IntakePublic, part.IntakePrivate, part.IntakeRole, now, ct);
        foreach (var (role, envelope) in part.IntakeHolders)
            await Seat.InsertIntakeHolderAsync(connection, tx, part.AreaId, role, envelope, issuerId, now, ct);
        if (part.Setup is { } s) await Area.WriteSetupAsync(connection, tx, part.AreaId, s.Epoch, s.Blob, 1, s.Role, now, ct);
    }

    /* -- Schreiben ---------------------------------------------------------- */

    /// <summary>
    /// Alles in der Reihenfolge der Endpunkte, in der Transaktion des Aufrufers. <c>null</c>: geschrieben; sonst die Antwort
    /// (409) des Endpunkts, an dessen Stück eine eindeutige Spalte anschlug — der Aufrufer rollt zurück.
    /// </summary>
    private static async Task<string?> WriteAsync(SqlConnection connection, SqlTransaction tx, Plan plan, Guid account, DateTimeOffset now, CancellationToken ct)
    {
        var conflict = AreaTaken;
        try
        {
            await Area.InsertAreaAsync(connection, tx, plan.AreaId, plan.Name, plan.ParentId, null, plan.IssuerId, plan.Wrapped,
                plan.AreaCertificates, now, ct);

            /* Wie Profiles.SetAsync für einen Bereich ohne Profil: nur die Art, das Archiv von selbst. */
            if (plan.Kind is not null)
            {
                await Profiles.WriteProfileAsync(connection, tx, plan.AreaId, plan.Kind, null, null, null, null, null, null, null,
                    null, null, "auto", plan.IssuerId, now, ct);
            }

            conflict = Roles.RoleExists;
            foreach (var r in plan.RoleSteps)
                await Roles.InsertCreatedAsync(connection, tx, r.Id, r.Kind, r.Holder, r.Edge, r.At, r.Body, ct);

            conflict = "Ta rola już to trzyma na tym stopniu.";
            foreach (var h in plan.HolderSteps)
            {
                /* §14.2 — die Handlung in die Kette der Rolle, vor der Änderung (Roles.ActAsync). */
                if (!await Roles.WriteActAsync(connection, tx, h.Act, h.Id, ct)) return Roles.ActRepeated;
                await Roles.InsertHolderAsync(connection, tx, h.Id, h.Holder, h.Edge, h.EdgeKind, h.At, h.Body, ct);
            }

            conflict = GrantTaken;
            foreach (var g in plan.GrantSteps)
            {
                await Area.GrantKeyAsync(connection, tx, g.Subject, plan.AreaId, 1, g.Wrapped, plan.IssuerId, now, ct);
                await Area.InsertCertificateAsync(connection, tx, g.Record, g.Signature, ct);
            }

            foreach (var n in plan.NameSteps)
                await Chat.WriteNameAsync(connection, tx, plan.AreaId, n.Role, n.Name, n.Epoch, n.By, now, ct);

            conflict = Roles.InviteExists;
            foreach (var i in plan.InviteSteps)
            {
                if (!await Roles.WriteActAsync(connection, tx, i.Act, i.Role, ct)) return Roles.ActRepeated;
                await Roles.InsertInviteAsync(connection, tx, i.Id, i.Role, i.Creator, i.Body, now, ct);
                if (i.Body.Capability == "admin" && !await Roles.LeadsAsync(connection, tx, i.Role, ct)) return Area.GivesTooMuch;

                /* 0170: in a group with protected parts whoever comes to take part reads the description first; whoever leads does not. */
                if (plan.PartSteps.Count > 0
                    && plan.Holding(RoleGraph.Reachable(i.Role, Roles.Held(plan.AllEdges)), Audience.Writers).Count == 0)
                    await Entry.LinkAsksAsync(connection, tx, i.Id, now, ct);
            }

            conflict = "Taki kalendarz już istnieje.";
            foreach (var c in plan.CalendarSteps)
            {
                await Calendar.InsertCalendarAsync(connection, tx, c.Id, plan.AreaId, c.Title, c.Zone, c.Rules, now, ct);

                /* „Niemand" legt beim neuen Kalender nichts an (Calendar.ApplyBookingAsync). */
                if (c.Booking is { } b && b.Mode != "none")
                    await Calendar.InsertBookingAsync(connection, tx, c.Id, plan.AreaId, c.Title, b.Rules, b.Mode, b.Approval, b.Audience, now, ct);
            }

            conflict = Chat.ChatExists;
            foreach (var c in plan.ChatSteps)
            {
                await Chat.InsertChatAsync(connection, tx, c.Id, plan.AreaId, c.Kind, c.Policy, c.Pair, c.AsRole, c.Seat, now, ct);
                /* 0170 — the same question as at POST /workspace/chats; the whole group is taken back, the middleware answers. */
                var standing = await ContactRules.CreatedAsync(connection, tx, c.Kind, c.Id, plan.AreaId, c.Pair, c.Seat, account, ct);
                if (standing.Any) throw new ContactRefused(standing.Verdict);
            }

            if (plan.Setup is { } s)
            {
                conflict = Area.SetupConflict;
                await Area.WriteSetupAsync(connection, tx, plan.AreaId, s.Epoch, s.Blob, 1, s.Role, now, ct);
            }

            conflict = AreaTaken;
            foreach (var part in plan.PartSteps)
                await WritePartAsync(connection, tx, part, plan.AreaId, plan.IssuerId, now, ct);
            if (plan.PartSteps.Count > 0) await Entry.InsertStateAsync(connection, tx, plan.AreaId, plan.IssuerId, now, ct);

            return null;
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            return conflict;
        }
    }

    private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
