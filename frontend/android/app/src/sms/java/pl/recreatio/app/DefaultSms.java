package pl.recreatio.app;

import android.app.AppOpsManager;
import android.app.role.RoleManager;
import android.content.Context;
import android.os.Build;
import android.os.Process;
import android.provider.Telephony;

/**
 * IST DAS DIE SMS-APP DES TELEFONS? (2026-12-26) — eine Antwort für alle: die Seite, die Wysyłka, der Speicher.
 *
 * <p>Vorher fragte jeder anders, und die Antworten widersprachen sich: {@code getDefaultSmsPackage} gibt einer App, die nach
 * SICH SELBST fragt, {@code null}, sobald ihr eine einzige der SMS-Freigaben (App-Ops) fehlt — obwohl sie die Rolle hat und
 * senden darf. Die Wysyłka wartete dann für immer. Es zählt die Rolle; das alte Fragen bleibt für Telefone ohne Rollen.</p>
 */
final class DefaultSms {

    private DefaultSms() {
    }

    static boolean is(Context context) {
        if (Build.VERSION.SDK_INT >= 29) {
            try {
                RoleManager roles = context.getSystemService(RoleManager.class);
                if (roles != null && roles.isRoleAvailable(RoleManager.ROLE_SMS) && roles.isRoleHeld(RoleManager.ROLE_SMS)) return true;
            } catch (RuntimeException ignored) {
                // dann auf die alte Art
            }
        }
        try {
            return context.getPackageName().equals(Telephony.Sms.getDefaultSmsPackage(context));
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** Darf sie in den Speicher der SMS schreiben? Genau das prüft das Telefon beim Schreiben — ohne das gibt es kein Buch über jede. */
    static boolean mayWrite(Context context) {
        if (is(context)) return true;
        if (Build.VERSION.SDK_INT < 29) return false;
        try {
            AppOpsManager ops = context.getSystemService(AppOpsManager.class);
            return ops != null && ops.unsafeCheckOpNoThrow("android:write_sms", Process.myUid(), context.getPackageName()) == AppOpsManager.MODE_ALLOWED;
        } catch (RuntimeException e) {
            return false;
        }
    }
}
