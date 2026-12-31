using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// HOW ONE ENTERS A GROUP (0170, documentation/recreatio/GROUP-RULES.md) — a group may describe what it asks of whoever enters, what for,
/// and who sees it. What only some may see lies in a protected part of the group: a group of its own, with its own key.
///
/// <code>
///   GET  /workspace/entry/features              what this service can do: while a word says no, the browser shows nothing of it
///   GET  /area/{id}/entry                       the description, and who sees what right now (Entry.Overview.cs)
///   GET  /seat/{token}/entry/{id}               the same for a personal link that belongs to the group
///   GET  /workspace/area/{id}/entry             the description as whoever leads the group works on it
///   POST /workspace/area/{id}/entry             { formId?, asking? } — which form asks the questions, and who may ask to be let in
///   POST /workspace/area/{id}/entry/version     publish a description (Entry.Version.cs)
///   …/entry/members, /mine, /answers, /shown    whoever is in: the others, oneself, answering later (Entry.Agree.cs)
///   …/entry/inside, /clear, /parts              the protected parts, for whoever reads them (Entry.Inside.cs)
/// </code>
///
/// <para>
/// This file holds the rules the other endpoints ask for: a protected part never becomes wider than its group was told
/// (<see cref="NarrowAsync"/>, <see cref="GrantRefusalAsync"/>). They hold as soon as a part exists, whatever <see cref="Live"/> says.
/// </para>
/// </summary>
public static partial class Entry
{
    /// <summary>
    /// Are described groups offered? No, until a person can also enter one: until then the endpoints answer as if they were not there, and no
    /// group gets a part. The checks set it themselves; a service on a developer's machine reads <c>GROUP_ENTRY=on</c>.
    /// </summary>
    internal static bool Live = true;

    internal const string NoGroup = "Takiej grupy nie ma.";

    public static void Map(WebApplication app)
    {
        if (app.Environment.IsDevelopment() && app.Configuration["GROUP_ENTRY"] == "on") Live = true;

        app.MapGet("/workspace/entry/features", FeaturesAsync);
        app.MapGet("/area/{id:guid}/entry", OverviewAsync);
        app.MapGet("/seat/{token}/entry/{id:guid}", SeatOverviewAsync);
        app.MapGet("/workspace/area/{id:guid}/entry", SettingsAsync);
        app.MapPost("/workspace/area/{id:guid}/entry", DraftAsync);
        app.MapPost("/workspace/area/{id:guid}/entry/version", PublishAsync);
        MapEnter(app);
        MapGroup(app);
        MapAgree(app);
        MapInside(app);
    }

    /// <summary>
    /// What a browser may offer. <c>describe</c>: describe a group and make one with protected parts; <c>enter</c>: come in through the
    /// description. A browser offers the first only together with the second.
    /// </summary>
    private static async Task FeaturesAsync(HttpContext ctx, Db db)
    {
        ctx.Response.Headers.CacheControl = "no-cache";
        var on = Live && await Schema.EntriesAsync(db, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { describe = on, enter = on });
    }

    /// <summary>Is there anything of this here at all?</summary>
    private static async Task<bool> OnAsync(SqlConnection connection, CancellationToken ct) =>
        Live && await Schema.EntriesAsync(connection, ct);

    /* -- What the tables say ------------------------------------------------ */

    internal sealed record State(Guid AreaId, Guid? FormId, int Version, string Asking);

