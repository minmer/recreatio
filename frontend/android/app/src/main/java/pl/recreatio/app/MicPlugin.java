package pl.recreatio.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.media.AudioRecordingConfiguration;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.WindowManager;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.List;

/**
 * 2026-12-26 — WAS DIE SEITE ÜBER DAS MIKROFON NICHT WEISS ({@code core/mic.ts}).
 *
 * Aufgenommen wird weiter in der WebView (getUserMedia). Hier steht nur, was Android ihr verschweigt:
 *
 * <code>
 *   status()          granted   darf die App aufnehmen?
 *                     silenced  Android liefert gerade nur Stille: das Mikrofon ist in den Schnelleinstellungen
 *                               aus, oder ein Anruf / eine andere App hat es
 *   keepOn(on)        der Bildschirm bleibt an, solange aufgenommen wird — ginge er aus, bekäme die App
 *                     (ohne Dienst im Vordergrund) nur noch Stille
 *   openSettings()    die Einstellungen der App: nach zwei Absagen fragt Android von selbst nie wieder
 * </code>
 */
@CapacitorPlugin(name = "Mic")
public class MicPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        Context context = getContext();
        boolean granted = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        AudioManager audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        boolean silenced = false;
        if (audio != null) {
            silenced = audio.isMicrophoneMute();
            /* Fremde Aufnahmen stehen hier nur, wenn sie laufen; stummgeschaltet meldet Android ab 10 auch die eigene. */
            if (!silenced && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                List<AudioRecordingConfiguration> running = audio.getActiveRecordingConfigurations();
                for (AudioRecordingConfiguration one : running) {
                    if (one.isClientSilenced()) silenced = true;
                }
            }
        }
        JSObject out = new JSObject();
        out.put("granted", granted);
        out.put("silenced", silenced);
        call.resolve(out);
    }

    @PluginMethod
    public void keepOn(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }
}
