using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// THE SIGNED RECORD, RECKONED AGAIN (PEOPLE-AND-GROUPS.md §15.4). Every chain of <c>app.change</c> and the chain of
/// <c>app.takedown_ledger</c>: the fingerprint of each entry, its place after the one before, its signatures — and the
/// state that was kept outside the database after an earlier run (<see cref="RecordState"/>).
///
/// <para>
/// <b>It only reads.</b> It repairs nothing, deletes nothing and writes nothing into the database.
/// </para>
///
/// <para>What a finding can be (<see cref="Finding.What"/>):</para>
/// <code>
///   Inside an entry or a chain — seen anew in every run, known once the operator says so, as long as the entry is the same:
///   missing     a number is not there, though later ones are
///   changed     the entry does not say what was signed, or does not hang on the one before
///   signature   the signature is not the one of the role or account that is named
///   Against what was seen before — it stays until the operator says so, and is then gone; whatever comes after is a new finding:
///   key         the key of who signed is not there (any more), though it was, or though the entry is new
///   cut         the chain ends earlier than it did
///   other       from this entry on it is not the chain that was seen
///   gone        nothing of the chain is there
///   late        an entry has come that says it is older than the last look, where none was
///   whole       no single chain says anything, and yet the one fingerprint of an earlier look does not fit (RecordState.After)
/// </code>
/// </summary>
internal static partial class RecordCheck
{
    /// <summary>How many findings are listed; all are counted.</summary>
    internal const int Listed = 100;

    internal sealed record Finding(string Id, string What, string Kind, string Tag, long Seq, long Was, long Now);

    internal static string IdOf(string what, string kind, ChainTag tag, long number, ReadOnlySpan<byte> proof) =>
        Crypto.ToHex(SHA256.HashData([.. Encoding.UTF8.GetBytes($"{what}|{kind}|{tag}|{number}|"), .. proof]))[..24];

    internal sealed record Outcome
    {
        /// <summary>The moment up to which the state below is reckoned.</summary>
        public required DateTimeOffset Until { get; init; }
        public required byte[] Root { get; init; }
        public required long Chains { get; init; }
        public required long Entries { get; init; }
        /// <summary>Entries whose signature nobody can check here, because the key is not there.</summary>
        public required long Unchecked { get; init; }
        public required IReadOnlyList<Finding> Findings { get; init; }
        public required long Found { get; init; }
        /// <summary>Findings the operator has already marked as known.</summary>
        public required long Known { get; init; }
        /// <summary>Every chain as it is now, with or without a finding: the next run compares with it.</summary>
        public required Dictionary<ChainTag, KeptChain> State { get; init; }
        /// <summary>Earlier states of chains that are not there any more as they were.</summary>
        public required Dictionary<ChainTag, List<KeptChain>> Lost { get; init; }
        /// <summary>Findings a later run cannot see by itself: they are handed on.</summary>
        public required Dictionary<string, Finding> Held { get; init; }
        /// <summary>Entries seen before that are not there any more as they were.</summary>
        public long Missing { get; init; }
        /// <summary>Is every finding — also those that are not listed — about what was at the end of a chain?</summary>
        public bool OnlyEnds { get; init; }
        /// <summary>One root for each earlier moment that was asked for, in the same order.</summary>
        public required IReadOnlyList<Seal> Then { get; init; }
        /// <summary>The newest entry of the time of the last seal that is still there.</summary>
        public DateTimeOffset? Newest { get; init; }
        /// <summary>The newest entry up to <see cref="Until"/>.</summary>
        public DateTimeOffset? NewestOfAll { get; init; }
    }

    internal sealed record Settings
    {
        public int Portion { get; init; } = 300;
        /// <summary>Without: only the fingerprints of the state (to compare an earlier root) — no signature, no finding.</summary>
        public bool Verify { get; init; } = true;
        /// <summary>How long to rest after a portion that took so long.</summary>
        public Func<TimeSpan, TimeSpan> Rest { get; init; } = took => TimeSpan.FromMilliseconds(Math.Clamp(took.TotalMilliseconds, 5, 500));
        public Action<long>? Progress { get; init; }
    }

