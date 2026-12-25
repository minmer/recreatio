using Api;
using Microsoft.Data.SqlClient;

/// <summary>
/// Joint 5 of the common goal — "may the service keep what is the person's alone?". For now "no" for every account, and
/// the browser says the same (<c>core/ownKeys.ts</c>, <c>app-people-check</c>).
/// </summary>
internal static class OwnKeysChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        await using var unopened = new SqlConnection();
        check(!await OwnKeys.HasOwnKeysAsync(unopened, Guid.NewGuid()), "own keys: no for every account");
        check(!await OwnKeys.HasOwnKeysAsync(unopened, Guid.Empty), "own keys: nobody has none either");

        Console.WriteLine($"OwnKeysChecks: {count} checks passed.");
    }
}
