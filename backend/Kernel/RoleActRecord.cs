using System.Security.Cryptography;

namespace Kernel;

/// <summary>
/// §14.2 (PEOPLE-AND-GROUPS.md, Phase 0) — eine HANDLUNG an einer Rolle, so wie sie unterschrieben wird: umbenennen,
/// umtypen, zurücknehmen, jemanden aufnehmen oder abnehmen, einen Link anlegen oder zurückziehen.
///
/// <para>
/// <b>Zwei Unterschriften über DIESELBEN Bytes.</b> <see cref="SignerRoleId"/> ist die Rolle, unter der es erlaubt ist —
/// ihr Signierschlüssel liegt nur bei dem, der sie FÜHRT; eine Zeile „hat den Schlüssel" ließe sich behaupten, eine
/// Unterschrift nicht. <see cref="ByRoleId"/> ist die Wurzel des Kontos, das es tat (Entscheidung 5): so hat „wer hat
/// das weggenommen" vom ersten Tag an eine Antwort.
/// </para>
///
/// <para>
/// <b>Die Felder sind Teil der Unterschrift</b> — Reihenfolge und Menge (die kanonische Form sortiert die Schlüssel).
/// Der Browser baut dasselbe in <c>frontend/src/app/roles/roleAct.ts</c>; weicht ein Feld ab, passt keine Unterschrift.
/// </para>
/// </summary>
public sealed record RoleActRecord
{
    public const string Kind = "role-act";
    public const int Version = 1;

    /// <summary><c>rename | retype | revoke | add-holder | drop-holder | make-link | revoke-link | list</c>.</summary>
    public required string Act { get; init; }

    public required Guid RoleId { get; init; }

    /// <summary>Worauf genau es sich bezieht (der neue Name als Abdruck, der Halter, der Link …) — sonst ließe sich eine
    /// Unterschrift für „X abnehmen" für „Y abnehmen" vorzeigen.</summary>
    public required string Subject { get; init; }

    /// <summary>Unix-Sekunden, wie bei den Kanten.</summary>
    public required long At { get; init; }

    public required Guid SignerRoleId { get; init; }
    public required Guid ByRoleId { get; init; }

    public CanonicalJson ToCanonicalValue() => CanonicalJson.O(
        ("act", CanonicalJson.S(Act)),
        ("at", CanonicalJson.I(At)),
        ("byRoleId", CanonicalJson.S(Ids.ToText(ByRoleId))),
        ("kind", CanonicalJson.S(Kind)),
        ("roleId", CanonicalJson.S(Ids.ToText(RoleId))),
        ("signerRoleId", CanonicalJson.S(Ids.ToText(SignerRoleId))),
        ("subject", CanonicalJson.S(Subject)),
        ("v", CanonicalJson.I(Version)));

    /// <summary>Die Bytes, die beide unterschreiben — und die <c>app.change</c> aufbewahrt.</summary>
    public byte[] Bytes() => Canonical.SerializeToUtf8(ToCanonicalValue());

    public byte[] Hash() => SHA256.HashData(Bytes());

    public byte[] Sign(RSA signerKey) => LedgerEntry.Sign(signerKey, Hash());

    public bool Verify(RSA signerPublicKey, byte[] signature) =>
        LedgerEntry.Verify(signerPublicKey, Hash(), signature);
}
