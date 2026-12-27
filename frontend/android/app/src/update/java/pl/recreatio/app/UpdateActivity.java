package pl.recreatio.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.webkit.CookieManager;
import android.widget.Button;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.pm.PackageInfoCompat;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/**
 * DAS EINE FENSTER DER ERNEUERUNG — vom Tippen auf die Meldung (oder auf „Aktualisieren" in der
 * App) bis zur neuen Fassung, ohne eine weitere Frage, wo Android keine stellt:
 *
 * <code>
 *   erlaubt?     „Unbekannte Apps installieren" für diese App: beim ersten Mal führt ein Knopf
 *                in die Einstellung; wer zurückkommt, ist gleich beim nächsten Schritt
 *   laden        mit Balken; was schon ganz da ist, wird nicht noch einmal geladen
 *   prüfen       Prüfsumme, Name der App, höhere Zahl der Fassung
 *   einspielen   ab Android 12 ohne Rückfrage (die App erneuert sich selbst); davor fragt das
 *                System einmal. Die App schliesst dabei; {@link Updates#replaced} meldet danach
 * </code>
 */
public class UpdateActivity extends AppCompatActivity {

    static final String STATUS = "pl.recreatio.app.UPDATE_STATUS";

    private static volatile UpdateActivity here;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private volatile boolean gone;
    private boolean running;
    private boolean asking;
    private boolean front;
    /** Die Frage des Systems (vor Android 12), wenn sie kam, während das Fenster nicht vorn war. */
    private Intent confirm;

    private TextView text;
    private ProgressBar bar;
    private Button go;
    private Button close;

    /** Ein Fehler, den der Mensch liest. */
    private static final class Refused extends IOException {
        final int words;

        Refused(int words) {
            super("refused");
            this.words = words;
        }
    }

    @Override
    protected void attachBaseContext(Context base) {
        super.attachBaseContext(Updates.words(base));
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        here = this;
        setTitle(R.string.update_title);
        setFinishOnTouchOutside(false);
        setContentView(R.layout.update);
        text = findViewById(R.id.update_text);
        bar = findViewById(R.id.update_bar);
        go = findViewById(R.id.update_go);
        close = findViewById(R.id.update_close);
        close.setOnClickListener((v) -> finish());
        Notices.cancel(this, Updates.NOTICE_ID);
    }

    /** Auch nach der Einstellung: kommt der Mensch mit der Erlaubnis zurück, geht es von selbst weiter. */
    @Override
    protected void onResume() {
        super.onResume();
        front = true;
        if (confirm != null) ask(confirm);
        else if (!running && !asking) next();
    }

    @Override
    protected void onPause() {
        front = false;
        super.onPause();
    }

    private void ask(Intent question) {
        confirm = front ? null : question;
        if (front) startActivity(question);
    }

    @Override
    protected void onDestroy() {
        gone = true;
        if (here == this) here = null;
        super.onDestroy();
    }

    /* -- Die Schritte ------------------------------------------------------------------ */

