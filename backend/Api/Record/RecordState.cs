using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Kernel;

namespace Api;

/// <summary>The first 16 bytes of a chain's fingerprint (<see cref="RecordSeal.Tag"/>) — it does not lead back to the thing.</summary>
internal readonly record struct ChainTag(ulong High, ulong Low)
{
    public static ChainTag Of(ReadOnlySpan<byte> tag) =>
        new(System.Buffers.Binary.BinaryPrimitives.ReadUInt64BigEndian(tag), System.Buffers.Binary.BinaryPrimitives.ReadUInt64BigEndian(tag[8..]));

    public override string ToString() => $"{High:x16}{Low:x16}";

    public static ChainTag Parse(string text) =>
        new(Convert.ToUInt64(text[..16], 16), Convert.ToUInt64(text[16..32], 16));
}

/// <summary>
/// What is kept of one chain: how many entries, the number of the last, its fingerprint — and three bytes of every
/// running fingerprint, so that a later run can say FROM WHICH ENTRY ON the chain is another one.
/// </summary>
internal sealed record KeptChain(string Kind, int Count, long LastSeq, byte[] Head, int Unchecked, byte[] Trail)
{
    public const int HeadLength = 16;
    public const int Step = 3;

    /// <summary>Is the entry at this place (from 0) still the one that was seen? The last one is compared in full.</summary>
    public bool Fits(int at, byte[] running) =>
        running.AsSpan(0, Step).SequenceEqual(Trail.AsSpan(at * Step, Step))
        && (at < Count - 1 || running.AsSpan(0, HeadLength).SequenceEqual(Head));

    public string Text(ChainTag tag) =>
        string.Join('.', Kind.Replace('.', '_'), tag, Count, LastSeq, Base64Url.Encode(Head), Unchecked, Base64Url.Encode(Trail));

    public static (ChainTag Tag, KeptChain Chain) Read(string line)
    {
        var p = line.Split('.');
        var chain = new KeptChain(string.Intern(p[0]), int.Parse(p[2]), long.Parse(p[3]), Base64Url.Decode(p[4]), int.Parse(p[5]), Base64Url.Decode(p[6]));
        if (chain.Head.Length != HeadLength || chain.Trail.Length != chain.Count * Step) throw new FormatException("kept chain");
        return (ChainTag.Parse(p[1]), chain);
    }
}

/// <summary>The one fingerprint over all chains at one moment (<see cref="RecordSeal.Root"/>). <c>Newest</c>: when the last entry of that time came.</summary>
internal sealed record Seal(DateTimeOffset At, string Root, long Chains, long Entries, DateTimeOffset? Newest);

/// <summary>What the operator marked as known: when, how many findings, how many entries are missing since, and which notices.</summary>
internal sealed record Acknowledged(DateTimeOffset At, long Findings, long Missing, IReadOnlyList<string> Notices);

/// <summary>
/// Something about the comparison itself that the operator has to know. It stays until they say so.
/// <code>
///   new          there was no kept state: the comparison begins
///   unreadable   there was one, and nobody could read it: it was put aside, the comparison begins anew
///   older        the newest state was missing or not readable: the one before it was taken
///   clock        the clock of the service had been ahead at the last look, and is not any more
/// </code>
/// </summary>
internal sealed record Notice(string What, DateTimeOffset At);

/// <summary>What was wrong with the files of the kept state.</summary>
internal enum Trouble { None, Older, Unreadable }

/// <summary>What the last run found — without ids, names or contents, like the rest of the file.</summary>
internal sealed record LastRun
{
    public required string Id { get; init; }
    public required DateTimeOffset At { get; init; }
    public long Milliseconds { get; init; }
    public long Chains { get; init; }
    public long Entries { get; init; }
    public long Unchecked { get; init; }
    public long Known { get; init; }
    public long Found { get; init; }
    public IReadOnlyList<RecordCheck.Finding> Findings { get; init; } = [];
    /// <summary>Was there an earlier state to compare with?</summary>
    public bool Compared { get; init; }
    /// <summary>The last look that everything still agrees with, when something does not.</summary>
    public DateTimeOffset? AgreesUntil { get; init; }
    /// <summary>The record as a whole ends earlier than it did — as after a backup was restored.</summary>
    public bool EndsEarlier { get; init; }
    /// <summary>How many of the entries seen last time are not there.</summary>
    public long Missing { get; init; }
    /// <summary>The newest entry of the time of the last look, now and then.</summary>
    public DateTimeOffset? Newest { get; init; }
}

