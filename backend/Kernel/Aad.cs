using System.Text;

namespace Kernel;

/// <summary>
/// 3.13 — Feldnamen stammen aus einer festen Aufzaehlung, nicht aus einer frei
/// uebergebenen Zeichenkette. Ein Tippfehler darf nicht zu einem stillschweigend
/// anderen Etikett fuehren: der Geheimtext liesse sich dann nicht mehr oeffnen,
/// und zwar erst Monate spaeter und ohne erkennbare Ursache.
///
/// Ein neues verschluesseltes Feld verlangt einen neuen Eintrag hier. Das ist
/// Absicht — es zwingt zu der Frage, welcher Klasse nach 12.9 das Feld angehoert.
/// </summary>
public enum Field
{
    // kernel
    AccountMasterKey,

    /// <summary>
    /// 0021 — Der PasswordKey selbst, versiegelt unter einem GERAETESCHLUESSEL,
    /// damit er einen Neustart uebersteht.
    ///
    /// <para>
    /// Versiegelt und geoeffnet wird ausschliesslich im Browser; der Dienst legt
    /// die Huelle ab und haelt fuer sie keinen Schluessel. Der Eintrag steht
    /// hier, weil 3.13 ihn verlangt — nicht, weil der Kernel ihn benutzt.
    /// </para>
    /// </summary>
    AccountKeptKey,

    /// <summary>12.3.2 — Der Schluessel eines einzelnen Datenelements.</summary>
    DataItemKey,
    RoleSignPrivate,
    RoleWrapPrivate,
    RoleDisplayName,

    /// <summary>3.12 — Der Rollenschluessel, der mit einer Einladung reist.</summary>
    InvitationRoleKey,

    // chat
    AreaTitle,
    AreaEpochKey,
    MessageBody,
    TopicTitle,
    DecisionBody,
    PollQuestion,
    PollChoice,
    DraftBody,
    AttachmentFileName,
    AttachmentContent,

    // besondere Kategorien (12.9)
    ParticipantCardData,
    ParticipantCardConsents,
    ParticipantCardClause,

    // Veranstaltungen (14.4)
    //
    // Jeder Eintrag hier zwingt zu der Frage, welcher Klasse nach 12.9 das
    // Feld angehoert. Bei Anmeldungen ist die Antwort unangenehm: der Wert
    // eines Formularfeldes kann alles sein — eine Essgewohnheit, eine
    // Unvertraeglichkeit, eine Konfession. Deshalb traegt jedes Feld seine
    // Klasse in der Zeile, und die Vorgabe ist die strengere.
    EventTitle,
    EventEpochKey,
    EventPageTitle,
    EventPartMenu,
    EventPartTitle,
    EventPartIntro,

    /// <summary>Was nur das Teil-Modul selbst versteht. Im Altbestand Klartext.</summary>
    EventPartConfig,
    EventPartLayers,

    EventFieldLabel,
    EventFieldHelp,
    EventFieldOptions,

    /// <summary>
    /// 0043 — der Aufbau eines Formulars und seine Logik: Gruppen, Seiten,
    /// Texte, Bedingungen. Unter dem Schluessel des Formularbereichs, wie die
    /// Fragen — die Logik verraet oft mehr als die Frage selbst.
    /// </summary>
    FormDesign,

    /// <summary>
    /// 0045 — der Code des Gastgebers eines Termins, versiegelt unter dem
    /// Schluessel dessen, der ihn haelt (Platz oder Person). Der Dienst liest ihn nie.
    /// </summary>
    ClaimInvite,

    /// <summary>
    /// 0046 — der Link eines Platzes (Token und Schluessel), versiegelt unter dem
    /// Platzschluessel: wer den Platz oeffnen kann, liest auch seinen Link.
    /// </summary>
    SeatLink,

    /// <summary>0171 — the link of a place, kept with the account that holds it (<c>access_holder.link_sealed</c>, under the person's key).</summary>
    SeatHolderLink,

    /// <summary>0171 — who made somebody a new link: the name of whoever leads, under the key of the place (<c>access_link_note.by_sealed</c>).</summary>
    SeatLinkBy,

    /// <summary>
    /// 0047 — ein von Hand angelegter Schritt eines Formulars (Beschriftung und
    /// Erklaerung), versiegelt unter dem Schluessel des Formularbereichs.
    /// </summary>
    StepLabel,
    StepHelp,

    /// <summary>
    /// 0099 — eine Funktion in einem Termin, die wählt, wer kommt („Krzyż",
    /// „Świece"), versiegelt unter dem Schluessel des Formularbereichs wie die
    /// Aufgabe, zu der sie gehoert.
    /// </summary>
    TaskDutyLabel,

