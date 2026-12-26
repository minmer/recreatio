using System.Collections.Concurrent;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-26 — TELEFON UND BROWSER IM GESPRÄCH, ohne dass einer von beiden dauernd lädt.
///
/// <code>
///   pulse       zwei kurze Stempel: hat sich am Archiv, an der Warteschlange etwas getan? Wer es wissen will,
///               fragt alle paar Sekunden DAS (rund 100 Bytes) und lädt erst, wenn ein Stempel anders ist
///   watched     schaut gerade jemand im Browser auf die SMS dieses Bereichs? Nur dann fragt auch das Telefon
///               alle paar Sekunden, sonst einmal in der Minute
///   sms/known   welche dieser Abdrücke hat das Archiv schon? — das Telefon musste für EINE neue Nachricht
///               die Abdrücke ALLER holen (bei Zehntausenden mehr als ein halbes Megabyte)
/// </code>
///
/// Wer zuschaut, steht nur im Speicher: nach einem Neustart füllt es sich mit der nächsten Frage.
/// </summary>
public static partial class Phone
{
    /// <summary>So lange gilt ein Blick — der Browser fragt alle fünf Sekunden.</summary>
    public static readonly TimeSpan WatchFor = TimeSpan.FromSeconds(25);

    /// <summary>Öfter weckt das blosse Zuschauen das Telefon nicht (eine Antwort weckt es immer, <see cref="QueueAsync"/>).</summary>
    public static readonly TimeSpan WakeEvery = TimeSpan.FromMinutes(5);

    private static readonly TimeSpan MayFor = TimeSpan.FromSeconds(30);
    private const int MaxKnown = 400;

    /// <summary>Wer zuschaut, je Bereich: bis wann, und wann deshalb zuletzt geweckt wurde.</summary>
    public sealed class Watchers
    {
        private readonly ConcurrentDictionary<Guid, (DateTimeOffset Until, DateTimeOffset Woken)> areas = new();

        /// <summary>Jemand schaut (weiter) zu. Gibt zurück, ob das Telefon jetzt geweckt werden soll: nur zu Beginn, nicht zu oft.</summary>
        public bool Look(Guid area, DateTimeOffset now)
        {
            var wake = false;
            areas.AddOrUpdate(area,
                _ => { wake = true; return (now + WatchFor, now); },
                (_, had) =>
                {
                    wake = had.Until < now && now - had.Woken >= WakeEvery;
                    return (now + WatchFor, wake ? now : had.Woken);
                });
            return wake;
        }

        public bool Watched(Guid area, DateTimeOffset now) => areas.TryGetValue(area, out var had) && had.Until >= now;
    }

    private static readonly Watchers Watching = new();
    private static readonly ConcurrentDictionary<(Guid Account, Guid Area), DateTimeOffset> MayRead = new();

    private static void MapLive(WebApplication app)
    {
        app.MapGet("/workspace/phone/{areaId:guid}/pulse", PulseAsync);
        app.MapPost("/workspace/phone/{areaId:guid}/sms/known", KnownAsync);
    }

    public sealed record KnownRequest(string? Keys);

    /// <summary>Abdrücke zum Nachfragen: 1 bis 400, je 16 Bytes.</summary>
    public static bool KnownKeys(string? text, out byte[] bytes) =>
        Base64Url.TryDecode(text, out bytes) && bytes.Length is > 0 and <= 16 * MaxKnown && bytes.Length % 16 == 0;

    /// <summary>Welche der gefragten Abdrücke in einem Stapel stehen — sie wandern von <paramref name="wanted"/> nach <paramref name="found"/>.</summary>
    public static void Match(ReadOnlySpan<byte> batch, HashSet<UInt128> wanted, List<UInt128> found)
    {
        for (var at = 0; at + 16 <= batch.Length && wanted.Count > 0; at += 16)
        {
            var key = System.Buffers.Binary.BinaryPrimitives.ReadUInt128BigEndian(batch.Slice(at, 16));
            if (wanted.Remove(key)) found.Add(key);
        }
    }

    /// <summary>
    /// DER PULS. <c>side</c>: <c>reader</c> — ein Browser, in dem gerade jemand auf die SMS schaut (das zählt als
    /// Zuschauen); alles andere fragt nur (das Telefon; ein Fenster, an dem niemand sitzt).
    /// </summary>
    private static async Task PulseAsync(HttpContext ctx, Db db, Push push, Guid areaId, string? side)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var now = DateTimeOffset.UtcNow;

