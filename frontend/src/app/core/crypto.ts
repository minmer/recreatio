/**
 * Anhang C — Der Kernel, Browserseite.
 *
 * <b>Diese Datei MUSS bitgenau dasselbe liefern wie `backend/Kernel/Crypto.cs`.</b>
 * Weicht sie ab, entstehen Hüllen, die niemand mehr öffnet — und zwar lautlos,
 * Wochen später.
 *
 * <b>Warum der Browser das überhaupt rechnet.</b> Der Dienst hält keine
 * Schlüssel. Er kann den Namen einer Rolle weder lesen noch setzen, und er kann
 * keine Kante unterschreiben. Wer das kann, ist der, dessen Rolle es betrifft —
 * hier, auf seinem Gerät. Der Altbestand schickte dafür ein „Öffnungsstück" an
 * den Server und liess ihn rechnen; das ist genau die Abkürzung, die der Neubau
 * nicht nimmt. Beim Anmelden der ersten Art geht der PasswordKey aber doch zum
 * Dienst (zum Prüfen, und er öffnet master_key_sealed); mit eigenen Schlüsseln
 * (0154) geht nur der SignInKey, und der OpenKey bleibt hier.
 *
 * Die Kette, an deren Ende ein lesbarer Name steht:
 *
 *   PasswordKey ──► master_key_sealed ──► MasterKey     (erste Art)
 *   OpenKey ──────► own_master_sealed ──► MasterKey     (eigene Schlüssel, derselbe)
 *                                          │ HKDF(role-read:<persönliche Rolle>)
 *                                          ▼
 *                                     Rollenschlüssel
 *                                          │ öffnet wrap_private_sealed
 *                                          ▼
 *                                     RSA-Privatschlüssel
 *                                          │ packt key_grant aus
 *                                          ▼
 *                                  Schlüssel der Unterrolle ──► display_name
 */

import { serialize, type Canon } from './canonical';
import { t } from './i18n';

export const KEY_SIZE = 32;
const NONCE_SIZE = 12;
const TAG_SIZE = 16;
const HEADER_SIZE = 20;
const FORMAT_VERSION = 0x01;

/** 21.6 — Zwei Paare, und beide 4096 Bit. Der Kernel legt das fest. */
const RSA_BITS = 4096;

/** 21.1 — RSA-PSS mit SHA-256, MGF1-SHA-256, Salzlänge 32. */
const PSS_SALT_BYTES = 32;

const Alg = { AesGcm256: 0x01, RsaOaep4096: 0x02 } as const;
type AlgId = (typeof Alg)[keyof typeof Alg];

/**
 * 3.13 — Die feste Aufzählung. Dieselben Zeichenketten wie `Aad.FieldName` im
 * Kernel; ein Tippfehler hier ergibt ein stillschweigend anderes Etikett, und
 * die Hülle geht nie wieder auf.
 *
 * Nur, was der Browser wirklich anfasst. Ein Name, der hier ungenutzt steht,
 * ist eine Einladung, ihn irgendwann falsch zu benutzen.
 */
