package de.bioniksoftware.mbyou;

import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MBSpeechPlugin.class);
        registerPlugin(MBVoicePlugin.class);
        registerPlugin(MBLlmPlugin.class);
        super.onCreate(savedInstanceState);
        // Splash-Jingle & Musik ohne vorheriges Antippen erlauben
        WebSettings ws = getBridge().getWebView().getSettings();
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setTextZoom(100);
        // Beendet Android den Anzeige-Prozess (z. B. Speichermangel), baut sich die Oberfläche neu auf statt die App zu schließen
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) { runOnUiThread(MainActivity.this::recreate); return true; }
        });
    }
}