    /// <summary>What the group says about its entry; <c>null</c>: nothing, a group as every group was.</summary>
    internal static async Task<State?> StateAsync(SqlConnection connection, Guid area, CancellationToken ct, SqlTransaction? tx = null, bool alone = false)
    {
        if (!await Schema.EntriesAsync(connection, ct, tx)) return null;
        /* alone: nobody else publishes, and nobody is let into a part (GrantRefusalAsync), until this transaction ends. */
        await using var cmd = new SqlCommand($"""
            SELECT form_id, version, asking FROM app.group_entry {(alone ? "WITH (XLOCK, HOLDLOCK)" : "")} WHERE area_id = @area;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct)
            ? new State(area, reader.IsDBNull(0) ? null : reader.GetGuid(0), reader.GetInt32(1), reader.GetString(2))
            : null;
    }

    /// <summary>Has the group published a description?</summary>
    internal static async Task<bool> DescribedAsync(SqlConnection connection, Guid area, CancellationToken ct, SqlTransaction? tx = null) =>
        await StateAsync(connection, area, ct, tx) is { Version: > 0 };

    internal sealed record PartRow(Guid AreaId, Guid GroupId, string Part);

    internal const string Person = "person", Leaders = "leaders", Extra = "extra";
    internal static readonly string[] PartKinds = [Person, Leaders, Extra];

    /// <summary>Is this group a protected part of another one — and which?</summary>
    internal static async Task<PartRow?> PartOfAsync(SqlConnection connection, Guid area, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (!await Schema.EntriesAsync(connection, ct, tx)) return null;
        await using var cmd = new SqlCommand("SELECT area_id, group_id, part FROM app.group_part WHERE area_id = @area;", connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? new PartRow(reader.GetGuid(0), reader.GetGuid(1), reader.GetString(2)) : null;
    }

    /// <summary>The protected parts of a group.</summary>
    internal static async Task<List<PartRow>> PartsAsync(SqlConnection connection, Guid group, CancellationToken ct, SqlTransaction? tx = null)
    {
        var parts = new List<PartRow>();
        if (!await Schema.EntriesAsync(connection, ct, tx)) return parts;
        await using var cmd = new SqlCommand("""
            SELECT area_id, group_id, part FROM app.group_part WHERE group_id = @group
            ORDER BY CASE part WHEN N'person' THEN 0 WHEN N'leaders' THEN 1 ELSE 2 END, created_at, area_id;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) parts.Add(new PartRow(reader.GetGuid(0), reader.GetGuid(1), reader.GetString(2)));
        return parts;
    }