    /// <summary>
    /// 0052 — eine Nachricht einer Rozmowa, versiegelt unter dem Epochenschluessel
    /// des Bereichs, an dem der Chat liegt. Der Dienst liest sie nie.
    /// </summary>
    ChatMessage,

    /// <summary>0052 — wie ein Mitglied in einem Bereich heisst, fuer die anderen Mitglieder.</summary>
    AreaMemberName,

    /// <summary>
    /// 0053 — der Chatschluessel einer Epoche, verpackt fuer einen Platz (den
    /// Menschen mit dem Link), und dessen private Schluessel unter dem Platzschluessel.
    /// </summary>
    ChatSeatKey,
    SeatIdentity,

    /// <summary>0054 — eine Aufgabe: Titel und Notiz, unter dem Schluessel ihres Bereichs.</summary>
    TaskTitle,
    TaskNotes,

    /// <summary>0054 — was man zuletzt offen hatte, unter dem Schluessel des Kontos.</summary>
    WorkspaceState,

    /// <summary>Eine eingesandte Antwort. Besondere Kategorie, bis das Gegenteil gesagt wird.</summary>
    EventAnswer,

    /// <summary>Der private Annahmeschluessel einer Veranstaltung.</summary>
    EventIntakeKey,

    /// <summary>
    /// 0037 — ein Wertschluessel, den das AMT neu versiegelt hat: unter dem
    /// Schluessel seiner Rolle statt unter dem RSA-Umschlag der Annahme.
    ///
    /// <para>
    /// <b>Ein EIGENES Etikett und nicht dasselbe wie der Wert.</b> Die AAD
    /// bindet eine Huelle an ihren Zweck; teilten sich Wert und
    /// Wertschluessel eines, liesse sich das eine an die Stelle des anderen
    /// schieben, ohne dass die Pruefung anschluege.
    /// </para>
    /// </summary>
    OfficeValueKey,

    /// <summary>0037 — ein Platzschluessel, vom Amt neu versiegelt.</summary>
    OfficeSeatKey,

    /// <summary>
    /// 0037 — eine Zuteilung, die ihr Halter neu versiegelt hat: unter
    /// seinem eigenen Rollenschluessel statt unter seinem RSA-Umschlag.
    /// </summary>
    HeldGrant,

    // Cogita — der Wissensgraph
    //
    // Nur ZWEI Felder, obwohl der Graph beliebig viele Arten kennt. Das ist
    // Absicht: die ART eines Knotens ist Struktur und bleibt Klartext, der
    // WERT ist Inhalt und traegt immer dasselbe Etikett. Ein Feldname je
    // benutzerdefinierter Art waere eine Aufzaehlung, die der Benutzer
    // erweitert — und damit keine feste Aufzaehlung mehr.
    GraphNodeValue,
    GraphEdgeNote,

    // Firmung — der empfindlichste Teil der Plattform
    //
    // Kandidaten sind Minderjaehrige. Der Altbestand hatte EINEN
    // verschluesselten Klumpen fuer alles (PayloadEnc); damit laesst sich der
    // Klumpen eines Kindes gegen den eines anderen tauschen, ohne dass etwas
    // auffaellt. Jedes Feld traegt deshalb sein eigenes Etikett.
    /// <summary>
    /// Der zusammengesetzte Name — nur noch fuer Kandidaten, die jemand von
    /// innen eingetragen hat. Selbstanmeldungen fuellen
    /// <see cref="CandidateGiven"/> und <see cref="CandidateSurname"/>.
    /// </summary>
    CandidateName,

    /*
     * Vorname, Nachname und Adresse je fuer sich.
     *
     * Vorher trug ein Feld beide Namen und ein anderes Telefon UND Adresse.
     * Zwei Angaben unter einem Etikett sind EINE Angabe: die Trennung waere
     * danach Auslegungssache dessen, der sie liest, und eine Liste nach
     * Nachnamen gaebe es nicht.
     */
    CandidateGiven,
    CandidateSurname,
    CandidateAddress,
    CandidateBorn,
    CandidateContact,
    CandidateSchool,
    CandidateBaptism,
    CandidateNote,

    // Die Person
    //
    // Der Steckbrief eines Menschen. JEDES Feld ein eigenes Etikett — und das
    // ist hier nicht Formsache, sondern der ganze Zweck: Vorname, Nachname,
    // Telefon und Geburtstag sind EINZELN verschluesselt und EINZELN
    // freigebbar. Wer eine Telefonnummer bekommen soll, bekommt genau die und
    // nicht den Geburtstag dazu.
    //
    // Trugen zwei davon dasselbe Etikett, fiele genau das zusammen: der
    // Geheimtext des einen ginge am Platz des anderen auf, und eine Freigabe
    // waere nicht mehr die Freigabe EINER Angabe.
    //
    // Klasse durchgehend personal (12.9) — also protokollpflichtig. Ein
    // Geburtsdatum ist keine besondere Kategorie nach Art. 9, aber es ist auch
    // nichts, dessen Abruf spurlos bleiben darf.
    PersonGivenName,
    PersonSurname,
    PersonPhone,
    PersonBorn,

