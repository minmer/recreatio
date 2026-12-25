using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// KEYS MADE IN THE BROWSER (joint 5 of the common goal): has this account keys that the service has never been able to
/// open? Only then may the service keep for it what must stay the person's alone (the collection <c>notes</c>).
///
/// <para>
/// Today the answer is "no" for every account; it tells the truth once signing in no longer hands the service what
/// opens the account's keys. The browser asks the same question (<c>core/ownKeys.ts</c>).
/// </para>
/// </summary>
public static class OwnKeys
{
    public static Task<bool> HasOwnKeysAsync(SqlConnection connection, Guid accountId, CancellationToken ct = default)
    {
        _ = connection;
        _ = accountId;
        _ = ct;
        return Task.FromResult(false);
    }
}
