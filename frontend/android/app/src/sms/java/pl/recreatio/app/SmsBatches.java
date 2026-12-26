package pl.recreatio.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.Telephony;
import android.util.AtomicFile;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.HashSet;
import java.util.concurrent.TimeUnit;

/**
 * VIELE SMS, UND GEWISSHEIT ÜBER JEDE (2026-12-26) — eine Wysyłka aus dem Formular: jedem
 * Menschen seine Nachricht, über eine gewählte Zeit verteilt ({@link BatchPlan}).
 *
 * <code>
 *   waiting     wartet auf ihre Zeit (oder auf den nächsten Versuch)
 *   sending     dem Telefon übergeben, das Netz hat noch nicht geantwortet
 *   sent        das Netz hat sie angenommen
 *   delivered   das Telefon des Empfängers hat sie bestätigt (nicht jedes Netz sagt es)
 *   undelivered das Netz sagt: nicht zustellbar
 *   failed      nicht gesendet, auch nach mehreren Versuchen (`code`)
 *   unsure      übergeben, aber das Telefon sagte nie, was daraus wurde — der Mensch entscheidet
 *   manual      war nicht gesendet und wurde im Gespräch noch einmal geschickt oder gelöscht
 *   cancelled   abgesagt
 * </code>
 *
 * <p><b>Nie verloren, nie zweimal.</b> Jede Wysyłka ist eine Datei, ganz geschrieben oder gar
 * nicht ({@link AtomicFile}), und der Stand „sending" steht darin, BEVOR die Nachricht dem Telefon
 * übergeben wird. Endet die App genau dazwischen, sagt der Speicher der SMS, was war: keine Zeile
 * dort — sie ging sicher nicht hinaus und wartet wieder; eine Zeile — ihr Stand gilt.</p>
 *
 * <p><b>Wer sie weitertreibt:</b> {@link BatchService} (im Vordergrund, mit einer Meldung), dazu
 * immer ein Wecker, falls er endet; nach einem Neustart {@link ScheduledReceiver}; und das Öffnen der App.</p>
 */
final class SmsBatches {

    static final String ACTION = "pl.recreatio.app.SEND_BATCH";
    static final String PAGE = "#/workspace/sms/wysylka";
    private static final String CHANNEL = "sms_batch";
    private static final String PREFS = "recreatio.batches";
    private static final String TAG = "recreatio";
    /** So lange darf das Netz schweigen. */
    private static final long ANSWER_MS = 10 * 60_000L;
    private static final long KEEP_MS = TimeUnit.DAYS.toMillis(90);
    private static final int MAX_ITEMS = 2000;
    static final int NOTICE = 0x5b47;

    private static Map<String, JSONObject> loaded;

    private SmsBatches() {
    }

    /* -- Die Dateien ------------------------------------------------------------------------------ */

    private static File folder(Context context) {
        File folder = new File(context.getFilesDir(), "sms-batches");
        //noinspection ResultOfMethodCallIgnored
        folder.mkdirs();
        return folder;
    }

    private static File fileOf(Context context, String id) {
        return new File(folder(context), id + ".json");
    }

    private static Map<String, JSONObject> all(Context context) {
        if (loaded != null) return loaded;
        Map<String, JSONObject> out = new LinkedHashMap<>();
        Set<String> ids = new HashSet<>();
        String[] names = folder(context).list();
        /* AtomicFile legt neben die Datei eine zweite (.new, früher .bak), solange geschrieben wird. */
        if (names != null) for (String name : names) {
            int dot = name.indexOf(".json");
            if (dot > 0) ids.add(name.substring(0, dot));
        }
        for (String id : ids) {
            try {
                JSONObject one = new JSONObject(new String(new AtomicFile(fileOf(context, id)).readFully(), StandardCharsets.UTF_8));
                out.put(id, one);
            } catch (IOException | JSONException e) {
                Log.w(TAG, "batch " + id + " unreadable", e);
            }
        }
        loaded = out;
        return out;
    }

