using System.Data;
using System.Security.Cryptography;
using System.Text;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 (0168) — THE REVIEW LOG, as the service keeps it (documentation/orbis/REVIEW-LOG.md): keys sealed with the area key,
/// records sealed with the review key, and who works on what. Used by the people of an area (<c>Library.Review.cs</c>) and by the
/// assistants that may review (<c>AiMcp.ReviewLog.cs</c>). Nothing here opens anything.
///
/// <para>
/// <b>A record is only added.</b> There is no statement here that changes or deletes one, and the trigger of 0168 refuses it to
/// everybody; it goes with its whole collection. <b>A record is only taken under the present epoch</b> of the area: someone who left
/// (the epoch went up) holds no key for what comes later, also when an assistant writes it.
/// </para>
///
/// <para>
/// <b>A reservation is granted once.</b> One row per slot (primary key), read and written under a key-range lock in one transaction.
/// Every grant gets a new id; an assistant prolongs or gives back only with this id AND from the same connection, so two agents that
/// share a connection do not take each other's work.
/// </para>
/// </summary>
internal static class ReviewStore
{
    internal const int MaxSealedNote = 64 * 1024;
    internal const int MaxKey = 400;
    internal const int SlotSize = 32;
    internal const int MaxSlots = 100;
    /// <summary>One person or one connection in one collection; one connection everywhere; all assistants together in one collection (people are never shut out by them).</summary>
    internal const int MaxOpenHolds = 50;
    internal const int MaxHoldsOfConnection = 100;
    internal const int MaxHoldsOfAssistants = 200;
    /// <summary>Records in 24 hours: one connection everywhere; all assistants in one collection; all people in one collection.</summary>
    internal const int NotesOfConnectionPerDay = 300;
    internal const int AiNotesPerDay = 500;
    internal const int HumanNotesPerDay = 2000;
    /// <summary>One page of reservations; nothing here is read without an end.</summary>
    internal const int HoldsPage = 500;
    internal static readonly TimeSpan TakenFor = TimeSpan.FromHours(48);
    internal static readonly TimeSpan WaitingFor = TimeSpan.FromDays(30);
    /// <summary>What was freed or ran out goes after two days, what was imported after sixty: the records tell what was done.</summary>
    private static readonly TimeSpan EndedFor = TimeSpan.FromDays(2);
    private static readonly TimeSpan ImportedFor = TimeSpan.FromDays(60);

    internal const string Taken = "taken";
    internal const string Waiting = "waiting";
    internal const string Imported = "imported";
    internal const string Free = "free";

    /* -- The labels: the same as in the browser (review/reviewKeys.ts) -------------------------------------- */

    /// <summary>R and R0 of an epoch under the area key, bound to the collection and the epoch.</summary>
    internal static Aad KeyAad(Guid library, int epoch) => Aad.Create("review", $"key-{epoch}", library, Field.ReviewKey, 1);

    /// <summary>A record under R, bound to its id and the collection (a UUID holds no colon).</summary>
    internal static Aad NoteAad(Guid library, Guid note) => Aad.Create("review", $"note-{Ids.ToText(library)}", note, Field.ReviewNote, 1);

    /// <summary>What a reviewing assistant needs, under the snapshot key C of its link.</summary>
    internal static Aad PartAad(Guid library) => Aad.Create("ai", "review", library, Field.ReviewPart, 1);

    /// <summary>The slot of a target: HMAC-SHA-256 under R0. The same in the browser, or a person and an agent would never meet.</summary>
    internal static byte[] SlotOf(byte[] slotKey, string target) => HMACSHA256.HashData(slotKey, Encoding.UTF8.GetBytes(target));

    /* -- Who ------------------------------------------------------------------------------------------------- */

    /// <summary>A person (their roles, the first is written down) or an assistant (its link and its connection).</summary>
    internal sealed record Actor(Guid? Access, Guid? Connection, IReadOnlyList<Guid> Roles)
    {
        internal bool Ai => Connection is not null;
        internal Guid? Role => Ai ? null : Roles[0];
        internal string Word => Ai ? "ai" : "human";
    }

    internal static Actor Person(IReadOnlyList<Workspace.RoleRow> roles) =>
        new(null, null, [.. roles.OrderBy(r => r.Kind == "person" ? 0 : 1).ThenBy(r => r.Depth).Select(r => r.Id)]);

    /* -- Keys ------------------------------------------------------------------------------------------------ */