export const Field = {
  AccountMasterKey: 'masterkey',
  /* 0154 — the same master key under OpenKey (own keys); grant keys under the holder's role key (gap 2). */
  AccountOwnMaster: 'own_master',
  RoleGrantHeld: 'grant_held',
  RoleGrantSignHeld: 'grant_sign_held',
  RoleSignPrivate: 'sign_private',
  RoleWrapPrivate: 'wrap_private',
  RoleDisplayName: 'display_name',

  /*
   * Der PasswordKey selbst, versiegelt unter dem GERÄTESCHLÜSSEL (0021), damit
   * er einen Neustart übersteht. Versiegelt und geöffnet wird er nur hier; der
   * Dienst legt die Hülle ab und hat für sie keinen Schlüssel.
   */
  AccountKeptKey: 'kept_key',

  /*
   * 2026-10-28 — ANMELDEN OHNE NETZ (`away.ts`): was die App auf dem Telefon dafür behält (Salz und
   * die Hülle des Hauptschlüssels — der Beweis des Passworts), unter dem GERÄTESCHLÜSSEL versiegelt.
   */
  AwayAccount: 'away_account',

  /* 2026-12-20 — eine Antwort des Dienstes, die das Gerät behält (`copies.ts`), und der geöffnete Fortschritt eines Lernenden (`cogita/learnerCopy.ts`). */
  DeviceCopy: 'device_copy',

  /*
   * Der Epochenschlüssel eines Bereichs. Er entsteht im Browser, wird der Rolle
   * verpackt und von dort wieder ausgepackt (`area.ts`) — beide Seiten müssen
   * dasselbe Etikett nennen, sonst passt das Label nicht zur AAD.
   */
  AreaEpochKey: 'epoch_key',

  /*
   * Die versiegelten Felder eines Kalendereintrags. Sie heissen in der Tabelle
   * `title`, `location`, `notes` (0020) — hier stehen die Etiketten des
   * Kernels, und die lauten anders. Diese Zeilen sind genau die Stelle, an der
   * beide Namen zusammenkommen.
   */
  CalendarEventTitle: 'event_title',
  CalendarEventLocation: 'event_location',
  CalendarItemNotes: 'item_notes',
  CalendarItemLink: 'item_link',
  CalendarItemLinkLabel: 'item_link_label',
  /* 0153 — whom an appointment names ({ ref, name }[]), sealed like its notes. */
  CalendarItemPeople: 'item_people',

  /* Geber und Gabe einer Messintention — das, was nicht vorgelesen wird. */
  MassIntentionGiver: 'mass_intention_giver',
  MassIntentionOffering: 'mass_intention_offering',

  /*
   * Die Angaben eines Menschen (0005). JEDES Feld ein eigenes Etikett — sonst
   * ginge der Geheimtext der Telefonnummer am Platz des Geburtstags auf, und
   * eine Freigabe wäre nicht mehr die Freigabe EINER Angabe.
   */
  PersonGivenName: 'given_name',
  PersonSurname: 'surname',
  PersonPhone: 'person_phone',
  PersonBorn: 'born',
  PersonAddress: 'person_address',
  PersonEmail: 'person_email',
  PersonNickname: 'person_nickname',

  /*
   * Der individuelle Zugang (0022). Der Platzschlüssel wird zweimal verpackt —
   * für den Link und für den Bereich; dieselbe Sache, dasselbe Etikett.
   */
  SeatKey: 'seat_key',

  /* Eine eingesandte Antwort, und der private Annahmeschlüssel dahinter. */
  EventAnswer: 'answer',
  EventIntakeKey: 'intake_key',

  /*
   * 0037 — dieselben Schlüssel, aber SYMMETRISCH neu versiegelt.
   *
   * RSA ist der Umschlag für die Übergabe; was jahrelang liegenbleibt, soll
   * AES sein. Jede dieser Hüllen bekommt ihr EIGENES Etikett: teilten sie
   * eines mit dem Wert, den sie öffnen, liesse sich die eine an die Stelle der
   * anderen schieben, ohne dass die Prüfung anschlüge.
   */
  OfficeValueKey: 'office_value_key',
  EventFieldLabel: 'field_label',
  EventFieldHelp: 'field_help',
  EventFieldOptions: 'field_options',

  /* 0043 — Aufbau und Logik eines Formulars, unter dem Schlüssel seines Bereichs. */
  FormDesign: 'form_design',
  ClaimInvite: 'claim_invite',

  /* 0046 — der Link eines Platzes, versiegelt unter dem Platzschlüssel. */
  SeatLink: 'seat_link',
  /* 0171 — the link of a place kept with the account that holds it, and who made somebody a new one. */
  SeatHolderLink: 'seat_holder_link',
  SeatLinkBy: 'seat_link_by',

  /* 0047 — ein von Hand angelegter Schritt: Beschriftung und Erklärung. */
  StepLabel: 'step_label',
  StepHelp: 'step_help',

  /* 0099 — eine Funktion in einem Termin („Krzyż", „Świece"), unter dem Schlüssel des Formulars. */
  TaskDutyLabel: 'task_duty_label',

  /* 0052 — eine Nachricht einer Rozmowa, und wie jemand in einem Bereich heisst. */
  ChatMessage: 'chat_message',
  AreaMemberName: 'area_member_name',

  /* 0053 — der Chatschlüssel für einen Platz, und dessen eigene private Schlüssel. */
  ChatSeatKey: 'chat_seat_key',
  SeatIdentity: 'seat_identity',

  /* 0054 — eine Aufgabe, und was man zuletzt offen hatte. */
  TaskTitle: 'task_title',
  TaskNotes: 'task_notes',
  WorkspaceState: 'workspace_state',

  /* 0064 — die Bibliothek: ihr Name, und ein Eintrag als EIN Dokument. */
  LibraryName: 'library_name',
  LibraryEntry: 'library_entry',

  /*
   * 0126 — Dostęp dla AI (`aiAccess/aiAccess.ts`): der Schlüssel der Abschriften
   * unter dem Schlüssel des Bereichs und unter dem aus dem Link, das Geheimnis
   * des Links unter dem Schlüssel des Bereichs, eine Abschrift unter ihrem Schlüssel.
   */
  AiAccessKey: 'ai_access_key',
  AiAccessWrap: 'ai_access_wrap',
  AiAccessLink: 'ai_access_link',
  AiSnapshot: 'ai_snapshot',
  /* 0145 — ein Stück eines vollständigen Textes einer Abschrift (Format 2), gebunden an den Behälter. */
  AiText: 'ai_text',

  /*
   * 0065 — die beiden Schlüssel einer Linkrolle, versiegelt unter dem
   * Geheimnis im Link (3.12: „der Rollenschlüssel, der mit einer Einladung reist").
   */
  InvitationRoleKey: 'invite_key',

  /* 0068 — der Titel eines Themas in einer Rozmowa, unter ihrem Chatschlüssel. */
  TopicTitle: 'title',

  /* 0071 — ein Haushalt im Adressverzeichnis (Kolęda), EIN Dokument unter dem Bereichsschlüssel. */
  Household: 'household',

  /* 0091 — der Schlüssel einer Rolle unter dem Platzschlüssel (ein Mensch ohne Konto gehört über sein Formular zu ihr). */
  SeatRoleKey: 'seat_role_key',

  /*
   * 0097 — NAMEN LIEGEN NIE OFFEN (`names.ts`): der eines Formulars und einer
   * Gruppe unter dem Schlüssel ihres Bereichs; der eines Menschen am Platz unter
   * dem seines Bereichs UND unter dem Platzschlüssel; wer einen Termin hält, für
   * die Kanzlei und für den Gastgeber.
   */
  ModuleName: 'module_name',
  FormGroupName: 'form_group_name',
  SeatName: 'seat_name',
  SeatOwnName: 'seat_own_name',
  ClaimHolderName: 'claim_holder_name',
  ClaimAskName: 'claim_ask_name',
  ClaimHostWrap: 'claim_host_wrap',

  /*
   * 0109 — COGITA: eine Datei der Bibliothek unter dem Schlüssel ihres
   * Bereichs; ein Stapel Antworten unter seinem Zufallsschlüssel — und dieser
   * für den Lernenden und für die Annahme des Speicherbereichs (wie ein
   * Formular sein Amt erreicht); eine Sitzung (Titel, Ereignisse, der Schlüssel
   * für einen Platz); was ein Gerät für das Lernen ohne Netz behält.
   */
  LibraryFile: 'library_file',
  LearnBatch: 'learn_batch',
  LearnKey: 'learn_key',
  CogitaSession: 'cogita_session',
  CogitaEvent: 'cogita_event',
  CogitaSeatKey: 'cogita_seat_key',
  CogitaOffline: 'cogita_offline',

  /*
   * 0114 — DAS TELEFON: ein Kontakt als EIN Dokument, ein Stapel archivierter
   * SMS und MMS, ein Bild aus einer MMS — jedes unter dem Schlüssel seines
   * Bereichs, jedes mit eigenem Etikett.
   */
  PhoneContact: 'phone_contact',
  SmsArchive: 'sms_archive',
  PhoneFile: 'phone_file',
  /** 0116 — eine SMS, die im Browser auf das Telefon wartet. */
  PhoneOutbox: 'phone_outbox',
  /*
   * 0117 — eine Datei hinter einem Link (unter dem Schlüssel aus dem Geheimnis
   * des Links) und ihr Etikett für den Absender (unter dem Schlüssel des Bereichs).
   */
  ShareFile: 'share_file',
  ShareLabel: 'share_label',
  /** 0118 — eine Lampe mit ihren Sygnały (Werbepakete für Bluetooth LE). */
  PhoneLamp: 'phone_lamp',

  /*
   * 0121 — EINE VERSIEGELTE SEITE (`pages/pageSeal.ts`): ihr Schlüssel, verpackt
   * für ihre Bereiche und die Rolle, die sie führt — und unter ihm jedes Stück
   * mit eigenem Etikett, damit sich der Titel nicht an die Stelle des Menüs
   * schieben lässt.
   */
  PageKey: 'page_key',
  PageTitle: 'page_title',
  PageLead: 'page_lead',
  PageLook: 'page_look',
  PageLogic: 'page_logic',
  PageSubject: 'page_subject',
  PagePartLayout: 'page_part_layout',
  PageModuleConfig: 'page_module_config',
  PageMenu: 'page_menu',
  /* 0155 — eine Datei der versiegelten Seite (`pages/pageFileSeal.ts`): ihre Hülle unter dem Seitenschlüssel, ihr Inhalt unter ihrem eigenen. */
  PageFile: 'page_file',
  PageFileBody: 'page_file_body',

  /**
   * 0125 — ein Programm, das Pliki przez link anlegt (Thunderbird, `phone/shareSeal.ts`):
   * der Schlüssel seiner Etiketten und sein Name, unter dem Schlüssel des Bereichs.
   */
  ShareDevice: 'share_device',

  /*
   * 0130 — EINE MELDUNG (`reports/reports.ts`): ihr Text unter einem
   * Zufallsschlüssel, und dieser verpackt für die Rolle des Betreibers; der
   * Widerspruch des Verfassers genauso. Der Dienst öffnet keines davon.
   */
  ReportText: 'report_text',
  ReportKey: 'report_key',
  ReportObjection: 'report_objection',
  ReportObjectionKey: 'report_objection_key',

  /*
   * 0132 — SCHEMATA UND IHRE WERTE (`calendar/scheme.ts`): ein Schema oder ein
   * Plan eines Kalenders als Ganzes, ein Wert eines Termins (am Termin oder an
   * einem Vorkommen), ein Wert eines Eintrags an einem Vorkommen. Die Kennung
   * des Objekts nennt Termin, Vorkommen und Feld — nie ein Doppelpunkt.
   */
  CalendarDoc: 'calendar_doc',
  CalendarValue: 'calendar_value',
  RecordValue: 'record_value',

  /* 0133 — die Wizytówka eines Bereichs mit einer Art (`areas/profile.ts`): Titel und Vorspann unter dem Schlüssel des Bereichs, in dem sie veröffentlicht ist. */
  AreaProfileCard: 'area_profile_card',

  /* 0137 — das Dokument der Einrichtung einer Wspólnota je Bereich (`communities/communityStore.ts`). */
  AreaSetup: 'area_setup',

  /* 0168 — the review log of a collection (`review/`): its key under the area key, a record under that key, what a reviewing assistant needs. */
  ReviewKey: 'review_key',
  ReviewNote: 'review_note',
  ReviewPart: 'review_part',

  /* 0170 — whom I want no new conversation with, as I know the person, under the key of my own person (`chat/contactRules.ts`). */
  ContactRuleLabel: 'contact_rule',

  /* 0174 — getting back into an account with chosen people (`recovery/flow.ts`): the master key under a random key, a part of that key for one helper, the
     names for a helper, a name or the link of a helper for the person, the private half a helper opens their part with. */
  RecoveryBox: 'recovery_box',
  RecoveryPart: 'recovery_part',
  RecoveryCard: 'recovery_card',
  RecoveryLabel: 'recovery_label',
  RecoveryHelperKey: 'recovery_helper_key'
} as const;