    /*
     * `app.person_value` laesst sechs Angaben zu, der Kernel kannte vier. Die
     * beiden fehlenden hier nachzutragen ist keine Formsache: ohne eigenes
     * Etikett trugen Anschrift und E-Mail dasselbe wie eine andere Angabe, und
     * genau dann geht der Geheimtext der einen am Platz der anderen auf — die
     * Freigabe waere nicht mehr die Freigabe EINER Angabe.
     */
    PersonAddress,
    PersonEmail,

    /*
     * Der RUFNAME (0038). Auf einem Namensschild steht nicht der Vorname aus
     * dem Ausweis, und wer ihn unter dem Etikett des Vornamens versiegelte,
     * haette zwei Angaben an einem Platz — dann ist die Freigabe des Rufnamens
     * die Freigabe des Vornamens.
     */
    PersonNickname,

    // Der individuelle Zugang (0022)
    //
    // Der Platzschluessel wird ZWEIMAL verpackt — einmal fuer den Link, einmal
    // fuer den Bereich. Dieselbe Sache, dasselbe Etikett: die AAD sagt, WAS
    // versiegelt ist, nicht unter welchem Schluessel.
    SeatKey,

    /// <summary>Was der Mensch auf seinem Platz sieht — unter dem Platzschluessel.</summary>
    SeatPersonalNote,

    /// <summary>
    /// Was die Kanzlei ueber ihn fuehrt — unter dem EPOCHENSCHLUESSEL, nicht
    /// unter dem Platzschluessel. Sonst laese der Platzinhaber mit.
    /// </summary>
    SeatInternalNote,

    // Pfarrei
    //
    // Die Intention ist der Fall, an dem sich die Feldnamen bewaehren: EINE
    // Zeile traegt einen oeffentlichen Text, einen internen und einen Hinweis
    // auf den Stifter. Trugen alle drei dasselbe Etikett, koennte wer
    // Schreibzugriff hat den Stifternamen in das interne Feld schieben —
    // lautlos und ohne Fehlermeldung. Genau dafuer gibt es 3.13.
    IntentionInternal,
    IntentionDonorRef,
    OfferingAmount,
    OfferingDonorRef,

    // Module
    CalendarEventTitle,
    CalendarEventLocation,
    CalendarEventDescription,

    /// <summary>Die Notizen eines Kalendereintrags — das WOMIT, nicht das WANN.</summary>
    CalendarItemNotes,

    /// <summary>0073 — der Link eines Termins zu weiteren Informationen, und das Wort auf seinem Knopf.</summary>
    CalendarItemLink,
    CalendarItemLinkLabel,
    ParishDonorName,
    ParishDonationAmount,
    ContactPhone,

    // Belegung — Haus, Zimmer, Pfarrsaal
    //
    // Die ZEIT einer Anfrage bleibt Klartext: sie ist der Grund, warum das
    // Modul ueberhaupt benutzbar ist (freie Zeitraeume finden, ohne alles
    // herunterzuladen). Alles, was eine GRUPPE kenntlich macht, ist es nicht.
    //
    // Je Feld ein eigenes Etikett, aus demselben Grund wie bei der Intention:
    // trugen alle dasselbe, koennte wer schreiben darf die Telefonnummer in
    // das Bemerkungsfeld schieben — lautlos und ohne Fehlermeldung.
    EnquiryGroupName,
    EnquiryContactPerson,

    /// <summary>Wer eine Messintention gegeben hat — und was (rc_0020).</summary>
    MassIntentionGiver,
    MassIntentionOffering,

    /// <summary>
    /// Wer besucht wird und wo (rc_0023).
    ///
    /// Dass jemand zu Hause besucht wird, heisst: er kommt nicht heraus. Das
    /// ist eine Auskunft ueber Gesundheit und darueber, dass unter dieser
    /// Anschrift jemand Wehrloses wohnt — beides gehoert versiegelt.
    /// </summary>
    SickPersonName,
    SickPersonAddress,
    SickPersonPhone,
    SickPersonNote,
    SickVisitNote,
    EnquiryContact,
    EnquiryGroupKind,
    EnquiryNote,

    /// <summary>Der verpackte Sitzungsschluessel einer Anfrage von aussen.</summary>
    EnquiryIntakeKey,

