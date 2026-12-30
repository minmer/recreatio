using System.Data;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text.Json;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// Reading the two records in small portions — <c>app.takedown_ledger</c> first, then every chain of <c>app.change</c>
/// by kind and thing. Each portion is a short query of its own along the index of the chain: no long lock, and never
/// more than one portion in memory. Only SELECT.
/// </summary>
internal static partial class RecordCheck
{
    /// <summary>The operator's decisions are one chain; it has no thing of its own.</summary>
    internal const string LedgerKind = "takedown";

    /// <summary>
    /// One entry as the check needs it. <c>Sound</c>: the stored fingerprint and every column say what the signed bytes
    /// say. <c>Link</c>: what the next entry must hang on, reckoned anew. <c>Signed</c>: whose signature over what.
    /// </summary>
    private sealed record Entry(
        string Kind, Guid Thing, long Seq, DateTimeOffset At, byte[] Digest, bool Sound,
        byte[]? Previous, byte[] LinkStored, Func<byte[]?, byte[]> Link, IReadOnlyList<Signature> Signed);

    private sealed record Signature(Guid? Role, byte[] Hash, byte[]? Value);

    /// <summary>The columns of an entry are written at the moment of the signed act: the ten minutes of the service and some room.</summary>
    private static readonly TimeSpan Slack = TimeSpan.FromMinutes(20);

    private static SqlCommand Command(SqlConnection connection, string sql) => new(sql, connection) { CommandTimeout = 60 };

    private static async Task<bool> ThereAsync(SqlConnection connection, string table, CancellationToken ct)
    {
        await using var cmd = Command(connection, "SELECT CASE WHEN OBJECT_ID(@t, N'U') IS NULL THEN 0 ELSE 1 END;");
        cmd.Parameters.AddWithValue("@t", table);
        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    private static async IAsyncEnumerable<List<Entry>> PortionsAsync(
        SqlConnection connection, int size, [EnumeratorCancellation] CancellationToken ct)
    {
        /* A check waits for nobody long, and if two get in each other's way, it is the check that steps back. */
        await using (var calm = Command(connection, "SET LOCK_TIMEOUT 15000; SET DEADLOCK_PRIORITY LOW;"))
            await calm.ExecuteNonQueryAsync(ct);

        if (await ThereAsync(connection, "app.takedown_ledger", ct))
        {
            long after = long.MinValue;
            while (true)
            {
                var rows = await LedgerAsync(connection, after, size, ct);
                if (rows.Count > 0) yield return rows;
                if (rows.Count < size) break;
                after = rows[^1].Seq;
            }
        }

        if (!await ThereAsync(connection, "app.change", ct)) yield break;
        var person = await Schema.ChangesAsync(connection, ct);

        var kinds = new List<string>();
        await using (var cmd = Command(connection, "SELECT DISTINCT thing_kind FROM app.change OPTION (MAXDOP 1);"))
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
            while (await reader.ReadAsync(ct)) kinds.Add(reader.GetString(0).ToLowerInvariant());

        foreach (var kind in kinds.Distinct().Order(StringComparer.Ordinal))
        {
            Guid? thing = null;
            long seq = 0;
            while (true)
            {
                /* First the rest of the chain that is open, then the next ones: two seeks, never a walk from the start. */
                var rows = new List<Entry>(size);
                if (thing is { } open) rows.AddRange(await ChangesAsync(connection, kind, open, seq, person, size, ct));
                if (rows.Count < size) rows.AddRange(await NextChangesAsync(connection, kind, thing, person, size - rows.Count, ct));
                if (rows.Count == 0) break;
                yield return rows;
                (thing, seq) = (rows[^1].Thing, rows[^1].Seq);
                if (rows.Count < size) break;
            }
        }
    }

    /* -- app.change ---------------------------------------------------------------------------------------------- */

    private static string Columns(bool person) => $"""
        id, thing_kind, thing_id, seq, act, role_id, by_role_id, by_seat_id, area_id, record, record_sha256,
        role_signature, by_signature, prev_sha256, chain_sha256, at, {(person ? "person_role_id" : "CAST(NULL AS uniqueidentifier)")}
        """;

    private static async Task<List<Entry>> ChangesAsync(
        SqlConnection connection, string kind, Guid thing, long after, bool person, int size, CancellationToken ct)
    {
        await using var cmd = Command(connection, $"""
            SELECT TOP (@n) {Columns(person)} FROM app.change
            WHERE thing_kind = @kind AND thing_id = @thing AND seq > @after ORDER BY seq OPTION (MAXDOP 1);
            """);
        cmd.Parameters.Add("@n", SqlDbType.Int).Value = size;
        cmd.Parameters.Add("@kind", SqlDbType.NVarChar, 32).Value = kind;
        cmd.Parameters.Add("@thing", SqlDbType.UniqueIdentifier).Value = thing;
        cmd.Parameters.Add("@after", SqlDbType.Int).Value = (int)after;
        return await ChangeRowsAsync(cmd, ct);
    }

    private static async Task<List<Entry>> NextChangesAsync(
        SqlConnection connection, string kind, Guid? after, bool person, int size, CancellationToken ct)
    {
        await using var cmd = Command(connection, $"""
            SELECT TOP (@n) {Columns(person)} FROM app.change
            WHERE thing_kind = @kind {(after is null ? "" : "AND thing_id > @after")} ORDER BY thing_id, seq OPTION (MAXDOP 1);
            """);
        cmd.Parameters.Add("@n", SqlDbType.Int).Value = size;
        cmd.Parameters.Add("@kind", SqlDbType.NVarChar, 32).Value = kind;
        if (after is { } last) cmd.Parameters.Add("@after", SqlDbType.UniqueIdentifier).Value = last;
        return await ChangeRowsAsync(cmd, ct);
    }

    private static async Task<List<Entry>> ChangeRowsAsync(SqlCommand cmd, CancellationToken ct)
    {
        var rows = new List<Entry>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            Guid? G(int i) => reader.IsDBNull(i) ? null : reader.GetGuid(i);
            byte[]? B(int i) => reader.IsDBNull(i) ? null : (byte[])reader[i];

            var kind = reader.GetString(1);
            var thing = reader.GetGuid(2);
            var seq = reader.GetInt32(3);
            var act = reader.GetString(4);
            var role = reader.GetGuid(5);
            var (by, seat, area) = (G(6), G(7), G(8));
            var record = (byte[])reader[9];
            var stored = (byte[])reader[10];
            var (roleSignature, bySignature, previous) = (B(11), B(12), B(13));
            var link = (byte[])reader[14];
            var at = reader.GetDateTimeOffset(15);

            using var digest = new RecordSeal.Row();
            var row = digest.Add(reader.GetGuid(0)).Add(seq).Add(act).Add(role).Add(by).Add(seat).Add(area).Add(record).Add(stored)
                .Add(roleSignature).Add(bySignature).Add(previous).Add(link).Add(at).Add(G(16)).Done();

            var hash = SHA256.HashData(record);
            var says = Said.Read(record);
            var sound = hash.AsSpan().SequenceEqual(stored) && kind == kind.ToLowerInvariant()
                && says is not null && says.Fits(kind, thing, act, role, by, G(16), at);

            /* An act on a role carries two signatures over the same bytes, a change of a page, a module or a menu one. */
            List<Signature> signed = [new Signature(by, hash, bySignature)];
            if (says is not { Kind: ChangeRecord.Kind } || roleSignature is not null) signed.Add(new Signature(role, hash, roleSignature));

            rows.Add(new Entry(kind.ToLowerInvariant(), thing, seq, at, row, sound, previous, link,
                before => Roles.ChainOf(before, hash), signed));
        }
        return rows;
    }

