using System.Security.Cryptography;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using ModelContextProtocol;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-12-29 — WHAT THE SERVICE'S LOG MAY SAY ABOUT AN ASSISTANT'S CALL: the name of the tool, the kind of the fault and a trace number.
/// Never a message, an argument or a result: they hold words of people (an entry's title, a question, a record of the review log), and the
/// log file lies open on the server. For every tool, old and new, in code, so that no setting of the log levels opens it again.
///
/// <list type="bullet">
/// <item><see cref="Quiet"/> stands around every tool: a fault becomes the answer here, in the same words as before, and the MCP library, which
/// would write the exception with its message, never sees one.</item>
/// <item><see cref="GuardLoggers"/> stands behind the library: whatever it writes itself, at whatever level (it writes whole messages at
/// <c>Trace</c>), only the name of the event and the type of an exception get through, and nothing below <c>Warning</c>.</item>
/// </list>
/// </summary>
public static class AiMcpLog
{
    private const string Category = "Api.AiMcp";

    /// <summary>The type of a fault and of those inside it; of a database fault also its number. Never what one says.</summary>
    internal static string Kind(Exception fault)
    {
        var kinds = new List<string>();
        for (Exception? one = fault; one is not null && kinds.Count < 6; one = one.InnerException)
            kinds.Add(one is SqlException sql ? $"{one.GetType().Name} {sql.Number}" : one.GetType().Name);
        return string.Join(" < ", kinds);
    }

    /// <summary>A number to find the line by, made here: nothing about the call is in it.</summary>
    internal static string Trace() => Convert.ToHexString(RandomNumberGenerator.GetBytes(6)).ToLowerInvariant();

    /// <summary>The filter around every tool — the first one added is the outermost.</summary>
    internal static void Quiet(IMcpRequestFilterBuilder filters) => filters.AddCallToolFilter(next => async (request, ct) =>
    {
        try { return await next(request, ct); }
        /* A fault of the protocol (an unknown tool) is an answer of its own kind: the library makes it, the guard below keeps its words out. */
        catch (McpProtocolException) { throw; }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (Exception fault)
        {
            var asked = request.Params?.Name;
            var services = request.Services!;
            /* What is no tool of this server was named by the caller: their word, not ours. */
            var tool = Known(services, asked) ? asked! : "unknown";
            var log = services.GetRequiredService<ILoggerFactory>().CreateLogger(Category);
            var said = $"An error occurred invoking '{asked}'";
            if (fault is McpException)
            {
                log.LogInformation("Tool {Tool} refused: {Kind}.", tool, fault.GetType().Name);
                said = $"{said}: {fault.Message}";
            }
            else
            {
                var trace = Trace();
                log.LogWarning("Tool {Tool} failed: {Kind}; trace {Trace}.", tool, Kind(fault), trace);
                said = $"{said}. Trace: {trace}";
            }
            return new CallToolResult { IsError = true, Content = [new TextContentBlock { Text = said }] };
        }
    });

    private static bool Known(IServiceProvider services, string? name) => name is not null
        && ((services.GetService<IOptions<McpServerOptions>>()?.Value.ToolCollection?.TryGetPrimitive(name, out _) ?? false)
            || AiMcpExtra.Tools(services).Any(t => t.ProtocolTool.Name == name));

    /// <summary>Is this an address an assistant calls? A fault there is written by its kind only (<see cref="ApiErrorMiddleware"/>).</summary>
    internal static bool Speaks(PathString path) => path.StartsWithSegments("/mcp") || path.StartsWithSegments("/ai");

    internal static void GuardLoggers(IServiceCollection services) => services.Replace(ServiceDescriptor.Singleton<ILoggerFactory>(s => new Guarded(new LoggerFactory(
        s.GetServices<ILoggerProvider>(), s.GetRequiredService<IOptionsMonitor<LoggerFilterOptions>>(), s.GetService<IOptions<LoggerFactoryOptions>>(), s.GetService<IExternalScopeProvider>()))));

    private sealed class Guarded(LoggerFactory inner) : ILoggerFactory
    {
        public ILogger CreateLogger(string categoryName) =>
            categoryName.StartsWith("ModelContextProtocol", StringComparison.Ordinal) || categoryName.StartsWith("Microsoft.Extensions.AI", StringComparison.Ordinal)
                ? new NamesOnly(inner.CreateLogger(categoryName)) : inner.CreateLogger(categoryName);
        public void AddProvider(ILoggerProvider provider) => inner.AddProvider(provider);
        public void Dispose() => inner.Dispose();
    }

    /// <summary>The name of the event (a constant of the library) and the type of the exception: no message, no state, no scope.</summary>
    private sealed class NamesOnly(ILogger inner) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => logLevel is >= LogLevel.Warning and not LogLevel.None && inner.IsEnabled(logLevel);
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (!IsEnabled(logLevel)) return;
            var line = exception is null ? eventId.Name ?? "event" : $"{eventId.Name ?? "event"}: {Kind(exception)}";
            inner.Log(logLevel, new EventId(eventId.Id, eventId.Name), line, null, static (text, _) => text);
        }
    }
}