    private void next() {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            say(R.string.update_allow, -1);
            offer(R.string.update_allow_go, () -> startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))));
            return;
        }
        running = true;
        go.setVisibility(View.GONE);
        say(R.string.update_looking, 0);
        new Thread(this::run, "recreatio-update").start();
    }

    private void run() {
        try {
            Context app = getApplicationContext();
            Updates.Found found = Updates.available(app);
            /* Zwischen Meldung und Tippen kann schon die übernächste da sein. */
            try {
                found = Updates.check(app);
            } catch (IOException e) {
                if (found == null) throw e;
            }
            if (found == null) {
                ui.post(() -> { running = false; asking = true; say(R.string.update_newest, -1); });
                return;
            }
            File file = load(app, found);
            if (gone) return;
            verify(file, found);
            ui.post(() -> { say(R.string.update_installing, 0); close.setVisibility(View.GONE); });
            CookieManager.getInstance().flush();
            install(app, file, found);
        } catch (Refused e) {
            fail(getString(e.words));
        } catch (Exception e) {
            Log.w(Updates.TAG, "update", e);
            fail(getString(R.string.update_failed));
        }
    }

    /** Die Datei, ganz und mit der richtigen Prüfsumme. */
    private File load(Context app, Updates.Found found) throws IOException {
        File folder = Updates.folder(app);
        File file = new File(folder, found.code + ".apk");
        if (file.length() == found.size && found.sha256.equals(sha256(file))) return file;
        Updates.clear(app, found.code + 1);
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("no folder");
        if (folder.getUsableSpace() < found.size * 3) throw new Refused(R.string.update_no_room);

        String size = Updates.size(this, found.size);
        ui.post(() -> { text.setText(getString(R.string.update_loading, size)); bar.setIndeterminate(false); bar.setProgress(0); });
        File part = new File(folder, found.code + ".part");
        HttpURLConnection http = Updates.open(found.file);
        try {
            if (http.getResponseCode() != 200) throw new IOException("HTTP " + http.getResponseCode());
            try (InputStream in = http.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buffer = new byte[64 * 1024];
                long done = 0;
                int shown = -1;
                for (int n = in.read(buffer); n > 0; n = in.read(buffer)) {
                    if (gone) return part;
                    out.write(buffer, 0, n);
                    done += n;
                    if (done > found.size) throw new Refused(R.string.update_broken);
                    int percent = (int) (done * 100 / found.size);
                    if (percent != shown) {
                        shown = percent;
                        ui.post(() -> bar.setProgress(percent));
                    }
                }
            }
        } finally {
            http.disconnect();
        }
        if (!found.sha256.equals(sha256(part))) throw new Refused(R.string.update_broken);
        if (!part.renameTo(file)) throw new IOException("rename");
        return file;
    }

    /** Unsere App, und wirklich neuer — die Unterschrift prüft Android selbst beim Einspielen. */
    private void verify(File file, Updates.Found found) throws IOException {
        PackageInfo info = getPackageManager().getPackageArchiveInfo(file.getPath(), 0);
        if (info == null || !getPackageName().equals(info.packageName)
                || PackageInfoCompat.getLongVersionCode(info) != found.code) throw new Refused(R.string.update_broken);
    }

    private static String sha256(File file) throws IOException {
        try (InputStream in = new FileInputStream(file)) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[64 * 1024];
            for (int n = in.read(buffer); n > 0; n = in.read(buffer)) digest.update(buffer, 0, n);
            StringBuilder hex = new StringBuilder();
            for (byte b : digest.digest()) hex.append(String.format("%02x", b));
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }

    private static void install(Context app, File file, Updates.Found found) throws IOException {
        PackageInstaller installer = app.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(app.getPackageName());
        params.setSize(file.length());
        /* Android 12+: eine App, die sich SELBST erneuert, muss nicht noch einmal fragen (UPDATE_PACKAGES_WITHOUT_USER_ACTION). */
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(file); OutputStream out = session.openWrite("recreatio.apk", 0, file.length())) {
                byte[] buffer = new byte[64 * 1024];
                for (int n = in.read(buffer); n > 0; n = in.read(buffer)) out.write(buffer, 0, n);
                session.fsync(out);
            }
            /* Gleich festhalten, nicht `apply`: mit dem Einspielen endet dieser Prozess. */
            Updates.prefs(app).edit().putLong("installing", found.code).commit();
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getBroadcast(app, id, new Intent(app, UpdateReceiver.class).setAction(STATUS), flags).getIntentSender());
        } catch (IOException | RuntimeException e) {
            installer.abandonSession(id);
            throw e;
        }
    }

    /* -- Was Android dazu sagt ------------------------------------------------------------ */

    /** Aus {@link UpdateReceiver}, auf dem Hauptfaden. */
    static void said(Intent intent) {
        UpdateActivity activity = here;
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (activity == null || status == PackageInstaller.STATUS_SUCCESS) return;
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent question = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (question != null) activity.ask(question);
            return;
        }
        Log.w(Updates.TAG, "update refused: " + status + " " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        activity.fail(activity.getString(
                status == PackageInstaller.STATUS_FAILURE_ABORTED ? R.string.update_stopped
                : status == PackageInstaller.STATUS_FAILURE_STORAGE ? R.string.update_no_room
                : status == PackageInstaller.STATUS_FAILURE_CONFLICT || status == PackageInstaller.STATUS_FAILURE_INVALID
                        || status == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE ? R.string.update_unfit
                : R.string.update_failed));
    }

    /* -- Das Bild --------------------------------------------------------------------------- */

    /** @param progress −1: ohne Balken, 0: ein Balken ohne Mass */
    private void say(int words, int progress) {
        text.setText(words);
        bar.setVisibility(progress < 0 ? View.GONE : View.VISIBLE);
        bar.setIndeterminate(progress == 0);
        close.setVisibility(View.VISIBLE);
        close.setText(progress < 0 ? R.string.update_close : R.string.update_cancel);
    }

    private void offer(int words, Runnable action) {
        go.setText(words);
        go.setVisibility(View.VISIBLE);
        go.setOnClickListener((v) -> action.run());
    }

    private void fail(String words) {
        ui.post(() -> {
            running = false;
            asking = true;
            Updates.prefs(this).edit().remove("installing").apply();
            text.setText(words);
            bar.setVisibility(View.GONE);
            close.setVisibility(View.VISIBLE);
            close.setText(R.string.update_close);
            offer(R.string.update_again, () -> { asking = false; next(); });
        });
    }
}
