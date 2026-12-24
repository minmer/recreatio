using System.Security.Cryptography;

namespace Kernel;

/// <summary>
/// §15 (PEOPLE-AND-GROUPS.md, Phase 1) — EINE ÄNDERUNG an einer Seite, einem Baustein oder einem Menü, so wie sie
/// unterschrieben wird.
///
/// <para>
/// <b>Die Person unterschreibt, der Datensatz nennt die Rolle.</b> Wer über eine Rolle schreibt, hält ihren
/// Signierschlüssel meist nicht (§14.2) — unterschreiben kann nur, wer es tat: die Wurzel seines Kontos
/// (<see cref="ByRoleId"/>, wie bei den Handlungen an Rollen, <see cref="RoleActRecord"/>). In den Bytes steht, über
/// welche Rolle es erlaubt war (<see cref="RoleId"/>) und als welche Person des Kontos (<see cref="PersonId"/>); der
/// Dienst prüft beides, bevor er speichert.
/// </para>
///
/// <para>
/// <b>Was geändert wurde, steht als Abdruck darin</b> (<see cref="Body"/>): SHA-256 über genau die Bytes, die der
/// Browser schickte. So passt die Unterschrift zu genau diesem Inhalt und zu keinem anderen — auch bei einer
/// versiegelten Seite, deren Inhalt der Dienst nicht lesen kann.
/// </para>
///
/// <para>
/// <b>Nummer und vorheriger Abdruck stehen nicht darin</b>: die Kette knüpft der Dienst (<c>app.change</c>, wie in
/// Phase 0). Zwei Fenster, die zugleich speichern, müssten sonst einander die Nummer streitig machen.
/// </para>
///
/// <para>Der Browser baut dasselbe in <c>frontend/src/app/roles/change.ts</c>; weicht ein Feld ab, passt keine
/// Unterschrift (Prüfung: <c>fixtures/change-vectors.json</c>).</para>
/// </summary>
public sealed record ChangeRecord
{
    public const string Kind = "change";
    public const int Version = 1;

    /// <summary><c>page-text | page-parts | page-logic | page-look | page-subject | page-seal | module-create |
    /// module-save | module-remove | menu-save</c>.</summary>
    public required string Act { get; init; }

    /// <summary>Woran: <c>page:&lt;Pfad&gt;</c>, <c>module:&lt;Kennung&gt;</c>, <c>menu:&lt;Pfad&gt;</c>.</summary>
    public required string Thing { get; init; }

    /// <summary>Die Rolle, über die es erlaubt war.</summary>
    public required Guid RoleId { get; init; }

    /// <summary>Die Wurzel des Kontos, das es tat — sie unterschreibt.</summary>
    public required Guid ByRoleId { get; init; }

    /// <summary>Als welche Person des Kontos; <c>null</c>: das Konto hat (noch) keine.</summary>
    public Guid? PersonId { get; init; }

    /// <summary>SHA-256 über die Bytes der Anfrage, klein hexadezimal.</summary>
    public required string Body { get; init; }

    /// <summary>Unix-Sekunden.</summary>
    public required long At { get; init; }

    public CanonicalJson ToCanonicalValue() => CanonicalJson.O(
        ("act", CanonicalJson.S(Act)),
        ("at", CanonicalJson.I(At)),
        ("body", CanonicalJson.S(Body)),
        ("byRoleId", CanonicalJson.S(Ids.ToText(ByRoleId))),
        ("kind", CanonicalJson.S(Kind)),
        ("personId", PersonId is { } person ? CanonicalJson.S(Ids.ToText(person)) : CanonicalJson.Nil),
        ("roleId", CanonicalJson.S(Ids.ToText(RoleId))),
        ("thing", CanonicalJson.S(Thing)),
        ("v", CanonicalJson.I(Version)));

    /// <summary>Die Bytes, die unterschrieben werden — und die <c>app.change</c> aufbewahrt.</summary>
    public byte[] Bytes() => Canonical.SerializeToUtf8(ToCanonicalValue());

    public byte[] Hash() => SHA256.HashData(Bytes());

    public byte[] Sign(RSA signKey) => LedgerEntry.Sign(signKey, Hash());

    public bool Verify(RSA signPublicKey, byte[] signature) => LedgerEntry.Verify(signPublicKey, Hash(), signature);

    /// <summary>Der Abdruck des Körpers einer Anfrage, wie <see cref="Body"/> ihn erwartet.</summary>
    public static string BodyOf(ReadOnlySpan<byte> body) => Crypto.ToHex(SHA256.HashData(body));
}
