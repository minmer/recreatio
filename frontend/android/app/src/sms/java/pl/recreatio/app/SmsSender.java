package pl.recreatio.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.telephony.SmsManager;
import android.telephony.SubscriptionManager;
import android.util.Log;

import androidx.core.content.FileProvider;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * HINAUS — eine SMS (in Stücken, wenn sie lang ist) oder eine MMS (ein Bild,
 * mehrere Empfänger als Gruppe).
 *
 * <p>Erst steht die Nachricht im Ausgang des Speichers (sie ist sofort im
 * Gespräch zu sehen), dann geht sie hinaus; das Ergebnis meldet das Telefon an
 * {@link Result} — dann wird sie „wysłana" oder „nie wysłano".</p>
 */
final class SmsSender {

    private static final String TAG = "recreatio";
    static final String ACTION_SMS_SENT = "pl.recreatio.app.SMS_SENT";
    /** 2026-12-26 — ein Zustellbericht (nur für eine Wysyłka, {@link SmsBatches}). */
    static final String ACTION_SMS_DELIVERED = "pl.recreatio.app.SMS_DELIVERED";
    static final String ACTION_MMS_SENT = "pl.recreatio.app.MMS_SENT";
    static final String ACTION_MMS_DOWNLOADED = "pl.recreatio.app.MMS_DOWNLOADED";
    private static final String PREFS = "recreatio.sms.sending";

    /** Wenn der Netzbetreiber nichts sagt: so gross darf eine MMS sein. */
    private static final int MMS_DEFAULT_MAX = 300 * 1024;

    /** Das Telefon nahm die Zeile nicht in den Speicher — gesendet wurde nichts. */
    static final class NotStored extends RuntimeException {
        NotStored() {
            super("not stored");
        }
    }

    private SmsSender() {
    }

    static SmsManager manager(Context context, int subId) {
        if (Build.VERSION.SDK_INT >= 31) {
            SmsManager base = context.getSystemService(SmsManager.class);
            return subId >= 0 ? base.createForSubscriptionId(subId) : base;
        }
        //noinspection deprecation
        return subId >= 0 ? SmsManager.getSmsManagerForSubscriptionId(subId) : SmsManager.getDefault();
    }

    static int defaultSubId() {
        try {
            return SubscriptionManager.getDefaultSmsSubscriptionId();
        } catch (RuntimeException e) {
            return -1;
        }
    }

    private static int flags() {
        /* Das Ergebnis kommt mit Angaben des Telefons (Fehlercode) — dafür muss die Absicht veränderlich sein. */
        return PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
    }

    /* -- SMS ------------------------------------------------------------------------------------ */

    /** Eine SMS an eine Nummer. Gibt das Gespräch zurück. */
    static long sendSms(Context context, String address, String body, int subId) {
        sendSmsRow(context, address, body, subId);
        return SmsStore.threadFor(context, Collections.singleton(address));
    }

    /** Senden — und die Zeile im Speicher, an der später steht, ob es hinausging (geplante SMS melden das weiter). */
    static Uri sendSmsRow(Context context, String address, String body, int subId) {
        return sendSmsRow(context, address, body, subId, false);
    }

    /** Aus wie vielen Stücken eine Nachricht besteht. */
    static int partsOf(Context context, String body, int subId) {
        return Math.max(1, manager(context, subId >= 0 ? subId : defaultSubId()).divideMessage(body).size());
    }

    /** {@code report}: das Netz soll auch sagen, ob sie beim Empfänger ankam. */
    static Uri sendSmsRow(Context context, String address, String body, int subId, boolean report) {
        int sub = subId >= 0 ? subId : defaultSubId();
        SmsManager sms = manager(context, sub);
        ArrayList<String> pieces = sms.divideMessage(body);
        long thread = SmsStore.threadFor(context, Collections.singleton(address));
        Uri row = SmsStore.insertOutbox(context, address, body, sub, thread);
        /* Wer nicht schreiben darf, bekommt eine Adresse ohne Zeile (…/0): eine Wysyłka könnte dann nicht sagen, was daraus wurde. */
        if (report && (row == null || "0".equals(row.getLastPathSegment()))) throw new NotStored();
        if (row == null) throw new IllegalStateException("Nie udało się zapisać wiadomości.");

        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putInt(row + "#parts", pieces.size()).putInt(row + "#ok", 0).putBoolean(row + "#failed", false).apply();

        ArrayList<PendingIntent> sent = new ArrayList<>();
        ArrayList<PendingIntent> delivered = report ? new ArrayList<>() : null;
        for (int i = 0; i < pieces.size(); i++) {
            Intent intent = new Intent(ACTION_SMS_SENT, row, context, Result.class).putExtra("part", i);
            sent.add(PendingIntent.getBroadcast(context, Notices.numberOf(row + "#" + i), intent, flags()));
            if (report) {
                Intent arrived = new Intent(ACTION_SMS_DELIVERED, row, context, Result.class).putExtra("part", i);
                delivered.add(PendingIntent.getBroadcast(context, Notices.numberOf(row + "#d" + i), arrived, flags()));
            }
        }
        try {
            if (pieces.size() == 1) sms.sendTextMessage(address, null, body, sent.get(0), report ? delivered.get(0) : null);
            else sms.sendMultipartTextMessage(address, null, pieces, sent, delivered);
        } catch (RuntimeException e) {
            Log.w(TAG, "sms send failed", e);
            SmsStore.smsResult(context, row, false, -1);
            forget(context, row);
            throw e;
        }
        return row;
    }