    internal static async Task<List<(int Epoch, byte[] Sealed)>> KeysAsync(SqlConnection connection, Guid library, CancellationToken ct)
    {
        var keys = new List<(int, byte[])>();
        await using var cmd = new SqlCommand("SELECT epoch, sealed FROM app.review_key WHERE library_id = @library ORDER BY epoch;", connection);
        cmd.Parameters.AddWithValue("@library", library);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) keys.Add((reader.GetInt32(0), (byte[])reader[1]));
        return keys;
    }

    /// <summary>
    /// The first key of an epoch stays. Back: the one that holds, and whether it is this one; <c>null</c>: this is not the epoch of the area
    /// (asked while its row is held, so nobody can leave between the question and the key).
    /// </summary>
    /// <param name="replaces">Only from a leader: the key that is there and that nobody can open. It is replaced if it is still that one.</param>
    internal static async Task<(bool Created, byte[] Sealed)?> PutKeyAsync(SqlConnection connection, Guid library, int epoch, byte[] sealedKey, byte[]? replaces, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SET XACT_ABORT ON;
            BEGIN TRANSACTION;
            DECLARE @now int = (SELECT a.current_epoch FROM app.library l JOIN app.area a WITH (REPEATABLEREAD) ON a.id = l.area_id WHERE l.id = @library);
            DECLARE @had varbinary(400), @made bit = 0;
            IF @now = @epoch
            BEGIN
                SELECT @had = sealed FROM app.review_key WITH (UPDLOCK, HOLDLOCK) WHERE library_id = @library AND epoch = @epoch;
                IF @had IS NULL
                BEGIN
                    INSERT INTO app.review_key (library_id, epoch, sealed, created_at) VALUES (@library, @epoch, @sealed, SYSDATETIMEOFFSET());
                    SET @made = 1;
                END
                ELSE IF @had = @replaces
                BEGIN
                    UPDATE app.review_key SET sealed = @sealed, created_at = SYSDATETIMEOFFSET() WHERE library_id = @library AND epoch = @epoch;
                    /* What assistants have of it holds the old key: it is made again before they write anything more. */
                    UPDATE app.ai_access_part SET review_sealed = NULL, review_mark = NULL, review_at = NULL, review_rests = NULL WHERE library_id = @library;
                    SET @made = 1;
                END;
            END;
            COMMIT TRANSACTION;
            SELECT CASE WHEN @now = @epoch THEN 1 ELSE 0 END, @made, @had;
            """, connection);
        cmd.Parameters.AddWithValue("@library", library);
        cmd.Parameters.AddWithValue("@epoch", epoch);
        cmd.Parameters.Add("@sealed", SqlDbType.VarBinary, MaxKey).Value = sealedKey;
        cmd.Parameters.Add("@replaces", SqlDbType.VarBinary, MaxKey).Value = (object?)replaces ?? DBNull.Value;
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct) || reader.GetInt32(0) == 0) return null;
        return reader.GetBoolean(1) ? (true, sealedKey) : (false, (byte[])reader[2]);
    }

    /// <summary>What is counted and what follows from it belong together: one after another, till the end of the transaction. Always the collection first, then the connection.</summary>
    private static async Task AloneAsync(SqlConnection connection, SqlTransaction tx, string what, Guid library, Guid? assistant, CancellationToken ct)
    {
        foreach (var name in assistant is Guid a ? new[] { $"review-{what}:{library:N}", $"review-{what}-by:{a:N}" } : [$"review-{what}:{library:N}"])
        {
            await using var cmd = new SqlCommand("""
                DECLARE @got int;
                EXEC @got = sp_getapplock @Resource = @name, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 20000;
                IF @got < 0 THROW 51682, N'The review log is busy.', 1;
                """, connection, tx);
            cmd.Parameters.Add("@name", SqlDbType.NVarChar, 255).Value = name;
            await cmd.ExecuteNonQueryAsync(ct);
        }
    }

    /* -- Records ----------------------------------------------------------------------------------------------- */

    internal sealed record NoteRow(long Seq, Guid Id, int Epoch, string Actor, Guid? Access, Guid? Connection, Guid? Role, byte[] Sealed, DateTimeOffset At, string? Client = null);

    /// <summary>The newest first, older than <paramref name="before"/>. Who it was says the service: the role, or the name of the connection while it is there.</summary>
    internal static async Task<List<NoteRow>> NotesAsync(SqlConnection connection, Guid library, long? before, int count, CancellationToken ct)
    {
        var notes = new List<NoteRow>();
        await using var cmd = new SqlCommand("""
            SELECT TOP (@count) n.seq, n.id, n.epoch, n.actor, n.access_id, n.connection_id, n.role_id, n.sealed, n.created_at,
                   (SELECT c.client_name FROM app.ai_mcp_connection c WHERE c.id = n.connection_id)
            FROM app.review_note n WHERE n.library_id = @library AND n.seq < @before ORDER BY n.seq DESC;
            """, connection);
        cmd.Parameters.AddWithValue("@library", library);
        cmd.Parameters.AddWithValue("@before", before ?? long.MaxValue);
        cmd.Parameters.AddWithValue("@count", count);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            notes.Add(new NoteRow(reader.GetInt64(0), reader.GetGuid(1), reader.GetInt32(2), reader.GetString(3), GuidOf(reader, 4), GuidOf(reader, 5), GuidOf(reader, 6),
                (byte[])reader[7], reader.GetDateTimeOffset(8), reader.IsDBNull(9) ? null : reader.GetString(9)));
        return notes;
    }

    internal static async Task<bool> HasNoteAsync(SqlConnection connection, Guid library, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT COUNT(*) FROM app.review_note WHERE id = @id AND library_id = @library;", connection);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@library", library);
        return (int)(await cmd.ExecuteScalarAsync(ct))! > 0;
    }

    private static Guid? GuidOf(SqlDataReader reader, int at) => reader.IsDBNull(at) ? null : reader.GetGuid(at);

    internal enum Added { Ok, Epoch, NoKey, Twice, TooMany }

    /// <summary>ADD A RECORD — only under the present epoch, for which there is a key; never over one that is there.</summary>
    internal static async Task<(Added Result, long Seq, DateTimeOffset At)> AddNoteAsync(SqlConnection connection, Guid library, Guid id, int epoch, Actor who, byte[] sealedNote, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        await AloneAsync(connection, tx, "notes", library, who.Connection, ct);
        await using (var check = new SqlCommand("""
            SELECT a.current_epoch,
                   CASE WHEN EXISTS (SELECT 1 FROM app.review_key k WHERE k.library_id = l.id AND k.epoch = @epoch) THEN 1 ELSE 0 END,
                   (SELECT COUNT(*) FROM app.review_note n WHERE n.library_id = l.id AND n.actor = @actor AND n.created_at > @day),
                   (SELECT COUNT(*) FROM app.review_note n WHERE @connection IS NOT NULL AND n.connection_id = @connection AND n.created_at > @day)
            FROM app.library l JOIN app.area a WITH (REPEATABLEREAD) ON a.id = l.area_id WHERE l.id = @library;
            """, connection, tx))
        {
            check.Parameters.AddWithValue("@library", library);
            check.Parameters.AddWithValue("@epoch", epoch);
            check.Parameters.Add("@actor", SqlDbType.VarChar, 8).Value = who.Word;
            check.Parameters.AddWithValue("@day", now.AddDays(-1));
            check.Parameters.Add("@connection", SqlDbType.UniqueIdentifier).Value = (object?)who.Connection ?? DBNull.Value;
            await using var reader = await check.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct) || reader.GetInt32(0) != epoch) return (Added.Epoch, 0, now);
            if (reader.GetInt32(1) == 0) return (Added.NoKey, 0, now);
            if (reader.GetInt32(2) >= (who.Ai ? AiNotesPerDay : HumanNotesPerDay) || reader.GetInt32(3) >= NotesOfConnectionPerDay) return (Added.TooMany, 0, now);
        }
        await using var insert = new SqlCommand("""
            INSERT INTO app.review_note (id, library_id, epoch, actor, access_id, connection_id, role_id, sealed, created_at)
            VALUES (@id, @library, @epoch, @actor, @access, @connection, @role, @sealed, @now);
            SELECT CAST(SCOPE_IDENTITY() AS bigint);
            """, connection, tx);
        insert.Parameters.AddWithValue("@id", id);
        insert.Parameters.AddWithValue("@library", library);
        insert.Parameters.AddWithValue("@epoch", epoch);
        Who(insert, who);
        insert.Parameters.AddBlob("@sealed", sealedNote);
        insert.Parameters.AddWithValue("@now", now);
        try
        {
            var seq = (long)(await insert.ExecuteScalarAsync(ct))!;
            await tx.CommitAsync(ct);
            return (Added.Ok, seq, now);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            return (Added.Twice, 0, now);
        }
    }

    private static void Who(SqlCommand cmd, Actor who)
    {
        cmd.Parameters.Add("@actor", SqlDbType.VarChar, 8).Value = who.Word;
        cmd.Parameters.Add("@access", SqlDbType.UniqueIdentifier).Value = (object?)who.Access ?? DBNull.Value;
        cmd.Parameters.Add("@connection", SqlDbType.UniqueIdentifier).Value = (object?)who.Connection ?? DBNull.Value;
        cmd.Parameters.Add("@role", SqlDbType.UniqueIdentifier).Value = (object?)who.Role ?? DBNull.Value;
    }

    /* -- Reservations -------------------------------------------------------------------------------------------- */

    /// <param name="Client">The name of the assistant, while its connection is there.</param>
    internal sealed record HoldRow(byte[] Slot, Guid Id, string Actor, Guid? Access, Guid? Connection, Guid? Role, string State, DateTimeOffset? Until, DateTimeOffset Created, DateTimeOffset Changed, string? Client)
    {
        /// <summary>Somebody has it: a row that was freed, ran out or was imported holds nothing.</summary>
        internal bool Open(DateTimeOffset now) => State is Taken or Waiting && Until > now;
        internal bool Of(Actor who) => who.Ai ? Connection == who.Connection : Role is Guid role && who.Roles.Contains(role);
    }

    private const string HoldColumns = """
        h.slot, h.id, h.actor, h.access_id, h.connection_id, h.role_id, h.state, h.until, h.created_at, h.changed_at,
        (SELECT c.client_name FROM app.ai_mcp_connection c WHERE c.id = h.connection_id)
        """;

    private static HoldRow HoldOf(SqlDataReader r) => new((byte[])r[0], r.GetGuid(1), r.GetString(2), GuidOf(r, 3), GuidOf(r, 4), GuidOf(r, 5), r.GetString(6),
        r.IsDBNull(7) ? null : r.GetDateTimeOffset(7), r.GetDateTimeOffset(8), r.GetDateTimeOffset(9), r.IsDBNull(10) ? null : r.GetString(10));

    /// <summary>What is in progress, waiting or imported now — not what was freed or ran out. A page in the order of the slots, after <paramref name="after"/>.</summary>
    internal static async Task<List<HoldRow>> HoldsAsync(SqlConnection connection, Guid library, byte[]? after, CancellationToken ct)
    {
        var holds = new List<HoldRow>();
        await using var cmd = new SqlCommand($"""
            SELECT TOP ({HoldsPage}) {HoldColumns} FROM app.review_hold h
            WHERE h.library_id = @library AND (@after IS NULL OR h.slot > @after) AND (h.state = 'imported' OR (h.state IN ('taken', 'waiting') AND h.until > @now))
            ORDER BY h.slot;
            """, connection);
        cmd.Parameters.AddWithValue("@library", library);
        cmd.Parameters.Add("@after", SqlDbType.Binary, SlotSize).Value = (object?)after ?? DBNull.Value;
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) holds.Add(HoldOf(reader));
        return holds;
    }

    /// <summary>All pages, for one call of an assistant. There are at most as many as a collection has targets, and what ended is cleared away.</summary>
    internal static async Task<List<HoldRow>> AllHoldsAsync(SqlConnection connection, Guid library, CancellationToken ct)
    {
        var all = new List<HoldRow>();
        for (var page = await HoldsAsync(connection, library, null, ct); ; page = await HoldsAsync(connection, library, all[^1].Slot, ct))
        {
            all.AddRange(page);
            if (page.Count < HoldsPage) return all;
        }
    }

    internal enum Act { Take, Prolong, GiveBack, Waiting, Imported, Free }

    internal static Act? ActOf(string? word) => word switch
    {
        "take" => Act.Take,
        "prolong" => Act.Prolong,
        "giveBack" => Act.GiveBack,
        "waiting" => Act.Waiting,
        "imported" => Act.Imported,
        "free" => Act.Free,
        _ => null
    };

    internal enum Held { Ok, Taken, NotYours, TooMany }

    /// <summary>
    /// ONE STEP WITH ONE SLOT, alone in its transaction: the row (or the gap where it would be) is locked before it is read, so of two
    /// that ask at once exactly one gets it. A person who writes here may also mark as imported and free what others hold. Only taking begins
    /// something: what nobody holds can be neither waiting nor imported. Who takes stands in line (<see cref="AloneAsync"/>), so the limits hold
    /// also for many at once, and clears away what ended long ago.
    /// </summary>
    /// <param name="ticket">The id of the grant — an assistant needs it for everything but taking.</param>
    internal static async Task<(Held Result, HoldRow? Row)> HoldAsync(SqlConnection connection, Guid library, byte[] slot, Actor who, Act act, Guid? ticket, CancellationToken ct)
    {
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (act == Act.Take) await AloneAsync(connection, tx, "holds", library, who.Connection, ct);
        HoldRow? had = null;
        await using (var read = new SqlCommand($"""
            SELECT {HoldColumns} FROM app.review_hold h WITH (UPDLOCK, HOLDLOCK) WHERE h.library_id = @library AND h.slot = @slot;
            """, connection, tx))
        {
            read.Parameters.AddWithValue("@library", library);
            read.Parameters.Add("@slot", SqlDbType.Binary, SlotSize).Value = slot;
            await using var reader = await read.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct)) had = HoldOf(reader);
        }

        var now = DateTimeOffset.UtcNow;
        var open = had is not null && had.Open(now);
        var mine = open && had!.Of(who) && (!who.Ai || had.Id == ticket);

        /* New: a grant with an id of its own. */
        var fresh = act == Act.Take;
        if (fresh && open) return (Held.Taken, had);
        if (act == Act.Free && !who.Ai && !open) return (Held.Ok, null);
        var allowed = fresh || (open && (who.Ai ? mine && act is Act.Prolong or Act.GiveBack or Act.Waiting : mine || act is Act.Free or Act.Imported));
        if (!allowed) return (open ? Held.Taken : Held.NotYours, open ? had : null);

        if (fresh)
        {
            await using var count = new SqlCommand($"""
                DELETE FROM app.review_hold WHERE library_id = @library AND slot <> @slot
                   AND ((state = 'free' AND changed_at < @ended) OR (state IN ('taken', 'waiting') AND until < @ended) OR (state = 'imported' AND changed_at < @imported));
                SELECT (SELECT COUNT(*) FROM app.review_hold h WHERE h.library_id = @library AND h.state IN ('taken', 'waiting') AND h.until > @now
                           AND {(who.Ai ? "h.connection_id = @who" : "h.role_id = @who")}),
                       {(who.Ai ? "(SELECT COUNT(*) FROM app.review_hold h WHERE h.library_id = @library AND h.actor = 'ai' AND h.state IN ('taken', 'waiting') AND h.until > @now)" : "0")},
                       {(who.Ai ? "(SELECT COUNT(*) FROM app.review_hold h WHERE h.connection_id = @who AND h.state IN ('taken', 'waiting') AND h.until > @now)" : "0")};
                """, connection, tx);
            count.Parameters.AddWithValue("@library", library);
            count.Parameters.Add("@slot", SqlDbType.Binary, SlotSize).Value = slot;
            count.Parameters.AddWithValue("@now", now);
            count.Parameters.AddWithValue("@ended", now - EndedFor);
            count.Parameters.AddWithValue("@imported", now - ImportedFor);
            count.Parameters.AddWithValue("@who", who.Ai ? who.Connection! : who.Role!);
            await using var reader = await count.ExecuteReaderAsync(ct);
            await reader.ReadAsync(ct);
            if (reader.GetInt32(0) >= MaxOpenHolds || reader.GetInt32(1) >= MaxHoldsOfAssistants || reader.GetInt32(2) >= MaxHoldsOfConnection) return (Held.TooMany, null);
        }

        var state = act switch
        {
            Act.Take => Taken,
            Act.Prolong => had!.State,
            Act.Waiting => Waiting,
            Act.Imported => Imported,
            _ => Free
        };
        var until = state switch { Taken => now + TakenFor, Waiting => now + WaitingFor, _ => (DateTimeOffset?)null };
        var id = fresh ? Ids.NewId(now) : had!.Id;
        await using (var write = new SqlCommand(had is null ? """
            INSERT INTO app.review_hold (library_id, slot, id, actor, access_id, connection_id, role_id, state, until, created_at, changed_at)
            VALUES (@library, @slot, @id, @actor, @access, @connection, @role, @state, @until, @now, @now);
            """ : fresh ? """
            UPDATE app.review_hold SET id = @id, actor = @actor, access_id = @access, connection_id = @connection, role_id = @role, state = @state, until = @until, created_at = @now, changed_at = @now
            WHERE library_id = @library AND slot = @slot;
            """ : """
            UPDATE app.review_hold SET state = @state, until = @until, changed_at = @now WHERE library_id = @library AND slot = @slot;
            """, connection, tx))
        {
            write.Parameters.AddWithValue("@library", library);
            write.Parameters.Add("@slot", SqlDbType.Binary, SlotSize).Value = slot;
            write.Parameters.AddWithValue("@id", id);
            Who(write, who);
            write.Parameters.Add("@state", SqlDbType.VarChar, 12).Value = state;
            write.Parameters.Add("@until", SqlDbType.DateTimeOffset).Value = (object?)until ?? DBNull.Value;
            write.Parameters.AddWithValue("@now", now);
            await write.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct);
        return (Held.Ok, fresh
            ? new HoldRow(slot, id, who.Word, who.Access, who.Connection, who.Role, state, until, now, now, null)
            : had! with { State = state, Until = until, Changed = now });
    }
}
