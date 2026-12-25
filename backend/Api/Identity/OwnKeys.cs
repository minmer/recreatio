using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// KEYS OF ITS OWN (joint 5 of the common goal): may the service keep for this account what must stay the person's
/// alone (the collection <c>notes</c>)? The browser asks the same question (<c>core/ownKeys.ts</c>) and answers from the
/// same fact. For now the answer is "no".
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