    /** Schreiben und erst zurückkehren, wenn es liegt — sonst wirft es: dann wird auch nichts gesendet. */
    private static void save(Context context, JSONObject batch) {
        AtomicFile file = new AtomicFile(fileOf(context, batch.optString("id")));
        FileOutputStream out = null;
        try {
            out = file.startWrite();
            out.write(batch.toString().getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
        } catch (IOException e) {
            if (out != null) file.failWrite(out);
            throw new IllegalStateException("storage", e);
        }
    }

    /* -- Für die Seite ---------------------------------------------------------------------------- */

    /**
     * Eine Wysyłka anlegen: {@code id}, {@code name}, {@code source}, {@code startAt}, {@code windowMs},
     * {@code subId}, {@code texts} (die Sätze der Meldungen, in der Sprache der App) und
     * {@code items} = [{key, to, name, label, body, subId?}]. Dieselbe {@code id} noch einmal: nichts Neues.
     */
    static synchronized JSONObject add(Context context, JSONObject in) throws JSONException {
        String id = in.optString("id", "");
        if (!id.matches("[A-Za-z0-9-]{8,64}")) throw new IllegalArgumentException("id");
        JSONObject had = all(context).get(id);
        if (had != null) return summary(had);
        JSONArray items = in.optJSONArray("items");
        if (items == null || items.length() == 0 || items.length() > MAX_ITEMS) throw new IllegalArgumentException("items");
        long now = System.currentTimeMillis();
        long start = Math.max(now, in.optLong("startAt", now));
        long[] at = BatchPlan.times(items.length(), start, in.optLong("windowMs", 0), new Random());
        JSONArray own = new JSONArray();
        for (int i = 0; i < items.length(); i++) {
            JSONObject one = items.getJSONObject(i);
            String to = one.optString("to", "").trim();
            String body = one.optString("body", "");
            if (to.isEmpty() || body.trim().isEmpty()) throw new IllegalArgumentException("item " + i);
            own.put(new JSONObject()
                    .put("n", i).put("key", one.optString("key", "")).put("to", to).put("name", one.optString("name", ""))
                    .put("label", one.optString("label", "")).put("body", body)
                    .put("state", "waiting").put("at", at[i]).put("tries", 0));
            /* Die Karte, die für diesen Menschen gilt — ohne sie die der Wysyłka. */
            if (one.optInt("subId", -1) >= 0) own.getJSONObject(i).put("subId", one.optInt("subId"));
        }
        JSONObject batch = new JSONObject()
                .put("id", id).put("name", in.optString("name", "")).put("source", in.optString("source", ""))
                .put("createdAt", now).put("startAt", start).put("windowMs", in.optLong("windowMs", 0))
                .put("subId", in.optInt("subId", -1)).put("paused", false)
                .put("texts", in.optJSONObject("texts") == null ? new JSONObject() : in.getJSONObject("texts"))
                .put("items", own);
        save(context, batch);
        all(context).put(id, batch);
        kick(context);
        return summary(batch);
    }

    private static JSONObject summary(JSONObject batch) throws JSONException {
        JSONObject counts = new JSONObject();
        JSONArray items = batch.getJSONArray("items");
        long next = Long.MAX_VALUE;
        long last = 0;
        for (int i = 0; i < items.length(); i++) {
            JSONObject e = items.getJSONObject(i);
            String state = e.optString("state");
            counts.put(state, counts.optInt(state, 0) + 1);
            if ("waiting".equals(state)) {
                next = Math.min(next, e.optLong("at"));
                last = Math.max(last, e.optLong("at"));
            }
        }
        return new JSONObject().put("id", batch.optString("id")).put("name", batch.optString("name")).put("source", batch.optString("source"))
                .put("createdAt", batch.optLong("createdAt")).put("paused", batch.optBoolean("paused"))
                .put("total", items.length()).put("counts", counts)
                .put("nextAt", next == Long.MAX_VALUE ? JSONObject.NULL : next).put("lastAt", last == 0 ? JSONObject.NULL : last);
    }

    /** Alle, neueste zuerst; {@code hold}: warum gerade nichts hinausgeht ({@code signal}, {@code default}, {@code limit}) oder null. */
    static synchronized JSONObject list(Context context) throws JSONException {
        settle(context);
        JSONArray out = new JSONArray();
        all(context).values().stream()
                .sorted((a, b) -> Long.compare(b.optLong("createdAt"), a.optLong("createdAt")))
                .forEach((b) -> {
                    try { out.put(summary(b)); } catch (JSONException ignored) { /* unlesbar */ }
                });
        boolean freed = freed(context);
        SharedPreferences prefs = prefs(context);
        String hold = prefs.getLong("holdUntil", 0) > System.currentTimeMillis() ? prefs.getString("holdWhy", null) : null;
        if (freed) kick(context);
        return new JSONObject().put("batches", out).put("hold", hold == null ? JSONObject.NULL : hold);
    }

    /** Eine, mit jedem Empfänger. */
    static synchronized JSONObject one(Context context, String id) throws JSONException {
        settle(context);
        JSONObject batch = all(context).get(id);
        if (batch == null) throw new IllegalArgumentException("gone");
        return summary(batch).put("items", batch.getJSONArray("items"));
    }

    /** Anhalten und weiter. Weiter: was inzwischen fällig war, geht nicht auf einmal hinaus — {@link #step} hält den Abstand. */
    static synchronized void pause(Context context, String id, boolean paused) throws JSONException {
        JSONObject batch = all(context).get(id);
        if (batch == null) return;
        if (!paused && batch.optBoolean("paused")) {
            long shift = System.currentTimeMillis() - batch.optLong("pausedAt", System.currentTimeMillis());
            JSONArray items = batch.getJSONArray("items");
            for (int i = 0; i < items.length(); i++) {
                JSONObject e = items.getJSONObject(i);
                if ("waiting".equals(e.optString("state"))) e.put("at", e.optLong("at") + Math.max(0, shift));
            }
        }
        if (paused && !batch.optBoolean("paused")) batch.put("pausedAt", System.currentTimeMillis());
        batch.put("paused", paused);
        save(context, batch);
        if (!paused) prefs(context).edit().remove("holdUntil").apply();
        kick(context);
    }

    /** Was noch wartet, absagen — alles oder nur {@code n}. Gibt zurück, wie viele es waren. */
    static synchronized int cancel(Context context, String id, int n) throws JSONException {
        JSONObject batch = all(context).get(id);
        if (batch == null) return 0;
        JSONArray items = batch.getJSONArray("items");
        int count = 0;
        for (int i = 0; i < items.length(); i++) {
            JSONObject e = items.getJSONObject(i);
            if (!"waiting".equals(e.optString("state")) || (n >= 0 && e.optInt("n") != n)) continue;
            e.put("state", "cancelled");
            count++;
        }
        if (count > 0) save(context, batch);
        kick(context);
        return count;
    }

    /** Noch einmal, für die genannten — nur, was nicht hinausging, unklar oder abgesagt ist. */
    static synchronized int retry(Context context, String id, Collection<Integer> which) throws JSONException {
        settle(context);
        JSONObject batch = all(context).get(id);
        if (batch == null) return 0;
        JSONArray items = batch.getJSONArray("items");
        long now = System.currentTimeMillis();
        int count = 0;
        for (int i = 0; i < items.length(); i++) {
            JSONObject e = items.getJSONObject(i);
            String state = e.optString("state");
            if (!which.contains(e.optInt("n"))) continue;
            if (!"failed".equals(state) && !"undelivered".equals(state) && !"unsure".equals(state) && !"cancelled".equals(state) && !"manual".equals(state)) continue;
            dropRow(context, e);
            e.remove("code");
            e.put("state", "waiting").put("tries", 0).put("at", now + count * BatchPlan.GAP_MS);
            count++;
        }
        if (count > 0) {
            batch.put("paused", false).put("told", false);
            save(context, batch);
        }
        kick(context);
        return count;
    }

    /** Vergessen — nur eine, die nichts mehr zu tun hat. */
    static synchronized boolean forget(Context context, String id) throws JSONException {
        JSONObject batch = all(context).get(id);
        if (batch == null) return true;
        if (busy(batch)) return false;
        new AtomicFile(fileOf(context, id)).delete();
        all(context).remove(id);
        return true;
    }

    /* -- Senden ----------------------------------------------------------------------------------- */

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static void hold(Context context, String why, long ms) {
        prefs(context).edit().putLong("holdUntil", System.currentTimeMillis() + ms).putString("holdWhy", why).apply();
    }

    /** Wartete alles darauf, dass dies die SMS-App ist, und ist sie es jetzt: gleich weiter, nicht erst nach der Pause. */
    private static boolean freed(Context context) {
        SharedPreferences prefs = prefs(context);
        if (prefs.getLong("holdUntil", 0) == 0 || !"default".equals(prefs.getString("holdWhy", null))) return false;
        if (prefs.getBoolean("refused", false) || !DefaultSms.mayWrite(context)) return false;
        prefs.edit().remove("holdUntil").remove("holdWhy").apply();
        return true;
    }

    /** Die Karte einer Nachricht: ihre eigene, sonst die der Wysyłka. */
    private static int subOf(JSONObject batch, JSONObject e) {
        int own = e.optInt("subId", -1);
        return own >= 0 ? own : batch.optInt("subId", -1);
    }

    /** Sendet gerade eine Wysyłka (nicht angehalten, noch nicht fertig)? */
    static synchronized boolean running(Context context) {
        try {
            for (JSONObject batch : all(context).values()) if (!batch.optBoolean("paused") && busy(batch)) return true;
        } catch (JSONException ignored) {
            // dann keine
        }
        return false;
    }

    private static boolean busy(JSONObject batch) throws JSONException {
        JSONArray items = batch.getJSONArray("items");
        for (int i = 0; i < items.length(); i++) {
            String state = items.getJSONObject(i).optString("state");
            if ("waiting".equals(state) || "sending".equals(state)) return true;
        }
        return false;
    }

    /**
     * EIN SCHRITT: Offenes klären, höchstens EINE Nachricht senden. Gibt zurück, wann der nächste
     * nötig ist (ms) — {@code Long.MAX_VALUE}: nichts mehr zu tun.
     */
    static synchronized long step(Context context) throws JSONException {
        settle(context);
        long now = System.currentTimeMillis();
        long free = freeAt(context, now);
        JSONObject due = null;
        JSONObject from = null;
        for (JSONObject batch : all(context).values()) {
            if (batch.optBoolean("paused")) continue;
            JSONArray items = batch.getJSONArray("items");
            for (int i = 0; i < items.length(); i++) {
                JSONObject e = items.getJSONObject(i);
                if ("waiting".equals(e.optString("state")) && (due == null || e.optLong("at") < due.optLong("at"))) { due = e; from = batch; }
            }
        }
        if (due != null && due.optLong("at") <= now && free <= now) {
            if (!DefaultSms.mayWrite(context)) {
                hold(context, "default", 5 * 60_000);
            } else {
                send(context, from, due);
            }
            return nextAfter(context);
        }
        return nextAfter(context);
    }

    /** Ab wann wieder eine hinaus darf. Wurde die Uhr zurückgestellt, gilt eine Sperre von „später" nicht. */
    private static long freeAt(Context context, long now) {
        freed(context);
        SharedPreferences prefs = prefs(context);
        return Math.max(Math.min(prefs.getLong("nextAllowed", 0), now + 120_000), Math.min(prefs.getLong("holdUntil", 0), now + 15 * 60_000));
    }

    private static long nextAfter(Context context) throws JSONException {
        long now = System.currentTimeMillis();
        long free = freeAt(context, now);
        long next = Long.MAX_VALUE;
        for (JSONObject batch : all(context).values()) {
            JSONArray items = batch.getJSONArray("items");
            for (int i = 0; i < items.length(); i++) {
                JSONObject e = items.getJSONObject(i);
                if ("sending".equals(e.optString("state"))) {
                    /* Ist sie überfällig und (noch) nicht zu klären: in einer Minute wieder, nicht im Kreis. */
                    long answer = e.optLong("startedAt") + ANSWER_MS + 1000;
                    next = Math.min(next, answer <= now ? now + 60_000 : answer);
                } else if ("waiting".equals(e.optString("state")) && !batch.optBoolean("paused")) next = Math.min(next, Math.max(free, e.optLong("at")));
            }
        }
        return next;
    }

    private static void send(Context context, JSONObject batch, JSONObject e) throws JSONException {
        long now = System.currentTimeMillis();
        int parts = 1;
        try { parts = SmsSender.partsOf(context, e.optString("body"), subOf(batch, e)); } catch (RuntimeException ignored) { /* dann eins */ }
        e.put("state", "sending").put("startedAt", now).put("tries", e.optInt("tries") + 1).put("parts", parts);
        e.remove("row");
        e.remove("got");
        /* Erst auf die Platte, dann hinaus. */
        try {
            save(context, batch);
        } catch (IllegalStateException full) {
            e.put("state", "waiting").put("tries", Math.max(0, e.optInt("tries") - 1));
            hold(context, "storage", 5 * 60_000);
            return;
        }
        prefs(context).edit().putLong("nextAllowed", now + BatchPlan.gap(parts) + new Random().nextInt(4000)).apply();
        try {
            Uri row = SmsSender.sendSmsRow(context, e.optString("to"), e.optString("body"), subOf(batch, e), true);
            prefs(context).edit().remove("refused").apply();
            e.put("row", row.toString());
            save(context, batch);
            PhonePlugin.changed(SmsStore.threadOf(context, row));
        } catch (SmsSender.NotStored refused) {
            /* Das Telefon liess nichts aufschreiben: gesendet ist nichts, und ohne Zeile gäbe es keine Gewissheit. In fünf Minuten wieder. */
            e.put("state", "waiting").put("tries", Math.max(0, e.optInt("tries") - 1));
            save(context, batch);
            prefs(context).edit().putBoolean("refused", true).apply();
            hold(context, "default", 5 * 60_000);
        } catch (RuntimeException failure) {
            Log.w(TAG, "batch sms", failure);
            if (!e.has("row")) {
                Uri row = rowOf(context, e);
                if (row != null) e.put("row", row.toString());
                failed(context, batch, e, -1);
            }
        }
    }

    private static void failed(Context context, JSONObject batch, JSONObject e, int code) throws JSONException {
        int what = BatchPlan.after(code, e.optInt("tries"));
        e.put("code", code);
        if (what == BatchPlan.GIVE_UP) {
            /* Die Zeile bleibt im Gespräch als „nie wysłano". */
            e.put("state", "failed");
        } else {
            /* Der nächste Versuch schreibt eine neue Zeile — die misslungene stünde sonst doppelt da. */
            dropRow(context, e);
            if (what == BatchPlan.WAIT) {
                e.put("tries", Math.max(0, e.optInt("tries") - 1));
                hold(context, code == 5 ? "limit" : "signal", code == 5 ? 10 * 60_000 : 2 * 60_000);
                e.put("at", System.currentTimeMillis());
            } else {
                e.put("at", System.currentTimeMillis() + BatchPlan.backoff(e.optInt("tries")));
            }
            e.put("state", "waiting");
        }
        save(context, batch);
    }

    private static void dropRow(Context context, JSONObject e) {
        String row = e.optString("row", "");
        e.remove("row");
        if (row.isEmpty() || typeOf(context, row) == 2) return;
        try { context.getContentResolver().delete(Uri.parse(row), null, null); } catch (RuntimeException ignored) { /* bleibt stehen */ }
    }

    /* -- Was daraus wurde ------------------------------------------------------------------------- */

    private static JSONObject[] find(Context context, Uri row) throws JSONException {
        String wanted = row.toString();
        for (JSONObject batch : all(context).values()) {
            JSONArray items = batch.getJSONArray("items");
            for (int i = 0; i < items.length(); i++) {
                JSONObject e = items.getJSONObject(i);
                if (wanted.equals(e.optString("row"))) return new JSONObject[] { batch, e };
            }
        }
        return null;
    }

    /** Das Netz hat geantwortet. {@code true}: die Nachricht gehört einer Wysyłka (dann meldet sie es am Ende gesammelt). */
    static synchronized boolean result(Context context, Uri row, boolean ok, int code) {
        try {
            JSONObject[] at = find(context, row);
            if (at == null) return false;
            JSONObject e = at[1];
            if ("sending".equals(e.optString("state")) || "unsure".equals(e.optString("state"))) {
                if (ok) {
                    e.put("state", "sent").put("sentAt", System.currentTimeMillis());
                    e.remove("code");
                    save(context, at[0]);
                } else {
                    failed(context, at[0], e, code);
                }
            }
            finished(context, at[0]);
            changedPage();
            BatchService.nudge();
            return true;
        } catch (JSONException | IllegalStateException e) {
            Log.w(TAG, "batch result", e);
            return false;
        }
    }

    /** Ein Zustellbericht für ein Stück: {@code status} nach 3GPP 23.040 (0 zugestellt, ab 64 endgültig nicht). */
    static synchronized void delivered(Context context, Uri row, int part, int status) {
        try {
            JSONObject[] at = find(context, row);
            if (at == null) return;
            JSONObject e = at[1];
            String state = e.optString("state");
            if (status >= 64 && status < 128) {
                e.put("state", "undelivered").put("code", status);
            } else if (status == 0) {
                JSONObject got = e.optJSONObject("got");
                if (got == null) got = new JSONObject();
                got.put(String.valueOf(part), 1);
                e.put("got", got);
                /* Ein Bericht kann vor der Antwort des Netzes da sein — zugestellt ist auch gesendet. */
                if (got.length() >= e.optInt("parts", 1) && !"undelivered".equals(state)) {
                    e.put("state", "delivered").put("deliveredAt", System.currentTimeMillis());
                    e.remove("code");
                }
            } else {
                return;
            }
            save(context, at[0]);
            finished(context, at[0]);
            changedPage();
        } catch (JSONException | IllegalStateException e) {
            Log.w(TAG, "batch delivery", e);
        }
    }

    /** Der Stand einer Zeile im Speicher der SMS (2 gesendet, 4/6 unterwegs, 5 nicht) — -1: es gibt sie nicht, -2: nicht lesbar. */
    private static int typeOf(Context context, String row) {
        try (Cursor c = context.getContentResolver().query(Uri.parse(row), new String[] { "type" }, null, null, null)) {
            if (c == null) return -2;
            return c.moveToFirst() ? c.getInt(0) : -1;
        } catch (RuntimeException e) {
            return -2;
        }
    }

    /** Die Zeile einer Nachricht, deren Adresse wir nicht mehr aufschreiben konnten. */
    private static Uri rowOf(Context context, JSONObject e) {
        try (Cursor c = context.getContentResolver().query(SmsStore.SMS, new String[] { "_id", "address" },
                "body = ? AND date >= ? AND type IN (2, 4, 5, 6)", new String[] { e.optString("body"), String.valueOf(e.optLong("startedAt") - 1000) }, "date ASC")) {
            while (c != null && c.moveToNext()) {
                if (android.telephony.PhoneNumberUtils.compare(c.getString(1), e.optString("to"))) return Uri.withAppendedPath(Telephony.Sms.CONTENT_URI, c.getString(0));
            }
        }
        return null;
    }

    /** Offenes klären: was „sending" blieb (die App endete, das Netz schwieg), und was im Gespräch von Hand erledigt wurde. */
    private static void settle(Context context) throws JSONException {
        long now = System.currentTimeMillis();
        for (JSONObject batch : new java.util.ArrayList<>(all(context).values())) {
            JSONArray items = batch.getJSONArray("items");
            boolean changed = false;
            for (int i = 0; i < items.length(); i++) {
                JSONObject e = items.getJSONObject(i);
                String state = e.optString("state");
                if ("failed".equals(state) && e.has("row") && typeOf(context, e.optString("row")) == -1) {
                    e.put("state", "manual");
                    changed = true;
                    continue;
                }
                if (!"sending".equals(state)) continue;
                if (!e.has("row")) {
                    Uri row;
                    try { row = rowOf(context, e); } catch (RuntimeException unreadable) { continue; }
                    if (row == null) {
                        /* Nie in den Speicher geschrieben, also nie gesendet. */
                        e.put("state", "waiting").put("tries", Math.max(0, e.optInt("tries") - 1));
                        changed = true;
                        continue;
                    }
                    e.put("row", row.toString());
                    changed = true;
                }
                int type = typeOf(context, e.optString("row"));
                if (type == 2) {
                    e.put("state", "sent").put("sentAt", now);
                    changed = true;
                } else if (type == 5) {
                    failed(context, batch, e, 1);
                    changed = true;
                } else if (type != -2 && (now - e.optLong("startedAt") > ANSWER_MS || e.optLong("startedAt") > now + 60_000)) {
                    e.put("state", "unsure");
                    changed = true;
                }
            }
            if (changed) {
                save(context, batch);
                finished(context, batch);
            }
        }
    }

    /* -- Weitertreiben ---------------------------------------------------------------------------- */

    /** Es gibt vielleicht etwas zu tun: den Dienst starten und den Wecker stellen. */
    static void kick(Context context) {
        Context app = context.getApplicationContext();
        long next;
        try {
            synchronized (SmsBatches.class) { next = nextAfter(app); }
        } catch (JSONException e) {
            return;
        }
        arm(app, next);
        BatchService.nudge();
        if (next != Long.MAX_VALUE && next - System.currentTimeMillis() < BatchService.STAY_MS) BatchService.start(app);
        changedPage();
    }

    /** Beim Öffnen der App und nach dem Neustart: Altes fort, weitermachen. */
    static void resume(Context context) {
        try {
            synchronized (SmsBatches.class) {
                settle(context);
                long old = System.currentTimeMillis() - KEEP_MS;
                for (JSONObject batch : new java.util.ArrayList<>(all(context).values())) {
                    if (batch.optLong("createdAt") < old && !busy(batch)) forget(context, batch.optString("id"));
                }
            }
            kick(context);
        } catch (JSONException | RuntimeException e) {
            Log.w(TAG, "batch resume", e);
        }
    }

    static void arm(Context context, long next) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        PendingIntent wake = PendingIntent.getBroadcast(context, 0x5cee, new Intent(ACTION, null, context, ScheduledReceiver.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (next == Long.MAX_VALUE) {
            alarms.cancel(wake);
            return;
        }
        long at = Math.max(next, System.currentTimeMillis() + 5_000);
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, wake);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, wake);
    }

