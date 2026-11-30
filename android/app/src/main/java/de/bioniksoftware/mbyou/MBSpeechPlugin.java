package de.bioniksoftware.mbyou;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * MBSpeech – Bionik-Software · Michael Benter
 *  • Zugriff auf ALLE installierten TTS-Engines (Google, Samsung, MB Speaker …), Stimmen, Tempo, Tonhöhe, Lautstärke
 *  • lückenlose Sprachwarteschlange mit Ereignissen (start / range / done) für exaktes Umblättern
 *  • große Dateien stückweise in den Cache schreiben, dann „Speichern unter“ (Ordner + Name wählbar) oder Teilen
 */
@CapacitorPlugin(name = "MBSpeech")
public class MBSpeechPlugin extends Plugin implements TextToSpeech.OnInitListener {
    private TextToSpeech tts;
    private boolean ready = false;
    private String engine = null;
    private PluginCall initCall = null;
    private final List<Runnable> queue = new ArrayList<>();
    private final Map<String, PluginCall> pending = new ConcurrentHashMap<>();
    private String lastVoice = null;

    @Override
    public void load() { init(null); }

    private void init(String eng) {
        if (tts != null) { try { tts.stop(); tts.shutdown(); } catch (Exception ignored) {} }
        ready = false; engine = eng; lastVoice = null;
        tts = (eng == null || eng.isEmpty()) ? new TextToSpeech(getContext(), this) : new TextToSpeech(getContext(), this, eng);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { emit("start", id, -1, -1); }
            @Override public void onDone(String id) { emit("done", id, -1, -1); PluginCall c = pending.remove(id); if (c != null) c.resolve(); }
            @Override public void onError(String id) { emit("error", id, -1, -1); PluginCall c = pending.remove(id); if (c != null) { JSObject r = new JSObject(); r.put("error", true); c.resolve(r); } }
            @Override public void onStop(String id, boolean interrupted) { emit("stop", id, -1, -1); PluginCall c = pending.remove(id); if (c != null) { JSObject r = new JSObject(); r.put("stopped", true); c.resolve(r); } }
            @Override public void onRangeStart(String id, int start, int end, int frame) { emit("range", id, start, end); }
        });
    }

    private void emit(String type, String id, int start, int end) {
        JSObject o = new JSObject(); o.put("type", type); o.put("id", id); if (start >= 0) { o.put("start", start); o.put("end", end); }
        notifyListeners("tts", o);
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
        if (e != null && e.equals(current()) && ready) { JSObject r = new JSObject(); r.put("ok", true); r.put("engine", e); call.resolve(r); return; }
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
                    o.put("quality", v.getQuality()); o.put("latency", v.getLatency()); o.put("network", v.isNetworkConnectionRequired()); arr.put(o);
                }
            } catch (Exception ignored) {}
            JSObject r = new JSObject(); r.put("voices", arr); call.resolve(r);
        });
    }

    private void applyVoice(String voice, float rate, float pitch, String lang) {
        if (voice != null && !voice.isEmpty()) {
            if (!voice.equals(lastVoice)) {
                try { for (Voice v : tts.getVoices()) if (v.getName().equals(voice)) { tts.setVoice(v); lastVoice = voice; break; } } catch (Exception ignored) {}
            }
        } else if (lastVoice == null || !lastVoice.isEmpty()) { tts.setLanguage(Locale.forLanguageTag(lang)); lastVoice = ""; }
        tts.setSpeechRate(rate); tts.setPitch(pitch);
    }

    private void speakText(String text, String id, boolean flush, float volume) {
        Bundle params = new Bundle(); params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume);
        int max = TextToSpeech.getMaxSpeechInputLength() - 10;
        if (text.length() <= max) { tts.speak(text, flush ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, params, id); return; }
        List<String> parts = new ArrayList<>(); StringBuilder cur = new StringBuilder();
        for (String s : text.split("(?<=[.!?…])\\s+")) { if (cur.length() + s.length() > max) { parts.add(cur.toString()); cur.setLength(0); } cur.append(s).append(' '); }
        if (cur.length() > 0) parts.add(cur.toString());
        for (int i = 0; i < parts.size(); i++) tts.speak(parts.get(i), (flush && i == 0) ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, params, i == parts.size() - 1 ? id : id + "_" + i);
    }

    /** Einzelner Satz, Promise endet nach dem Sprechen (z. B. Stimme testen). */
    @PluginMethod
    public void speak(PluginCall call) {
        final String text = call.getString("text", "");
        whenReady(() -> {
            if (!ready) { call.reject("Sprachausgabe nicht verfügbar"); return; }
            applyVoice(call.getString("voice", ""), call.getFloat("rate", 1f), call.getFloat("pitch", 1f), call.getString("lang", "de-DE"));
            String id = UUID.randomUUID().toString(); pending.put(id, call);
            speakText(text, id, true, call.getFloat("volume", 1f));
        });
    }

    /** Lückenlose Warteschlange: kehrt sofort zurück; Fortschritt kommt über das Ereignis „tts“. */
    @PluginMethod
    public void enqueue(PluginCall call) {
        final String text = call.getString("text", ""); final String id = call.getString("id", UUID.randomUUID().toString());
        final boolean flush = call.getBoolean("flush", false);
        whenReady(() -> {
            if (!ready) { call.reject("Sprachausgabe nicht verfügbar"); return; }
            applyVoice(call.getString("voice", ""), call.getFloat("rate", 1f), call.getFloat("pitch", 1f), call.getString("lang", "de-DE"));
            speakText(text, id, flush, call.getFloat("volume", 1f));
            JSObject r = new JSObject(); r.put("id", id); call.resolve(r);
        });
    }

    @PluginMethod
    public void silence(PluginCall call) {
        final int ms = call.getInt("ms", 300); final String id = call.getString("id", UUID.randomUUID().toString());
        whenReady(() -> { tts.playSilentUtterance(ms, TextToSpeech.QUEUE_ADD, id); JSObject r = new JSObject(); r.put("id", id); call.resolve(r); });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) tts.stop();
        for (String k : new ArrayList<>(pending.keySet())) { PluginCall c = pending.remove(k); if (c != null) { JSObject r = new JSObject(); r.put("stopped", true); c.resolve(r); } }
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

    /* ---------------- Dateien ---------------- */
    private File cacheFile(String path) { File dir = new File(getContext().getCacheDir(), "export"); if (!dir.exists()) dir.mkdirs(); return new File(dir, new File(path).getName()); }

    /** Base64-Stück an eine Cache-Datei anhängen (append=false beginnt neu). */
    @PluginMethod
    public void writeChunk(PluginCall call) {
        String path = call.getString("path", "export.bin"); String data = call.getString("data", ""); boolean append = call.getBoolean("append", false);
        try (FileOutputStream os = new FileOutputStream(cacheFile(path), append)) {
            byte[] b = Base64.decode(data, Base64.DEFAULT); os.write(b);
            JSObject r = new JSObject(); r.put("bytes", b.length); r.put("size", cacheFile(path).length()); call.resolve(r);
        } catch (Exception e) { call.reject("Schreiben fehlgeschlagen: " + e.getMessage()); }
    }

    /** „Speichern unter“-Dialog. Nur Name/Pfad werden übergeben – die Daten liegen bereits im Cache. */
    @PluginMethod
    public void saveAs(PluginCall call) {
        String name = call.getString("name", "MB_You_Datei"); String mime = call.getString("mime", "application/octet-stream");
        if (!cacheFile(call.getString("path", name)).exists()) { call.reject("Exportdatei fehlt"); return; }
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
        Uri uri = result.getData().getData(); File src = cacheFile(call.getString("path", call.getString("name", "")));
        long total = 0;
        try (InputStream in = new FileInputStream(src); OutputStream os = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            byte[] buf = new byte[65536]; int n; while ((n = in.read(buf)) > 0) { os.write(buf, 0, n); total += n; } os.flush();
        } catch (Exception e) { call.reject("Speichern fehlgeschlagen: " + e.getMessage()); return; }
        String shown = call.getString("name", "");
        try (Cursor c = getContext().getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) shown = c.getString(0);
        } catch (Exception ignored) {}
        src.delete();
        JSObject r = new JSObject(); r.put("uri", uri.toString()); r.put("name", shown); r.put("bytes", total); call.resolve(r);
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        try {
            File f = cacheFile(call.getString("path", "")); String mime = call.getString("mime", "*/*");
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_SEND); i.setType(mime); i.putExtra(Intent.EXTRA_STREAM, uri); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(i, "Teilen oder speichern"); chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser); call.resolve();
        } catch (Exception e) { call.reject("Teilen fehlgeschlagen: " + e.getMessage()); }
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
