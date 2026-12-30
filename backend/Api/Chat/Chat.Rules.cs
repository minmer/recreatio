using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0170 — MY RULES "NO NEW CONVERSATION WITH THIS PERSON": the list, making one, lifting one. What a rule does:
/// <see cref="ContactRules"/>. Only signed-in accounts; nothing here ever says anything to the other one.
/// </summary>
public static partial class Chat
{
    /// <summary>More than this nobody makes by hand.</summary>
    private const int MostRules = 500;
    private const int MostRuleLabel = 1024;

    private const string RuleNotReady = "Tego jeszcze nie da się tu ustawić. Spróbuj ponownie później.";
    private const string RuleNoPerson = "Tej osoby tu nie widzisz.";
    private const string RuleMyself = "To Ty.";
    private const string RuleOffice = "Tę rolę ma kilka osób. Wybierz jedną z nich.";
    private const string RuleNobody = "Za tą rolą nie stoi teraz nikt.";
    private const string RuleOnlyTwo = "To działa tylko w rozmowie z jedną osobą.";
    private const string RuleTooMany = "Masz już bardzo dużo takich ustawień. Najpierw cofnij któreś z nich.";

    private static void MapRules(WebApplication app)
    {
        app.MapGet("/workspace/contact-rules", RulesAsync);
        app.MapPost("/workspace/contact-rules", MakeRuleAsync);
        app.MapDelete("/workspace/contact-rules/{id:guid}", LiftRuleAsync);
    }

