using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-30 — THE ACCOUNT OF WHOEVER WROTE A BLOCKED CONTENT, OR OF A REPORTED PERSON. Beside a report whose content is blocked the operator
/// may block the account it was written with, and take that back; beside a report about a person or a personal link, the account of that person:
/// there is no content that would have to be blocked first. It is a decision like the others: signed by the operator's role, a step of the same chain
/// (<c>item_kind = 'account'</c>), in the same transaction as its effect.
///
/// <code>
///   block     app.account.disabled_at: no sign-in, every session ends, messages that were still to be sent stay unsent. Nothing is deleted
///   rests     notifications, connections of an assistant, links for an assistant they made, writing with a personal link connected with the
///             account (Seat.Blocked.cs; reading with it goes on)
///   restore   the same account as before, with everything in it; they sign in again
///   never     an account that holds the operator's role, or the one that asks
///   nobody    content or a person without an account, or with more than one: then there is nothing to block here
/// </code>
/// </summary>
public static partial class Reports
{
    private const string AccountKind = "account";

    private sealed record AuthorAccount(Guid Account, bool Blocked, bool ByOperator);

    /// <summary>
    /// The one account this report leads to: the one a step of the chain already names, else the one that holds the role of the content's
    /// author, the reported person, or whoever holds the reported personal link. A role of a group, or a person in several accounts, names nobody.
    /// </summary>
    private static async Task<AuthorAccount?> AuthorOfAsync(SqlConnection connection, SqlTransaction? tx, Guid report, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            DECLARE @account uniqueidentifier = (SELECT TOP 1 item_id FROM app.takedown_ledger
                WHERE report_id = @report AND item_kind = N'account' ORDER BY sequence DESC);
            IF @account IS NULL
            BEGIN
                DECLARE @start TABLE (id uniqueidentifier NOT NULL);
                INSERT INTO @start
                    SELECT TOP 1 t.author_role_id FROM app.report r
                    JOIN app.takedown t ON t.item_kind = r.item_kind AND t.item_id = r.item_id
                         AND ((t.item_at IS NULL AND r.item_at IS NULL) OR t.item_at = r.item_at)
                    WHERE r.id = @report AND t.author_role_id IS NOT NULL;
                INSERT INTO @start SELECT r.item_id FROM app.report r WHERE r.id = @report AND r.item_kind = N'person';
                INSERT INTO @start SELECT h.role_id FROM app.report r
                    JOIN app.access_holder h ON h.access_id = r.item_id AND (h.until IS NULL OR h.until > SYSDATETIMEOFFSET())
                    WHERE r.id = @report AND r.item_kind = N'seat';
                DECLARE @found TABLE (id uniqueidentifier NOT NULL);
                WITH up (id, depth) AS (
                    SELECT w.id, 0 FROM @start s JOIN app.role w ON w.id = s.id AND w.kind IN (N'person', N'account')
                    UNION ALL
                    SELECT e.from_role_id, up.depth + 1 FROM up
                    JOIN app.role_edge e ON e.to_role_id = up.id AND e.edge_kind = N'holds' AND {RoleEdges.Live("e")}
                    WHERE up.depth < {RoleGraph.MaxDepth}
                )
                INSERT INTO @found SELECT DISTINCT a.id FROM app.account a JOIN up ON up.id = a.person_role_id;
                IF (SELECT COUNT(*) FROM @found) = 1 SELECT @account = id FROM @found;
            END;
            SELECT a.id, a.disabled_at,
                   (SELECT TOP 1 action FROM app.takedown_ledger WHERE item_kind = N'account' AND item_id = a.id ORDER BY sequence DESC)
            FROM app.account a WHERE a.id = @account;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@report", report);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct)
            ? new AuthorAccount(reader.GetGuid(0), !reader.IsDBNull(1), !reader.IsDBNull(2) && reader.GetString(2) == "block")
            : null;
    }

    private static async Task<bool> OwnAsync(HttpContext ctx, Db db, SqlConnection connection, Guid account, Guid operatorRole)
    {
        var who = await Auth.WhoAsync(ctx, db);
        return who is null || who.Value.AccountId == account
            || (await Workspace.RolesOfAsync(connection, account, ctx.RequestAborted)).Any(r => r.Id == operatorRole);
    }