    /// <param name="kept">The state of the last run; <c>null</c>: there is none, so there is nothing to compare with.</param>
    /// <param name="earlier">Moments whose root is wanted as well, in ascending order, none after <paramref name="until"/>.</param>
    internal static async Task<Outcome> RunAsync(
        SqlConnection connection, RecordState? kept, DateTimeOffset until, IReadOnlyList<DateTimeOffset> earlier,
        Settings settings, CancellationToken ct)
    {
        using var keys = new Keys();
        var run = new Run(kept, until, earlier, settings.Verify, keys);
        try
        {
            var watch = Stopwatch.StartNew();
            await foreach (var portion in PortionsAsync(connection, settings.Portion, ct))
            {
                if (settings.Verify)
                    await keys.LoadAsync(connection, portion.SelectMany(e => e.Signed).Where(s => s.Role is not null).Select(s => s.Role!.Value), ct);
                foreach (var entry in portion) run.Take(entry);
                settings.Progress?.Invoke(run.Taken);

                var rest = settings.Rest(watch.Elapsed);
                if (rest > TimeSpan.Zero) await Task.Delay(rest, ct);
                watch.Restart();
            }
            return run.Done();
        }
        finally
        {
            run.Dispose();
        }
    }

    /// <summary>One pass. It holds the open chain, one sum per earlier moment and the state to be kept — never the entries.</summary>
    private sealed class Run : IDisposable
    {
        private readonly RecordState? kept;
        private readonly DateTimeOffset[] moments;
        private readonly RecordSeal.Root[] roots;
        private readonly DateTimeOffset? lastSeal;
        private readonly bool verify;
        private readonly Keys keys;
        private readonly Dictionary<ChainTag, KeptChain> chains = [];
        private readonly Dictionary<ChainTag, List<KeptChain>> lost = [];
        private readonly Dictionary<string, Finding> held = [];
        private readonly List<Finding> findings = [];
        private DateTimeOffset? newest, newestOfAll;
        private long found, known, uncheckable, missing;
        private bool onlyEnds = true;
        private Chain? open;

        public long Taken { get; private set; }

        public Run(RecordState? kept, DateTimeOffset until, IReadOnlyList<DateTimeOffset> earlier, bool verify, Keys keys)
        {
            this.kept = kept;
            this.verify = verify;
            this.keys = keys;
            moments = [.. earlier, until];
            roots = [.. moments.Select(_ => new RecordSeal.Root())];
            lastSeal = kept?.UpTo;
        }

        /// <summary>One earlier state of the open chain, and how far the chain still is what it was then.</summary>
        private sealed class Reference(KeptChain state, bool lost)
        {
            public readonly KeptChain State = state;
            /// <summary>It did not fit in an earlier run already.</summary>
            public readonly bool Lost = lost;
            public int Fits;
            public long? DiffersFrom;
            /// <summary>Is the entry at this place (from 0) one that was seen then?</summary>
            public bool Covers(int place) => DiffersFrom is null && place < State.Count;
        }

        private sealed class Chain(string kind, Guid thing, byte[] tag, KeptChain? before, IReadOnlyList<KeptChain> lost)
        {
            public readonly string Kind = kind;
            public readonly Guid Thing = thing;
            public readonly byte[] Tag = tag;
            public readonly KeptChain? Before = before;
            public readonly List<Reference> Earlier = [.. before is null ? [] : new[] { new Reference(before, false) }, .. lost.Select(l => new Reference(l, true))];
            /// <summary><c>Place</c>: the number of the entry at which it was noticed.</summary>
            public readonly List<(string What, long Seq, long Place, byte[] Proof)> Found = [];
            public readonly List<byte> Trail = [];
            public byte[] Running = tag;
            public byte[]? Link;
            public long LastSeq;
            public int Count, Unchecked, UncheckedBefore;
            public bool LastBroken;
            public (long Seq, byte[] Proof)? Late, FirstUnchecked, NewUnchecked;
            /// <summary>The next moment that is not passed yet.</summary>
            public int Moment;
        }

