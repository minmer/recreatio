package pl.recreatio.app;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.CookieManager;

import com.getcapacitor.BridgeActivity;

/**
 * Die Hülle: eine WebView mit der gebauten Seite, und drei Dinge, die eine
 * Seite allein nicht kann — einen Schlüsselspeicher im Gerät
 * ({@link KeyVaultPlugin}), das Ablegen einer Datei ({@link FileSaverPlugin}) und
 * das Nachsehen im Hintergrund ({@link NotifyPlugin}, 0067).
 *
 * Die eigenen Bausteine müssen VOR {@code super.onCreate} angemeldet sein:
 * dort entsteht die Brücke, und was danach kommt, kennt sie nicht.
 */
public class MainActivity extends BridgeActivity {

    /** 0075 — ist die App gerade vorn? Dann entscheidet beim Wecksignal die Seite ({@link PushService}). */
    static volatile boolean inFront;

    @Override
    public void onResume() {
        super.onResume();
        inFront = true;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KeyVaultPlugin.class);
        registerPlugin(FileSaverPlugin.class);
        /* 0067 — im Hintergrund nachsehen, wenn die App zu ist ({@link NotifyWorker}). */
        registerPlugin(NotifyPlugin.class);
        /* 2026-12-26 — was Android der Seite über das Mikrofon verschweigt ({@link MicPlugin}). */
        registerPlugin(MicPlugin.class);
        /* 2026-10-17 — was die Ausgabe dazubringt (die Ausgabe sms: das Telefon); in der gewöhnlichen nichts. */
        Edition.register(this);
        /* 2026-10-26 — ein eigenes Symbol der Ausgabe (sms: „SMS") wird zum Link, bevor die Hülle ihn liest. */
        Edition.adjust(getIntent());
        super.onCreate(savedInstanceState);
    }

    /** Läuft die App schon, kommt ein Start über das Symbol hier an — als Link für {@code appUrlOpen}. */
    @Override
    protected void onNewIntent(Intent intent) {
        Edition.adjust(intent);
        super.onNewIntent(intent);
    }

    /**
     * Das Sitzungskeks auf die Platte, sobald die App in den Hintergrund geht.
     *
     * Die WebView schreibt Kekse nur alle paar Sekunden weg. Beendet Android
     * die App im Hintergrund vorher, ist die Anmeldung fort — und beim nächsten
     * Öffnen stünde man vor dem Anmeldeformular, obwohl der Schlüssel verwahrt ist.
     */
    @Override
    public void onPause() {
        super.onPause();
        inFront = false;
        CookieManager.getInstance().flush();
    }
}
