namespace Api;

/// <summary>
/// 2026-11-30 — NIEMAND SCHREIBT IM NAMEN EINES ANDEREN (CSRF).
///
/// Die Sitzung reist in einem Keks mit <c>SameSite=None</c>, weil Browser und Dienst auf verschiedenen
/// Herkünften liegen. Damit schickt der Browser ihn auch dann mit, wenn eine FREMDE Seite den Dienst aufruft.
/// Vor Aufrufen mit JSON-Rumpf schützt die Vorabfrage (CORS) — ein POST ohne Rumpf aber ist ein „einfacher"
/// Aufruf: ein Formular auf irgendeiner Seite hätte ihn mit der Sitzung des Besuchers abgeschickt
/// (einen Verantwortlichen schliessen, ein Hausstand-Dokument löschen, abmelden).
///
/// Jeder Browser nennt bei einem schreibenden Aufruf über Herkünfte hinweg, woher er kommt (<c>Origin</c>).
/// Kommt der Keks der Sitzung mit und steht die Herkunft weder in der Liste der eigenen Seiten
/// (<c>Api:Origins</c>, dieselbe wie für CORS) noch ist sie der Dienst selbst, wird abgelehnt.
///
/// Was durchgeht, wie bisher: alles Lesende; alles ohne Sitzungskeks (Links, Sitzplätze, Thunderbird,
/// Assistenten — sie weisen sich anders aus); alles ohne <c>Origin</c> (kein Browser).
/// </summary>
public static class OriginGuard
{
    public const string Refused = "Ta strona nie może wykonywać działań w Twoim imieniu.";

    /// <param name="host">Die Adresse, unter der der Dienst gerufen wurde (<c>Host</c>) — dieselbe Herkunft geht immer.</param>
    public static bool Allowed(string method, bool hasSession, string? origin, string host, IReadOnlyCollection<string> origins)
    {
        if (HttpMethods.IsGet(method) || HttpMethods.IsHead(method) || HttpMethods.IsOptions(method)) return true;
        if (!hasSession || string.IsNullOrEmpty(origin)) return true;
        if (origins.Contains(origin, StringComparer.OrdinalIgnoreCase)) return true;

        return Uri.TryCreate(origin, UriKind.Absolute, out var from)
            && string.Equals(from.Authority, host, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>Nach <c>UseCors</c> einhängen: die Ablehnung trägt dann die CORS-Kopfzeilen.</summary>
    public static IApplicationBuilder UseOriginGuard(this IApplicationBuilder app, IReadOnlyCollection<string> origins) =>
        app.Use(async (ctx, next) =>
        {
            var origin = ctx.Request.Headers.Origin.ToString();
            if (Allowed(ctx.Request.Method, ctx.Request.Cookies.ContainsKey(Auth.Cookie), origin, ctx.Request.Host.Value ?? "", origins))
            {
                await next(ctx);
                return;
            }

            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            ctx.Response.Headers.CacheControl = "no-store";
            await ctx.Response.WriteAsJsonAsync(new { error = Refused }, ctx.RequestAborted);
        });
}