export type FieldName = (typeof Field)[keyof typeof Field];

export interface Aad {
  readonly module: string;
  readonly objectType: string;
  readonly objectId: string;
  readonly field: FieldName;
  readonly version: number;
}

/** Alle fünf Werte sind Pflicht — es gibt bewusst keine bequeme Kurzform. */
export function aad(
  module: string, objectType: string, objectId: string, field: FieldName, version: number
): Aad {
  if (!module || !objectType || !objectId) throw new Error(t('core.crypto.aadIncomplete'));
  if (module.includes(':') || objectType.includes(':')) {
    throw new Error(t('core.crypto.aadColon'));
  }
  if (!Number.isInteger(version) || version < 1) throw new Error(t('core.crypto.aadVersion'));
  return { module, objectType, objectId, field, version };
}

export const aadText = (a: Aad): string =>
  `${a.module}:${a.objectType}:${a.objectId}:${a.field}:${a.version}`;

/* -- Kleinkram -------------------------------------------------------------- */

const utf8 = new TextEncoder();

/** 21.7 — HKDF-Extract mit 32 Null-Bytes als Salz. */
const EXTRACT_SALT = new Uint8Array(32);

/** Eigener Puffer: WebCrypto nimmt keinen `SharedArrayBuffer`. */
const view = (b: Uint8Array): ArrayBuffer =>
  b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