    /// <summary>
    /// Was eine Pfarrgruppe INTERN ueber sich aufschreibt (rc_0035).
    ///
    /// Ein eigenes Etikett und nicht etwa <see cref="AreaTitle"/>, obwohl beide
    /// am selben Bereich haengen und unter demselben Epochenschluessel liegen.
    /// Trugen sie dasselbe, liesse sich der Geheimtext der Notiz an den Platz
    /// des Bereichstitels schieben — die Huelle ginge auf, und in der Liste der
    /// Bereiche stuende ploetzlich, wer den Sakristeischluessel hat. Genau
    /// diesen Tausch schliesst 3.13 aus, und er kostet nur eine Zeile.
    /// </summary>
    ParishGroupNote,

    /// <summary>
    /// 0064 — die Bibliothek: ihr Name, und ein Eintrag (Werk, Person, Zitat,
    /// Thema, Text, Projekt) als EIN Dokument unter dem Schluessel ihres Bereichs.
    /// </summary>
    LibraryName,
    LibraryEntry,

    /// <summary>
    /// 0126 — Dostęp dla AI: der Schlüssel seiner Abschriften (C) einmal unter
    /// dem Schlüssel des Bereichs (für die, die dort schreiben) und einmal
    /// verpackt unter dem Schlüssel aus dem Link (für den Dienst, solange eine
    /// Anfrage den Link trägt); das Geheimnis des Links unter dem Schlüssel des
    /// Bereichs (für die, die ihn noch einmal kopieren); eine Abschrift eines
    /// Behälters unter C. Vier Etiketten — keine Hülle lässt sich an die Stelle
    /// einer anderen schieben.
    /// </summary>
    AiAccessKey,
    AiAccessWrap,
    AiAccessLink,
    AiSnapshot,

    /// <summary>
    /// 0127 — die Geheimnisse der Links, die ein Mensch einem Assistenten über
    /// OAuth freigab, bis der Assistent seinen Code einlöst: versiegelt unter
    /// einem Schlüssel aus dem Code, den nur er bekommt. Nur der Dienst siegelt
    /// und öffnet es; der Browser kennt dieses Etikett nicht.
    /// </summary>
    AiOAuthCode,

    /// <summary>
    /// 0138 — eine MCP-Verbindung, die Bereiche dazubekommt, ohne neu anzumelden: ihr privater
    /// RSA-Schlüssel, versiegelt unter einem Schlüssel aus ihrem Zugangstoken (AiMcpConnection),
    /// und je hinzugefügtem Link dessen Geheimnis, RSA-verpackt an ihren öffentlichen Schlüssel
    /// (AiMcpLink). Nur der Dienst siegelt und öffnet; der Browser kennt diese Etiketten nicht.
    /// </summary>
    AiMcpConnection,
    AiMcpLink,

    /// <summary>
    /// 0071 — ein Haushalt (Familie, Personen, Kontakt, Notizen, die Besuche
    /// der Kolęda) als EIN Dokument unter dem Schlüssel des Bereichs, dem das
    /// Adressverzeichnis gehört. Die Adresse selbst liegt offen daneben.
    /// </summary>
    Household,

    /// <summary>
    /// 0091 — der Schlüssel einer ROLLE, versiegelt unter dem Platzschlüssel: ein
    /// Platz (Mensch ohne Konto) gehört über sein Formular zu der Rolle, und der
    /// Browser eines Mitglieds gibt ihm ihren Schlüssel. Je Platz UND Rolle ein
    /// Etikett — eine Hülle lässt sich nicht an einen anderen Platz hängen.
    /// </summary>
    SeatRoleKey,

    /// <summary>
    /// 0097 — der Name eines Formulars, unter dem Schlüssel seines Bereichs (dort
    /// liegen auch seine Fragen): lesen kann ihn, wer die Fragen lesen kann.
    /// </summary>
    ModuleName,

    /// <summary>0097 — der Name einer Gruppe von Formularen, unter dem Schlüssel ihres Bereichs.</summary>
    FormGroupName,

    /// <summary>
    /// 0097 — der Name des Menschen an einem Platz: einmal unter dem Schlüssel
    /// seines Bereichs (für die Kanzlei und die Mitglieder), einmal unter dem
    /// Platzschlüssel (für ihn selbst). Zwei Etiketten — die eine Hülle lässt
    /// sich nicht an die Stelle der anderen schieben.
    /// </summary>
    SeatName,
    SeatOwnName,

    /// <summary>
    /// 0097 — wer einen Termin hält: für die Kanzlei (Bereichsschlüssel oder
    /// Annahme), für den Gastgeber (sein P-256-Schlüssel), und dessen privater
    /// Schlüssel unter dem Schlüssel des Halters.
    /// </summary>
    ClaimHolderName,
    ClaimAskName,
    ClaimHostWrap,

