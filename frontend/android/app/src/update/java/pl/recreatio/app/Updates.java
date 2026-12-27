package pl.recreatio.app;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.text.format.Formatter;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.BridgeActivity;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

/**
 * EINE NEUE FASSUNG (2026-12-27) — für die Ausgaben, die als APK aufs Telefon kommen
 * ({@code direct}, {@code sms}). Die Ausgabe für Google Play hat davon nichts: dort bringt
 * Play die neue Fassung, und eine App, die sich selbst erneuert, ist dort nicht erlaubt.
 *
 * <code>
 *   nachsehen    zweimal am Tag im Hintergrund ({@link UpdateWorker}) und beim Öffnen der App
 *                ({@link UpdatePlugin}): EINE kleine Datei, {@code latest.json}
 *   sagen        eine stille Meldung je Fassung; in der offenen App eine Zeile oben
 *   erneuern     erst auf das Tippen hin: laden, prüfen, einspielen ({@link UpdateActivity})
 * </code>
 *
 * <p><b>Was gilt, sagt nicht der Server.</b> Die Datei nennt nur, was es gibt. Android spielt
 * eine Fassung nur ein, wenn sie mit DEMSELBEN Schlüssel unterschrieben ist wie die
 * installierte — wer nur den Ort der Dateien in die Hand bekäme, könnte nichts einspielen.</p>
 *
 * <p>Hochgeladen wird von {@code scripts/android-share.mjs}.</p>
 */
final class Updates {

    static final String TAG = "recreatio";
    static final String CHANNEL = "updates";
    static final int NOTICE_ID = 7790;
    private static final int DONE_ID = 7791;

    private static final String PREFS = "recreatio.update";
    private static final String WORK = "recreatio.update";
    private static final long EVERY_HOURS = 12;
    /** Beim Öffnen der App nicht öfter als alle drei Stunden. */
    private static final long STALE_MS = TimeUnit.HOURS.toMillis(3);
    private static final int MANIFEST_MAX = 64 * 1024;

    private Updates() {
    }

    /** Eine Fassung, wie {@code latest.json} sie für diese Ausgabe nennt. */
    static final class Found {
        final long code;
        final String name;
        final String file;
        final long size;
        final String sha256;

        Found(long code, String name, String file, long size, String sha256) {
            this.code = code;
            this.name = name;
            this.file = file;
            this.size = size;
            this.sha256 = sha256;
        }

        /** Nur der Teil für {@code edition}; {@code null}, wenn es keinen gibt oder etwas darin nicht stimmt. */
        static Found read(JSONObject root, String edition) {
            JSONObject editions = root.optJSONObject("editions");
            JSONObject mine = editions == null ? null : editions.optJSONObject(edition);
            if (root.optInt("format") != 1 || mine == null) return null;
            Found found = new Found(root.optLong("versionCode"), root.optString("versionName"),
                    mine.optString("file"), mine.optLong("size"), mine.optString("sha256").toLowerCase(Locale.ROOT));
            boolean fine = found.code > 0 && found.size > 0
                    && found.file.matches("[A-Za-z0-9][A-Za-z0-9._-]{0,120}\\.apk")
                    && found.sha256.matches("[0-9a-f]{64}");
            return fine ? found : null;
        }
    }

    /* -- Anmelden ----------------------------------------------------------------- */

