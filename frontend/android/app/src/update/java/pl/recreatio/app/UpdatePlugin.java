package pl.recreatio.app;

import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Für die Seite ({@code core/appUpdate.ts}):
 *
 * <code>
 *   state({lang, check})   diese Fassung und die neuere, falls es eine gibt; check:
 *                          "stale" sieht nach, wenn es drei Stunden her ist, "now" gleich
 *   start()                das Fenster öffnen, das lädt und einspielt ({@link UpdateActivity})
 *   changed                im Hintergrund wurde eine gefunden, während die App vorn ist
 * </code>
 *
 * Nur in den Ausgaben mit eigenem Weg — in der für Google Play fehlt der Baustein, und die Seite zeigt nichts davon.
 */
@CapacitorPlugin(name = "AppUpdate")
public class UpdatePlugin extends Plugin {

    private static final ExecutorService WORK = Executors.newSingleThreadExecutor();
    private static volatile UpdatePlugin here;

    @Override
    public void load() {
        here = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (here == this) here = null;
    }

    static void changed() {
        UpdatePlugin plugin = here;
        if (plugin != null) plugin.notifyListeners("changed", new JSObject());
    }

    @PluginMethod
    public void state(PluginCall call) {
        Context context = getContext().getApplicationContext();
        String lang = call.getString("lang", "");
        if (lang != null && !lang.isEmpty()) Updates.prefs(context).edit().putString("lang", lang).apply();
        String check = call.getString("check", "");
        WORK.execute(() -> {
            boolean reached = true;
            if ("now".equals(check) || ("stale".equals(check) && Updates.stale(context))) {
                try {
                    Updates.check(context);
                } catch (IOException e) {
                    reached = false;
                }
            }
            Updates.Found found = Updates.available(context);
            JSObject out = new JSObject();
            out.put("versionName", BuildConfig.VERSION_NAME);
            out.put("versionCode", BuildConfig.VERSION_CODE);
            out.put("checkedAt", Updates.checkedAt(context));
            out.put("reached", reached);
            if (found != null) {
                JSObject next = new JSObject();
                next.put("versionName", found.name);
                next.put("versionCode", found.code);
                next.put("size", found.size);
                out.put("next", next);
            }
            call.resolve(out);
        });
    }

    @PluginMethod
    public void start(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            getActivity().startActivity(Updates.intent(getActivity()));
            call.resolve();
        });
    }
}
