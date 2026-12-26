package pl.recreatio.app;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * TREIBT DIE WYSYŁKA WEITER ({@link SmsBatches}) — im Vordergrund, mit einer Meldung „12 von 80",
 * damit Android ihn nicht schlafen legt: allein mit Weckern kämen bei ausgeschaltetem Bildschirm
 * nur wenige in der Stunde durch, und danach alle auf einmal. Liegt die nächste weiter weg als
 * {@link #STAY_MS}, geht er, und der Wecker holt ihn wieder.
 */
public class BatchService extends Service {

    static final long STAY_MS = 10 * 60_000L;
    private static final String TAG = "recreatio";
    private static final Object BELL = new Object();
    private static boolean rung;
    private Thread worker;

    static boolean start(Context context) {
        try {
            ContextCompat.startForegroundService(context, new Intent(context, BatchService.class));
            return true;
        } catch (RuntimeException e) {
            /* Aus dem Hintergrund nicht erlaubt: dann trägt der Wecker (ScheduledReceiver) Schritt für Schritt. */
            Log.w(TAG, "batch service", e);
            return false;
        }
    }

    /** Es hat sich etwas geändert — nicht erst nach der Pause nachsehen. */
    static void nudge() {
        synchronized (BELL) {
            rung = true;
            BELL.notifyAll();
        }
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            ServiceCompat.startForeground(this, SmsBatches.NOTICE, SmsBatches.progress(this),
                    Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0);
        } catch (RuntimeException e) {
            Log.w(TAG, "batch foreground", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        synchronized (BELL) {
            rung = true;
            BELL.notifyAll();
            if (worker == null) {
                worker = new Thread(this::run, "sms-batch");
                worker.start();
            }
        }
        return START_STICKY;
    }

    private void run() {
        PowerManager power = getSystemService(PowerManager.class);
        PowerManager.WakeLock awake = power == null ? null : power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "recreatio:sms-batch");
        if (awake != null) awake.setReferenceCounted(false);
        android.app.NotificationManager notices = getSystemService(android.app.NotificationManager.class);
        try {
            while (true) {
                if (awake != null) awake.acquire(STAY_MS + 60_000);
                synchronized (BELL) { rung = false; }
                long next;
                try {
                    next = SmsBatches.step(this);
                } catch (Exception e) {
                    Log.w(TAG, "batch step", e);
                    next = System.currentTimeMillis() + 60_000;
                }
                PhonePlugin.batchChanged();
                long now = System.currentTimeMillis();
                /* Fällt der Dienst aus, kommt der Wecker eine Minute danach. */
                SmsBatches.arm(this, next == Long.MAX_VALUE ? next : next - now > STAY_MS ? next : Math.max(next, now) + 60_000);
                boolean stay = next != Long.MAX_VALUE && next - now <= STAY_MS;
                /* Ausserhalb der Glocke: SmsBatches läutet sie, während es seine eigene Sperre hält. */
                if (stay && notices != null) notices.notify(SmsBatches.NOTICE, SmsBatches.progress(this));
                synchronized (BELL) {
                    if (!stay) {
                        if (rung) continue;
                        worker = null;
                        break;
                    }
                    if (!rung && next > now) BELL.wait(next - now);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            synchronized (BELL) { worker = null; }
        } finally {
            if (awake != null && awake.isHeld()) awake.release();
            synchronized (BELL) {
                /* Kam gerade noch ein Auftrag, läuft schon ein neuer Faden — dann bleibt der Dienst. */
                if (worker == null) {
                    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
                    stopSelf();
                }
            }
        }
    }
}