function concat(...parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const fromBase64Url = (text: string): Uint8Array => {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));

  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
};

/** Ohne frühen Ausstieg: die Laufzeit soll nicht verraten, wie weit es passte. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Was beim Öffnen schiefgehen kann — mit Grund, nicht als ein „ging nicht". */
class SealedError extends Error {}

/* -- Ableitung (21.7) ------------------------------------------------------- */

export async function derive(ikm: Uint8Array, info: string, lengthBytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', view(ikm), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: view(EXTRACT_SALT), info: view(utf8.encode(info)) },
    key,
    lengthBytes * 8
  );
  return new Uint8Array(bits);
}

/**
 * 21.6 — Der Schlüssel der PERSÖNLICHEN Rolle: abgeleitet, nirgends gespeichert.
 * Für jede andere Rolle gibt es ihn nicht abzuleiten, sondern auszupacken
 * (`key_grant`) — eine Rolle mit mehreren Haltern kann nicht aus einem einzigen
 * Wurzelschlüssel folgen.
 */
export const deriveRoleReadKey = (masterKey: Uint8Array, roleId: string) =>
  derive(masterKey, `recreatio:v1:role-read:${roleId}`, KEY_SIZE);

const keyId = (symmetricKey: Uint8Array) =>
  derive(symmetricKey, 'recreatio:v1:keyid', 16);