        /* Ob jemand hier lesen darf, gilt eine halbe Minute: sonst kostete jede Frage den Weg durch die Rollen. */
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var pass = (who.Value.AccountId, areaId);
        if (!MayRead.TryGetValue(pass, out var until) || until < now)
        {
            if (await AllowedAsync(ctx, db, connection, areaId, Capability.Read) is null) { MayRead.TryRemove(pass, out _); return; }
            if (MayRead.Count > 5000) MayRead.Clear();
            MayRead[pass] = now + MayFor;
        }

        long batches = 0, archivedAt = 0, entries = 0, movedAt = 0;
        var waiting = 0;
        await using (var cmd = new SqlCommand("""
            SELECT COUNT_BIG(*), MAX(created_at) FROM app.phone_sms_batch WHERE area_id = @area;
            SELECT COUNT_BIG(*), MAX(created_at), MAX(taken_at), MAX(done_at), MAX(cancelled_at), MAX(closed_at),
                   COALESCE(SUM(CASE WHEN state = N'waiting' OR (state = N'cancelled' AND taken_at IS NOT NULL AND closed_at IS NULL) THEN 1 ELSE 0 END), 0)
            FROM app.phone_outbox
            WHERE area_id = @area AND (state IN (N'waiting', N'taken') OR created_at > @since
                                       OR (state = N'cancelled' AND taken_at IS NOT NULL AND closed_at IS NULL));
            """, connection))
        {
            cmd.Parameters.AddWithValue("@area", areaId);
            cmd.Parameters.AddWithValue("@since", now - KeepDone);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            if (await reader.ReadAsync(ctx.RequestAborted))
            {
                batches = reader.GetInt64(0);
                archivedAt = reader.IsDBNull(1) ? 0 : reader.GetDateTimeOffset(1).UtcTicks;
            }
            await reader.NextResultAsync(ctx.RequestAborted);
            if (await reader.ReadAsync(ctx.RequestAborted))
            {
                entries = reader.GetInt64(0);
                for (var i = 1; i <= 5; i++) if (!reader.IsDBNull(i)) movedAt = Math.Max(movedAt, reader.GetDateTimeOffset(i).UtcTicks);
                waiting = reader.GetInt32(6);
            }
        }

        /* Wer eben zu schauen beginnt, weckt das Telefon einmal: was dort noch nicht im Archiv ist, kommt jetzt. */
        if (side == "reader" && Watching.Look(areaId, now)) push.Phone(areaId);

        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(new
        {
            archive = $"{batches}.{archivedAt}",
            outbox = $"{entries}.{movedAt}",
            waiting,
            watched = Watching.Watched(areaId, now)
        });
    }

    /// <summary>Welche dieser Abdrücke das Archiv schon hat — zurück kommen nur die bekannten.</summary>
    private static async Task KnownAsync(HttpContext ctx, Db db, Guid areaId, KnownRequest body)
    {
        if (!KnownKeys(body.Keys, out var asked)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne odciski."); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, db, connection, areaId, Capability.Read) is null) return;

        var wanted = new HashSet<UInt128>();
        for (var at = 0; at < asked.Length; at += 16) wanted.Add(System.Buffers.Binary.BinaryPrimitives.ReadUInt128BigEndian(asked.AsSpan(at, 16)));

        var found = new List<UInt128>();
        /* Die jüngsten zuerst: was ein Telefon noch einmal schickt, ist meistens von eben. */
        await using (var cmd = new SqlCommand("SELECT message_keys FROM app.phone_sms_batch WHERE area_id = @area ORDER BY created_at DESC;", connection))
        {
            cmd.Parameters.AddWithValue("@area", areaId);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (wanted.Count > 0 && await reader.ReadAsync(ctx.RequestAborted)) Match((byte[])reader[0], wanted, found);
            /* Alles gefunden: der Rest muss nicht mehr herüber. */
            if (wanted.Count == 0) cmd.Cancel();
        }

        var bytes = new byte[16 * found.Count];
        for (var i = 0; i < found.Count; i++) System.Buffers.Binary.BinaryPrimitives.WriteUInt128BigEndian(bytes.AsSpan(16 * i, 16), found[i]);
        await ctx.Response.WriteAsJsonAsync(new { known = Base64Url.Encode(bytes) });
    }
}