    /// <summary><c>open</c>, <c>blocked</c>, or <c>none</c>: nothing to block here. Who it is, is not said.</summary>
    private static async Task AuthorAsync(HttpContext ctx, Db db, IConfiguration config, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AsOperatorAsync(ctx, db, connection, config) is not { } operatorRole) return;
        var author = await AuthorOfAsync(connection, null, id, ctx.RequestAborted);
        var none = author is null || (author.Blocked && !author.ByOperator) || await OwnAsync(ctx, db, connection, author.Account, operatorRole);
        await ctx.Response.WriteAsJsonAsync(new { state = none ? "none" : author!.Blocked ? "blocked" : "open", accountId = none ? null : Ids.ToText(author!.Account) });
    }

    public sealed record AuthorRequest(string? Action, string? AccountId, string? Secret, LedgerStep? Entry);

    /// <summary>
    /// Blocks the account or opens it again. For blocking the secret of the report is needed, as for every decision about content; for
    /// opening the signature is enough: the text of a report is emptied after half a year, and a block must not outlive the way back.
    /// </summary>
    private static async Task BlockAuthorAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, AuthorRequest body)
    {
        var ct = ctx.RequestAborted;
        await using var connection = await db.OpenAsync(ct);
        if (await AsOperatorAsync(ctx, db, connection, config) is not { } operatorRole) return;
        if (body.Action is not ("block" or "restore")) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieznana decyzja."); return; }

        byte[] secret = [];
        try { if (body.Action == "block") secret = Base64Url.Decode(body.Secret ?? ""); }
        catch (Exception e) when (e is FormatException or ArgumentException) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna decyzja."); return; }
        var now = DateTimeOffset.UtcNow;
        var (step, unreadable) = ReadStep(body.Entry, now);
        if (step is null) { await Fail(ctx, StatusCodes.Status400BadRequest, unreadable!); return; }

        /* Before the transaction: this look opens queries of its own. */
        var author = await AuthorOfAsync(connection, null, id, ct);
        if (author is null || !Guid.TryParse(body.AccountId, out var named) || named != author.Account || await OwnAsync(ctx, db, connection, author.Account, operatorRole))
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Tego konta nie można tu zablokować.");
            return;
        }

        /* The people of this account, not the groups they belong to. */
        var people = (await Workspace.RolesOfAsync(connection, author.Account, ct)).Where(r => r.Kind is "person" or "account").Select(r => r.Id).ToList();

        await using (var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct))
        {
            byte[]? decision = null;
            string? state = null, kind = null;
            await using (var cmd = new SqlCommand("SELECT state, decision_sha256, item_kind FROM app.report WITH (UPDLOCK) WHERE id = @id;", connection, tx))
            {
                cmd.Parameters.AddWithValue("@id", id);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                if (await reader.ReadAsync(ct)) { state = reader.GetString(0); decision = (byte[])reader[1]; kind = reader.GetString(2); }
            }
            if (decision is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Nie ma takiego zgłoszenia."); return; }
            if (body.Action == "block")
            {
                if (!CryptographicOperations.FixedTimeEquals(SHA256.HashData(secret), decision)) { await Fail(ctx, StatusCodes.Status403Forbidden, "Ta decyzja nie pasuje do zgłoszenia."); return; }
                if (!IsHuman(kind!) && state is not ("blocked" or "objected" or "deleted")) { await Fail(ctx, StatusCodes.Status409Conflict, "Najpierw zablokuj treść."); return; }
            }

            /* Read again where nobody else can change it: the lock of the chain comes first, then the account. */
            await HeadValuesAsync(connection, tx, ct, lockIt: true);
            if (await AuthorOfAsync(connection, tx, id, ct) is not { } still || still.Account != named
                || (body.Action == "block" ? still.Blocked : !still.Blocked || !still.ByOperator))
            {
                await Fail(ctx, StatusCodes.Status409Conflict, "To konto jest już w innym stanie — odśwież.");
                return;
            }
            if (await AppendAsync(connection, tx, operatorRole, step, id, AccountKind, named, null, body.Action, now, ct) is { } no) { await Fail(ctx, no.Status, no.Error); return; }

            await using (var cmd = new SqlCommand(body.Action == "block"
                ? "UPDATE app.account SET disabled_at = @now WHERE id = @id; UPDATE app.session SET revoked_at = @now WHERE account_id = @id AND revoked_at IS NULL;"
                : "UPDATE app.account SET disabled_at = NULL WHERE id = @id;", connection, tx))
            {
                cmd.Parameters.AddWithValue("@id", named);
                cmd.Parameters.AddWithValue("@now", now);
                await cmd.ExecuteNonQueryAsync(ct);
            }
            if (body.Action == "block")
            {
                await Auth.RecoveryBlockedAsync(connection, tx, named, ct);
                foreach (var chunk in people.Chunk(500))
                {
                    var names = string.Join(", ", chunk.Select((_, i) => $"@p{i}"));
                    await using var cmd = new SqlCommand($"""
                        UPDATE app.chat_message SET schedule_state = N'failed', changed_at = @now, wait_online_from = NULL
                        WHERE schedule_state = N'pending' AND (author_role_id IN ({names}) OR author_person_id IN ({names})
                            OR author_access_id IN (SELECT h.access_id FROM app.access_holder h WHERE h.role_id IN ({names}) AND (h.until IS NULL OR h.until > @now)));
                        """, connection, tx);
                    cmd.Parameters.AddWithValue("@now", now);
                    for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@p{i}", chunk[i]);
                    await cmd.ExecuteNonQueryAsync(ct);
                }
            }
            await tx.CommitAsync(ct);
        }
        await ctx.Response.WriteAsJsonAsync(new { state = body.Action == "block" ? "blocked" : "open", head = await HeadAsync(connection, null, ct) });
    }

    /// <summary>What somebody reads who signs in to a blocked account with the right password: that it is blocked, and whom to write to. That
    /// there was a report is not said: whoever reports a person is promised that the person does not hear of it.</summary>
    internal static Task AccountBlockedAsync(HttpContext ctx)
    {
        ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
        return ctx.Response.WriteAsJsonAsync(new { error = "To konto jest zablokowane. Napisz na kontakt@recreatio.pl, jeśli się z tym nie zgadzasz.", verdict = "account-blocked" });
    }
}
