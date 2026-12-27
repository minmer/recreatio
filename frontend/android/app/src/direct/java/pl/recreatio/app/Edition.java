package pl.recreatio.app;

import android.content.Context;
import android.content.Intent;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/**
 * DIE AUSGABE „direct" (2026-12-27): die APK für alle. Dazu kommt nur, dass sie sich selbst
 * erneuert ({@link Updates}) — sonst wie {@code src/play/}.
 *
 * <p>In {@code src/sms/} meldet dieselbe Klasse dazu das Telefon
 * an (SMS, MMS, Adressbuch).</p>
 */
final class Edition {

    private Edition() {
    }

    /** Eigene Bausteine der Ausgabe — vor {@code super.onCreate} der Hülle. */
    static void register(BridgeActivity activity) {
        Updates.attach(activity);
    }

    /** Was der Läufer zusätzlich darf ({@link RunnerHost}). */
    static void runner(WebView web, Context context) {
    }

    static void runnerGone(WebView web) {
    }

    /** Im Browser wartet eine SMS auf ein Telefon (0116) — diese Ausgabe sendet keine. */
    static void wake(Context context) {
    }

    /** Der Dienst wurde gefragt — diese Ausgabe archiviert nichts. */
    static void tick(Context context) {
    }

    /** Ein Start über ein eigenes Symbol der Ausgabe (2026-10-26) — diese hat keines. */
    static void adjust(Intent intent) {
    }
}