    /// <summary>A new part — in the transaction that makes it (Groups.cs).</summary>
    internal static async Task InsertPartAsync(
        SqlConnection connection, SqlTransaction tx, Guid area, Guid group, string part, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(
            "INSERT INTO app.group_part (area_id, group_id, part, created_at) VALUES (@area, @group, @part, @now);", connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        cmd.Parameters.AddWithValue("@group", group);
        cmd.Parameters.AddWithValue("@part", part);
        cmd.Parameters.AddWithValue("@now", now);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>The empty beginning of a description: nothing published, nobody may ask.</summary>
    internal static async Task InsertStateAsync(
        SqlConnection connection, SqlTransaction tx, Guid area, Guid role, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            INSERT INTO app.group_entry (area_id, created_at, created_by_role_id)
            SELECT @area, @now, @role WHERE NOT EXISTS (SELECT 1 FROM app.group_entry WHERE area_id = @area);
            """, connection, tx);
        cmd.Parameters.AddWithValue("@area", area);
        cmd.Parameters.AddWithValue("@role", role);
        cmd.Parameters.AddWithValue("@now", now);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>
    /// From now on these links lead to the description first. For the links a group with parts is made with; a link from before keeps what
    /// it gives until whoever leads the group decides otherwise.
    /// </summary>
    internal static async Task LinkAsksAsync(
        SqlConnection connection, SqlTransaction tx, Guid invitation, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("UPDATE app.invitation SET asks_at = COALESCE(asks_at, @now) WHERE id = @id;", connection, tx);
        cmd.Parameters.AddWithValue("@id", invitation);
        cmd.Parameters.AddWithValue("@now", now);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /* -- A part stays narrow ------------------------------------------------ */

    /// <summary>What somebody wants to do with a group that may be a protected part, or have some.</summary>
    internal enum Act { OpenToAll, SeatsRead, GroupChat, Move, Archive, MakeClass }

    internal sealed record Refusal(string Code, string Error)
    {
        internal Task WriteAsync(HttpContext ctx)
        {
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            return ctx.Response.WriteAsJsonAsync(new { error = Error, code = Code });
        }
    }

    /// <summary>
    /// May this be done with this group? <c>null</c>: yes. Asked by the endpoints AFTER they know that the caller leads the group: the answer
    /// tells that it is a part.
    /// <code>
    ///   OpenToAll   /public            a part would give its key to everybody; a group in which somebody agreed to show their name, too
    ///   SeatsRead   /seat-level        whoever enters has a personal link that lies in the person part: it would read all others there.
    ///                                  In a described group it would let in past the description
    ///   GroupChat   /workspace/chats   the same people would be in the conversation of the administrators
    ///   Move        /parent            a part does not leave its group
    ///   Archive     /archive           a part ends with its group
    ///   MakeClass   /profile           a class asks what it asks today (its page, its code): no description, no parts
    /// </code>
    /// </summary>
    internal static async Task<Refusal?> NarrowAsync(SqlConnection connection, Guid area, Act act, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (!await Schema.EntriesAsync(connection, ct, tx)) return null;

        if (await PartOfAsync(connection, area, ct, tx) is { } part)
        {
            return act switch
            {
                Act.OpenToAll => new("part", "To chroniona część grupy — nie może być jawna."),
                Act.SeatsRead => new("part", "To chroniona część grupy — każdy widzi tu z formularza tylko to, co sam napisał."),
                Act.GroupChat => part.Part == Person ? new("part", "W tej części grupy leżą dane osób — nie ma w niej wspólnej rozmowy.") : null,
                Act.Move => new("part", "To chroniona część grupy — zostaje przy swojej grupie."),
                Act.Archive => new("part", "To chroniona część grupy — kończy się razem ze swoją grupą."),
                _ => new("part", "To chroniona część grupy — nie może być klasą.")
            };
        }

        return act switch
        {
            Act.OpenToAll when await AgreementsAsync(connection, area, ct, tx) > 0 =>
                new("agreed", "W tej grupie ktoś zgodził się pokazać swoje imię innym w grupie, a nie wszystkim — dlatego grupa nie może być jawna."),
            Act.SeatsRead when await DescribedAsync(connection, area, ct, tx) =>
                new("described", "Ta grupa ma opis wejścia — wchodzi się przez niego, a nie przez sam formularz."),
            Act.MakeClass when (await PartsAsync(connection, area, ct, tx)).Count > 0 || await StateAsync(connection, area, ct, tx) is not null =>
                new("described", "Ta grupa ma opis wejścia i chronione części — nie może być klasą."),
            _ => null
        };
    }

    /// <summary>How many people have agreed, and still do, that the others in the group see something of them.</summary>
    internal static async Task<int> AgreementsAsync(SqlConnection connection, Guid group, CancellationToken ct, SqlTransaction? tx = null)
    {
        await using var cmd = new SqlCommand(
            "SELECT COUNT(*) FROM app.group_person WHERE area_id = @group AND agreed_version IS NOT NULL AND ended_at IS NULL AND through_id IS NULL;", connection, tx);
        cmd.Parameters.AddWithValue("@group", group);
        return (int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    /// <summary>
    /// MAY THIS ROLE GET THE KEY OF THIS GROUP? In a protected part only a role the newest description names as a reader: people entered
    /// because it says who sees what. More readers means a new part. <c>null</c>: yes. Inside the transaction that gives the key, before it
    /// writes: it waits for a description that is just being published.
    /// </summary>
    internal static async Task<Refusal?> GrantRefusalAsync(SqlConnection connection, SqlTransaction tx, Guid area, Guid role, CancellationToken ct)
    {
        if (await PartOfAsync(connection, area, ct, tx) is not { } part) return null;

        string? doc;
        await using (var cmd = new SqlCommand("""
            SELECT v.doc FROM app.group_entry e WITH (HOLDLOCK)
            LEFT JOIN app.group_entry_version v ON v.area_id = e.area_id AND v.version = e.version
            WHERE e.area_id = @group;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@group", part.GroupId);
            doc = await cmd.ExecuteScalarAsync(ct) as string;
        }

        /* Nothing is published yet: nobody was promised anything, and whoever publishes names every reader there is. */
        if (doc is null) return null;

        return Stored(doc).Parts.FirstOrDefault(p => p.AreaId == area)?.Readers.Contains(role) == true
            ? null
            : new Refusal("reader", "Tę część grupy czytają tylko ci, których wymienia opis wejścia. Dla kogoś nowego załóż nową część.");
    }

    /// <summary>
    /// The form that asks the questions of a published description stays where it is, and so do its answers: people entered because the
    /// description says where they lie. <paramref name="form"/>: the form somebody wants to move or remove; <paramref name="question"/>: only
    /// this question of it, and one that no version has asked yet may go where it likes. <c>null</c>: nothing in the way.
    /// </summary>
    internal static async Task<Refusal?> FormStaysAsync(SqlConnection connection, Guid form, CancellationToken ct, Guid? question = null)
    {
        if (question is { } one && await AskedAsync(connection, form, ct, ever: true) is { } asked && !asked.Contains(one)) return null;
        if (!await Schema.EntriesAsync(connection, ct)) return null;
        await using var cmd = new SqlCommand("SELECT TOP 1 1 FROM app.group_entry WHERE form_id = @form AND version > 0;", connection);
        cmd.Parameters.AddWithValue("@form", form);
        return await cmd.ExecuteScalarAsync(ct) is null
            ? null
            : new Refusal("described", "Te pytania należą do opisu wejścia do grupy — ich odpowiedzi zostają tam, gdzie opis obiecał.");
    }

    private static Task Fail(HttpContext ctx, int status, string message, string? code = null)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message, code });
    }
}