/** 21.5 — Erste 16 Byte von SHA-256 über die SPKI-Form. */
async function keyIdFromPublicKey(spki: Uint8Array): Promise<Uint8Array> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', view(spki)));
  return digest.slice(0, 16);
}

/* -- Kopf (21.3) ------------------------------------------------------------ */

function buildHeader(alg: AlgId, kid: Uint8Array): Uint8Array {
  if (kid.length !== 16) throw new Error(t('core.crypto.keyIdSize'));

  const h = new Uint8Array(HEADER_SIZE);
  h[0] = 0x52; // 'R'
  h[1] = 0x43; // 'C'
  h[2] = FORMAT_VERSION;
  h[3] = alg;
  h.set(kid, 4);
  return h;
}

interface Header { readonly alg: AlgId; readonly keyId: Uint8Array }

/** Magic und Formatversion werden geprüft, BEVOR irgendetwas anderes geschieht. */
function readHeader(blob: Uint8Array): Header {
  if (blob.length < HEADER_SIZE) throw new SealedError(t('core.crypto.shorterThanHeader'));
  if (blob[0] !== 0x52 || blob[1] !== 0x43) throw new SealedError(t('core.crypto.notBlob'));
  if (blob[2] !== FORMAT_VERSION) throw new SealedError(t('core.crypto.unknownVersion', { version: blob[2] }));

  const alg = blob[3] as AlgId;
  if (alg !== Alg.AesGcm256 && alg !== Alg.RsaOaep4096) {
    throw new SealedError(t('core.crypto.unknownAlg', { alg: `0x${blob[3].toString(16)}` }));
  }
  return { alg, keyId: blob.slice(4, 20) };
}

/** 21.4 — Der Kopf ist mitauthentifiziert; sonst liesse sich die AlgId tauschen. */
const fullAad = (header: Uint8Array, a: Aad) => concat(header, utf8.encode(aadText(a)));

/* -- Versiegeln und Öffnen -------------------------------------------------- */

export async function seal(key: Uint8Array, a: Aad, plaintext: Uint8Array): Promise<Uint8Array> {
  if (key.length !== KEY_SIZE) throw new Error(t('core.crypto.keySize'));

  // 21.2 — Nonce aus dem Zufallsgenerator. Kein Zähler, kein Zeitstempel:
  // zweimal derselbe Nonce unter demselben Schlüssel kostet die
  // Vertraulichkeit BEIDER Nachrichten.
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE_SIZE));
  const header = buildHeader(Alg.AesGcm256, await keyId(key));

  const ck = await crypto.subtle.importKey('raw', view(key), 'AES-GCM', false, ['encrypt']);
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: view(nonce), additionalData: view(fullAad(header, a)), tagLength: TAG_SIZE * 8 },
    ck,
    view(plaintext)
  );

  return concat(header, nonce, new Uint8Array(sealed));
}

export const sealText = (key: Uint8Array, a: Aad, text: string) => seal(key, a, utf8.encode(text));

