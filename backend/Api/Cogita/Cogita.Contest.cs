using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-02 (Eigentümer: „jede und jeder mit Zugang zu einer Welt startet Zawody — live, bis zu 30 Personen, die Leinwand
/// entscheidet, die Zeiten synchron auch bei schlechtem Netz") — ZAWODY (0146), eine Sitzung der Art <c>contest</c>.
///
/// <code>
///   anlegen        wer den Bereich LIEST (nicht nur, wer schreibt), mit der eigenen Rolle als Gastgeber; höchstens 5 offene je Rolle
///   wer mitmacht   jedes Gerät hat ein Geheimnis (Kopf X-Cogita-Entrant); die Kennung ist sein Abdruck — niemand antwortet
///                  unter fremdem Namen, und der Dienst zählt, ohne den versiegelten Strom zu lesen: höchstens 30 (Tabelle
///                  cogita_contest_entrant); ein Entfernter (`kick` des Gastgebers) kommt nur zurück, wenn der Gastgeber ihn wieder aufnimmt (`readmit`)
///   die Uhr        GET /cogita/clock — nur die Zeit des Dienstes, ohne Datenbank: die Geräte gleichen ihre Uhr daran ab
///                  (mehrere Proben, die mit der kürzesten Laufzeit zählt); entschieden wird auf der Leinwand
///                  (frontend/src/app/cogita/contest/)
/// </code>
/// </summary>
public static partial class Cogita
{
    /// <summary>So viele Teilnehmende hat ein Wettbewerb höchstens.</summary>
    public const int MaxEntrants = 30;
    private const int MaxOpenContests = 5;
    /// <summary>So viele Ereignisse (Antworten, Abschied) schickt eine Person höchstens — 200 Fragen, und bei schlechtem Netz jede mehrmals (2026-12-21).</summary>
    private const int MaxPostsPerEntrant = 800;
    public const string EntrantHeader = "X-Cogita-Entrant";

    /// <summary>Was ein Teilnehmer eines Wettbewerbs schicken darf (2026-12-07: „ready" — die Bestätigung des Aufrufs vor dem Start).</summary>
    private static readonly HashSet<string> ContestParticipantKinds = new(StringComparer.Ordinal) { "join", "answer", "leave", "ready" };

    private static void MapContest(WebApplication app)
    {
        app.MapGet("/cogita/clock", (HttpContext ctx) =>
        {
            ctx.Response.Headers.CacheControl = "no-store";
            return Results.Json(new { now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() });
        });
    }

    /// <summary>
    /// Die Kennung zu einem Geheimnis des Geräts: <c>e</c> + 24 Hexziffern seines SHA-256. Ein Geheimnis ist 32–128 Zeichen
    /// Base64url; alles andere gibt keine Kennung. (geprüft ohne Datenbank, <c>Api.Tests/CogitaChecks.cs</c>)
    /// </summary>
    public static string? EntrantId(string? secret)
    {
        if (secret is null) return null;
        var s = secret.Trim();
        if (s.Length is < 32 or > 128) return null;
        foreach (var c in s) if (!(char.IsAsciiLetterOrDigit(c) || c is '-' or '_')) return null;
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(s));
        return "e" + Convert.ToHexString(hash, 0, 12).ToLowerInvariant();
    }

    internal static string? EntrantOf(HttpContext ctx) => EntrantId(ctx.Request.Headers[EntrantHeader].ToString());

    /// <summary>Darf ein Teilnehmer eines Wettbewerbs diese Art schicken?</summary>
    public static bool IsContestParticipantKind(string kind) => ContestParticipantKinds.Contains(kind);

    /// <summary>Die Kennung, die ein Ereignis offen nennt (<c>{"participant": …}</c>) — sonst <c>null</c>.</summary>
    public static string? ParticipantNamed(string? plain)
    {
        if (string.IsNullOrEmpty(plain)) return null;
        try
        {
            using var doc = JsonDocument.Parse(plain);
            return doc.RootElement.ValueKind == JsonValueKind.Object && doc.RootElement.TryGetProperty("participant", out var p) && p.ValueKind == JsonValueKind.String
                ? p.GetString()
                : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    /// <summary>Wie viele offene Wettbewerbe diese Rolle schon führt (die letzten 24 Stunden).</summary>
    private static async Task<int> OpenContestsAsync(SqlConnection connection, Guid hostRole, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT COUNT(*) FROM app.cogita_session
            WHERE host_role_id = @host AND kind = N'contest' AND state NOT IN (N'finished', N'closed')
              AND created_at > DATEADD(hour, -24, SYSDATETIMEOFFSET());
            """, connection);
        cmd.Parameters.AddWithValue("@host", hostRole);
        return (int)(await cmd.ExecuteScalarAsync(ct) ?? 0);
    }

    /// <summary>
    /// DAS TOR EINES WETTBEWERBS vor dem Anhängen: jedes Ereignis eines Teilnehmers nennt offen die Kennung, die zum Geheimnis
    /// seines Geräts gehört; <c>join</c> nimmt auf (höchstens 30, Entfernte nie wieder), alles andere nur von Aufgenommenen.
    /// <c>kick</c> des Gastgebers entfernt. <c>null</c>: alles gut.
    /// </summary>
    private static async Task<(int Status, string Message)?> ContestGateAsync(
        HttpContext ctx, SqlConnection connection, Presence presence,
        IReadOnlyList<(Guid Id, string Kind, Guid? Role, Guid? Person, Guid? Seat, int Epoch, byte[]? Sealed, string? Plain)> events)
    {
        var ct = ctx.RequestAborted;
        var sessionId = presence.Session.Id;
        string? entrant = null;
        foreach (var e in events)
        {
            if (e.Kind == "kick")
            {
                if (!presence.Host) return (StatusCodes.Status403Forbidden, "To zdarzenie wysyła gospodarz.");
                var who = ParticipantNamed(e.Plain);
                if (who is null || who.Length > 64) return (StatusCodes.Status400BadRequest, "Kogo usunąć?");
                await using var kick = new SqlCommand("""
                    UPDATE app.cogita_contest_entrant SET removed_at = COALESCE(removed_at, SYSDATETIMEOFFSET()) WHERE session_id = @s AND participant = @p;
                    """, connection);
                kick.Parameters.AddWithValue("@s", sessionId);
                kick.Parameters.AddWithValue("@p", who);
                await kick.ExecuteNonQueryAsync(ct);
                continue;
            }
            /*
                2026-12-04 (Eigentümer: „was passiert mit jemandem, der hinausgeworfen wurde — er soll wieder hinein können") — DER
                GASTGEBER NIMMT WIEDER AUF: wer entfernt war, darf wieder antworten (Platz unter den 30 vorausgesetzt). Wer nur die
                Verbindung verlor, braucht das nicht: sein Gerät behält sein Geheimnis und ist mit demselben Link sofort wieder da.
            */
            if (e.Kind == "readmit")
            {
                if (!presence.Host) return (StatusCodes.Status403Forbidden, "To zdarzenie wysyła gospodarz.");
                var who = ParticipantNamed(e.Plain);
                if (who is null || who.Length > 64) return (StatusCodes.Status400BadRequest, "Kogo przywrócić?");
                await using var back = new SqlCommand("""
                    BEGIN TRANSACTION;
                    DECLARE @held int = (SELECT 1 FROM app.cogita_session WITH (UPDLOCK, ROWLOCK) WHERE id = @s);
                    UPDATE app.cogita_contest_entrant SET removed_at = NULL
                     WHERE session_id = @s AND participant = @p AND removed_at IS NOT NULL
                       AND (SELECT COUNT(*) FROM app.cogita_contest_entrant WHERE session_id = @s AND removed_at IS NULL) < @max;
                    COMMIT TRANSACTION;
                    SELECT CASE WHEN removed_at IS NULL THEN 1 ELSE 2 END FROM app.cogita_contest_entrant WHERE session_id = @s AND participant = @p;
                    """, connection);
                back.Parameters.AddWithValue("@s", sessionId);
                back.Parameters.AddWithValue("@p", who);
                back.Parameters.AddWithValue("@max", MaxEntrants);
                var state = await back.ExecuteScalarAsync(ct);
                if (state is int and 2) return (StatusCodes.Status409Conflict, $"Zawody są pełne ({MaxEntrants} osób).");
                continue;
            }
            if (!ParticipantKinds.Contains(e.Kind)) continue;
            if (!ContestParticipantKinds.Contains(e.Kind)) return (StatusCodes.Status400BadRequest, "Tego w zawodach się nie wysyła.");
            entrant ??= EntrantOf(ctx);
            if (entrant is null) return (StatusCodes.Status400BadRequest, "Brak identyfikatora uczestnika.");
            if (ParticipantNamed(e.Plain) != entrant) return (StatusCodes.Status403Forbidden, "Odpowiadasz tylko za siebie.");

            if (e.Kind == "join")
            {
                /*
                    Beitritte einer Sitzung nacheinander: zuerst die Zeile der Sitzung sperren (UPDLOCK), dann zählen. Zwei
                    Bereichssperren auf der Tabelle der Teilnehmenden in verschiedener Folge liefen bei 30 gleichzeitigen
                    Beitritten (ein QR an der Wand) in Deadlocks (geprüft auf LocalDB, 2026-12-02).
                */
                await using var admit = new SqlCommand("""
                    BEGIN TRANSACTION;
                    DECLARE @held int = (SELECT 1 FROM app.cogita_session WITH (UPDLOCK, ROWLOCK) WHERE id = @s);
                    IF NOT EXISTS (SELECT 1 FROM app.cogita_contest_entrant WHERE session_id = @s AND participant = @p)
                       AND (SELECT COUNT(*) FROM app.cogita_contest_entrant WHERE session_id = @s AND removed_at IS NULL) < @max
                        INSERT INTO app.cogita_contest_entrant (session_id, participant, joined_at) VALUES (@s, @p, SYSDATETIMEOFFSET());
                    COMMIT TRANSACTION;
                    SELECT CASE WHEN removed_at IS NULL THEN 1 ELSE 2 END FROM app.cogita_contest_entrant WHERE session_id = @s AND participant = @p;
                    """, connection);
                admit.Parameters.AddWithValue("@s", sessionId);
                admit.Parameters.AddWithValue("@p", entrant);
                admit.Parameters.AddWithValue("@max", MaxEntrants);
                var state = await admit.ExecuteScalarAsync(ct);
                if (state is null) return (StatusCodes.Status409Conflict, $"Zawody są pełne ({MaxEntrants} osób).");
                if (state is int and 2) return (StatusCodes.Status403Forbidden, "Gospodarz usunął Cię z tych zawodów.");
                continue;
            }

            /* Gezählt wird beim Prüfen: eine Person füllt den Strom der Sitzung nicht allein (sonst wäre er für alle zu). */
            await using var check = new SqlCommand("""
                UPDATE app.cogita_contest_entrant SET posted = posted + 1
                OUTPUT CASE WHEN inserted.removed_at IS NOT NULL THEN 2 WHEN inserted.posted > @max THEN 3 ELSE 1 END
                WHERE session_id = @s AND participant = @p;
                """, connection);
            check.Parameters.AddWithValue("@s", sessionId);
            check.Parameters.AddWithValue("@p", entrant);
            check.Parameters.AddWithValue("@max", MaxPostsPerEntrant);
            var row = await check.ExecuteScalarAsync(ct);
            if (row is null) return (StatusCodes.Status403Forbidden, "Najpierw dołącz do zawodów.");
            if (row is int and 2) return (StatusCodes.Status403Forbidden, "Gospodarz usunął Cię z tych zawodów.");
            if (row is int and 3) return (StatusCodes.Status429TooManyRequests, "Za dużo odpowiedzi.");
        }
        return null;
    }
}