    private static void changedPage() {
        PhonePlugin.batchChanged();
    }

    /* -- Die Meldungen ---------------------------------------------------------------------------- */

    private static void channel(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        android.app.NotificationManager manager = context.getSystemService(android.app.NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL) != null) return;
        manager.createNotificationChannel(new android.app.NotificationChannel(CHANNEL, "SMS ⋯", android.app.NotificationManager.IMPORTANCE_LOW));
    }

    private static String fill(JSONObject texts, String key, String fallback, int done, int total, int bad) {
        String text = texts == null ? "" : texts.optString(key, "");
        return (text.isEmpty() ? fallback : text).replace("{done}", String.valueOf(done)).replace("{total}", String.valueOf(total)).replace("{bad}", String.valueOf(bad));
    }

    /** Was der Dienst zeigt, solange er läuft: wie viele von wie vielen. */
    static synchronized android.app.Notification progress(Context context) {
        channel(context);
        int done = 0;
        int total = 0;
        JSONObject texts = null;
        try {
            for (JSONObject batch : all(context).values()) {
                if (!busy(batch)) continue;
                texts = batch.optJSONObject("texts");
                JSONArray items = batch.getJSONArray("items");
                total += items.length();
                for (int i = 0; i < items.length(); i++) {
                    String state = items.getJSONObject(i).optString("state");
                    if (!"waiting".equals(state) && !"sending".equals(state)) done++;
                }
            }
        } catch (JSONException ignored) {
            // ohne Zahlen
        }
        return new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_sms)
                .setContentTitle(fill(texts, "progress", "SMS: {done} / {total}", done, total, 0))
                .setProgress(total, done, false)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(Notices.openIntent(context, PAGE, NOTICE))
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
    }

    /** Ist eine fertig, sagt sie es — einmal: alle gesendet, oder wie viele nicht. */
    private static void finished(Context context, JSONObject batch) throws JSONException {
        if (busy(batch)) return;
        JSONArray items = batch.getJSONArray("items");
        int ok = 0;
        int bad = 0;
        for (int i = 0; i < items.length(); i++) {
            String state = items.getJSONObject(i).optString("state");
            if ("sent".equals(state) || "delivered".equals(state)) ok++;
            else if ("failed".equals(state) || "undelivered".equals(state) || "unsure".equals(state)) bad++;
        }
        /* Eine schlechte Nachricht kann später kommen (nicht zustellbar) — dann wird sie noch gemeldet. */
        if (batch.optBoolean("told") && bad <= batch.optInt("toldBad")) return;
        batch.put("told", true).put("toldBad", bad);
        save(context, batch);
        if (ok + bad == 0) return;
        SmsNotices.ensureChannel(context);
        int id = Notices.numberOf("sms-batch:" + batch.optString("id"));
        JSONObject texts = batch.optJSONObject("texts");
        String text = bad == 0 ? fill(texts, "done", "{done} / {total} ✓", ok, items.length(), bad) : fill(texts, "problems", "{done} / {total}, ✗ {bad}", ok, items.length(), bad);
        String name = batch.optString("name", "");
        Notices.post(context, id, SmsNotices.builder(context)
                .setContentTitle(name.isEmpty() ? "SMS" : name)
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setAutoCancel(true)
                .setContentIntent(Notices.openIntent(context, PAGE, id)));
    }
}