    private static void forget(Context context, Uri row) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .remove(row + "#parts").remove(row + "#ok").remove(row + "#failed").remove(row + "#code").apply();
    }

    /* -- MMS ------------------------------------------------------------------------------------ */

    /** Wie gross eine MMS über diese Karte sein darf — was der Netzbetreiber dem Telefon sagt, sonst 300 KB. */
    static int mmsMax(Context context, int subId) {
        try {
            Bundle config = manager(context, subId >= 0 ? subId : defaultSubId()).getCarrierConfigValues();
            if (config != null) {
                int max = config.getInt(SmsManager.MMS_CONFIG_MAX_MESSAGE_SIZE, MMS_DEFAULT_MAX);
                if (max > 0) return max;
            }
        } catch (RuntimeException ignored) {
            // die Vorgabe
        }
        return MMS_DEFAULT_MAX;
    }

    /** Eine MMS an alle {@code to} (eine Gruppe): Text und höchstens ein Bild. Gibt das Gespräch zurück. */
    static long sendMms(Context context, List<String> to, String body, byte[] media, String mediaType, String mediaName, int subId) throws IOException {
        int sub = subId >= 0 ? subId : defaultSubId();
        SmsManager mms = manager(context, sub);
        int max = mmsMax(context, sub);

        List<MmsPdu.OutPart> out = new ArrayList<>();
        String imageLocation = null;
        String textLocation = null;
        byte[] attached = null;
        String attachedType = null;
        if (media != null && media.length > 0) {
            attachedType = mediaType == null ? "application/octet-stream" : mediaType;
            attached = attachedType.startsWith("image/") ? fit(media, max - 16 * 1024) : media;
            if (attachedType.startsWith("image/")) attachedType = "image/jpeg";
            if (attached.length > max) throw new IOException("Załącznik jest za duży na MMS (najwyżej " + (max / 1024) + " KB).");
            imageLocation = attachedType.equals("image/jpeg") ? "image_0.jpg" : (mediaName == null ? "part_0" : mediaName);
        }
        if (body != null && !body.trim().isEmpty()) textLocation = "text_0.txt";

        out.add(new MmsPdu.OutPart("application/smil", null, "<smil>", "smil.xml",
                MmsPdu.smil(imageLocation, attachedType, textLocation).getBytes(StandardCharsets.UTF_8), false));
        if (attached != null) out.add(new MmsPdu.OutPart(attachedType, imageLocation, "<image_0>", imageLocation, attached, false));
        if (textLocation != null) out.add(new MmsPdu.OutPart("text/plain", null, "<text_0>", textLocation, body.getBytes(StandardCharsets.UTF_8), true));

        String transaction = "T" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        long now = System.currentTimeMillis() / 1000L;
        byte[] pdu = MmsPdu.sendReq(to, null, out, transaction, now);

        /* Im Speicher: im Ausgang, mit denselben Teilen (für das Gespräch). */
        MmsPdu.Message stored = new MmsPdu.Message();
        stored.type = MmsPdu.SEND_REQ;
        stored.transactionId = transaction;
        stored.date = now;
        stored.contentType = "application/vnd.wap.multipart.related";
        stored.to.addAll(to);
        for (MmsPdu.OutPart p : out) {
            MmsPdu.Part part = new MmsPdu.Part();
            part.type = p.type;
            part.name = p.name;
            part.contentId = p.contentId;
            part.contentLocation = p.contentLocation;
            part.charset = p.text || p.type.equals("application/smil") ? 106 : 0;
            part.data = p.data;
            stored.parts.add(part);
        }
        Set<String> people = SmsStore.setOf(to);
        Uri row = SmsStore.insertMms(context, stored, 4, sub, people, true);
        if (row == null) throw new IOException("Nie udało się zapisać MMS.");

        File file = pduFile(context, "send-" + row.getLastPathSegment());
        try (FileOutputStream write = new FileOutputStream(file)) {
            write.write(pdu);
        }
        Uri content = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
        grant(context, content, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent intent = new Intent(ACTION_MMS_SENT, row, context, Result.class).putExtra("file", file.getAbsolutePath());
        PendingIntent sent = PendingIntent.getBroadcast(context, Notices.numberOf("mms:" + row), intent, flags());
        try {
            mms.sendMultimediaMessage(context, content, null, null, sent);
        } catch (RuntimeException e) {
            SmsStore.mmsResult(context, row, false, null);
            //noinspection ResultOfMethodCallIgnored
            file.delete();
            throw e;
        }
        return SmsStore.threadOf(context, row);
    }

    static File pduFile(Context context, String name) {
        File folder = new File(context.getCacheDir(), "mms");
        //noinspection ResultOfMethodCallIgnored
        folder.mkdirs();
        return new File(folder, name + ".pdu");
    }

    /** Der Dienst des Telefons, der MMS sendet und lädt, liest und schreibt die Datei über diese Adresse. */
    static void grant(Context context, Uri content, int mode) {
        for (String pkg : new String[] { "com.android.phone", "com.android.mms.service" }) {
            try {
                context.grantUriPermission(pkg, content, mode);
            } catch (RuntimeException ignored) {
                // Diesen Dienst gibt es auf diesem Telefon nicht.
            }
        }
    }

    /**
     * Ein Bild so verkleinern, dass es in eine MMS passt (JPEG) — so gross und so gut,
     * wie der Netzbetreiber es zulässt. Immer neu geschrieben: so fallen die EXIF-Angaben
     * fort (auch der Ort der Aufnahme). Gedreht wird nach EXIF: die Kamera speichert
     * hochkant oft quer und vermerkt nur, wie herum es gehört — ohne das läge das Bild
     * beim anderen auf der Seite.
     */
    static byte[] fit(byte[] image, int max) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(image, 0, image.length, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw new IOException("To nie jest obraz.");
        int orientation = orientationOf(image);
        int longest = Math.max(bounds.outWidth, bounds.outHeight);
        for (int edge : new int[] { 2048, 1600, 1280, 1024, 800, 640, 480, 320 }) {
            BitmapFactory.Options load = new BitmapFactory.Options();
            load.inSampleSize = 1;
            while (longest / (load.inSampleSize * 2) >= edge) load.inSampleSize *= 2;
            Bitmap bitmap = BitmapFactory.decodeByteArray(image, 0, image.length, load);
            if (bitmap == null) throw new IOException("To nie jest obraz.");
            int w = bitmap.getWidth();
            int h = bitmap.getHeight();
            float scale = Math.min(1f, (float) edge / Math.max(w, h));
            Bitmap sized = upright(scale < 1f ? Bitmap.createScaledBitmap(bitmap, Math.round(w * scale), Math.round(h * scale), true) : bitmap, orientation);
            for (int quality : new int[] { 88, 78, 68, 55 }) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                sized.compress(Bitmap.CompressFormat.JPEG, quality, out);
                if (out.size() <= max) return out.toByteArray();
            }
        }
        throw new IOException("Obraz nie mieści się w MMS.");
    }

    /** Wie herum das Bild gehört (EXIF) — ohne Angabe: wie es ist. */
    private static int orientationOf(byte[] image) {
        try {
            return new ExifInterface(new ByteArrayInputStream(image)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        } catch (IOException | RuntimeException e) {
            return ExifInterface.ORIENTATION_NORMAL;
        }
    }

    /** Das Bild so gedreht (und gespiegelt), wie EXIF es verlangt. */
    private static Bitmap upright(Bitmap bitmap, int orientation) {
        Matrix m = new Matrix();
        switch (orientation) {
            case ExifInterface.ORIENTATION_ROTATE_90: m.postRotate(90); break;
            case ExifInterface.ORIENTATION_ROTATE_180: m.postRotate(180); break;
            case ExifInterface.ORIENTATION_ROTATE_270: m.postRotate(270); break;
            case ExifInterface.ORIENTATION_FLIP_HORIZONTAL: m.postScale(-1, 1); break;
            case ExifInterface.ORIENTATION_FLIP_VERTICAL: m.postScale(1, -1); break;
            case ExifInterface.ORIENTATION_TRANSPOSE: m.postRotate(90); m.postScale(-1, 1); break;
            case ExifInterface.ORIENTATION_TRANSVERSE: m.postRotate(270); m.postScale(-1, 1); break;
            default: return bitmap;
        }
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(), m, true);
    }

    /* -- Was das Telefon zurückmeldet ------------------------------------------------------------- */

    /** Gesendet (jedes Stück einer SMS), MMS gesendet, MMS geladen. */
    public static final class Result extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();
            Uri row = intent.getData();
            if (action == null) return;
            Context app = context.getApplicationContext();
            /* Erst das Ergebnis, dann goAsync — danach gibt der Empfänger es nicht mehr heraus. */
            final int code = getResultCode();
            PendingResult pending = goAsync();
            new Thread(() -> {
                try {
                    switch (action) {
                        case ACTION_SMS_SENT: smsSent(app, row, code == Activity.RESULT_OK, intent.getIntExtra("errorCode", code), code); break;
                        case ACTION_SMS_DELIVERED: smsDelivered(app, row, intent); break;
                        case ACTION_MMS_SENT: mmsSent(app, row, code == Activity.RESULT_OK, intent); break;
                        case ACTION_MMS_DOWNLOADED: MmsReceiver.downloaded(app, intent, code == Activity.RESULT_OK); break;
                        default: break;
                    }
                } catch (RuntimeException e) {
                    Log.w(TAG, "sms result failed", e);
                } finally {
                    pending.finish();
                }
            }).start();
        }

        /** Was der Bericht sagt, steht in seiner PDU (TP-Status); ohne sie gilt der Bericht als zugestellt. */
        private static void smsDelivered(Context context, Uri row, Intent intent) {
            if (row == null) return;
            byte[] pdu = intent.getByteArrayExtra("pdu");
            int status = 0;
            if (pdu != null) {
                android.telephony.SmsMessage report = android.telephony.SmsMessage.createFromPdu(pdu, intent.getStringExtra("format"));
                if (report != null) status = report.getStatus();
            }
            SmsBatches.delivered(context, row, intent.getIntExtra("part", 0), status);
        }

        private static void smsSent(Context context, Uri row, boolean ok, int error, int code) {
            if (row == null) return;
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            int parts = prefs.getInt(row + "#parts", 1);
            int done;
            boolean failed;
            synchronized (SmsSender.class) {
                done = prefs.getInt(row + "#ok", 0) + 1;
                failed = prefs.getBoolean(row + "#failed", false) || !ok;
                SharedPreferences.Editor edit = prefs.edit().putInt(row + "#ok", done).putBoolean(row + "#failed", failed);
                /* Das erste Stück, das scheiterte, sagt warum — das letzte kann gelungen sein. */
                if (!ok && !prefs.contains(row + "#code")) edit.putInt(row + "#code", code);
                edit.apply();
            }
            if (done < parts) return;
            int why = prefs.getInt(row + "#code", code);
            SmsStore.smsResult(context, row, !failed, error);
            forget(context, row);
            long thread = SmsStore.threadOf(context, row);
            /* Eine aus einer Wysyłka wird dort noch einmal versucht und am Ende gemeldet, nicht jede für sich. */
            boolean batch = SmsBatches.result(context, row, !failed, why);
            if (failed && !batch) SmsNotices.failed(context, thread);
            PhonePlugin.changed(thread);
            PhoneWork.archiveSoon(context);
        }

        private static void mmsSent(Context context, Uri row, boolean ok, Intent intent) {
            String path = intent.getStringExtra("file");
            if (path != null) {
                //noinspection ResultOfMethodCallIgnored
                new File(path).delete();
            }
            if (row == null) return;
            String messageId = null;
            byte[] conf = intent.getByteArrayExtra(SmsManager.EXTRA_MMS_DATA);
            if (ok && conf != null) {
                try {
                    MmsPdu.Message m = MmsPdu.parse(conf);
                    messageId = m.messageId;
                    if (m.responseStatus != 0 && m.responseStatus != 0x80) ok = false;
                } catch (RuntimeException ignored) {
                    // Ohne Bestätigung gilt das Ergebnis des Telefons.
                }
            }
            SmsStore.mmsResult(context, row, ok, messageId);
            long thread = SmsStore.threadOf(context, row);
            if (!ok) SmsNotices.failed(context, thread);
            PhonePlugin.changed(thread);
            PhoneWork.archiveSoon(context);
        }
    }
}
