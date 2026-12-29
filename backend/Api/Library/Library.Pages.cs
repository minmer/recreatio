using System.Globalization;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 — THE ENTRIES OF A LARGE LIBRARY IN PAGES (<c>paged=1</c>, then <c>after=</c> with what the answer called <c>next</c>).
///
/// <para>
/// One answer with everything was 148 MB for 43,000 entries, and the service held it several times over while building it. A page holds up to
/// <see cref="PageRows"/> entries or about <see cref="PageBytes"/> of seals, in the order (<c>updated_at</c>, <c>id</c>) of the index of the
/// sync. An entry changed between two pages comes again on a later one, a removed one with the next sync: that asks from the <c>now</c> of
/// the FIRST page. What moved away or was forgotten comes on the last page. Without <c>paged</c> everything comes at once, as before
/// (an open page of an older version); an older service ignores the word and sends everything without <c>next</c>.
/// </para>
/// </summary>
public static partial class Library
{
    internal static int PageRows = 8000;
    internal static long PageBytes = 20L * 1024 * 1024;

    /// <summary>Where the page before ended — nothing: the first page.</summary>
    internal sealed record EntryPage(DateTimeOffset? At, Guid Id)
    {
        public string Top => "TOP (@take) ";
        /// <summary>Only what comes after the page before; <paramref name="alias"/>: <c>e.</c> or nothing.</summary>
        public string Where(string alias) => At is null ? "" : $" AND {alias}updated_at >= @afterAt AND ({alias}updated_at > @afterAt OR {alias}id > @afterId)";
        public string Order(string alias) => $", {alias}id";
        public void Bind(SqlCommand cmd)
        {
            cmd.Parameters.AddWithValue("@take", PageRows);
            if (At is null) return;
            cmd.Parameters.AddWithValue("@afterAt", At.Value);
            cmd.Parameters.AddWithValue("@afterId", Id);
        }
    }

    /// <summary>Reads <c>paged</c> and <c>after</c>; false: <c>after</c> is nothing this service wrote.</summary>
    internal static bool PageOf(string? paged, string? after, out EntryPage? page)
    {
        page = null;
        if (paged != "1") return true;
        page = new EntryPage(null, Guid.Empty);
        if (string.IsNullOrEmpty(after)) return true;
        var cut = after.IndexOf('_');
        if (cut < 0 || !long.TryParse(after.AsSpan(0, cut), NumberStyles.None, CultureInfo.InvariantCulture, out var ticks) || ticks > DateTime.MaxValue.Ticks
            || !Guid.TryParse(after.AsSpan(cut + 1), out var id)) return false;
        page = new EntryPage(new DateTimeOffset(ticks, TimeSpan.Zero), id);
        return true;
    }

    internal static string NextOf(DateTimeOffset at, Guid id) => string.Create(CultureInfo.InvariantCulture, $"{at.UtcTicks}_{Ids.ToText(id)}");
}
