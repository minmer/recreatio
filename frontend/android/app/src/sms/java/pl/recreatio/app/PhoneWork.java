package pl.recreatio.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.OutOfQuotaPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONObject;

import java.util.concurrent.TimeUnit;

/**
 * IM HINTERGRUND (2026-10-17): das Archiv der SMS und das Adressbuch.
 *
 * <code>
 *   archive    was seit der Marke dazukam, versiegelt ins Netz — sofort nach
 *              jeder Nachricht ({@link #archiveSoon}); blieb etwas liegen, auch
 *              beim Fragen im Takt ({@link #tick}) und jede Stunde. Ist nichts
 *              offen ({@link #owed}), startet dafür nichts
 *   contacts   die Kontakte aus recreatio ins Adressbuch des Telefons —
 *              zweimal am Tag (geänderte im Netz kommen so von selbst)
 *   outbox     was im Browser auf dieses Telefon wartet (0116): übernehmen,
 *              planen oder gleich senden, Ausgänge melden — geweckt vom
 *              Dienst ({@link Edition#wake}) oder nach einer gesendeten
 * </code>
 *
 * <p>Getan wird es vom Läufer ({@link RunnerHost}: er hält die Schlüssel);
 * liegt der Schlüssel nicht auf dem Gerät, geschieht es beim nächsten Öffnen der
 * App.</p>
 */
public class PhoneWork extends Worker {

    private static final String TAG = "recreatio";
    private static final String PREFS = "recreatio.phone.work";
    private static final long RUN_MS = 8 * 60_000L;
    private static final Object ARCHIVING = new Object();

    public PhoneWork(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    private static Constraints online() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    /** Zweimal am Tag beides, das Archiv jede Stunde — angelegt beim Start der App (bleibt, wenn es schon steht). */
    static void schedule(Context context) {
        PeriodicWorkRequest every = new PeriodicWorkRequest.Builder(PhoneWork.class, 12, TimeUnit.HOURS)
                .setConstraints(online())
                .setInputData(new Data.Builder().putString("kind", "both").build())
                .build();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork("recreatio-phone", ExistingPeriodicWorkPolicy.KEEP, every);
        PeriodicWorkRequest hourly = new PeriodicWorkRequest.Builder(PhoneWork.class, 1, TimeUnit.HOURS)
                .setConstraints(online())
                .setInputData(new Data.Builder().putString("kind", "archive").build())
                .build();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork("recreatio-phone-archive-hourly", ExistingPeriodicWorkPolicy.KEEP, hourly);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /**
     * EINE NACHRICHT KAM ODER GING: gleich archivieren (2026-12-26 — vorher nach einer halben Minute).
     *
     * <p>Ist die App vorn, tut es die Seite selbst nach zwei Sekunden ({@code phoneJobs.ts}); hier bleibt nur ein Netz
     * darunter. Läuft eine Wysyłka (alle paar Sekunden eine Nachricht), kommt sie jede Minute zusammen hinauf — nicht
     * jede einzeln.</p>
     */
    static void archiveSoon(Context context) {
        prefs(context).edit().putLong("owedAt", System.currentTimeMillis()).apply();
        if (MainActivity.inFront) enqueueArchive(context, 45);
        else enqueueArchive(context, SmsBatches.running(context) ? 60 : 0);
    }

    private static void enqueueArchive(Context context, int delaySeconds) {
        OneTimeWorkRequest.Builder soon = new OneTimeWorkRequest.Builder(PhoneWork.class)
                .setConstraints(online())
                .setInputData(new Data.Builder().putString("kind", "archive").build());
        if (delaySeconds > 0) soon.setInitialDelay(delaySeconds, TimeUnit.SECONDS);
        /* Eilauftrag wie in RichWork: läuft auch, wenn das Telefon schläft (davor, unter Android 12, als gewöhnlicher). */
        else if (Build.VERSION.SDK_INT >= 31) soon.setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST);
        /* Zwei Namen: eine wartende von vorhin hält eine sofortige nicht auf. */
        WorkManager.getInstance(context).enqueueUniqueWork(delaySeconds > 0 ? "recreatio-phone-archive-later" : "recreatio-phone-archive",
                ExistingWorkPolicy.KEEP, soon.build());
    }

    /** Kam oder ging etwas, seit zuletzt ganz archiviert wurde ({@code at}: der Beginn jenes Laufs)? */
    private static boolean owed(Context context) {
        SharedPreferences prefs = prefs(context);
        return prefs.getLong("owedAt", 0) > Math.max(PhoneBridge.archivedAt(context), prefs.getLong("settledAt", 0));
    }

    /**
     * Beim Fragen im Takt und wenn der Dienst weckt (jemand öffnet im Browser die SMS): liegt noch etwas, das nicht
     * hinaufkam, geht es jetzt. Sonst kostet es nichts. Nach vier vergeblichen Läufen bleibt es bei jeder Stunde.
     */
    static void tick(Context context) {
        if (owed(context) && prefs(context).getInt("tries", 0) < 4) enqueueArchive(context, 0);
    }

    /** Im Browser wartet etwas auf dieses Telefon (oder wurde abgesagt): gleich nachsehen. */
    static void outboxSoon(Context context) {
        outbox(context, 0);
    }

    /** Eine geplante aus dem Browser ist hinaus: gleich (wenn das Netz geantwortet hat) dem Dienst melden. */
    static void outboxLater(Context context) {
        outbox(context, 10);
    }

    private static void outbox(Context context, int delaySeconds) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("outboxAgain", true).apply();
        OneTimeWorkRequest soon = new OneTimeWorkRequest.Builder(PhoneWork.class)
                .setConstraints(online())
                .setInitialDelay(delaySeconds, TimeUnit.SECONDS)
                .setInputData(new Data.Builder().putString("kind", "outbox").build())
                .build();
        WorkManager.getInstance(context).enqueueUniqueWork("recreatio-phone-outbox", ExistingWorkPolicy.KEEP, soon);
    }

