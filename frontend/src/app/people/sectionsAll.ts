/**
 * Alle Abschnitte des Personen- und des Gruppenfensters — die Module melden sich selbst an (`sections.ts`,
 * `things.ts`); hier steht nur, welche Module es gibt. Das Fenster lädt diese Datei mit sich, erst beim ersten Klick
 * auf einen Namen.
 */

/* Das Personenfenster (die Reihenfolge steht in PERSON_ORDER, nicht hier). */
import './lastContactSection';
import './cameInSection';
import './groupsSection';
import '../forms/personSection';
import '../steps/personSection';
import '../chat/personSection';
import '../cogita/personSection';
import './notesSection';

/* Das Gruppenfenster. */
import './groupPeopleSection';
import './subgroupsSection';
import './thingsSection';
import './historySection';

/* Die Dinge einer Gruppe, je Modul. */
import '../chat/groupThings';
import '../calendar/groupThings';
import '../forms/groupThings';
import '../cogita/groupThings';
