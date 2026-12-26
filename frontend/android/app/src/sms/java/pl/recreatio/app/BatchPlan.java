package pl.recreatio.app;

import java.util.Random;

/**
 * WANN WAS HINAUSGEHT, UND WAS EIN FEHLER BEDEUTET (2026-12-26) — das Rechnen hinter
 * {@link SmsBatches}, ohne Android darin, damit es sich prüfen lässt ({@code BatchPlanTest}).
 */
final class BatchPlan {

    /** Mindestens so weit auseinander — Android fragt sonst ab 30 SMS in der Minute den Menschen. */
    static final long GAP_MS = 8_000;
    private static final long GAP_PER_PART_MS = 4_000;
    /** So oft wird es versucht, wenn das Netz eine nicht nimmt. */
    static final int TRIES = 4;

    /** Kein Netz, Flugmodus: die Nachricht kann nichts dafür — warten, ohne einen Versuch zu zählen. */
    static final int WAIT = 0;
    /** Vielleicht geht es gleich — noch einmal, etwas später. */
    static final int RETRY = 1;
    /** Hilft kein Wiederholen (falsche Nummer, gesperrt). */
    static final int GIVE_UP = 2;

    private BatchPlan() {
    }

    /** Der Abstand nach einer Nachricht aus {@code parts} Stücken. */
    static long gap(int parts) {
        return Math.max(GAP_MS, GAP_PER_PART_MS * Math.max(1, parts));
    }

    /**
     * {@code count} Zeiten über {@code windowMs} ab {@code start}: gleich viele Abschnitte, in jedem
     * eine an einer zufälligen Stelle — leicht unregelmässig, nie gehäuft, der Reihe nach.
     */
    static long[] times(int count, long start, long windowMs, Random random) {
        long[] out = new long[count];
        double slot = count == 0 ? 0 : (double) Math.max(0, windowMs) / count;
        for (int i = 0; i < count; i++) out[i] = start + (long) (slot * (i + random.nextDouble()));
        if (count > 0) out[0] = start;
        return out;
    }

    /** Was nach einem Fehler geschieht — {@code code}: das Ergebnis von {@code SmsManager}. */
    static int after(int code, int tries) {
        switch (code) {
            case 2:  // RADIO_OFF
            case 4:  // NO_SERVICE
            case 5:  // LIMIT_EXCEEDED
            case 9:  // RADIO_NOT_AVAILABLE
            case 12: // INVALID_STATE
                return WAIT;
            case 3:  // NULL_PDU
            case 6:  // FDN_CHECK_FAILURE
            case 7:  // SHORT_CODE_NOT_ALLOWED
            case 8:  // SHORT_CODE_NEVER_ALLOWED
            case 11: // INVALID_ARGUMENTS
            case 14: // INVALID_SMS_FORMAT
            case 18: // ENCODING_ERROR
            case 24: // REQUEST_NOT_SUPPORTED
                return GIVE_UP;
            default:
                return tries >= TRIES ? GIVE_UP : RETRY;
        }
    }

    /** Wie lange bis zum nächsten Versuch: 2, 10, 30 Minuten. */
    static long backoff(int tries) {
        return (tries <= 1 ? 2 : tries == 2 ? 10 : 30) * 60_000L;
    }
}