    /// <summary>What the signed bytes of an entry say about themselves (<see cref="ChangeRecord"/>, <see cref="RoleActRecord"/>).</summary>
    private sealed record Said(string Kind, string Act, string? Thing, Guid Role, Guid By, Guid? Person, long At)
    {
        public static Said? Read(byte[] record)
        {
            try
            {
                using var doc = JsonDocument.Parse(record);
                var o = doc.RootElement;
                Guid? Id(string name) => o.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.String
                    && Guid.TryParse(p.GetString(), out var id) ? id : null;
                string? Text(string name) => o.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.String ? p.GetString() : null;

                var kind = Text("kind");
                if (Text("act") is not { } act || Id("byRoleId") is not { } by || !o.GetProperty("at").TryGetInt64(out var at)) return null;
                return kind switch
                {
                    ChangeRecord.Kind when Id("roleId") is { } role && Text("thing") is { } thing => new Said(kind, act, thing, role, by, Id("personId"), at),
                    RoleActRecord.Kind when Id("signerRoleId") is { } signer && Id("roleId") is { } role =>
                        new Said(kind, act, "role:" + Ids.ToText(role), signer, by, null, at),
                    _ => null
                };
            }
            catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException)
            {
                return null;
            }
        }

        /// <summary>Do the columns say the same? A page and a menu are signed with their address, which may have changed since.</summary>
        public bool Fits(string kind, Guid thing, string act, Guid role, Guid? by, Guid? person, DateTimeOffset at) =>
            Act == act && Role == role && By == by && (person is null || person == Person)
            && Thing is not null
            && (kind is "page" or "menu" ? Thing.StartsWith(kind + ":", StringComparison.Ordinal) : Thing == $"{kind}:{Ids.ToText(thing)}")
            && Math.Abs(at.ToUnixTimeSeconds() - At) <= (long)Slack.TotalSeconds;
    }

    /* -- app.takedown_ledger -------------------------------------------------------------------------------------- */

    private static async Task<List<Entry>> LedgerAsync(SqlConnection connection, long after, int size, CancellationToken ct)
    {
        await using var cmd = Command(connection, """
            SELECT TOP (@n) sequence, entry_id, previous_hash, entry_hash, report_id, item_kind, item_id, item_at, action,
                   signer_role_id, signed_at, signature, recorded_at
            FROM app.takedown_ledger WHERE sequence > @after ORDER BY sequence OPTION (MAXDOP 1);
            """);
        cmd.Parameters.Add("@n", SqlDbType.Int).Value = size;
        cmd.Parameters.Add("@after", SqlDbType.BigInt).Value = after;

        var rows = new List<Entry>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var stored = (byte[])reader[3];
            var signature = (byte[])reader[11];
            var at = reader.GetDateTimeOffset(12);
            var step = new TakedownEntryRecord
            {
                Sequence = reader.GetInt64(0), EntryId = reader.GetGuid(1), PreviousHash = (byte[])reader[2], ReportId = reader.GetGuid(4),
                ItemKind = reader.GetString(5), ItemId = reader.GetGuid(6), ItemAt = reader.IsDBNull(7) ? null : reader.GetDateTimeOffset(7),
                Action = reader.GetString(8), SignerRoleId = reader.GetGuid(9), SignedUtc = reader.GetDateTimeOffset(10)
            };

            using var digest = new RecordSeal.Row();
            var row = digest.Add(step.Sequence).Add(step.EntryId).Add(step.PreviousHash).Add(stored).Add(step.ReportId).Add(step.ItemKind)
                .Add(step.ItemId).Add(step.ItemAt).Add(step.Action).Add(step.SignerRoleId).Add(step.SignedUtc).Add(signature).Add(at).Done();

            var hash = step.EntryHash();
            rows.Add(new Entry(LedgerKind, Guid.Empty, step.Sequence, at, row,
                hash.AsSpan().SequenceEqual(stored) && (at - step.SignedUtc).Duration() <= Slack,
                step.PreviousHash.AsSpan().SequenceEqual(TakedownEntryRecord.Genesis) ? null : step.PreviousHash, stored,
                _ => hash, [new Signature(step.SignerRoleId, hash, signature)]));
        }
        return rows;
    }

    /* -- Keys ----------------------------------------------------------------------------------------------------- */

    /// <summary>
    /// The public keys of those who signed. A role has one signing key for life; its row stays when the role is taken
    /// back or the account is deleted (its private half and its name go), so an old entry can still be verified. A key
    /// counts from the moment the role exists until it is taken back.
    /// </summary>
    private sealed class Keys : IDisposable
    {
        private const int Kept = 512;
        internal sealed record Key(RSA? Rsa, DateTimeOffset From, DateTimeOffset? Until);

        private readonly Dictionary<Guid, Key?> known = [];

        /// <summary><c>null</c>: there is no such role.</summary>
        public Key? this[Guid role] => known.GetValueOrDefault(role);

        public async Task LoadAsync(SqlConnection connection, IEnumerable<Guid> roles, CancellationToken ct)
        {
            var wanted = roles.Distinct().ToList();
            if (known.Count + wanted.Count > Kept) Clear();
            foreach (var part in wanted.Where(r => !known.ContainsKey(r)).ToList().Chunk(200))
            {
                foreach (var role in part) known[role] = null;
                await using var cmd = Command(connection, $"""
                    SELECT id, sign_public_key, created_at, revoked_at FROM app.role
                    WHERE id IN ({string.Join(", ", part.Select((_, i) => $"@r{i}"))}) OPTION (MAXDOP 1);
                    """);
                for (var i = 0; i < part.Length; i++) cmd.Parameters.Add($"@r{i}", SqlDbType.UniqueIdentifier).Value = part[i];
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct))
                {
                    var rsa = RSA.Create();
                    try { rsa.ImportSubjectPublicKeyInfo((byte[])reader[1], out _); }
                    catch (CryptographicException) { rsa.Dispose(); rsa = null; }
                    known[reader.GetGuid(0)] = new Key(rsa, reader.GetDateTimeOffset(2), reader.IsDBNull(3) ? null : reader.GetDateTimeOffset(3));
                }
            }
        }

        private void Clear()
        {
            foreach (var key in known.Values) key?.Rsa?.Dispose();
            known.Clear();
        }

        public void Dispose() => Clear();
    }
}
