package de.bioniksoftware.mbyou;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import java.io.OutputStream;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * MBSpeech – Zugriff auf ALLE installierten Android-TTS-Engines (Google, Samsung, MB Speaker, …),
 * deren Stimmen, Tempo und Tonhöhe. Bionik-Software · Michael Benter
 */
@CapacitorPlugin(name = "MBSpeech")
public class MBSpeechPlugin extends Plugin implements TextToSpeech.OnInitListener {
    private TextToSpeech tts;
    private boolean ready = false;
    private String engine = null;
    private PluginCall initCall = null;
    private final List<Runnable> queue = new ArrayList<>();
    private final Map<String, PluginCall> pending = new ConcurrentHashMap<>();

    @Override
    public void load() { init(null); }

    private void init(String eng) {
        if (tts != null) { try { tts.stop(); tts.shutdown(); } catch (Exception ignored) {} }
        ready = false; engine = eng;
        tts = (eng == null || eng.isEmpty()) ? new TextToSpeech(getContext(), this) : new TextToSpeech(getContext(), this, eng);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) { PluginCall c = pending.remove(id); if (c != null) c.resolve(); }
            @Override public void onError(String id) { PluginCall c = pending.remove(id); if (c != null) c.resolve(new JSObject().put("error", true)); }
            @Override public void onStop(String id, boolean interrupted) { PluginCall c = pending.remove(id); if (c != null) c.resolve(new JSObject().put("stopped", true)); }
        });
    }

    @Override
    public void onInit(int status) {
        ready = status == TextToSpeech.SUCCESS;
        if (ready) { try { tts.setLanguage(Locale.GERMANY); } catch (Exception ignored) {} }
        if (initCall != null) { JSObject r = new JSObject(); r.put("ok", ready); r.put("engine", current()); initCall.resolve(r); initCall = null; }
        List<Runnable> q = new ArrayList<>(queue); queue.clear(); for (Runnable r : q) r.run();
    }

    private String current() { try { return engine != null ? engine : tts.getDefaultEngine(); } catch (Exception e) { return null; } }
    private void whenReady(Runnable r) { if (ready) r.run(); else queue.add(r); }

    @PluginMethod
    public void getEngines(PluginCall call) {
        whenReady(() -> {
            JSArray arr = new JSArray();
            for (TextToSpeech.EngineInfo e : tts.getEngines()) { JSObject o = new JSObject(); o.put("name", e.name); o.put("label", e.label); arr.put(o); }
            JSObject r = new JSObject(); r.put("engines", arr); r.put("current", current()); r.put("default", tts.getDefaultEngine());
            call.resolve(r);
        });
    }

    @PluginMethod
    public void setEngine(PluginCall call) {
        String e = call.getString("engine", null);
        if (e != null && e.equals(current()) && ready) { call.resolve(new JSObject().put("ok", true).put("engine", e)); return; }
        initCall = call; init(e);
    }

    @PluginMethod
    public void getVoices(PluginCall call) {
        whenReady(() -> {
            JSArray arr = new JSArray();
            try {
                Set<Voice> vs = tts.getVoices();
                if (vs != null) for (Voice v : vs) {
                    if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                    JSObject o = new JSObject(); o.put("name", v.getName()); o.put("locale", v.getLocale().toLanguageTag());
                    o.put("quality", v.getQuality()); o.put("network", v.isNetworkConnectionRequired()); arr.put(o);
                }
            } catch (Exception ignored) {}
            JSObject r = new JSObject(); r.put("voices", arr); call.resolve(r);
        });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        final String text = call.getString("text", "");
        final String voice = call.getString("voice", "");
        final float rate = call.getFloat("rate", 1f);
        final float pitch = call.getFloat("pitch", 1f);
        final String lang = call.getString("lang", "de-DE");
        whenReady(() -> {
            if (!ready) { call.reject("Sprachausgabe nicht verfügbar"); return; }
            boolean set = false;
            if (voice != null && !voice.isEmpty()) {
                try { for (Voice v : tts.getVoices()) if (v.getName().equals(voice)) { tts.setVoice(v); set = true; break; } } catch (Exception ignored) {}
            }
            if (!set) tts.setLanguage(Locale.forLanguageTag(lang));
            tts.setSpeechRate(rate); tts.setPitch(pitch);
            String id = UUID.randomUUID().toString();
            pending.put(id, call);
            Bundle params = new Bundle();
            int max = TextToSpeech.getMaxSpeechInputLength() - 10;
            if (text.length() <= max) { tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, id); return; }
            // lange Absätze in Sätze teilen; nur das letzte Stück meldet „fertig“
            List<String> parts = new ArrayList<>(); StringBuilder cur = new StringBuilder();
            for (String s : text.split("(?<=[.!?…])\\s+")) { if (cur.length() + s.length() > max) { parts.add(cur.toString()); cur.setLength(0); } cur.append(s).append(' '); }
            if (cur.length() > 0) parts.add(cur.toString());
            for (int i = 0; i < parts.size(); i++) {
                String pid = i == parts.size() - 1 ? id : id + "_" + i;
                tts.speak(parts.get(i), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, params, pid);
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) tts.stop();
        for (String k : new ArrayList<>(pending.keySet())) { PluginCall c = pending.remove(k); if (c != null) c.resolve(new JSObject().put("stopped", true)); }
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        try { Intent i = new Intent("com.android.settings.TTS_SETTINGS"); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getContext().startActivity(i); call.resolve(); }
        catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void installData(PluginCall call) {
        try { Intent i = new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); if (engine != null) i.setPackage(engine); getContext().startActivity(i); call.resolve(); }
        catch (Exception e) { call.reject(e.getMessage()); }
    }

    /** „Speichern unter“: Android-Dateidialog, Nutzer wählt Ordner und Dateinamen. */
    @PluginMethod
    public void saveAs(PluginCall call) {
        String name = call.getString("name", "MB_You_Datei");
        String mime = call.getString("mime", "application/octet-stream");
        if (call.getString("data") == null) { call.reject("Keine Daten"); return; }
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE); i.setType(mime); i.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, i, "saveAsResult");
    }

    @ActivityCallback
    private void saveAsResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject r = new JSObject(); r.put("cancelled", true); call.resolve(r); return;
        }
        Uri uri = result.getData().getData();
        try (OutputStream os = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            os.write(Base64.decode(call.getString("data"), Base64.DEFAULT));
            os.flush();
        } catch (Exception e) { call.reject("Speichern fehlgeschlagen: " + e.getMessage()); return; }
        String shown = call.getString("name", "");
        try (Cursor c = getContext().getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) shown = c.getString(0);
        } catch (Exception ignored) {}
        JSObject r = new JSObject(); r.put("uri", uri.toString()); r.put("name", shown); call.resolve(r);
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        final boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() { if (tts != null) tts.shutdown(); }
}
