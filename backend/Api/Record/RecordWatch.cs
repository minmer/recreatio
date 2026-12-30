using System.Diagnostics;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WHEN THE SIGNED RECORD IS CHECKED, AND WHAT THE OPERATOR SEES OF IT (PEOPLE-AND-GROUPS.md §15.4).
///
/// <para>
/// Once a day at 3:10 (Warsaw). A service that slept at that hour does it a few minutes after it wakes; a service that
/// was started again on the same day does not repeat it — when it was done stands in the file. One run at a time, also
/// between two processes (a lock beside the file). A run that fails is written to the log and tried again later;
/// nothing else in the service notices.
/// </para>
///
/// <code>
///   GET  /workspace/record-check[?at=&amp;root=]   the last run; with at and root: is what this browser saw then still there?
///   POST /workspace/record-check/run           now
///   POST /workspace/record-check/known         { run } — the operator knows about these findings
/// </code>
///
/// <para>Only for the operator (<see cref="Reports.AsOperatorAsync"/>). Settings: <c>RecordCheck:Directory</c> (where the
/// second place is; otherwise <c>private-record-check</c> beside the program), <c>RecordCheck:Enabled</c>.</para>
/// </summary>
public sealed class RecordWatch(Db db, IConfiguration config, ILogger<RecordWatch> log) : BackgroundService
{
    internal static readonly TimeOnly Quiet = new(3, 10);

    /// <summary>Entries of the last minutes wait for the next run: some of them may just be being written.</summary>
    internal static readonly TimeSpan Settling = TimeSpan.FromMinutes(10);

    private static volatile int findings;

    /// <summary>How many findings and notices wait for the operator (the bell, Notify.Duties.cs).</summary>
    internal static int Findings => findings;

    private readonly SemaphoreSlim one = new(1, 1);
    private readonly string directory = DirectoryOf(config);

    /// <summary>What the answers need — without the chains, which stay in the file.</summary>
    private sealed record View(DateTimeOffset Since, IReadOnlyList<Notice> Notices, LastRun? Last, IReadOnlyList<Seal> Seals, IReadOnlyList<Acknowledged> Acknowledged);

    private volatile View? view;
    private volatile bool loaded, running, unwritable;
    private long progress;
    private DateTimeOffset? failedAt;

    internal static string DirectoryOf(IConfiguration config) =>
        Path.GetFullPath(config["RecordCheck:Directory"] is { Length: > 0 } own ? own : Path.Combine(AppContext.BaseDirectory, "private-record-check"));

    public static void Map(WebApplication app)
    {
        app.MapGet("/workspace/record-check", (HttpContext ctx, Db db, IConfiguration config, RecordWatch watch) => watch.ShowAsync(ctx, db, config));
        app.MapPost("/workspace/record-check/run", (HttpContext ctx, Db db, IConfiguration config, RecordWatch watch) => watch.RunNowAsync(ctx, db, config));
        app.MapPost("/workspace/record-check/known",
            (HttpContext ctx, Db db, IConfiguration config, RecordWatch watch, KnownRequest body) => watch.KnownAsync(ctx, db, config, body));
    }

    public sealed record KnownRequest(string? Run);

    /* -- When ----------------------------------------------------------------------------------------------------- */

    private static TimeZoneInfo Zone => Zones.Find(Zones.Home) ?? TimeZoneInfo.Utc;

