namespace Api;

/// <summary>Handle endpoint failures inside CORS so browsers can read the error response.</summary>
public sealed class ApiErrorMiddleware(RequestDelegate next, ILogger<ApiErrorMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception exception) when (!context.Response.HasStarted)
        {
            // Log the route template, never a seat token, query string, or request body.
            var route = (context.GetEndpoint() as Microsoft.AspNetCore.Routing.RouteEndpoint)?.RoutePattern.RawText;
            var fault = ServiceFault.Of(exception);
            var nothingSaved = ServiceFault.NothingSaved(context);
            // 2026-12-29 — where an assistant calls, what an exception says may hold its words or somebody's content: only its kind.
            if (AiMcpLog.Speaks(context.Request.Path))
                logger.LogError("API request failed. TraceId: {TraceId}; endpoint: {Endpoint}; fault: {Fault}; kind: {Kind}",
                    context.TraceIdentifier, route ?? "unknown", fault?.Code ?? "unknown", AiMcpLog.Kind(exception));
            else
                logger.LogError(exception, "API request failed. TraceId: {TraceId}; endpoint: {Endpoint}; fault: {Fault}; nothing saved: {NothingSaved}",
                    context.TraceIdentifier, route ?? "unknown", fault?.Code ?? "unknown", nothingSaved);

            // Do not Clear(): that would also remove CORS headers and callbacks.
            context.Response.StatusCode = StatusCodes.Status500InternalServerError;
            context.Response.ContentLength = null;
            context.Response.Headers.CacheControl = "no-store";
            await context.Response.WriteAsJsonAsync(new
            {
                error = $"{(nothingSaved ? "Nic nie zapisano. " : "")}{fault?.Said ?? "Błąd usługi."} Spróbuj ponownie. Kod zgłoszenia: {context.TraceIdentifier}",
                traceId = context.TraceIdentifier,
                code = fault?.Code,
                nothingSaved
            }, context.RequestAborted);
        }
        // 2026-12-29 — an answer to an assistant has begun already: the server would write the exception with its message, so it ends here.
        catch (Exception exception) when (AiMcpLog.Speaks(context.Request.Path))
        {
            logger.LogError("API answer broke off. TraceId: {TraceId}; kind: {Kind}", context.TraceIdentifier, AiMcpLog.Kind(exception));
            context.Abort();
        }
    }
}