export async function open(key: Uint8Array, a: Aad, blob: Uint8Array): Promise<Uint8Array> {
  const header = readHeader(blob);
  if (header.alg !== Alg.AesGcm256) throw new SealedError(t('core.crypto.expectedAes'));
  if (blob.length < HEADER_SIZE + NONCE_SIZE + TAG_SIZE) {
    throw new SealedError(t('core.crypto.tooShortBytes', { count: blob.length }));
  }

  const nonce = blob.slice(HEADER_SIZE, HEADER_SIZE + NONCE_SIZE);
  const rest = blob.slice(HEADER_SIZE + NONCE_SIZE);
  const ck = await crypto.subtle.importKey('raw', view(key), 'AES-GCM', false, ['decrypt']);

  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: view(nonce),
        additionalData: view(fullAad(blob.slice(0, HEADER_SIZE), a)),
        tagLength: TAG_SIZE * 8
      },
      ck,
      view(rest)
    );
    return new Uint8Array(plain);
  } catch {
    // Kein Klartext ins Protokoll (15.9). Die AAD ist unverschlüsselt und
    // genau die Angabe, die beim Eingrenzen hilft.
    throw new SealedError(t('core.crypto.integrity', { aad: aadText(a) }));
  }
}

export const openText = async (key: Uint8Array, a: Aad, blob: Uint8Array): Promise<string> =>
  new TextDecoder().decode(await open(key, a, blob));

/* -- Verpacken unter einem fremden öffentlichen Schlüssel (21.4) ------------ */

/**
 * <b>Das Label steckt im Klartext</b>, weil weder .NET noch WebCrypto Zugriff
 * auf den OAEP-Label-Parameter geben (Befund 34). Der Kernel stellt es dem
 * Klartext voran und prüft es beim Auspacken in fester Zeit; diese Seite muss
 * es genauso machen — nicht weil es schöner wäre, sondern weil sonst nichts
 * aufgeht.
 */
export async function wrapKey(spki: Uint8Array, a: Aad, keyToWrap: Uint8Array): Promise<Uint8Array> {
  const header = buildHeader(Alg.RsaOaep4096, await keyIdFromPublicKey(spki));
  const label = new Uint8Array(await crypto.subtle.digest('SHA-256', view(fullAad(header, a))));

  const publicKey = await crypto.subtle.importKey(
    'spki', view(spki), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);

  const ct = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' }, publicKey, view(concat(label, keyToWrap))));

  return concat(header, ct);
}

/**
 * Der eingelesene private Schlüssel — EINMAL je Schlüssel, nicht je Hülle.
 *
 * Die Kanzlei öffnet beim Lesen der Einsendungen Hunderte Hüllen unter
 * demselben Annahmeschlüssel. Jede las ihn bisher neu ein; auf einem Telefon
 * ist das spürbar. Gemerkt wird an genau diesem Byte-Objekt (nicht an seinem
 * Inhalt): fällt es weg, fällt der Eintrag mit — und der Schlüssel selbst ist
 * nicht exportierbar, er verlässt WebCrypto nie.
 */
const imported = new WeakMap<Uint8Array, Promise<CryptoKey>>();