        public void Take(Entry e)
        {
            if (open is null || open.Kind != e.Kind || open.Thing != e.Thing) { Close(); Open(e); }
            var c = open!;
            Taken++;

            Pass(c, e.At);
            if (verify) Verify(c, e);

            c.Running = RecordSeal.Next(c.Running, e.Digest);
            c.Trail.AddRange(c.Running.AsSpan(0, KeptChain.Step));
            foreach (var one in c.Earlier)
            {
                if (!one.Covers(c.Count)) continue;
                if (one.State.Fits(c.Count, c.Running)) one.Fits++; else one.DiffersFrom = e.Seq;
            }
            /* Where the kept state ends, an entry of that time cannot have been overlooked: it was not there. */
            if (verify && lastSeal is { } seal && e.At <= seal && c.Late is null && IsNew(c) && (c.Earlier.Count == 0 || c.Earlier[0].DiffersFrom is null))
                c.Late = (e.Seq, e.Digest);

            c.Count++;
            c.LastSeq = e.Seq;
            c.Link = e.LinkStored;
            if (lastSeal is { } last && e.At <= last && (newest is null || e.At > newest)) newest = e.At;
            if (e.At <= moments[^1] && (newestOfAll is null || e.At > newestOfAll)) newestOfAll = e.At;
        }

        private void Open(Entry e)
        {
            var tag = RecordSeal.Tag(e.Kind, e.Thing);
            var key = ChainTag.Of(tag);
            open = new Chain(e.Kind, e.Thing, tag, kept?.Chains.GetValueOrDefault(key), kept?.Lost.GetValueOrDefault(key) ?? []);
        }

        /// <summary>Is the entry that is being read one that no earlier look has seen?</summary>
        private bool IsNew(Chain c) => kept is not null && c.Count >= (c.Before?.Count ?? 0) && !c.Earlier.Any(one => one.Covers(c.Count));

        /// <summary>An entry later than a moment ends the chain of that moment — also when an earlier one should follow.</summary>
        private void Pass(Chain c, DateTimeOffset? at)
        {
            while (c.Moment < moments.Length && (at is null || at > moments[c.Moment]))
            {
                roots[c.Moment].Add(c.Tag, c.Count, c.Running);
                c.Moment++;
            }
        }

        private static KeptChain Now(Chain c) => new(c.Kind, c.Count, c.LastSeq, c.Running[..KeptChain.HeadLength], c.Unchecked, [.. c.Trail]);

        private void Verify(Chain c, Entry e)
        {
            var gap = e.Seq != c.LastSeq + 1;
            if (gap) c.Found.Add((e.Seq > c.LastSeq ? "missing" : "changed", Math.Min(e.Seq, c.LastSeq + 1), e.Seq, e.Digest));

            var broken = gap;
            if (!e.Sound || !Same(e.LinkStored, e.Link(e.Previous)) || (!gap && !c.LastBroken && !Same(e.Previous, c.Link)))
            {
                c.Found.Add(("changed", e.Seq, e.Seq, e.Digest));
                broken = true;
            }
            else
            {
                var signed = Signatures(e);
                if (signed is false)
                {
                    c.Found.Add(("signature", e.Seq, e.Seq, e.Digest));
                    broken = true;
                }
                else if (signed is null)
                {
                    c.Unchecked++;
                    uncheckable++;
                    if (c.Count < (c.Before?.Count ?? 0)) { c.UncheckedBefore++; c.FirstUnchecked ??= (e.Seq, e.Digest); }
                    else if (IsNew(c)) c.NewUnchecked ??= (e.Seq, e.Digest);
                }
            }
            c.LastBroken = broken;
        }

        /// <summary><c>null</c>: the key of who signed is not there.</summary>
        private bool? Signatures(Entry e)
        {
            var missing = false;
            foreach (var one in e.Signed)
            {
                if (one.Role is not { } role || keys[role] is not { } key) { missing = true; continue; }
                if (key.Rsa is null || one.Value is null || e.At < key.From - Slack || e.At > key.Until + Slack) return false;
                try { if (!LedgerEntry.Verify(key.Rsa, one.Hash, one.Value)) return false; }
                catch (CryptographicException) { return false; }
            }
            return missing ? null : true;
        }

        private static bool Same(byte[]? a, byte[]? b) => a is null || b is null ? a is null && b is null : a.AsSpan().SequenceEqual(b);

