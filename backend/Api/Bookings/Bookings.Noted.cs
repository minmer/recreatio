using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0169 — WHOSE A BOOKING WITH ONLY A NAME IS. The office entered somebody by name; here it says which link or which person that is.
///
/// <para>
/// A note for the office and nothing more: that person gets no booking and no right from it, and nothing is ever tied by comparing
/// names. It is shown in the window of the person (<see cref="Where"/>), for those who may read the bookings themselves.
/// </para>
/// </summary>
public static partial class Bookings
{
    /// <summary>Has step 0169 run? Asked until it is a yes, then remembered.</summary>
    internal static async Task<bool> NotesReadyAsync(SqlConnection connection, CancellationToken ct)
    {
        if (notesReady) return true;
        await using var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('app.claim', 'noted_at') IS NULL THEN 0 ELSE 1 END;", connection);
        return notesReady = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    private static volatile bool notesReady;

    /// <summary>One of the two, or neither: the note is taken away.</summary>
    public sealed record NoteRequest(string? SeatId, string? RoleId);

    /// <summary><c>POST /workspace/claim/{id}/who</c>.</summary>
    private static async Task NoteAsync(HttpContext ctx, Db db, Guid id, NoteRequest body)
    {
        var ct = ctx.RequestAborted;
        await using var connection = await db.OpenAsync(ct);

        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!await NotesReadyAsync(connection, ct))
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Migracja 0169 nie jest jeszcze zastosowana na serwerze.");
            return;
        }

        var claim = await ClaimByIdAsync(connection, null, id, ct);
        if (claim is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiej rezerwacji nie ma."); return; }

        var resource = await OfficeResourceAsync(ctx, db, connection, claim.ResourceId);
        if (resource is null) return;

        if (claim.AccessId is not null || claim.RoleId is not null)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Ta rezerwacja ma już swoją osobę.");
            return;
        }

        Guid? seat = null, role = null;
        if (!string.IsNullOrWhiteSpace(body.SeatId) || !string.IsNullOrWhiteSpace(body.RoleId))
        {
            var bySeat = !string.IsNullOrWhiteSpace(body.SeatId);
            if ((bySeat && !string.IsNullOrWhiteSpace(body.RoleId)) || !Guid.TryParse(bySeat ? body.SeatId : body.RoleId, out var chosen))
            {
                await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna osoba.");
                return;
            }

            /* Only somebody this account sees already: an id nobody showed it gets the same answer as one that does not exist. */
            if (!await Where.SeesAsync(connection, who.Value.AccountId, bySeat, chosen, ct))
            {
                await Fail(ctx, StatusCodes.Status404NotFound, "Tej osoby nie ma albo jej link wycofano.");
                return;
            }

            if (bySeat) seat = chosen; else role = chosen;
        }

        await using var cmd = new SqlCommand("""
            UPDATE app.claim
               SET noted_access_id = @seat, noted_role_id = @role,
                   noted_at = CASE WHEN @seat IS NULL AND @role IS NULL THEN NULL ELSE @now END
             WHERE id = @id AND access_id IS NULL AND role_id IS NULL;
            """, connection);
        cmd.Parameters.Add("@seat", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)seat ?? DBNull.Value;
        cmd.Parameters.Add("@role", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)role ?? DBNull.Value;
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        cmd.Parameters.AddWithValue("@id", id);
        await cmd.ExecuteNonQueryAsync(ct);

        await ctx.Response.WriteAsJsonAsync(new
        {
            claimId = Ids.ToText(id),
            notedSeatId = seat is null ? null : Ids.ToText(seat.Value),
            notedRoleId = role is null ? null : Ids.ToText(role.Value)
        });
    }

    /// <summary>The notes on the bookings of one thing, for its lists: read beside them, so the lists stay as they are.</summary>
    internal static async Task<Dictionary<Guid, (Guid? Seat, Guid? Role)>> NotesAsync(SqlConnection connection, Guid resourceId, CancellationToken ct)
    {
        var notes = new Dictionary<Guid, (Guid?, Guid?)>();
        if (!await NotesReadyAsync(connection, ct)) return notes;
        await using var cmd = new SqlCommand("""
            SELECT id, noted_access_id, noted_role_id FROM app.claim
            WHERE resource_id = @r AND noted_at IS NOT NULL AND access_id IS NULL AND role_id IS NULL;
            """, connection);
        cmd.Parameters.AddWithValue("@r", resourceId);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            notes[reader.GetGuid(0)] = (reader.IsDBNull(1) ? null : reader.GetGuid(1), reader.IsDBNull(2) ? null : reader.GetGuid(2));
        return notes;
    }
}