    /// <summary>
    /// 0109 — Cogita: eine Datei der Bibliothek (Erzählton, Bild, Film) unter dem
    /// Schlüssel ihres Bereichs; ein Stapel Antworten unter seinem Zufallsschlüssel,
    /// und dieser für den Lernenden und für die Annahme des Speicherbereichs;
    /// eine Sitzung (ihr Titel, ihre Ereignisse, der Schlüssel für einen Platz);
    /// die Fragen, die ein Gerät für das Lernen ohne Netz behält.
    /// </summary>
    LibraryFile,
    LearnBatch,
    LearnKey,
    CogitaSession,
    CogitaEvent,
    CogitaSeatKey,
    CogitaOffline,

    /// <summary>
    /// 0114 — das Telefon: ein Kontakt als EIN Dokument, ein Stapel archivierter
    /// SMS und MMS, ein Bild aus einer MMS — jedes unter dem Schlüssel seines
    /// Bereichs, jedes mit eigenem Etikett.
    /// </summary>
    PhoneContact,
    SmsArchive,
    PhoneFile,

    /// <summary>0116 — eine SMS, die im Browser auf das Telefon wartet (an wen, was, wann, von welcher Nummer).</summary>
    PhoneOutbox,

    /// <summary>
    /// 0117 — eine Datei hinter einem Link (unter dem Schlüssel aus dem Geheimnis
    /// des Links) und ihr Etikett für den Absender (unter dem Schlüssel des Bereichs).
    /// </summary>
    ShareFile,
    ShareLabel,

    /// <summary>0118 — eine Lampe mit ihren Sygnały (Werbepakete für Bluetooth LE), als EIN Dokument.</summary>
    PhoneLamp,

    /// <summary>
    /// 0121 — EINE VERSIEGELTE SEITE: ihr Schlüssel (verpackt für die Bereiche
    /// der Seite und für die Rolle, die sie führt) und, unter ihm, jedes Stück
    /// mit eigenem Etikett — Titel, Vorspann, Aussehen, Karte, Wybór, die
    /// Anordnung eines Bausteins, sein Inhalt und das Menü.
    /// </summary>
    PageKey,
    PageTitle,
    PageLead,
    PageLook,
    PageLogic,
    PageSubject,
    PagePartLayout,
    PageModuleConfig,
    PageMenu,

    /// <summary>
    /// 0125 — ein Programm, das Pliki przez link anlegt (Thunderbird): der Schlüssel
    /// seiner Etiketten und sein Name, unter dem Schlüssel des Bereichs.
    /// </summary>
    ShareDevice,

    /// <summary>
    /// 0130 — eine Meldung an den Betreiber und der Widerspruch des Verfassers: der Text unter
    /// einem Zufallsschlüssel, dieser verpackt für die Rolle des Betreibers. Der Dienst öffnet nichts davon.
    /// </summary>
    ReportText,
    ReportKey,
    ReportObjection,
    ReportObjectionKey,

    /// <summary>
    /// 0132 — Schemata und Pläne eines Kalenders (versiegelt unter dem Schlüssel des
    /// sehenden bzw. des eigenen Bereichs), die Werte eines Termins nach seinem Schema
    /// und die Werte eines Eintrags an einem Vorkommen (Intentionen, Anmeldungen …).
    /// Der Dienst öffnet keines davon.
    /// </summary>
    CalendarDoc,
    CalendarValue,
    RecordValue,

    /// <summary>
    /// 0133 — die Wizytówka eines Bereichs mit einer Art (Titel, Vorspann), versiegelt unter
    /// dem Schlüssel des Bereichs, in dem sie veröffentlicht ist.
    /// </summary>
    AreaProfileCard,

    /// <summary>
    /// 0137 — das Dokument der Einrichtung einer Wspólnota je Bereich (Einheiten, Positionen,
    /// Personen, die fünf Schritte), versiegelt unter dem Epochenschlüssel des Bereichs.
    /// </summary>
    AreaSetup,

    /// <summary>
    /// 2026-10-28 — Anmelden ohne Netz (<c>core/away.ts</c> im Browser): Salz und die Hülle des
    /// Hauptschlüssels, auf dem Telefon unter dem Geräteschlüssel versiegelt. Nur der Browser
    /// benutzt es, wie <see cref="AccountKeptKey"/>; der Eintrag steht hier, weil 3.13 ihn verlangt.
    /// </summary>
    AwayAccount,

    /// <summary>
    /// 2026-12-20 — was ein Gerät von den Antworten dieses Dienstes behält (<c>core/copies.ts</c> im Browser), versiegelt
    /// unter dem Geräte- und dem Kontoschlüssel. Nur der Browser benutzt es, wie <see cref="AwayAccount"/>.
    /// </summary>
    DeviceCopy,