    /// <summary>Is a run due? The last quiet hour that has passed has no run after it yet — or the last run lies in the future.</summary>
    internal static bool Due(DateTimeOffset now, DateTimeOffset? last, TimeZoneInfo zone)
    {
        if (last is not { } was || was > now + Settling) return true;
        var local = TimeZoneInfo.ConvertTime(now, zone).DateTime;
        var hour = local.Date + Quiet.ToTimeSpan();
        if (local < hour) hour = hour.AddDays(-1);
        return was < new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(hour, DateTimeKind.Unspecified), zone), TimeSpan.Zero);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!config.GetValue("RecordCheck:Enabled", true)) return;
        try
        {
            /* First everything that people wait for; the check comes after. */
            await Task.Delay(TimeSpan.FromMinutes(3), stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                var now = DateTimeOffset.UtcNow;
                if (Due(now, Current()?.Last?.At, Zone) && (failedAt is not { } failed || now - failed > TimeSpan.FromHours(2) || failed > now))
                    await RunAsync(null, stoppingToken, daily: true);
                await Task.Delay(TimeSpan.FromMinutes(10), stoppingToken);
            }
        }
        catch (OperationCanceledException) { /* the service ends */ }
    }

    /* -- One run -------------------------------------------------------------------------------------------------- */

    private View? Current()
    {
        if (!loaded)
        {
            try { Show(RecordState.Load(directory, out _)); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { log.LogWarning(e, "The kept state of the record cannot be read."); }
            loaded = true;
        }
        return view;
    }

    private void Show(RecordState? state)
    {
        view = state is null ? null : new View(state.Since, [.. state.Notices], state.Last, [.. state.Seals], [.. state.Acknowledged]);
        findings = state?.Waiting ?? 0;
        loaded = true;
    }

    /// <summary>The lock between two processes that use the same place; <c>null</c>: the other one is at it, or nothing can be written there.</summary>
    private FileStream? Lock()
    {
        try
        {
            Directory.CreateDirectory(directory);
            var held = new FileStream(Path.Combine(directory, "record-check.lock"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None, 1, FileOptions.DeleteOnClose);
            unwritable = false;
            return held;
        }
        catch (IOException e) when ((e.HResult & 0xFFFF) is 32 or 33)
        {
            log.LogInformation("The signed record is being checked by another process: {Message}", e.Message);
            return null;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            log.LogError(e, "Nothing can be written in {Directory}: the state of the record cannot be kept there.", directory);
            unwritable = true;
            return null;
        }
    }

    /// <summary>
    /// One run, and never two at once. <c>false</c>: another one is under way, or it failed (that is in the log).
    /// Nothing it meets leaves this method, except that the service ends. <paramref name="daily"/>: only if another
    /// process has not done it in the meantime.
    /// </summary>
    internal async Task<bool> RunAsync(RecordCheck.Settings? settings, CancellationToken ct, bool daily = false)
    {
        if (!await one.WaitAsync(daily ? TimeSpan.FromMinutes(5) : TimeSpan.FromSeconds(30), ct)) return false;
        running = true;
        Interlocked.Exchange(ref progress, 0);
        try
        {
            await using var held = Lock();
            if (held is null && !unwritable) return false;

            var at = DateTimeOffset.UtcNow;
            var before = RecordState.Load(directory, out var trouble);
            if (daily && before?.Last is { } done && !Due(at, done.At, Zone)) { Show(before); return true; }
            if (trouble != Trouble.None)
            {
                log.LogError("The kept state of the record: {Trouble}.", trouble);
                RecordState.PutAside(directory, at);
            }

            var state = await CheckAsync(before, at, trouble, settings ?? new RecordCheck.Settings { Progress = n => Interlocked.Exchange(ref progress, n) }, ct);
            try { state.Save(directory); unwritable = false; }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                unwritable = true;
                log.LogError(e, "The state of the record cannot be kept in {Directory}.", directory);
            }
            Show(state);
            failedAt = null;
            if (state.Last is { Found: > 0 } last)
                log.LogError("The signed record was checked: {Found} findings, {Missing} entries missing.", last.Found, last.Missing);
            foreach (var notice in state.Notices.Where(n => n.At == at)) log.LogWarning("The check of the signed record: {Notice}.", notice.What);
            return true;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (Exception e)
        {
            failedAt = DateTimeOffset.UtcNow;
            log.LogWarning(e, "The signed record could not be checked.");
            return false;
        }
        finally
        {
            running = false;
            one.Release();
        }
    }

    private async Task<RecordState> CheckAsync(RecordState? before, DateTimeOffset at, Trouble trouble, RecordCheck.Settings settings, CancellationToken ct)
    {
        var watch = Stopwatch.StartNew();
        var until = DateTimeOffset.FromUnixTimeMilliseconds((at - Settling).ToUnixTimeMilliseconds());
        var notices = new List<string>();
        if (trouble == Trouble.Older) notices.Add("older");
        else if (before is null) notices.Add(trouble == Trouble.Unreadable ? "unreadable" : "new");
        if (before?.TurnBack(at) == true) notices.Add("clock");
        /* Never before the last look: a clock that was put back a little must not make the record look shorter. */
        if (before?.UpTo is { } upTo && upTo >= until) until = upTo.AddMilliseconds(1);

        await using var connection = await db.OpenAsync(ct);
        var run = await RecordCheck.RunAsync(connection, before, until, [.. before?.Seals.Select(s => s.At) ?? []], settings, ct);
        return RecordState.After(before, run, at, watch.ElapsedMilliseconds, [.. notices]);
    }

    /* -- What a browser saw ----------------------------------------------------------------------------------------- */

    private (DateTimeOffset At, string Root, string? Run, bool Inside)? asked;

    /// <summary>A pass through the whole record for one question of a browser: so many in ten minutes, and no more.</summary>
    internal const int Questions = 6;
    private readonly Queue<DateTimeOffset> questions = new();

    /// <summary>
    /// Is everything this browser saw at <paramref name="at"/> still there? Mostly one of the kept seals answers; one that
    /// is older or from another place is reckoned from the record. <c>null</c>: not now (a run is under way, or it was asked too often).
    /// </summary>
    internal async Task<bool?> InsideAsync(DateTimeOffset at, string root, CancellationToken ct)
    {
        var now = Current();
        var last = now?.Last;
        if (last is { Found: 0 } && now!.Seals.Any(s => s.At == at && s.Root == root)) return true;
        if (asked is { } known && known.At == at && known.Root == root && known.Run == last?.Id) return known.Inside;

        if (!await one.WaitAsync(TimeSpan.FromSeconds(1), ct)) return null;
        try
        {
            var moment = DateTimeOffset.UtcNow;
            while (questions.TryPeek(out var first) && (moment - first).Duration() > TimeSpan.FromMinutes(10)) questions.Dequeue();
            if (questions.Count >= Questions) return null;
            questions.Enqueue(moment);

            await using var connection = await db.OpenAsync(ct);
            var run = await RecordCheck.RunAsync(connection, null, at, [],
                new RecordCheck.Settings { Verify = false, Portion = 500, Rest = took => took / 4 }, ct);
            var inside = Crypto.ToHex(run.Root) == root;
            asked = (at, root, last?.Id, inside);
            return inside;
        }
        finally
        {
            one.Release();
        }
    }

    /* -- Answers --------------------------------------------------------------------------------------------------- */

    private async Task ShowAsync(HttpContext ctx, Db db, IConfiguration config)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await Reports.AsOperatorAsync(ctx, db, connection, config) is null) return;

        bool? inside = null;
        if (long.TryParse(ctx.Request.Query["at"], out var ms) && ms is > 0 and < 253402300799999
            && ctx.Request.Query["root"].ToString() is { Length: 64 } root)
        {
            var at = DateTimeOffset.FromUnixTimeMilliseconds(ms);
            if (at <= DateTimeOffset.UtcNow) inside = await InsideAsync(at, root.ToLowerInvariant(), ctx.RequestAborted);
        }
        await AnswerAsync(ctx, connection, inside);
    }

    private async Task AnswerAsync(HttpContext ctx, SqlConnection connection, bool? inside)
    {
        var now = Current();
        var last = now?.Last;
        var things = last is { Findings.Count: > 0 }
            ? await RecordCheck.ThingsAsync(connection, [.. last.Findings.Where(f => f.Tag != "").Select(f => f.Tag)], ctx.RequestAborted) : [];

        await ctx.Response.WriteAsJsonAsync(new
        {
            running,
            progress = Interlocked.Read(ref progress),
            /* The clock of the service: a browser whose seal lies after it had it from a clock that was ahead. */
            now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            /* The second place: since when, what is to be said about it, and whether it can be written. */
            since = now?.Since,
            notices = (now?.Notices ?? []).Select(n => new { what = n.What, at = n.At }),
            unwritable,
            failedAt,
            last = last is null ? null : new
            {
                run = last.Id, at = last.At, chains = last.Chains, entries = last.Entries, @unchecked = last.Unchecked, known = last.Known,
                found = last.Found, compared = last.Compared, agreesUntil = last.AgreesUntil, endsEarlier = last.EndsEarlier, missing = last.Missing,
                newest = last.Newest,
                findings = last.Findings.Select(f => new { what = f.What, kind = f.Kind, seq = f.Seq, was = f.Was, now = f.Now, thing = things.GetValueOrDefault(f.Tag) })
            },
            /* What this browser keeps for next time. Milliseconds, so that it comes back exactly as it went. */
            seal = now?.Seals.Count > 0 ? new
            {
                at = now.Seals[^1].At.ToUnixTimeMilliseconds(), root = now.Seals[^1].Root, chains = now.Seals[^1].Chains, entries = now.Seals[^1].Entries
            } : null,
            acknowledged = (now?.Acknowledged ?? []).TakeLast(10).Select(a => new { at = a.At, findings = a.Findings, missing = a.Missing, notices = a.Notices }),
            inside
        });
    }

    private async Task RunNowAsync(HttpContext ctx, Db db, IConfiguration config)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await Reports.AsOperatorAsync(ctx, db, connection, config) is null) return;

        if (!running && !MayRun(DateTimeOffset.UtcNow))
        {
            ctx.Response.StatusCode = StatusCodes.Status429TooManyRequests;
            await ctx.Response.WriteAsJsonAsync(new { error = "Zapis zmian sprawdzono przed chwilą — spróbuj za minutę.", code = "record-soon" });
            return;
        }
        StartRun(ctx);
        await AnswerAsync(ctx, connection, null);
    }

    private DateTimeOffset? asOf;

    /// <summary>By hand once a minute: a run goes through the whole record.</summary>
    internal bool MayRun(DateTimeOffset now)
    {
        if (asOf is { } was && (now - was).Duration() < TimeSpan.FromMinutes(1)) return false;
        asOf = now;
        return true;
    }

    /// <summary>It goes on when the page is closed; the browser asks how far it is.</summary>
    private void StartRun(HttpContext ctx)
    {
        if (running) return;
        running = true;
        var stop = ctx.RequestServices.GetService<IHostApplicationLifetime>()?.ApplicationStopping ?? CancellationToken.None;
        _ = Task.Run(async () => { try { await RunAsync(null, stop); } catch (OperationCanceledException) { } finally { running = one.CurrentCount == 0; } }, CancellationToken.None);
    }

    private async Task KnownAsync(HttpContext ctx, Db db, IConfiguration config, KnownRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await Reports.AsOperatorAsync(ctx, db, connection, config) is null) return;

        if (!await AcceptAsync(body.Run, ctx.RequestAborted))
        {
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            await ctx.Response.WriteAsJsonAsync(new { error = "Zapis zmian sprawdzono w międzyczasie jeszcze raz — odśwież.", code = "record-moved" });
            return;
        }
        /* More were found than were listed: the next run lists the next ones. */
        if (view?.Last is { Found: > 0 }) StartRun(ctx);
        await AnswerAsync(ctx, connection, null);
    }

    /// <summary><c>false</c>: that is not the last run any more, or one is under way.</summary>
    internal async Task<bool> AcceptAsync(string? run, CancellationToken ct)
    {
        if (!await one.WaitAsync(0, ct)) return false;
        try
        {
            await using var held = Lock();
            if (held is null || RecordState.Load(directory, out _) is not { Last: { } last } state || last.Id != run) return false;
            state.Accept(DateTimeOffset.UtcNow);
            state.Save(directory);
            Show(state);
            return true;
        }
        finally
        {
            one.Release();
        }
    }
}
