using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// KEYS OF ITS OWN (0154; joint 5 of the common goal). An account has its own keys when it signs in with a SignInKey and
/// its master key lies a second time under an OpenKey that only the browser computes (<c>Auth.cs</c>, <c>core/session.ts</c>).
/// Then the service may keep for it what must stay the person's alone (the collection <c>notes</c>). The browser asks
/// the same question (<c>core/ownKeys.ts</c>) and answers from the same fact (<c>ownKeys</c> in the session).
///
/// <para>
/// <b>The switch</b> <c>SignIn:OwnKeys</c>: <c>off</c> (or missing — as delivered), <c>everyone</c>, or a comma-separated
/// list of login names. It decides who may register with own keys and who is moved at the next sign-in with the
/// password. Publishing the site never turns it on.
/// </para>
/// </summary>
public static class OwnKeys
{
    public const string ConfigKey = "SignIn:OwnKeys";

    public static async Task<bool> HasOwnKeysAsync(SqlConnection connection, Guid accountId, CancellationToken ct = default)
    {
        if (accountId == Guid.Empty || !await ReadyAsync(connection, ct)) return false;
        await using var cmd = new SqlCommand(
            "SELECT CASE WHEN own_login_verifier IS NOT NULL THEN 1 ELSE 0 END FROM app.account WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", accountId);
        return await cmd.ExecuteScalarAsync(ct) is int one && one == 1;
    }

    private static bool ready;
    private static long checkedAt;

    /// <summary>
    /// Is 0154 there? A service published before the migration keeps working the first way (and says "no" here);
    /// once there, it stays there. Asked again at most every 30 seconds while missing.
    /// </summary>
    public static async Task<bool> ReadyAsync(SqlConnection connection, CancellationToken ct = default, SqlTransaction? tx = null)
    {
        if (ready) return true;
        var now = Environment.TickCount64;
        var last = Interlocked.Read(ref checkedAt);
        if (last != 0 && now - last < 30_000) return false;
        await using var cmd = new SqlCommand(
            "SELECT CASE WHEN COL_LENGTH(N'app.account', N'own_login_verifier') IS NULL THEN 0 ELSE 1 END;", connection, tx);
        var there = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
        Interlocked.Exchange(ref checkedAt, now);
        if (there) ready = true;
        return there;
    }

    /// <summary>What the switch says, read at each call (a restart of the service changes it).</summary>
    public sealed record Switch(bool Everyone, IReadOnlySet<string> Names)
    {
        public static readonly Switch Off = new(false, new HashSet<string>());

        public bool Allows(string loginId) => Everyone || Names.Contains(loginId.Trim().ToLowerInvariant());

        public string Mode => Everyone ? "everyone" : Names.Count > 0 ? "list" : "off";
    }

    public static Switch SwitchOf(IConfiguration config) => Parse(config[ConfigKey]);

    public static Switch Parse(string? value)
    {
        var text = (value ?? string.Empty).Trim();
        if (text.Length == 0 || text.Equals("off", StringComparison.OrdinalIgnoreCase)) return Switch.Off;
        if (text.Equals("everyone", StringComparison.OrdinalIgnoreCase)) return new Switch(true, new HashSet<string>());
        var names = text.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(n => n.ToLowerInvariant())
            .Where(n => n.Length is >= 3 and <= 64 && n != "off" && n != "everyone")
            .ToHashSet(StringComparer.Ordinal);
        return names.Count == 0 ? Switch.Off : new Switch(false, names);
    }
}