        private void Close()
        {
            if (open is not { } c) return;
            Pass(c, null);
            open = null;
            if (!verify) return;

            var key = ChainTag.Of(c.Tag);
            var was = c.Before?.Count ?? 0;
            var fresh = c.Found.Where(f => Inside(f.What, c.Kind, key, f.Seq, was, c.Count, f.Proof)).Select(f => f.Place).ToHashSet();

            long gone = 0;
            foreach (var one in c.Earlier)
            {
                /* A finding at the very entry from which on the chain is another one says why; it is not said twice. */
                var why = one.DiffersFrom is { } place && fresh.Contains(place);
                if (one.DiffersFrom is { } from && !why) End("other", c.Kind, key, from, one.State, c.Count);
                else if (c.LastSeq < one.State.LastSeq) End("cut", c.Kind, key, c.LastSeq + 1, one.State, c.Count);
                else if (one.DiffersFrom is null ? c.Count < one.State.Count : one.Lost) End("other", c.Kind, key, one.DiffersFrom ?? c.LastSeq, one.State, c.Count);
                else { gone = Math.Max(gone, one.State.Count - c.Count); continue; }
                gone = Math.Max(gone, why ? one.State.Count - c.Count : one.State.Count - one.Fits);
            }
            missing += gone;

            if (c.Late is { } late) Hold("late", c.Kind, key, late.Seq, was, c.Count, late.Proof);
            /* Without an earlier state nobody can say since when a key is missing: such entries are only counted. */
            var bare = c.NewUnchecked ?? (c.Before is { } b && c.UncheckedBefore > b.Unchecked ? c.FirstUnchecked : null);
            if (bare is { } entry) Hold("key", c.Kind, key, entry.Seq, was, c.Count, entry.Proof);

            chains[key] = new KeptChain(c.Kind, c.Count, c.LastSeq, c.Running[..KeptChain.HeadLength], c.Unchecked, [.. c.Trail]);
        }

        private void Say(Finding one)
        {
            found++;
            if (one.What is not ("cut" or "other" or "gone")) onlyEnds = false;
            if (findings.Count < Listed) findings.Add(one);
        }

        /// <summary>A finding inside: known as long as this entry is the same. <c>true</c>: it is not known.</summary>
        private bool Inside(string what, string kind, ChainTag tag, long seq, long was, long now, byte[] proof)
        {
            var id = IdOf(what, kind, tag, seq, proof);
            if (kept?.Known.Contains(id) == true) { known++; return false; }
            Say(new Finding(id, what, kind, tag.ToString(), seq, was, now));
            return true;
        }

        /// <summary>An earlier state does not hold any more. It is handed on until the operator says so, or until it holds again.</summary>
        private void End(string what, string kind, ChainTag tag, long seq, KeptChain earlier, long now)
        {
            if (!lost.TryGetValue(tag, out var list)) lost[tag] = list = [];
            list.Add(earlier);
            Say(new Finding(RecordState.EndId(tag, earlier), what, kind, tag.ToString(), seq, earlier.Count, now));
        }

        /// <summary>Only this run can see it: from the next on the entry is part of the state. Said together with the earlier ones (Done).</summary>
        private void Hold(string what, string kind, ChainTag tag, long seq, long was, long now, byte[] proof)
        {
            var id = IdOf(what, kind, tag, seq, proof);
            held[id] = new Finding(id, what, kind, tag.ToString(), seq, was, now);
        }

        public Outcome Done()
        {
            Close();
            if (verify && kept is not null)
            {
                foreach (var tag in kept.Chains.Keys.Union(kept.Lost.Keys).Where(t => !chains.ContainsKey(t)))
                {
                    long gone = 0;
                    foreach (var earlier in new[] { kept.Chains.GetValueOrDefault(tag) }.Concat(kept.Lost.GetValueOrDefault(tag) ?? []))
                    {
                        if (earlier is null) continue;
                        End("gone", earlier.Kind, tag, 1, earlier, 0);
                        gone = Math.Max(gone, earlier.Count);
                    }
                    missing += gone;
                }
                foreach (var (id, one) in kept.Held) held[id] = one;
            }
            foreach (var one in held.Values) Say(one);

            var seals = moments.Select((at, i) =>
            {
                var root = roots[i].Done();
                return new Seal(at, Crypto.ToHex(root), roots[i].Chains, roots[i].Entries, null);
            }).ToList();
            return new Outcome
            {
                Until = moments[^1], Root = Crypto.FromHex(seals[^1].Root), Chains = seals[^1].Chains, Entries = seals[^1].Entries,
                Unchecked = uncheckable, Findings = findings, Found = found, Known = known, State = chains, Lost = lost, Held = held,
                Missing = missing, OnlyEnds = found > 0 && onlyEnds,
                Then = seals.Take(seals.Count - 1).ToList(), Newest = newest, NewestOfAll = newestOfAll
            };
        }

        public void Dispose()
        {
            foreach (var root in roots) root.Dispose();
        }
    }
}