/// <summary>
/// THE SECOND PLACE (PEOPLE-AND-GROUPS.md §15.4): the state of all chains in a file beside the service, not in the
/// database: what happens to the database does not touch it, and the next run compares with it.
///
/// <para>
/// <b>What it tells whoever reads it:</b> how many chains of each kind there are, how long they are, and when the
/// record was checked. No id, no name, no content, not who did what.
/// </para>
///
/// <para>Two lines: SHA-256 of the second, and the state as JSON. It is written beside and then moved into place; the
/// one before stays as <see cref="Earlier"/> and is used when the newer one cannot be read — which is said, and a file
/// nobody can read is put aside, never overwritten.</para>
///
/// <para>
/// <b>What is compared:</b> <see cref="Chains"/> is always what the last run saw, also of a chain with a finding. A state
/// that did not hold goes to <see cref="Lost"/> and stays there until the operator says so. So whatever happens after a
/// finding, or after "I know about this", is compared as well, and is a finding of its own.
/// </para>
/// </summary>
internal sealed class RecordState
{
    public const int Version = 1;
    public const string File = "record-state.txt";
    public const string Earlier = "record-state.before.txt";

    /// <summary>One per day for a month, then the first of a month for two years — and always the newest.</summary>
    private const int Days = 31, Months = 24;

    /// <summary>Since when there is this second place, without a break.</summary>
    public required DateTimeOffset Since { get; set; }
    public List<Notice> Notices { get; set; } = [];
    public List<Seal> Seals { get; set; } = [];
    public Dictionary<ChainTag, KeptChain> Chains { get; set; } = [];
    /// <summary>Earlier states that did not hold: a chain that was cut, replaced or is gone.</summary>
    public Dictionary<ChainTag, List<KeptChain>> Lost { get; set; } = [];
    /// <summary>Findings only one run could see (late, key), by their id.</summary>
    public Dictionary<string, RecordCheck.Finding> Held { get; set; } = [];
    /// <summary>Earlier looks whose one fingerprint does not fit any more.</summary>
    public HashSet<DateTimeOffset> Unfit { get; set; } = [];
    public HashSet<string> Known { get; set; } = [];
    public List<Acknowledged> Acknowledged { get; set; } = [];
    public LastRun? Last { get; set; }

    private sealed record Stored(
        int V, DateTimeOffset Since, List<Notice> Notices, List<Seal> Seals, List<DateTimeOffset> Unfit, List<Acknowledged> Acknowledged,
        List<string> Known, LastRun? Last, List<RecordCheck.Finding> Held, List<string> Lost, List<string> Chains);

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>The moment up to which the last run looked, also when it found something.</summary>
    public DateTimeOffset? UpTo => Pending?.At ?? (Seals.Count > 0 ? Seals[^1].At : null);

    /// <summary>What the operator has to look at.</summary>
    public int Waiting => (int)Math.Min((Last?.Found ?? 0) + Notices.Count, int.MaxValue);

    internal static string EndId(ChainTag tag, KeptChain earlier) => RecordCheck.IdOf("end", earlier.Kind, tag, earlier.Count, earlier.Head);

    /* -- One run further ------------------------------------------------------------------------------------------ */

