using System.Data;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 (0168) — THE REVIEW LOG FOR PEOPLE (documentation/orbis/REVIEW-LOG.md, in the browser <c>review/</c>). Whoever reads the
/// collection as a MEMBER of its area reads the log; whoever writes there adds to it. Never a visitor, a link or a seat: in a public area
/// the key of the area is open to everybody, so here the right decides, not the seal.
/// </summary>
public static partial class Library
{
    private static void MapReview(WebApplication app)
    {
        app.MapGet("/workspace/library/{id:guid}/review", ReviewAsync);
        app.MapPut("/workspace/library/{id:guid}/review/key", ReviewKeyAsync);
        app.MapPost("/workspace/library/{id:guid}/review/notes", ReviewNoteAsync);
        app.MapPost("/workspace/library/{id:guid}/review/holds", ReviewHoldsAsync);
    }

    /// <param name="Replaces">Only a leader: the sealed key that is there and that opens for nobody.</param>
    public sealed record ReviewKeyRequest(int Epoch, string? Sealed, string? Replaces = null);
    public sealed record ReviewNoteRequest(string? Id, int Epoch, string? Sealed);
    public sealed record ReviewHoldsRequest(string? Action, string[]? Slots);

    private static Task Refused(HttpContext ctx, int status, string verdict, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message, verdict });
    }

    /// <summary>The collection for a member with this right, or the answer is given already.</summary>
    private static async Task<(ReviewStore.Actor Who, int Epoch, bool Writes, bool Leads)?> ReviewerAsync(HttpContext ctx, Db db, SqlConnection connection, Guid id, Capability needed)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return null; }
        if (!await Schema.ReviewAsync(connection, ctx.RequestAborted))
        {
            await Refused(ctx, StatusCodes.Status409Conflict, "migration", "Dziennik przeglądu będzie działał po migracji 0168.");
            return null;
        }
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, needed) is not var (area, epoch)) return null;
        var writes = needed == Capability.Write || await Area.MayAsync(connection, who.Value.AccountId, area, Capability.Write, ctx.RequestAborted);
        var roles = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        return (ReviewStore.Person(roles), epoch, writes, writes && await Area.MayAsync(connection, who.Value.AccountId, area, Capability.Admin, ctx.RequestAborted));
    }

    private static object HoldOut(ReviewStore.HoldRow h, ReviewStore.Actor who) => new
    {
        slot = Base64Url.Encode(h.Slot),
        id = Ids.ToText(h.Id),
        actor = h.Actor,
        roleId = h.Role is Guid role ? Ids.ToText(role) : null,
        client = h.Client,
        state = h.State,
        until = h.Until,
        createdAt = h.Created,
        changedAt = h.Changed,
        mine = h.Of(who)
    };

    /// <summary>
    /// The keys, the first page of what is reserved, and a page of records, the newest first. The next pages: <c>before</c> with the
    /// <c>next</c> of the page before (only records), <c>holdsAfter</c> with its <c>holdsNext</c> (only reservations).
    /// </summary>
    private static async Task ReviewAsync(HttpContext ctx, Db db, Guid id, long? before, int? limit, string? holdsAfter)
    {
        byte[]? after = null;
        if (holdsAfter is not null && (!Base64Url.TryDecode(holdsAfter, out after) || after.Length != ReviewStore.SlotSize))
        {
            await Refused(ctx, StatusCodes.Status400BadRequest, "malformed", "Nieczytelna prośba.");
            return;
        }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await ReviewerAsync(ctx, db, connection, id, Capability.Read) is not var (who, epoch, writes, leads)) return;

        var count = Math.Clamp(limit ?? 100, 1, 500);
        var keys = await ReviewStore.KeysAsync(connection, id, ctx.RequestAborted);
        var holds = before is null ? await ReviewStore.HoldsAsync(connection, id, after, ctx.RequestAborted) : [];
        var notes = after is null ? await ReviewStore.NotesAsync(connection, id, before, count + 1, ctx.RequestAborted) : [];
        var more = notes.Count > count;
        if (more) notes.RemoveAt(count);

        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(new
        {
            now = DateTimeOffset.UtcNow,
            epoch,
            writes,
            leads,
            keys = keys.Select(k => new { epoch = k.Epoch, @sealed = Base64Url.Encode(k.Sealed) }),
            holds = holds.Select(h => HoldOut(h, who)),
            holdsNext = holds.Count == ReviewStore.HoldsPage ? Base64Url.Encode(holds[^1].Slot) : null,
            notes = notes.Select(n => new
            {
                id = Ids.ToText(n.Id),
                epoch = n.Epoch,
                actor = n.Actor,
                roleId = n.Role is Guid role ? Ids.ToText(role) : null,
                client = n.Client,
                @sealed = Base64Url.Encode(n.Sealed),
                createdAt = n.At,
                mine = n.Role is Guid mine && who.Roles.Contains(mine)
            }),
            next = more ? notes[^1].Seq : (long?)null
        });
    }

    /// <summary>The review key of the present epoch, made by the first browser that writes here. A second one gets the first back; a leader replaces one that opens for nobody.</summary>
    private static async Task ReviewKeyAsync(HttpContext ctx, Db db, Guid id, ReviewKeyRequest body)
    {
        if (!Base64Url.TryDecode(body.Sealed, out var bytes) || bytes.Length > ReviewStore.MaxKey || !AiAccess.IsSealed(bytes))
        {
            await Refused(ctx, StatusCodes.Status400BadRequest, "malformed", "Brak zapieczętowanego klucza.");
            return;
        }
        byte[]? replaces = null;
        if (body.Replaces is not null && !Base64Url.TryDecode(body.Replaces, out replaces))
        {
            await Refused(ctx, StatusCodes.Status400BadRequest, "malformed", "Brak zapieczętowanego klucza.");
            return;
        }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await ReviewerAsync(ctx, db, connection, id, replaces is null ? Capability.Write : Capability.Admin) is null) return;
        if (await ReviewStore.PutKeyAsync(connection, id, body.Epoch, bytes, replaces, ctx.RequestAborted) is not var (created, stays))
        {
            await Refused(ctx, StatusCodes.Status409Conflict, "epoch", "Klucz obszaru się zmienił — odśwież stronę.");
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { created, epoch = body.Epoch, @sealed = Base64Url.Encode(stays) });
    }

    private static async Task ReviewNoteAsync(HttpContext ctx, Db db, Guid id, ReviewNoteRequest body)
    {
        if (!Guid.TryParse(body.Id, out var note) || note == Guid.Empty || !Base64Url.TryDecode(body.Sealed, out var bytes)
            || bytes.Length > ReviewStore.MaxSealedNote || !AiAccess.IsSealed(bytes))
        {
            await Refused(ctx, StatusCodes.Status400BadRequest, "malformed", "Nieczytelny wpis.");
            return;
        }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await ReviewerAsync(ctx, db, connection, id, Capability.Write) is not var (who, _, _, _)) return;
        var (result, _, at) = await ReviewStore.AddNoteAsync(connection, id, note, body.Epoch, who, bytes, ctx.RequestAborted);
        switch (result)
        {
            case ReviewStore.Added.Ok:
                await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(note), createdAt = at });
                return;
            case ReviewStore.Added.Twice:
                await Refused(ctx, StatusCodes.Status409Conflict, "twice", "Taki wpis już jest.");
                return;
            case ReviewStore.Added.TooMany:
                await Refused(ctx, StatusCodes.Status429TooManyRequests, "tooMany", "Za dużo wpisów jednego dnia.");
                return;
            default:
                await Refused(ctx, StatusCodes.Status409Conflict, result == ReviewStore.Added.NoKey ? "noKey" : "epoch", "Klucz obszaru się zmienił — odśwież stronę.");
                return;
        }
    }

    /// <summary>Take, prolong, give back, mark as waiting or imported, free — each target for itself, with its own answer.</summary>
    private static async Task ReviewHoldsAsync(HttpContext ctx, Db db, Guid id, ReviewHoldsRequest body)
    {
        var act = ReviewStore.ActOf(body.Action);
        var slots = new List<byte[]>();
        foreach (var one in body.Slots ?? [])
            if (Base64Url.TryDecode(one, out var slot) && slot.Length == ReviewStore.SlotSize) slots.Add(slot);
        if (act is null || slots.Count == 0 || slots.Count != body.Slots!.Length || slots.Count > ReviewStore.MaxSlots)
        {
            await Refused(ctx, StatusCodes.Status400BadRequest, "malformed", "Nieczytelna prośba.");
            return;
        }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await ReviewerAsync(ctx, db, connection, id, Capability.Write) is not var (who, _, _, _)) return;
        var results = new List<object>();
        foreach (var slot in slots)
        {
            var (result, row) = await ReviewStore.HoldAsync(connection, id, slot, who, act.Value, null, ctx.RequestAborted);
            results.Add(new
            {
                slot = Base64Url.Encode(slot),
                ok = result == ReviewStore.Held.Ok,
                verdict = result switch { ReviewStore.Held.Ok => null, ReviewStore.Held.Taken => "taken", ReviewStore.Held.TooMany => "tooMany", _ => "notYours" },
                hold = row is null || row.State == ReviewStore.Free ? null : HoldOut(row, who)
            });
        }
        await ctx.Response.WriteAsJsonAsync(new { results });
    }
}