function rsaPrivate(pkcs8: Uint8Array): Promise<CryptoKey> {
  let key = imported.get(pkcs8);
  if (key === undefined) {
    key = crypto.subtle.importKey('pkcs8', view(pkcs8), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
    imported.set(pkcs8, key);
    key.catch(() => imported.delete(pkcs8));
  }
  return key;
}

/** Die Gegenrichtung. Fehlte im Altbestand — der Browser packte dort nie aus. */
export async function unwrapKey(pkcs8: Uint8Array, a: Aad, blob: Uint8Array): Promise<Uint8Array> {
  const header = readHeader(blob);
  if (header.alg !== Alg.RsaOaep4096) throw new SealedError(t('core.crypto.expectedRsa'));

  const privateKey = await rsaPrivate(pkcs8);

  let payload: Uint8Array;
  try {
    payload = new Uint8Array(await crypto.subtle.decrypt(
      { name: 'RSA-OAEP' }, privateKey, view(blob.slice(HEADER_SIZE))));
  } catch {
    throw new SealedError(t('core.crypto.unwrapFailed'));
  }

  const expected = new Uint8Array(
    await crypto.subtle.digest('SHA-256', view(fullAad(blob.slice(0, HEADER_SIZE), a))));

  if (payload.length < expected.length || !sameBytes(payload.slice(0, expected.length), expected)) {
    throw new SealedError(t('core.crypto.labelMismatch', { aad: aadText(a) }));
  }

  return payload.slice(expected.length);
}

/* -- Schlüssel einer neuen Rolle (21.6) ------------------------------------- */

interface RolePair {
  readonly signPublicKey: Uint8Array;
  readonly signPrivateKey: Uint8Array;
  readonly wrapPublicKey: Uint8Array;
  readonly wrapPrivateKey: Uint8Array;
}

/**
 * ZWEI Paare: denselben RSA-Schlüssel zum Unterschreiben und zum Verpacken zu
 * benutzen ist eine bekannte Schwäche (21.6).
 *
 * Das dauert Sekunden — auf einem Telefon auch zehn. Wer das aufruft, sagt es
 * dem Menschen davor vorher, sonst sieht die Oberfläche kaputt aus.
 */
export async function newRolePair(): Promise<RolePair> {
  const exponent = new Uint8Array([1, 0, 1]);

  const [sign, wrap] = await Promise.all([
    crypto.subtle.generateKey(
      { name: 'RSA-PSS', modulusLength: RSA_BITS, publicExponent: exponent, hash: 'SHA-256' },
      true, ['sign', 'verify']),
    crypto.subtle.generateKey(
      { name: 'RSA-OAEP', modulusLength: RSA_BITS, publicExponent: exponent, hash: 'SHA-256' },
      true, ['encrypt', 'decrypt'])
  ]);

  const [signPublicKey, signPrivateKey, wrapPublicKey, wrapPrivateKey] = await Promise.all([
    crypto.subtle.exportKey('spki', sign.publicKey),
    crypto.subtle.exportKey('pkcs8', sign.privateKey),
    crypto.subtle.exportKey('spki', wrap.publicKey),
    crypto.subtle.exportKey('pkcs8', wrap.privateKey)
  ]);

  return {
    signPublicKey: new Uint8Array(signPublicKey),
    signPrivateKey: new Uint8Array(signPrivateKey),
    wrapPublicKey: new Uint8Array(wrapPublicKey),
    wrapPrivateKey: new Uint8Array(wrapPrivateKey)
  };
}

interface WrapPair {
  readonly publicKey: Uint8Array;
  readonly privateKey: Uint8Array;
}

/**
 * EIN Paar zum Verpacken — für den Annahmeschlüssel eines Bereichs.
 *
 * <b>Nicht `newRolePair`.</b> Das macht zwei Paare, weil eine Rolle
 * unterschreiben UND verpacken muss. Eine Annahme unterschreibt nie: sie nimmt
 * entgegen. Das zweite Paar wäre acht Sekunden für einen Schlüssel, den
 * niemand je benutzt — und ein unbenutzter privater Schlüssel ist kein
 * neutrales Ding, sondern einer, den jemand später falsch verwendet.
 */
export async function newWrapPair(): Promise<WrapPair> {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: RSA_BITS,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256'
    },
    true,
    ['encrypt', 'decrypt']
  );

  const [publicKey, privateKey] = await Promise.all([
    crypto.subtle.exportKey('spki', pair.publicKey),
    crypto.subtle.exportKey('pkcs8', pair.privateKey)
  ]);

  return { publicKey: new Uint8Array(publicKey), privateKey: new Uint8Array(privateKey) };
}

/** SHA-256 über Text — für den Abdruck eines Linkgeheimnisses. */
export async function sha256(text: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', view(bytes)));
}

/**
 * Eine kanonische Form unterschreiben.
 *
 * <b>Der Dienst rechnet den Hash selbst.</b> Er unterschreibt nicht — er
 * PRÜFT, mit dem öffentlichen Schlüssel, den er ohnehin hat. Deshalb steht
 * hier der ganze Beweis, dass die Kante von einem Halter kommt und nicht aus
 * einem INSERT.
 *
 * WebCrypto hasht die Nachricht selbst; der Kernel unterschreibt den fertigen
 * Hash. Gleich ist beides, solange hier die kanonischen BYTES hineingehen und
 * nicht deren Hash.
 */
export async function signCanonical(signPkcs8: Uint8Array, value: Canon): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'pkcs8', view(signPkcs8), { name: 'RSA-PSS', hash: 'SHA-256' }, false, ['sign']);

  const signature = await crypto.subtle.sign(
    { name: 'RSA-PSS', saltLength: PSS_SALT_BYTES }, key, view(utf8.encode(serialize(value))));

  return new Uint8Array(signature);
}

/** SHA-256 über Bytes — für den Abdruck eines Nachweises, der selbst nie gespeichert wird. */
export async function sha256Bytes(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', view(bytes)));
}

/** HMAC-SHA-256 — ein Nachweis, den nur rechnen kann, wer den Schlüssel hält. */
export async function hmacSha256(key: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', view(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, view(message)));
}

/* -- 0053 — P-256 für den Menschen mit dem Link ---------------------------------- */