    /** Von {@code Edition.register}: der Baustein für die Seite und das Nachsehen im Hintergrund. */
    static void attach(BridgeActivity activity) {
        activity.registerPlugin(UpdatePlugin.class);
        PeriodicWorkRequest work = new PeriodicWorkRequest.Builder(UpdateWorker.class, EVERY_HOURS, TimeUnit.HOURS)
                .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build())
                .setInitialDelay(EVERY_HOURS, TimeUnit.HOURS)
                .build();
        WorkManager.getInstance(activity.getApplicationContext()).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, work);
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Der Kontext in der Sprache, die in der App gewählt ist (die Seite sagt sie) — sonst der des Telefons. */
    static Context words(Context context) {
        String lang = prefs(context).getString("lang", "");
        if (lang == null || lang.isEmpty()) return context;
        Configuration config = new Configuration(context.getResources().getConfiguration());
        config.setLocale(Locale.forLanguageTag(lang));
        return context.createConfigurationContext(config);
    }

    /* -- Nachsehen ------------------------------------------------------------------ */

    /** Die neuere Fassung, die zuletzt gefunden wurde — {@code null}: diese ist die neueste. */
    static Found available(Context context) {
        String kept = prefs(context).getString("found", null);
        if (kept == null) return null;
        try {
            Found found = Found.read(new JSONObject(kept), BuildConfig.FLAVOR);
            return found != null && found.code > BuildConfig.VERSION_CODE ? found : null;
        } catch (JSONException e) {
            return null;
        }
    }

    static long checkedAt(Context context) {
        return prefs(context).getLong("checkedAt", 0);
    }

    static boolean stale(Context context) {
        long ago = System.currentTimeMillis() - checkedAt(context);
        return ago < 0 || ago > STALE_MS;
    }

    /** Nachsehen, jetzt. Gibt dasselbe wie {@link #available}. */
    static synchronized Found check(Context context) throws IOException {
        HttpURLConnection http = open("latest.json");
        String text;
        try {
            int code = http.getResponseCode();
            /* 404: es wurde noch nie eine Fassung abgelegt. */
            if (code != 200 && code != 404) throw new IOException("HTTP " + code);
            text = code == 404 ? "{}" : read(http);
        } finally {
            http.disconnect();
        }
        SharedPreferences.Editor edit = prefs(context).edit().putLong("checkedAt", System.currentTimeMillis());
        try {
            edit.putString("found", new JSONObject(text).toString()).apply();
        } catch (JSONException e) {
            throw new IOException("latest.json", e);
        }
        return available(context);
    }

    private static String read(HttpURLConnection http) throws IOException {
        try (InputStream in = http.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            for (int n = in.read(buffer); n > 0; n = in.read(buffer)) {
                out.write(buffer, 0, n);
                if (out.size() > MANIFEST_MAX) throw new IOException("latest.json: too large");
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    static HttpURLConnection open(String file) throws IOException {
        HttpURLConnection http = (HttpURLConnection) new URL(BuildConfig.UPDATE_URL + file).openConnection();
        http.setConnectTimeout(15_000);
        http.setReadTimeout(30_000);
        http.setUseCaches(false);
        http.setRequestProperty("Cache-Control", "no-cache");
        http.setRequestProperty("User-Agent", "recreatio-app");
        return http;
    }

    static File folder(Context context) {
        return new File(context.getCacheDir(), "updates");
    }

    /** Räumt geladene Dateien weg — nur die von Fassungen vor {@code before}: nach dem Einspielen kann schon die nächste laden. */
    static void clear(Context context, long before) {
        File[] files = folder(context).listFiles();
        if (files == null) return;
        for (File file : files) {
            String code = file.getName().replaceFirst("\\..*$", "");
            boolean old = !code.matches("\\d{1,18}") || Long.parseLong(code) < before;
            if (old && !file.delete()) Log.w(TAG, "update file stays: " + file.getName());
        }
    }

    /* -- Sagen ------------------------------------------------------------------------ */

    static String size(Context context, long bytes) {
        return Formatter.formatShortFileSize(context, bytes);
    }

    /** EINE Meldung je Fassung, ohne Klang: wer sie wegwischt, liest von ihr noch in der App. */
    static void tell(Context context, Found found) {
        if (prefs(context).getLong("told", 0) >= found.code || !Notices.allowed(context)) return;
        Context words = words(context);
        channel(context, words);
        Notices.post(context, NOTICE_ID, Notices.builder(context, CHANNEL)
                .setContentTitle(words.getString(R.string.update_notice_title))
                .setContentText(words.getString(R.string.update_notice_text, size(words, found.size)))
                .setAutoCancel(true)
                .setContentIntent(open(context))
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION));
        prefs(context).edit().putLong("told", found.code).apply();
    }

    /** Die neue Fassung läuft: nach dem Einspielen ist die App zu, und von selbst aufgehen darf sie nicht. */
    static void replaced(Context context) {
        Notices.cancel(context, NOTICE_ID);
        clear(context, BuildConfig.VERSION_CODE + 1L);
        SharedPreferences prefs = prefs(context);
        boolean ours = prefs.getLong("installing", 0) == BuildConfig.VERSION_CODE;
        prefs.edit().remove("installing").apply();
        if (!ours) return;
        Context words = words(context);
        channel(context, words);
        Notices.post(context, DONE_ID, Notices.builder(context, CHANNEL)
                .setContentTitle(words.getString(R.string.update_done_title))
                .setContentText(words.getString(R.string.update_done_text))
                .setAutoCancel(true)
                .setContentIntent(Notices.openIntent(context, "#/workspace", DONE_ID))
                .setPriority(NotificationCompat.PRIORITY_LOW));
    }

    private static void channel(Context context, Context words) {
        if (android.os.Build.VERSION.SDK_INT < 26) return;
        Notices.channel(context, CHANNEL, words.getString(R.string.update_channel), words.getString(R.string.update_channel_text),
                NotificationManager.IMPORTANCE_LOW);
    }

    static Intent intent(Context context) {
        return new Intent(context, UpdateActivity.class);
    }

    private static PendingIntent open(Context context) {
        return PendingIntent.getActivity(context, NOTICE_ID, intent(context).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
