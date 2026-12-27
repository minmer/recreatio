package pl.recreatio.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Was Android zum Einspielen sagt ({@link UpdateActivity#STATUS}) — und dass die neue Fassung da ist. */
public class UpdateReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            Updates.replaced(context.getApplicationContext());
        } else if (UpdateActivity.STATUS.equals(intent.getAction())) {
            UpdateActivity.said(intent);
        }
    }
}