    /// <summary>
    /// The state after a run. <paramref name="notices"/>: what has to be said about the comparison itself; what was said
    /// before stays until the operator knows.
    /// </summary>
    public static RecordState After(RecordState? before, RecordCheck.Outcome run, DateTimeOffset at, long milliseconds, params string[] notices)
    {
        var seals = before?.Seals ?? [];
        var seen = seals.Count > 0 ? seals[^1] : null;
        var then = run.Then.ToDictionary(s => s.At);
        var missing = run.Missing;
        DateTimeOffset? agrees = null;
        var earlier = false;
        var unfit = seals.Where(s => then[s.At].Root != s.Root).Select(s => s.At).ToHashSet();
        var (found, findings) = (run.Found, run.Findings);

        if (seen is not null && unfit.Count > 0)
        {
            missing = Math.Max(missing, seen.Entries - then[seen.At].Entries);
            var fits = seals.FindLastIndex(s => !unfit.Contains(s.At));
            if (fits >= 0) agrees = seals[fits].At;
            /*
             * As after a restored backup: nothing inside is wrong, up to one moment everything is there, and of the time
             * after it nothing is. The line says exactly that, how many entries it is about, and never that all is in order.
             */
            earlier = missing > 0 && fits >= 0 && run.OnlyEnds
                && (fits + 1 >= seals.Count - 1 || then[seals[fits + 1].At].Entries == then[seen.At].Entries)
                && (run.Newest is null || seen.Newest is null || run.Newest < seen.Newest);

            /* No chain says why, and yet it is not the same: then this is the finding. */
            if (found == 0)
            {
                var first = seals.First(s => unfit.Contains(s.At));
                findings = [new RecordCheck.Finding(RecordCheck.IdOf("whole", "", default, first.At.UtcTicks, Encoding.ASCII.GetBytes(first.Root)),
                    "whole", "all", "", 0, first.Entries, then[first.At].Entries)];
                found = 1;
            }
        }

        var said = before?.Notices ?? [];
        var state = new RecordState
        {
            Since = before?.Since ?? at, Notices = [.. said, .. notices.Where(n => said.All(s => s.What != n)).Select(n => new Notice(n, at))],
            Chains = run.State, Lost = run.Lost, Held = run.Held, Unfit = unfit,
            Known = before?.Known ?? [], Acknowledged = before?.Acknowledged ?? [], Seals = seals,
            Last = new LastRun
            {
                Id = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(8)),
                At = at, Milliseconds = milliseconds, Chains = run.Chains, Entries = run.Entries, Unchecked = run.Unchecked,
                Known = run.Known, Found = found, Findings = findings, Compared = before is not null,
                AgreesUntil = agrees, EndsEarlier = earlier, Missing = missing, Newest = run.Newest
            }
        };
        var seal = new Seal(run.Until, Crypto.ToHex(run.Root), run.Chains, run.Entries, run.NewestOfAll);
        if (found == 0) state.Add(seal); else state.Pending = seal;
        return state;
    }

    /// <summary>
    /// The clock of the service was ahead at an earlier look, and is not any more: seals of a moment that has not come yet
    /// would call every ordinary entry late. They go — what was seen of every chain stays, and is compared as always.
    /// </summary>
    public bool TurnBack(DateTimeOffset at)
    {
        if (!(UpTo > at || Last?.At > at + RecordWatch.Settling)) return false;
        Seals.RemoveAll(s => s.At > at);
        if (Pending?.At > at) Pending = null;
        return true;
    }

    /// <summary>The seal of a run with findings — it joins the others once they are marked as known.</summary>
    public Seal? Pending { get; set; }

    private void Add(Seal seal)
    {
        Seals.RemoveAll(s => s.At >= seal.At);
        Seals.Add(seal);

        var keep = new HashSet<Seal>(Seals.TakeLast(2));
        foreach (var day in Seals.GroupBy(s => s.At.UtcDateTime.Date).OrderByDescending(g => g.Key).Take(Days)) keep.Add(day.Last());
        foreach (var month in Seals.GroupBy(s => (s.At.Year, s.At.Month)).OrderByDescending(g => g.Key).Take(Months)) keep.Add(month.First());
        Seals.RemoveAll(s => !keep.Contains(s));
    }

    /// <summary>
    /// The operator knows about what the last run LISTED: the state as it is now is the one that counts, and what comes
    /// after is compared with it. What was found stays written down (<see cref="Acknowledged"/>), and nothing changes in
    /// the record. Findings that were not listed stay; the next run lists them. Only a restored backup is one thing, said
    /// in one sentence with its number, and is known as a whole.
    /// </summary>
    public void Accept(DateTimeOffset at)
    {
        if (Last is not { } last || (last.Found == 0 && Notices.Count == 0)) return;
        var whole = last.EndsEarlier || last.Found <= last.Findings.Count;
        if (!whole && last.Findings.Count == 0) return;

        foreach (var one in last.Findings)
        {
            if (one.What is "cut" or "other" or "gone")
            {
                var tag = ChainTag.Parse(one.Tag);
                if (!Lost.TryGetValue(tag, out var list)) continue;
                list.RemoveAll(earlier => EndId(tag, earlier) == one.Id);
                if (list.Count == 0) Lost.Remove(tag);
            }
            else if (one.What is "late" or "key") Held.Remove(one.Id);
            else if (one.What is not "whole") Known.Add(one.Id);
        }
        if (whole) { Lost.Clear(); Held.Clear(); }

        var known = whole ? last.Found : last.Findings.Count;
        var missing = whole ? last.Missing : last.Findings.Where(f => f.What is "cut" or "gone").Sum(f => Math.Max(0, f.Was - f.Now));
        Acknowledged.Add(new Acknowledged(at, known, missing, [.. Notices.Select(n => n.What)]));
        Notices = [];

        if (whole && last.Found > 0)
        {
            /* Earlier seals that do not fit any more would only say the same again. */
            Seals.RemoveAll(s => Unfit.Contains(s.At));
            Unfit = [];
            if (Pending is { } seal) Add(seal);
            Pending = null;
        }
        Last = last with
        {
            Found = last.Found - known, Findings = [], Known = last.Known + known, EndsEarlier = false,
            Missing = whole ? 0 : Math.Max(0, last.Missing - missing), AgreesUntil = whole ? null : last.AgreesUntil
        };
    }

    /* -- The file ------------------------------------------------------------------------------------------------- */

    private sealed record Whole(Stored State, Seal? Pending);

    public void Save(string directory)
    {
        Directory.CreateDirectory(directory);
        var stored = new Stored(Version, Since, Notices, Seals, [.. Unfit], Acknowledged, [.. Known], Last, [.. Held.Values],
            [.. Lost.SelectMany(l => l.Value.Select(earlier => earlier.Text(l.Key)))], [.. Chains.Select(c => c.Value.Text(c.Key))]);
        var json = JsonSerializer.SerializeToUtf8Bytes(new Whole(stored, Pending), Json);

        var path = Path.Combine(directory, File);
        var fresh = path + ".new";
        using (var stream = new FileStream(fresh, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            stream.Write(Encoding.ASCII.GetBytes(Crypto.ToHex(SHA256.HashData(json)) + "\n"));
            stream.Write(json);
            stream.Flush(flushToDisk: true);
        }
        if (System.IO.File.Exists(path)) System.IO.File.Move(path, Path.Combine(directory, Earlier), overwrite: true);
        System.IO.File.Move(fresh, path, overwrite: true);
    }

    /// <summary>The kept state. <c>null</c>: there is none, or nobody can read it (<paramref name="trouble"/>).</summary>
    public static RecordState? Load(string directory, out Trouble trouble)
    {
        var (newest, before) = (Path.Combine(directory, File), Path.Combine(directory, Earlier));
        var (there, one) = (System.IO.File.Exists(newest), System.IO.File.Exists(before));
        trouble = Trouble.None;
        if (there && Read(System.IO.File.ReadAllBytes(newest)) is { } state) return state;
        if (!there && !one) return null;
        state = one ? Read(System.IO.File.ReadAllBytes(before)) : null;
        trouble = state is null ? Trouble.Unreadable : Trouble.Older;
        return state;
    }

    private static RecordState? Read(byte[] bytes)
    {
        try
        {
            if (bytes.Length < 66 || bytes[64] != (byte)'\n') return null;
            var json = bytes.AsSpan(65);
            if (Encoding.ASCII.GetString(bytes, 0, 64) != Crypto.ToHex(SHA256.HashData(json))) return null;
            if (JsonSerializer.Deserialize<Whole>(json, Json) is not { State: { V: Version } s } whole) return null;
            return new RecordState
            {
                Since = s.Since, Notices = s.Notices, Seals = s.Seals, Unfit = [.. s.Unfit], Acknowledged = s.Acknowledged, Known = [.. s.Known],
                Last = s.Last, Pending = whole.Pending, Held = s.Held.ToDictionary(h => h.Id),
                Lost = s.Lost.Select(KeptChain.Read).GroupBy(l => l.Tag).ToDictionary(g => g.Key, g => g.Select(l => l.Chain).ToList()),
                Chains = s.Chains.Select(KeptChain.Read).ToDictionary(c => c.Tag, c => c.Chain)
            };
        }
        catch (Exception e) when (e is JsonException or FormatException or IndexOutOfRangeException or ArgumentException or OverflowException or NullReferenceException)
        {
            return null;
        }
    }

    /// <summary>Put aside what nobody can read — never overwrite it: somebody may want to look at it. A good one stays where it is.</summary>
    public static void PutAside(string directory, DateTimeOffset at)
    {
        foreach (var name in new[] { File, Earlier })
        {
            var path = Path.Combine(directory, name);
            if (System.IO.File.Exists(path) && Read(System.IO.File.ReadAllBytes(path)) is null)
                System.IO.File.Move(path, Path.Combine(directory, $"unreadable-{at:yyyyMMdd-HHmmss-fff}-{name}"));
        }
    }
}
