package io.github.marcostavar24633_cyber.unique.studio;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

public final class StudioActivity extends Activity {
    private static final String START = "https://marcostavar24633-cyber.github.io/unique-design-studio/studio/";

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Custom Tabs share the browser profile and its existing studio projects.
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(START));
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", null);
        extras.putInt("android.support.customtabs.extra.TOOLBAR_COLOR", 0xff111827);
        open.putExtras(extras);
        try {
            startActivity(open);
        } catch (ActivityNotFoundException missingBrowser) {
            Toast.makeText(this, "Установите браузер для запуска студии", Toast.LENGTH_LONG).show();
        } finally {
            finish();
        }
    }
}
