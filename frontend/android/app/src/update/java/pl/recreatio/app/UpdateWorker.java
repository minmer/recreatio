package pl.recreatio.app;

import android.content.Context;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import java.io.IOException;

/** Zweimal am Tag, nur mit Netz und genug Akku: gibt es eine neue Fassung ({@link Updates})? Geladen wird hier nichts. */
public class UpdateWorker extends Worker {

    public UpdateWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        try {
            Updates.Found found = Updates.check(context);
            if (found == null) return Result.success();
            /* Ist die App gerade vorn, sagt es die Seite — nicht noch eine Meldung darüber. */
            if (MainActivity.inFront) UpdatePlugin.changed();
            else Updates.tell(context, found);
        } catch (IOException e) {
            /* Kein Netz, oder der Ort antwortet nicht: beim nächsten Mal. */
            Log.i(Updates.TAG, "update check: " + e.getMessage());
        }
        return Result.success();
    }
}