    /** Die Kontakte gleich ins Adressbuch (nach einer Änderung im Netz, aus der App heraus). */
    static void contactsSoon(Context context) {
        OneTimeWorkRequest soon = new OneTimeWorkRequest.Builder(PhoneWork.class)
                .setConstraints(online())
                .setInputData(new Data.Builder().putString("kind", "contacts").build())
                .build();
        WorkManager.getInstance(context).enqueueUniqueWork("recreatio-phone-contacts", ExistingWorkPolicy.REPLACE, soon);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        String kind = getInputData().getString("kind");
        if (kind == null) return Result.failure();
        boolean ok = true;
        if (kind.equals("archive") || kind.equals("both")) ok = archive(context, kind.equals("both"));
        if (kind.equals("contacts") || kind.equals("both")) ok &= run(context, "contacts");
        if (kind.equals("outbox")) ok = outboxRounds(context);
        if (ok || getRunAttemptCount() >= 2) return Result.success();
        return Result.retry();
    }

    /**
     * Archivieren, bis während des Laufs nichts Neues mehr kam (höchstens dreimal). Ist nichts offen — die Seite war
     * schneller, oder seit dem letzten Mal kam nichts —, wird der Läufer gar nicht erst gestartet. {@code always}: doch
     * (zweimal am Tag, falls eine andere App etwas in den Speicher schrieb).
     */
    private static boolean archive(Context context, boolean always) {
        synchronized (ARCHIVING) {
            SharedPreferences prefs = prefs(context);
            boolean ok = true;
            for (int round = 0; round < 3 && (owed(context) || (always && round == 0)); round++) {
                long began = System.currentTimeMillis();
                ok = run(context, "archive");
                /* Auch „nicht eingerichtet" und „Schlüssel zu" sind erledigt: das holt die App beim Öffnen nach. */
                if (ok) prefs.edit().putLong("settledAt", began).putInt("tries", 0).apply();
                else { prefs.edit().putInt("tries", prefs.getInt("tries", 0) + 1).apply(); break; }
            }
            return ok;
        }
    }

    /** Nachsehen, bis während des Laufs nichts Neues mehr gemeldet wurde (höchstens dreimal). */
    private static boolean outboxRounds(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean ok = true;
        for (int round = 0; round < 3; round++) {
            prefs.edit().putBoolean("outboxAgain", false).apply();
            ok = run(context, "outbox");
            if (!ok || !prefs.getBoolean("outboxAgain", false)) break;
        }
        return ok;
    }

    private static boolean run(Context context, String job) {
        try {
            JSONObject out = RunnerHost.run(context, new JSONObject().put("kind", "phone").put("job", job), RUN_MS);
            if (out.optBoolean("ok")) return true;
            String why = out.optString("error", "");
            Log.w(TAG, "phone " + job + ": " + why);
            /* Ohne Schlüssel oder Sitzung hilft Wiederholen nicht — das geschieht beim Öffnen der App. */
            return out.optBoolean("locked");
        } catch (Exception e) {
            Log.w(TAG, "phone " + job + " failed", e);
            return false;
        }
    }
}