    /// <summary>
    /// My rules. <c>ready: false</c> - the table is not there yet (before 0170): the browser offers the choice nowhere. Whom a rule is
    /// against stands only in the sealed label, as I named the person; an account behind it is not told.
    /// </summary>
    private static async Task RulesAsync(HttpContext ctx, Db db)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var ready = await Schema.ContactRulesAsync(connection, ctx.RequestAborted);
        var rules = new List<object>();
        if (ready)
        {
            await using var cmd = new SqlCommand($"""
                SELECT r.id, r.label_sealed, r.created_at FROM app.contact_rule r
                 WHERE r.account_id = @me AND NOT EXISTS (SELECT 1 FROM app.contact_rule x WHERE x.account_id = @me AND x.id < r.id AND {ContactRules.OneEntry("x", "r")})
                 ORDER BY r.created_at DESC;
                """, connection);
            cmd.Parameters.AddWithValue("@me", who.Value.AccountId);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
                rules.Add(new { id = Ids.ToText(reader.GetGuid(0)), labelSealed = reader.IsDBNull(1) ? null : Base64Url.Encode((byte[])reader[1]), createdAt = reader.GetDateTimeOffset(2) });
        }
        await ctx.Response.WriteAsJsonAsync(new { ready, rules });
    }

    /// <summary>
    /// Whom: the other one of a conversation (<c>chatId</c>), a person (<c>roleId</c>) or somebody with a personal link (<c>seatId</c>).
    /// <c>remove</c>: delete this conversation in the same transaction, said as in <c>DELETE /workspace/chat/{id}?expect=</c>.
    /// Every request makes its own row, also when there is one against the same person already: neither the answer nor the length of the
    /// list may say that two links or two persons are one human.
    /// </summary>
    public sealed record RuleRequest(string? ChatId, string? RoleId, string? SeatId, string? LabelSealed, string? Remove);

    private static async Task MakeRuleAsync(HttpContext ctx, Db db, IConfiguration config, RuleRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var ct = ctx.RequestAborted;
        var me = who.Value.AccountId;

        byte[]? label = null;
        var named = new[] { body.ChatId, body.RoleId, body.SeatId }.Where(x => x is not null).ToList();
        if (named.Count != 1 || !Guid.TryParse(named[0], out var target) || (body.Remove is not null && (body.ChatId is null || body.Remove is not (ChatHidden.Mine or ChatHidden.All)))
            || (body.LabelSealed is not null && (!Base64Url.TryDecode(body.LabelSealed, out label) || label.Length is 0 or > MostRuleLabel)))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna prośba.");
            return;
        }

        await using var connection = await db.OpenAsync(ct);
        if (!await Schema.ContactRulesAsync(connection, ct)) { await Fail(ctx, StatusCodes.Status503ServiceUnavailable, RuleNotReady); return; }

        /* Whom I mean: an account, or a link nobody holds yet (or several do). */
        Guid? account = null, seat = null;
        (ChatRow Chat, List<Guid> Mine, string Mode)? remove = null;
        if (body.ChatId is not null)
        {
            var read = await ReadableAsync(ctx, db, connection, target);
            if (read is null) return;
            var (chat, mine, _) = read.Value;
            if (chat.Kind == "seat" && chat.SeatId is { } person) seat = person;
            else if (chat.Kind == "direct")
            {
                var other = await ContactRules.OtherOfPairAsync(connection, null, chat.PairKey, me, ct);
                if (other.Count == 1) account = other.First();
                else
                {
                    var sides = (await ContactRules.AccountsOfRolesAsync(connection, null, [.. chat.PairKey!.Split('|').Select(Guid.Parse)], ct)).Values;
                    await Fail(ctx, StatusCodes.Status409Conflict, sides.Any(s => s.Count(a => a != me) > 1) ? RuleOffice : RuleNobody);
                    return;
                }
            }
            else { await Fail(ctx, StatusCodes.Status409Conflict, RuleOnlyTwo); return; }

            if (body.Remove is not null)
            {
                if (await RemovalModeAsync(ctx, connection, config, chat, mine, body.Remove) is not { } mode) return;
                remove = (chat, mine, mode);
            }
        }
        else
        {
            var bySeat = body.SeatId is not null;
            if (!await Where.SeesAsync(connection, me, bySeat, target, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, RuleNoPerson); return; }
            if (bySeat) seat = target;
            else
            {
                var behind = (await ContactRules.AccountsOfRolesAsync(connection, null, [target], ct))[target];
                if (behind.Contains(me) && behind.Count == 1) { await Fail(ctx, StatusCodes.Status409Conflict, RuleMyself); return; }
                if (behind.Count != 1) { await Fail(ctx, StatusCodes.Status409Conflict, behind.Count == 0 ? RuleNobody : RuleOffice); return; }
                account = behind.First();
            }
        }

        if (seat is { } link)
        {
            var behind = await ContactRules.AccountsOfSeatAsync(connection, null, link, ct);
            if (behind.Contains(me)) { await Fail(ctx, StatusCodes.Status409Conflict, RuleMyself); return; }
            /* One account holds it: the rule stands on the account at once, and stays when the link ends. */
            if (behind.Count == 1) (account, seat) = (behind.First(), null);
        }

        var files = new List<Guid>();
        DateTimeOffset? hiddenAt = null;
        await using (var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct))
        {
            await using (var many = new SqlCommand("SELECT COUNT(*) FROM app.contact_rule WHERE account_id = @me;", connection, tx))
            {
                many.Parameters.AddWithValue("@me", me);
                if ((int)(await many.ExecuteScalarAsync(ct))! >= MostRules) { await Fail(ctx, StatusCodes.Status409Conflict, RuleTooMany); return; }
            }
            /* THE RULE FIRST, the conversation after it: a message on its way holds the rules it has read (ContactRules.cs). */
            await using (var add = new SqlCommand("""
                INSERT INTO app.contact_rule (id, account_id, against_account_id, against_access_id, label_sealed, created_at)
                VALUES (@id, @me, @account, @seat, @label, SYSDATETIMEOFFSET());
                """, connection, tx))
            {
                add.Parameters.AddWithValue("@id", Ids.NewId());
                add.Parameters.AddWithValue("@me", me);
                add.Parameters.Add("@account", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)account ?? DBNull.Value;
                add.Parameters.Add("@seat", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)seat ?? DBNull.Value;
                add.Parameters.Add("@label", System.Data.SqlDbType.VarBinary, MostRuleLabel).Value = (object?)label ?? DBNull.Value;
                await add.ExecuteNonQueryAsync(ct);
            }

            if (remove is { } r)
            {
                /* The moment is taken here: whatever was still on its way when the rule waited for it is hidden with the rest. */
                var now = DateTimeOffset.UtcNow;
                files = (await RemoveRowsAsync(connection, tx, r.Chat.Id, r.Chat.AreaId, r.Mode, me, r.Mine, now, ct)).Files;
                if (r.Mode == ChatHidden.Mine) hiddenAt = now;
            }
            await tx.CommitAsync(ct);
        }

        DropFiles(config, files);
        await ctx.Response.WriteAsJsonAsync(new { ruled = true, removed = remove is not null, hiddenAt });
    }

    /// <summary>Lift a rule: this entry of the list is gone, no other. No history.</summary>
    private static async Task LiftRuleAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await Schema.ContactRulesAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status503ServiceUnavailable, RuleNotReady); return; }
        if (!await ContactRules.LiftAsync(connection, who.Value.AccountId, id, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Tego ustawienia już nie ma.");
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { lifted = true });
    }
}
