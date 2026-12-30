package de.bioniksoftware.mbyou;

import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MBSpeechPlugin.class);
        registerPlugin(MBVoicePlugin.class);
        super.onCreate(savedInstanceState);
        // Splash-Jingle & Musik ohne vorheriges Antippen erlauben
        WebSettings ws = getBridge().getWebView().getSettings();
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setTextZoom(100);
    }
}
