using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 — ASKING TO BE LET INTO A GROUP, at the address of its entrance (<c>#/moje/{area}</c>).
///
/// <para>
/// <b>Nothing new is stored.</b> A request is a submission of an ordinary form of the group: a public form of this very
/// area, remembered under the import key <see cref="AskKey"/> (<c>app.area_import_key</c>) by whoever opened the asking.
/// The answers are sealed for the intake of the area as always; whoever leads the group opens them and lets the person in
/// with a certificate of their own (<c>Area.GrantAsync</c>). This file gives nobody a right.
/// </para>
///
/// <para>
/// <b>Not open is the same as not there.</b> A group that takes no requests, one whose form is closed or blocked, one
/// nobody answers for, and an id that belongs to nothing all get the same 404. An open one says how to ask and who is
/// responsible for the data — never the name of the group, nor which form it is.
/// </para>
/// </summary>
public static partial class Form
{
    /// <summary>Under which key the group remembers its form for asking.</summary>
    internal const string AskKey = "entrance-ask";

    /// <summary>So often one person may ask at one group altogether: a "no" has to stay one.</summary>
    internal const int MaxAsks = 5;

    /// <summary>So often one account may ask at one group, whatever number of persons it makes (a family has several).</summary>
    internal const int MaxAsksOfAccount = 20;

    /// <summary>A name and a message, sealed: larger is not one (the page allows 1000 characters).</summary>
    internal const int MaxAskValue = 8 * 1024;
    internal const int MaxAskKey = 2 * 1024;

    /// <summary>One request of an account after the other: two at the same moment would both find nothing waiting.</summary>
    private static readonly SemaphoreSlim[] AskGates = [.. Enumerable.Range(0, 32).Select(_ => new SemaphoreSlim(1, 1))];

    internal const string NoAsk = "Tu nie można poprosić o przyjęcie.";

    private static void MapAsk(WebApplication app)
    {
        app.MapGet("/area/{id:guid}/ask", AskAsync);
        app.MapPost("/area/{id:guid}/ask", SendAskAsync);
    }

    private sealed record AskForm(Guid Id, byte[] IntakeKey, List<FieldRow> Fields, Controllers.Info Controller);

    /// <summary>The form for asking, if it takes a request right now.</summary>
    private static async Task<AskForm?> AskFormAsync(SqlConnection connection, Guid area, CancellationToken ct)
    {
        /* 0170 — a described group is asked through its own questions (Entry.Enter.cs). */
        if (await Entry.DescribedAsync(connection, area, ct)) return null;

        Guid form;
        await using (var cmd = new SqlCommand("""
            SELECT m.id
            FROM app.area_import_key k
            JOIN app.module m ON m.id = k.ref_id AND m.area_id = k.area_id
            WHERE k.area_id = @area AND k.item_kind = N'form' AND k.item_key = @key
              AND m.kind = N'form' AND m.closed_at IS NULL AND m.audience = N'public' AND m.extends_id IS NULL
              AND NOT EXISTS (SELECT 1 FROM app.takedown t WHERE t.item_kind = N'form' AND t.item_id = m.id);
            """, connection))
        {
            cmd.Parameters.AddWithValue("@area", area);
            cmd.Parameters.AddWithValue("@key", AskKey);
            if (await cmd.ExecuteScalarAsync(ct) is not Guid found) return null;
            form = found;
        }

        var fields = await ReadFieldsAsync(connection, form, ct);
        if (!Askable(fields.Select(f => (f.Kind, f.IsRequired, f.AreaId)).ToList())) return null;

        var controller = await Controllers.OfAreaAsync(connection, area, ct);
        if (controller is null) return null;

        var key = await Intake.PublicKeyAsync(connection, fields[0].AreaId, ct);
        return key is null ? null : new AskForm(form, key, fields, controller);
    }

    /// <summary>
    /// The page for asking knows a name and a message and cannot read the labels (they are sealed for the group): a form
    /// that grew other questions it must have answered cannot be filled in there.
    /// </summary>
    internal static bool Askable(IReadOnlyList<(string Kind, bool Required, Guid Area)> fields) =>
        fields.Count(f => f.Kind == "line") == 1
        && fields.Where(f => f.Required).All(f => f.Kind == "line")
        && fields.Select(f => f.Area).Distinct().Count() == 1;

    /// <summary>What these persons have asked here: how many are waiting, how many were put aside.</summary>
    private static async Task<(int Waiting, int Closed)> AskedAsync(SqlConnection connection, Guid form, IReadOnlyList<Guid> persons, CancellationToken ct)
    {
        if (persons.Count == 0) return (0, 0);
        var names = string.Join(", ", persons.Select((_, i) => $"@p{i}"));
        await using var cmd = new SqlCommand($"""
            SELECT ISNULL(SUM(CASE WHEN is_hidden = 0 THEN 1 ELSE 0 END), 0), ISNULL(SUM(CASE WHEN is_hidden = 1 THEN 1 ELSE 0 END), 0)
            FROM app.registration WHERE part_id = @form AND withdrawn_at IS NULL AND role_id IN ({names});
            """, connection);
        cmd.Parameters.AddWithValue("@form", form);
        for (var i = 0; i < persons.Count; i++) cmd.Parameters.AddWithValue($"@p{i}", persons[i]);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? (reader.GetInt32(0), reader.GetInt32(1)) : (0, 0);
    }

    /// <summary>Does this person hold a certificate of its own in the area?</summary>
    private static async Task<bool> StandsAsync(SqlConnection connection, Guid area, Guid person, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT COUNT(*) FROM app.certificate
            WHERE scope_kind = N'area' AND scope_id = @area AND subject_role_id = @person AND revoked_at IS NULL AND expires_at > @now;
            """, connection);
        cmd.Parameters.AddWithValue("@area", area);
        cmd.Parameters.AddWithValue("@person", person);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        return (int)(await cmd.ExecuteScalarAsync(ct))! > 0;
    }

    private static async Task AskAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var form = await AskFormAsync(connection, id, ctx.RequestAborted);
        if (form is null) { await Fail(ctx, StatusCodes.Status404NotFound, NoAsk); return; }

        /* Only the signed-in person hears about requests, and only about their own. */
        string? mine = null;
        var who = await Auth.WhoAsync(ctx, db);
        if (who is not null)
        {
            var persons = (await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted))
                .Where(r => r.Kind == "person").Select(r => r.Id).ToList();
            var (waiting, closed) = await AskedAsync(connection, form.Id, persons, ctx.RequestAborted);
            mine = waiting > 0 ? "waiting" : closed > 0 ? "closed" : null;
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id),
            publicKey = Base64Url.Encode(form.IntakeKey),
            fields = form.Fields.Select(f => new { fieldId = Ids.ToText(f.Id), kind = f.Kind, isRequired = f.IsRequired }),
            controller = Controllers.Json(form.Controller),
            mine
        });
    }

    /// <summary>0170 — a submission that is a request to be let into this group: asked inside its transaction whether anybody is left to read it.</summary>
    private const string AskedArea = "ask-area";

    public sealed record AskRequest(string? RoleId, IReadOnlyList<ValueIn>? Values);

    /// <summary>
    /// What a request may carry: each question once, no more than a name and a message weigh. Anybody with an account can send one to a
    /// group that does not know them, so it is measured here. There is no seat, so no key for one is kept.
    /// </summary>
    internal static List<ValueIn>? AskValues(IReadOnlyList<ValueIn>? values)
    {
        var given = values ?? [];
        /* By the id and not by its spelling: with and without dashes it is the same question. */
        if (given.Any(v => v is null) || given.Select(v => Guid.TryParse(v.FieldId, out var id) ? id.ToString("N") : (v.FieldId ?? "").Trim().ToLowerInvariant()).Distinct().Count() != given.Count) return null;
        if (given.Any(v => (v.Sealed?.Length ?? 0) > MaxAskValue || (v.WrappedKey?.Length ?? 0) > MaxAskKey)) return null;
        return [.. given.Select(v => v with { SeatKeySealed = null })];
    }

    /// <summary>
    /// Ask. For a person of the signed-in account who does not stand in the group by name yet; what is checked besides is what every
    /// submission is checked for (<see cref="SubmitAsync"/>).
    /// </summary>
    private static async Task SendAskAsync(HttpContext ctx, Db db, Push push, Guid id, AskRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var gate = AskGates[(who.Value.AccountId.GetHashCode() & int.MaxValue) % AskGates.Length];
        await gate.WaitAsync(ctx.RequestAborted);
        try { await AskOnceAsync(ctx, db, push, id, body, who.Value.AccountId); }
        finally { gate.Release(); }
    }

    private static async Task AskOnceAsync(HttpContext ctx, Db db, Push push, Guid id, AskRequest body, Guid account)
    {
        List<ValueIn>? values;
        Guid formId;
        await using (var connection = await db.OpenAsync(ctx.RequestAborted))
        {
            var form = await AskFormAsync(connection, id, ctx.RequestAborted);
            if (form is null) { await Fail(ctx, StatusCodes.Status404NotFound, NoAsk); return; }

            var mine = await Workspace.RolesOfAsync(connection, account, ctx.RequestAborted);
            if (!Guid.TryParse(body.RoleId, out var person) || !mine.Any(r => r.Id == person && r.Kind == "person"))
            {
                await Fail(ctx, StatusCodes.Status403Forbidden, "To nie jest Twoja osoba.");
                return;
            }

            /*
             * Somebody who came through a link belongs by the role of that link and cannot sign for it: they read a
             * conversation and cannot answer. They may ask to be let in by name; whoever stands there by name does not.
             */
            if (await StandsAsync(connection, id, person, ctx.RequestAborted))
            {
                await Verdict(ctx, "member", "Ta osoba już tu należy.");
                return;
            }

            var (waiting, closed) = await AskedAsync(connection, form.Id, [person], ctx.RequestAborted);
            if (waiting > 0) { await Verdict(ctx, "waiting", "Ta prośba już czeka na odpowiedź."); return; }
            if (closed >= MaxAsks) { await Verdict(ctx, "enough", "O to miejsce nie można już poprosić ponownie."); return; }
            var (allWaiting, allClosed) = await AskedAsync(connection, form.Id, mine.Where(r => r.Kind == "person").Select(r => r.Id).ToList(), ctx.RequestAborted);
            if (allWaiting + allClosed >= MaxAsksOfAccount) { await Verdict(ctx, "enough", "O to miejsce nie można już poprosić ponownie."); return; }

            values = AskValues(body.Values);
            if (values is null) { await Fail(ctx, StatusCodes.Status400BadRequest, "Ta prośba jest za długa albo nieczytelna."); return; }
            formId = form.Id;
        }

        /* No seat, no receipt, no base: the request hangs on the person and on nothing else. */
        ctx.Items[AskedArea] = id;
        await SubmitAsync(ctx, db, push, formId, new SubmitRequest(values, null, null, body.RoleId, null));
    }

    private static Task Verdict(HttpContext ctx, string verdict, string message)
    {
        ctx.Response.StatusCode = StatusCodes.Status409Conflict;
        return ctx.Response.WriteAsJsonAsync(new { error = message, verdict });
    }
}
