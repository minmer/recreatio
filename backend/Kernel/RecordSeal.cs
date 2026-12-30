using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;

namespace Kernel;

/// <summary>
/// THE FINGERPRINT OF THE WHOLE RECORD (PEOPLE-AND-GROUPS.md §15.4): how the chains of <c>app.change</c> and
/// <c>app.takedown_ledger</c> become one number that can be kept somewhere else and compared later.
///
/// <code>
///   tag       SHA-256(chain ‖ kind:id)                 a chain without its id
///   row       SHA-256(row ‖ every column, each with its length)
///   running   running(0) = tag;  running(n) = SHA-256(entry ‖ running(n-1) ‖ row(n))
///   root(T)   over (tag, number, running) of every chain, each up to its last entry not later than T
/// </code>
///
/// <para>
/// <b>A root belongs to a moment</b> (<c>T</c>). Entries that come later do not touch it: whoever keeps only
/// <c>(T, root)</c> can ask for root(T) again a year later and gets the same number as long as every entry of that time
/// is still there, unchanged and in its place. That is how growth and loss are told apart without keeping a list.
/// </para>
///
/// <para>Every step has its own prefix, so no value of one step can stand for a value of another. The number in the
/// prefixes is the version: another way of reckoning gets another number, never another meaning.</para>
/// </summary>
public static class RecordSeal
{
    public const int Version = 1;

    private static readonly byte[] ChainPrefix = Encoding.ASCII.GetBytes("recreatio.record.chain.v1\n");
    private static readonly byte[] RowPrefix = Encoding.ASCII.GetBytes("recreatio.record.row.v1\n");
    private static readonly byte[] EntryPrefix = Encoding.ASCII.GetBytes("recreatio.record.entry.v1\n");
    private static readonly byte[] RootPrefix = Encoding.ASCII.GetBytes("recreatio.record.root.v1\n");

    /// <summary>A chain, without its id: the id does not lead back from here.</summary>
    public static byte[] Tag(string kind, Guid id) =>
        SHA256.HashData([.. ChainPrefix, .. Encoding.UTF8.GetBytes($"{kind}:{Ids.ToText(id)}")]);

    /// <summary>One entry further.</summary>
    public static byte[] Next(ReadOnlySpan<byte> running, ReadOnlySpan<byte> row)
    {
        Span<byte> all = stackalloc byte[EntryPrefix.Length + 64];
        EntryPrefix.CopyTo(all);
        running.CopyTo(all[EntryPrefix.Length..]);
        row.CopyTo(all[(EntryPrefix.Length + 32)..]);
        return SHA256.HashData(all);
    }

    /// <summary>The columns of one row, in a fixed order, each with its length — nothing runs into its neighbour.</summary>
    public sealed class Row : IDisposable
    {
        private readonly IncrementalHash hash = Begin(RowPrefix);

        public Row Add(byte[]? value)
        {
            Span<byte> length = stackalloc byte[4];
            BinaryPrimitives.WriteInt32BigEndian(length, value?.Length ?? -1);
            hash.AppendData(length);
            if (value is not null) hash.AppendData(value);
            return this;
        }

        public Row Add(string? value) => Add(value is null ? null : Encoding.UTF8.GetBytes(value));
        public Row Add(Guid? value) => Add(value?.ToByteArray(bigEndian: true));
        public Row Add(DateTimeOffset? value) => value is { } at ? Add(at.UtcTicks) : Add((byte[]?)null);

        public Row Add(long value)
        {
            var bytes = new byte[8];
            BinaryPrimitives.WriteInt64BigEndian(bytes, value);
            return Add(bytes);
        }

        public byte[] Done() => hash.GetHashAndReset();
        public void Dispose() => hash.Dispose();
    }

    /// <summary>
    /// The one fingerprint over all chains. They come in a fixed order — first the kind, then the id as SQL Server
    /// orders it — and are added one by one: nothing is collected, however many there are.
    /// </summary>
    public sealed class Root : IDisposable
    {
        private readonly IncrementalHash hash = Begin(RootPrefix);

        public long Chains { get; private set; }
        public long Entries { get; private set; }

        /// <summary>A chain with no entry yet at that moment adds nothing.</summary>
        public void Add(ReadOnlySpan<byte> tag, long entries, ReadOnlySpan<byte> running)
        {
            if (entries == 0) return;
            Span<byte> number = stackalloc byte[8];
            BinaryPrimitives.WriteInt64BigEndian(number, entries);
            hash.AppendData(tag);
            hash.AppendData(number);
            hash.AppendData(running);
            Chains++;
            Entries += entries;
        }

        public byte[] Done()
        {
            Span<byte> numbers = stackalloc byte[16];
            BinaryPrimitives.WriteInt64BigEndian(numbers, Chains);
            BinaryPrimitives.WriteInt64BigEndian(numbers[8..], Entries);
            hash.AppendData(numbers);
            return hash.GetHashAndReset();
        }

        public void Dispose() => hash.Dispose();
    }

    private static IncrementalHash Begin(byte[] prefix)
    {
        var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        hash.AppendData(prefix);
        return hash;
    }
}