    /// <summary>
    /// 0145 — ein Stück eines vollständigen Textes einer AI-Abschrift (Format 2): gzip-JSON seiner Blöcke unter dem
    /// Schlüssel C des Zugangs, gebunden an den Behälter; der Dienst prüft nach dem Öffnen den SHA-256 (die Adresse).
    /// </summary>
    AiText,

    /// <summary>
    /// 0155 — eine Datei einer versiegelten Seite: ihre Hülle (Schlüssel, Name, Art, Grösse) unter dem Seitenschlüssel
    /// und ihr Inhalt unter ihrem eigenen Schlüssel. Nur der Browser öffnet sie.
    /// </summary>
    PageFile,
    PageFileBody,

    /// <summary>
    /// 0153 — whom an appointment names: a sealed list of <c>{ ref, name }</c>, under the area that seals its notes.
    /// </summary>
    CalendarItemPeople,

    /// <summary>
    /// 0154 — the account's master key a second time, under OpenKey (HKDF of the OwnKey, which only the browser
    /// computes). Only the browser seals and opens it.
    /// </summary>
    AccountOwnMaster,

    /// <summary>
    /// 0037/0154 — the key of a granted role sealed under the HOLDER's role key (AES), beside the RSA envelope; the
    /// second for the signing key. Only the browser seals and opens them.
    /// </summary>
    RoleGrantHeld,
    RoleGrantSignHeld,

    /// <summary>
    /// 0168 — the review log of a collection (<c>review/</c> in the browser): its key under the area key, one record under that
    /// key, and what a reviewing assistant needs under the snapshot key C of its link. The service opens the last two only
    /// while a call carries the token.
    /// </summary>
    ReviewKey,
    ReviewNote,
    ReviewPart,

    /// <summary>
    /// 0170 — how I call somebody in my list "No new conversations", under the key of my own person. Only the browser seals and opens it.
    /// </summary>
    ContactRuleLabel,

    /// <summary>
    /// 0174 — getting back into an account with chosen people (<c>recovery/</c> in the browser): the master key under a random key, a part of that key for
    /// one helper, the names for a helper, the name of a helper for the person, the private half of a helper. Only the browser seals and opens them.
    /// </summary>
    RecoveryBox,
    RecoveryPart,
    RecoveryCard,
    RecoveryLabel,
    RecoveryHelperKey
}

