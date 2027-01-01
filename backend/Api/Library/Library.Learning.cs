using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0171 (documentation/recreatio/DECISIONS.md R37) — WHAT A PLACE THAT IS ONLY FOR LEARNING READS OF THE COLLECTIONS OF A GROUP.
///
/// <para>
/// Such a place holds the key of the group, because the worlds are sealed with it. So the key keeps nothing from it, and the service has to say which
/// collections it hands over. The same holds for the code itself while somebody has not joined yet (<see cref="Caller.Whole"/>).
/// </para>
///
/// <para>
/// <b>What a world cites</b> stands sealed in the world; the service cannot look. It gives an entry of a source to whoever names its id, and never the
/// list: the ids are random, and somebody who only learns finds them nowhere but in the world.
/// </para>
/// </summary>
public static partial class Library
{
    internal enum Learn { No, Cited, Yes }

    /// <summary>
    /// Every kind of collection there is, each decided on purpose. A kind that is missing here is refused, and a check asks for the decision
    /// (PersonalLinkChecks.Learning.cs compares this with <c>ck_library_kind</c>).
    /// </summary>
    internal static readonly IReadOnlyDictionary<string, Learn> LearnKinds = new Dictionary<string, Learn>(StringComparer.Ordinal)
    {
        ["knowledge"] = Learn.Yes, [OrbisKind] = Learn.Yes,
        ["books"] = Learn.Cited, ["writing"] = Learn.Cited, ["liturgy"] = Learn.Cited,
        [NotesKind] = Learn.No, ["studio"] = Learn.No
    };

    private static bool LearnsFrom(string? kind, bool byId) =>
        LearnKinds.TryGetValue(kind ?? string.Empty, out var may) && (may == Learn.Yes || (may == Learn.Cited && byId));

    /// <summary>SQL: the kinds a place for learning reads as a whole.</summary>
    private static readonly string LearnedWhole = string.Join(", ", LearnKinds.Where(k => k.Value == Learn.Yes).Select(k => $"N'{k.Key}'"));

    /// <summary>Is this place only for learning?</summary>
    private static async Task<bool> OnlyLearnsAsync(SqlConnection connection, Guid seatId, CancellationToken ct)
    {
        if (!Schema.PersonalLinksKnown) return false;
        await using var cmd = new SqlCommand("SELECT learn_only FROM app.access WHERE id = @seat;", connection);
        cmd.Parameters.AddWithValue("@seat", seatId);
        return await cmd.ExecuteScalarAsync(ct) is true;
    }

    /// <summary>May this place have a collection of this kind handed over? Whether it reads the group is asked elsewhere.</summary>
    private static async Task<bool> SeatMayHaveAsync(SqlConnection connection, Guid seatId, string? kind, bool byId, CancellationToken ct) =>
        LearnsFrom(kind, byId) || !await OnlyLearnsAsync(connection, seatId, ct);
}
