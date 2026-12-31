using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 — WHAT KIND OF FAILURE IT WAS. An exception nobody expected used to reach the browser as "service error" and nothing else, so
/// a full database looked the same as a busy one. The answer now names the kind (<see cref="Code"/>, which the browser says in its
/// language) and, where the endpoint knows it, that nothing was saved. The details stay in the log, under the trace id.
/// </summary>
public static class ServiceFault
{
    /// <param name="Code">The word for the browser: <c>dbTimeout</c>, <c>dbBusy</c>, <c>dbFull</c>, <c>dbUnreachable</c>, <c>memory</c>.</param>
    /// <param name="Said">The Polish sentence, for a page that does not know the word yet.</param>
    public sealed record Kind(string Code, string Said);

    private static readonly Kind Timeout = new("dbTimeout", "Baza danych nie zdążyła odpowiedzieć na czas.");
    private static readonly Kind Busy = new("dbBusy", "Baza danych jest teraz zajęta innym zapisem.");
    private static readonly Kind Full = new("dbFull", "W bazie danych skończyło się miejsce.");
    private static readonly Kind Unreachable = new("dbUnreachable", "Usługa nie ma teraz połączenia z bazą danych.");
    private static readonly Kind Memory = new("memory", "Usłudze zabrakło pamięci na to zadanie.");

    /// <summary>The kind of a failure — <c>null</c>: nothing more to say than that it happened.</summary>
    public static Kind? Of(Exception? e) => e switch
    {
        null => null,
        SqlException sql => sql.Errors.Cast<SqlError>().Select(one => OfNumber(one.Number)).FirstOrDefault(k => k is not null) ?? OfNumber(sql.Number),
        OutOfMemoryException => Memory,
        _ => Of(e.InnerException)
    };

    /// <summary>The numbers of SQL Server that say something a person can act on.</summary>
    public static Kind? OfNumber(int number) => number switch
    {
        -2 => Timeout,
        /* 51701 is our own: the lock of the entrances did not come free in time (EntryGate.LockAsync). */
        1204 or 1205 or 1222 or 3960 or 8645 or 8651 or 51701 => Busy,
        701 or 802 or 8902 => Memory,
        /* No space: filegroup, file, the size quota of the database, the transaction log. */
        1101 or 1105 or 1827 or 5149 or 9002 => Full,
        -1 or 2 or 20 or 53 or 64 or 121 or 233 or 258 or 4060 or 10053 or 10054 or 10060 or 10061 or 11001 or 18456 => Unreachable,
        _ => null
    };

    /*
     * WAS ANYTHING SAVED? A save that goes in one transaction says so while it runs: until the commit is sent, a failure left nothing
     * behind. From then on nobody can know from here, and the answer does not claim it.
     */
    private static readonly object NothingSavedKey = new();

    public static void NothingSavedYet(HttpContext ctx) => ctx.Items[NothingSavedKey] = true;
    public static void MayBeSaved(HttpContext ctx) => ctx.Items.Remove(NothingSavedKey);
    public static bool NothingSaved(HttpContext ctx) => ctx.Items.ContainsKey(NothingSavedKey);
}