/// <summary>
/// 3.13 — Jeder Geheimtext klebt an seinem Platz.
///
/// <code>&lt;modul&gt;:&lt;objekttyp&gt;:&lt;objekt-id&gt;:&lt;feldname&gt;:&lt;version&gt;</code>
///
/// Der Feldname ist der Teil, der im Altsystem fehlte: dort trugen alle Felder
/// desselben Datensatzes dasselbe Etikett, und wer Schreibzugriff hatte, konnte
/// den verschluesselten Betrag in das Spenderfeld schieben — lautlos, ohne
/// Fehlermeldung und ohne Protokolleintrag.
/// </summary>
public readonly record struct Aad
{
    public string Module { get; }
    public string ObjectType { get; }
    public Guid ObjectId { get; }
    public Field Field { get; }
    public int Version { get; }

    private Aad(string module, string objectType, Guid objectId, Field field, int version)
    {
        Module = module;
        ObjectType = objectType;
        ObjectId = objectId;
        Field = field;
        Version = version;
    }

    /// <summary>
    /// Alle fuenf Werte sind Pflicht. Es gibt bewusst KEINE Ueberladung ohne
    /// Feldnamen — genau eine solche bequeme Hilfsfunktion hat den Zustand
    /// erzeugt, den 3.13 abstellt.
    /// </summary>
    public static Aad Create(string module, string objectType, Guid objectId, Field field, int version)
    {
        if (string.IsNullOrWhiteSpace(module)) throw new ArgumentException("Modul fehlt.", nameof(module));
        if (string.IsNullOrWhiteSpace(objectType)) throw new ArgumentException("Objekttyp fehlt.", nameof(objectType));
        if (objectId == Guid.Empty) throw new ArgumentException("Objekt-ID fehlt.", nameof(objectId));
        if (version < 1) throw new ArgumentOutOfRangeException(nameof(version), "Version beginnt bei 1.");
        if (!Enum.IsDefined(field)) throw new ArgumentOutOfRangeException(nameof(field));

        if (module.Contains(':') || objectType.Contains(':'))
            throw new ArgumentException("Doppelpunkt ist das Trennzeichen und darf in den Teilen nicht vorkommen.");

        return new Aad(module, objectType, objectId, field, version);
    }

    /// <summary>
    /// 3.13: Die Version steigt NUR bei inhaltlicher Aenderung des Feldes. Sie
    /// ist ausdruecklich kein Formatkennzeichen — dafuer gibt es den Klartext-Kopf
    /// (Anhang C, 21.3).
    /// </summary>
    public Aad NextVersion() => new(Module, ObjectType, ObjectId, Field, Version + 1);

    public string Text => $"{Module}:{ObjectType}:{Ids.ToText(ObjectId)}:{FieldName(Field)}:{Version}";

    public byte[] ToUtf8() => Encoding.UTF8.GetBytes(Text);

    public override string ToString() => Text;

    /// <summary>Die Zeichenkette in der AAD. Aenderung hier bricht alle bestehenden Huellen.</summary>
    public static string FieldName(Field f) => f switch
    {
        Field.AccountMasterKey        => "masterkey",
        Field.AccountKeptKey          => "kept_key",
        Field.DataItemKey             => "item_key",
        Field.RoleSignPrivate         => "sign_private",
        Field.RoleWrapPrivate         => "wrap_private",
        Field.RoleDisplayName         => "display_name",
        Field.InvitationRoleKey       => "invite_key",
        Field.AreaTitle               => "title",
        Field.AreaEpochKey            => "epoch_key",
        Field.MessageBody             => "body",
        Field.TopicTitle              => "title",
        Field.DecisionBody            => "body",
        Field.PollQuestion            => "question",
        Field.PollChoice              => "choice",
        Field.DraftBody               => "draft",
        Field.AttachmentFileName      => "file_name",
        Field.AttachmentContent       => "content",
        Field.ParticipantCardData     => "card_data",
        Field.ParticipantCardConsents => "card_consents",
        Field.ParticipantCardClause   => "card_clause",
        Field.EventTitle              => "event_title_sealed",
        Field.EventEpochKey           => "event_epoch_key",
        Field.EventPageTitle          => "page_title",
        Field.EventPartMenu           => "part_menu",
        Field.EventPartTitle          => "part_title",
        Field.EventPartIntro          => "part_intro",
        Field.EventPartConfig         => "part_config",
        Field.EventPartLayers         => "part_layers",
        Field.EventFieldLabel         => "field_label",
        Field.EventFieldHelp          => "field_help",
        Field.EventFieldOptions       => "field_options",
        Field.FormDesign              => "form_design",
        Field.ClaimInvite             => "claim_invite",
        Field.SeatLink                => "seat_link",
        Field.SeatHolderLink          => "seat_holder_link",
        Field.SeatLinkBy              => "seat_link_by",
        Field.StepLabel               => "step_label",
        Field.StepHelp                => "step_help",
        Field.TaskDutyLabel           => "task_duty_label",
        Field.ChatMessage             => "chat_message",
        Field.AreaMemberName          => "area_member_name",
        Field.ChatSeatKey             => "chat_seat_key",
        Field.SeatIdentity            => "seat_identity",
        Field.TaskTitle               => "task_title",
        Field.TaskNotes               => "task_notes",
        Field.WorkspaceState          => "workspace_state",
        Field.EventAnswer             => "answer",
        Field.EventIntakeKey          => "intake_key",
        Field.OfficeValueKey          => "office_value_key",
        Field.OfficeSeatKey           => "office_seat_key",
        Field.HeldGrant               => "held_grant",
        Field.GraphNodeValue          => "node_value",
        Field.GraphEdgeNote           => "edge_note",
        Field.CandidateName           => "candidate_name",
        Field.CandidateGiven          => "candidate_given",
        Field.CandidateSurname        => "candidate_surname",
        Field.CandidateAddress        => "candidate_address",
        Field.CandidateBorn           => "candidate_born",
        Field.CandidateContact        => "candidate_contact",
        Field.CandidateSchool         => "candidate_school",
        Field.CandidateBaptism        => "candidate_baptism",
        Field.CandidateNote           => "candidate_note",
        Field.IntentionInternal       => "internal_text",
        Field.IntentionDonorRef       => "donor_ref",
        Field.OfferingAmount          => "amount_sealed",
        Field.OfferingDonorRef        => "offering_donor",
        Field.CalendarEventTitle      => "event_title",
        Field.CalendarEventLocation   => "event_location",
        Field.CalendarEventDescription=> "event_description",
        Field.CalendarItemNotes       => "item_notes",
        Field.CalendarItemLink        => "item_link",
        Field.CalendarItemLinkLabel   => "item_link_label",
        Field.ParishDonorName         => "donor_name",
        Field.ParishDonationAmount    => "amount",
        Field.ContactPhone            => "phone",

        Field.PersonGivenName         => "given_name",
        Field.PersonSurname           => "surname",
        Field.PersonPhone             => "person_phone",
        Field.PersonBorn              => "born",
        Field.PersonAddress           => "person_address",
        Field.PersonEmail             => "person_email",
        Field.PersonNickname          => "person_nickname",
        Field.SeatKey                 => "seat_key",
        Field.SeatPersonalNote        => "seat_personal",
        Field.SeatInternalNote        => "seat_internal",
        Field.EnquiryGroupName        => "enquiry_group_name",
        Field.EnquiryContactPerson    => "enquiry_contact_person",
        Field.MassIntentionGiver      => "mass_intention_giver",
        Field.MassIntentionOffering   => "mass_intention_offering",
        Field.SickPersonName          => "sick_person_name",
        Field.SickPersonAddress       => "sick_person_address",
        Field.SickPersonPhone         => "sick_person_phone",
        Field.SickPersonNote          => "sick_person_note",
        Field.SickVisitNote           => "sick_visit_note",
        Field.EnquiryContact          => "enquiry_contact",
        Field.EnquiryGroupKind        => "enquiry_group_kind",
        Field.EnquiryNote             => "enquiry_note",
        Field.EnquiryIntakeKey        => "enquiry_intake_key",
        Field.ParishGroupNote         => "parish_group_note",
        Field.LibraryName             => "library_name",
        Field.LibraryEntry            => "library_entry",
        Field.AiAccessKey             => "ai_access_key",
        Field.AiAccessWrap            => "ai_access_wrap",
        Field.AiAccessLink            => "ai_access_link",
        Field.AiSnapshot              => "ai_snapshot",
        Field.AiOAuthCode             => "ai_oauth_code",
        Field.AiMcpConnection         => "ai_mcp_connection",
        Field.AiMcpLink               => "ai_mcp_link",
        Field.Household               => "household",
        Field.SeatRoleKey             => "seat_role_key",
        Field.ModuleName              => "module_name",
        Field.FormGroupName           => "form_group_name",
        Field.SeatName                => "seat_name",
        Field.SeatOwnName             => "seat_own_name",
        Field.ClaimHolderName         => "claim_holder_name",
        Field.ClaimAskName            => "claim_ask_name",
        Field.ClaimHostWrap           => "claim_host_wrap",
        Field.LibraryFile             => "library_file",
        Field.LearnBatch              => "learn_batch",
        Field.LearnKey                => "learn_key",
        Field.CogitaSession           => "cogita_session",
        Field.CogitaEvent             => "cogita_event",
        Field.CogitaSeatKey           => "cogita_seat_key",
        Field.CogitaOffline           => "cogita_offline",
        Field.PhoneContact            => "phone_contact",
        Field.SmsArchive              => "sms_archive",
        Field.PhoneFile               => "phone_file",
        Field.PhoneOutbox             => "phone_outbox",
        Field.ShareFile               => "share_file",
        Field.ShareLabel              => "share_label",
        Field.PhoneLamp               => "phone_lamp",
        Field.PageKey                 => "page_key",
        Field.PageTitle               => "page_title",
        Field.PageLead                => "page_lead",
        Field.PageLook                => "page_look",
        Field.PageLogic               => "page_logic",
        Field.PageSubject             => "page_subject",
        Field.PagePartLayout          => "page_part_layout",
        Field.PageModuleConfig        => "page_module_config",
        Field.PageMenu                => "page_menu",
        Field.ShareDevice             => "share_device",
        Field.ReportText              => "report_text",
        Field.ReportKey               => "report_key",
        Field.ReportObjection         => "report_objection",
        Field.ReportObjectionKey      => "report_objection_key",
        Field.CalendarDoc             => "calendar_doc",
        Field.CalendarValue           => "calendar_value",
        Field.RecordValue             => "record_value",
        Field.AreaProfileCard         => "area_profile_card",
        Field.AreaSetup               => "area_setup",
        Field.AwayAccount             => "away_account",
        Field.DeviceCopy              => "device_copy",
        Field.AiText                  => "ai_text",
        Field.PageFile                => "page_file",
        Field.PageFileBody            => "page_file_body",
        Field.CalendarItemPeople      => "item_people",
        Field.AccountOwnMaster        => "own_master",
        Field.RoleGrantHeld           => "grant_held",
        Field.RoleGrantSignHeld       => "grant_sign_held",
        Field.ReviewKey               => "review_key",
        Field.ReviewNote              => "review_note",
        Field.ReviewPart              => "review_part",
        Field.ContactRuleLabel        => "contact_rule",
        Field.RecoveryBox           => "recovery_box",
        Field.RecoveryPart          => "recovery_part",
        Field.RecoveryCard          => "recovery_card",
        Field.RecoveryLabel         => "recovery_label",
        Field.RecoveryHelperKey     => "recovery_helper_key",
        _ => throw new ArgumentOutOfRangeException(nameof(f))
    };
}
