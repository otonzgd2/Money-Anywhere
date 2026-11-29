package local.maqat05.ime;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.inputmethodservice.InputMethodService;
import android.util.Base64;
import android.view.inputmethod.InputConnection;
import java.nio.charset.StandardCharsets;

public final class InputService extends InputMethodService {
    private final BroadcastReceiver textReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            InputConnection input = getCurrentInputConnection();
            String value = intent.getStringExtra("utf8");
            if (input != null && value != null) {
                boolean accepted = input.commitText(
                        new String(Base64.decode(value, Base64.DEFAULT), StandardCharsets.UTF_8), 1);
                setResultCode(accepted ? 1 : -1);
            }
        }
    };

    @Override public void onCreate() {
        super.onCreate();
        registerReceiver(textReceiver, new IntentFilter("local.maqat05.TYPE"), RECEIVER_EXPORTED);
    }

    @Override public void onDestroy() {
        unregisterReceiver(textReceiver);
        super.onDestroy();
    }
}