/**
 * DIE KLEINE IDENTITÄT EINES PLATZES — zwei Paare P-256: ECDH zum Empfangen,
 * ECDSA zum Unterschreiben.
 *
 * <b>Nicht `newRolePair`.</b> Zwei RSA-4096-Paare dauern auf einem Telefon zehn
 * Sekunden; hier entstehen sie, während ein Firmling seine Seite öffnet, und
 * müssen sofort da sein. P-256 kann WebCrypto ohne Wartezeit, und der Dienst
 * prüft es mit Bordmitteln.
 */
interface SeatPairs {
  readonly wrapPublicKey: Uint8Array;
  readonly wrapPrivateKey: Uint8Array;
  readonly signPublicKey: Uint8Array;
  readonly signPrivateKey: Uint8Array;
}

const P256 = { namedCurve: 'P-256' } as const;

export async function newSeatPairs(): Promise<SeatPairs> {
  const [wrap, sign] = await Promise.all([
    crypto.subtle.generateKey({ name: 'ECDH', ...P256 }, true, ['deriveBits']),
    crypto.subtle.generateKey({ name: 'ECDSA', ...P256 }, true, ['sign', 'verify'])
  ]);

  const [wrapPublicKey, wrapPrivateKey, signPublicKey, signPrivateKey] = await Promise.all([
    crypto.subtle.exportKey('spki', wrap.publicKey),
    crypto.subtle.exportKey('pkcs8', wrap.privateKey),
    crypto.subtle.exportKey('spki', sign.publicKey),
    crypto.subtle.exportKey('pkcs8', sign.privateKey)
  ]);

  return {
    wrapPublicKey: new Uint8Array(wrapPublicKey),
    wrapPrivateKey: new Uint8Array(wrapPrivateKey),
    signPublicKey: new Uint8Array(signPublicKey),
    signPrivateKey: new Uint8Array(signPrivateKey)
  };
}

/** Ein unkomprimierter P-256-Punkt: 0x04 ‖ x ‖ y. */
const POINT_SIZE = 65;

/** Aus dem gemeinsamen Geheimnis und dem Punkt des Absenders der Schlüssel, der verpackt. */
const eciesKey = (shared: Uint8Array, ephemeral: Uint8Array) =>
  derive(concat(shared, ephemeral), 'recreatio:v1:ecies-p256', KEY_SIZE);

/**
 * Einen Schlüssel für einen öffentlichen P-256-Schlüssel verpacken (ECIES):
 * ein Wegwerfpaar, ECDH, HKDF, AES-GCM — mit derselben AAD wie jede Hülle.
 *
 * <code>
 *   Punkt des Wegwerfpaars (65)  ‖  seal(abgeleitet, aad, schlüssel)
 * </code>
 */
export async function wrapKeyP256(spki: Uint8Array, a: Aad, keyToWrap: Uint8Array): Promise<Uint8Array> {
  const peer = await crypto.subtle.importKey('spki', view(spki), { name: 'ECDH', ...P256 }, false, []);
  const ephemeral = await crypto.subtle.generateKey({ name: 'ECDH', ...P256 }, true, ['deriveBits']);

  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, ephemeral.privateKey, 256));
  const point = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));

  return concat(point, await seal(await eciesKey(shared, point), a, keyToWrap));
}

/** Die Gegenrichtung — mit dem eigenen privaten ECDH-Schlüssel. */
export async function unwrapKeyP256(pkcs8: Uint8Array, a: Aad, blob: Uint8Array): Promise<Uint8Array> {
  if (blob.length <= POINT_SIZE) throw new SealedError(t('core.crypto.tooShort'));

  const point = blob.slice(0, POINT_SIZE);
  const mine = await crypto.subtle.importKey('pkcs8', view(pkcs8), { name: 'ECDH', ...P256 }, false, ['deriveBits']);
  const peer = await crypto.subtle.importKey('raw', view(point), { name: 'ECDH', ...P256 }, false, []);

  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, mine, 256));
  return open(await eciesKey(shared, point), a, blob.slice(POINT_SIZE));
}

/**
 * Eine kanonische Form mit ECDSA P-256 unterschreiben — wie `signCanonical`,
 * nur für einen Platz. WebCrypto hasht selbst (SHA-256) und liefert r ‖ s;
 * der Dienst prüft genau das (`ECDsa.VerifyHash`, IEEE P1363).
 */
export async function signCanonicalP256(pkcs8: Uint8Array, value: Canon): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('pkcs8', view(pkcs8), { name: 'ECDSA', ...P256 }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, key, view(utf8.encode(serialize(value)))));
}
