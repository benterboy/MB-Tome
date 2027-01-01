package de.bioniksoftware.mbyou;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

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
@CapacitorPlugin(name = "MBSpeech", permissions = @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "mic"))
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

    /* ---------------- Eigener Speicherort ---------------- */
    private android.content.SharedPreferences places() { return getContext().getSharedPreferences("mbyou_orte", Activity.MODE_PRIVATE); }
    private static String slot(boolean ton) { return ton ? "ton" : "datei"; }
    /** Lesbarer Name des gewählten Ordners, z. B. „Interner Speicher › Musik › Hörbücher“. */
    private String folderName(Uri tree) {
        try {
            String id = android.provider.DocumentsContract.getTreeDocumentId(tree); int k = id.indexOf(':');
            if ("com.android.externalstorage.documents".equals(tree.getAuthority()) && k >= 0) { String p = id.substring(k + 1).replace("/", " › "); return ("primary".equals(id.substring(0, k)) ? "Interner Speicher" : "SD-Karte") + (p.isEmpty() ? "" : " › " + p); }
            try (Cursor c = getContext().getContentResolver().query(android.provider.DocumentsContract.buildDocumentUriUsingTree(tree, id), new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst()) return c.getString(0); }
        } catch (Exception ignored) {}
        return "Eigener Ordner";
    }
    /** Gewählter Ordner, sofern Android den Zugriff noch erlaubt und er noch da ist; sonst null. */
    private Uri folder(boolean ton) {
        String s = places().getString(slot(ton), null); if (s == null) return null; Uri t = Uri.parse(s);
        for (android.content.UriPermission p : getContext().getContentResolver().getPersistedUriPermissions()) if (p.getUri().equals(t) && p.isWritePermission()) {
            try (Cursor c = getContext().getContentResolver().query(android.provider.DocumentsContract.buildDocumentUriUsingTree(t, android.provider.DocumentsContract.getTreeDocumentId(t)), new String[]{android.provider.DocumentsContract.Document.COLUMN_DOCUMENT_ID}, null, null, null)) { if (c != null && c.moveToFirst()) return t; } catch (Exception ignored) {}
        }
        return null;
    }
    @PluginMethod
    public void folders(PluginCall call) {
        JSObject r = new JSObject();
        for (boolean ton : new boolean[]{true, false}) { String s = places().getString(slot(ton), null); JSObject o = new JSObject(); o.put("own", s != null); o.put("name", s == null ? (ton ? "Musik" : "Downloads") + " › MB You" : folderName(Uri.parse(s))); o.put("ok", s == null || folder(ton) != null); r.put(slot(ton), o); }
        call.resolve(r);
    }
    @PluginMethod
    public void pickFolder(PluginCall call) {
        try {
            boolean ton = "ton".equals(call.getString("slot")); Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
            Uri cur = folder(ton); // Auswahl im bisherigen Ordner öffnen, sonst in Musik bzw. Dokumente
            if (Build.VERSION.SDK_INT >= 26) i.putExtra(android.provider.DocumentsContract.EXTRA_INITIAL_URI, cur != null ? android.provider.DocumentsContract.buildDocumentUriUsingTree(cur, android.provider.DocumentsContract.getTreeDocumentId(cur)) : android.provider.DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", ton ? "primary:Music" : "primary:Documents"));
            startActivityForResult(call, i, "pickFolderResult");
        }
        catch (Exception e) { call.reject("Die Ordnerauswahl lässt sich auf diesem Handy nicht öffnen."); }
    }
    @ActivityCallback
    private void pickFolderResult(PluginCall call, ActivityResult result) {
        if (call == null) return; Uri t = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (t == null) { JSObject r = new JSObject(); r.put("cancelled", true); call.resolve(r); return; }
        try {
            getContext().getContentResolver().takePersistableUriPermission(t, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            setPlace("ton".equals(call.getString("slot")), t.toString()); JSObject r = new JSObject(); r.put("name", folderName(t)); call.resolve(r);
        } catch (Exception e) { call.reject("Dieser Ordner lässt sich nicht dauerhaft verwenden. Bitte einen anderen wählen."); }
    }
    @PluginMethod
    public void resetFolder(PluginCall call) { setPlace("ton".equals(call.getString("slot")), null); call.resolve(); }
    private void setPlace(boolean ton, String uri) {
        String old = places().getString(slot(ton), null), other = places().getString(slot(!ton), null);
        android.content.SharedPreferences.Editor e = places().edit(); if (uri == null) e.remove(slot(ton)); else e.putString(slot(ton), uri); e.commit();
        if (old != null && !old.equals(uri) && !old.equals(other)) try { getContext().getContentResolver().releasePersistableUriPermission(Uri.parse(old), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception ignored) {}
    }
    /** In den selbst gewählten Ordner schreiben. Liefert das Ergebnis oder null, wenn keiner gewählt ist. */
    private JSObject saveToFolder(File src, String name, String mime, boolean ton) throws Exception {
        Uri tree = folder(ton); if (tree == null) return null; android.content.ContentResolver cr = getContext().getContentResolver(); long total = 0;
        Uri doc = android.provider.DocumentsContract.createDocument(cr, android.provider.DocumentsContract.buildDocumentUriUsingTree(tree, android.provider.DocumentsContract.getTreeDocumentId(tree)), mime, name);
        if (doc == null) throw new Exception("Ordner nicht beschreibbar");
        try (InputStream in = new FileInputStream(src); OutputStream os = cr.openOutputStream(doc, "w")) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) { os.write(b, 0, n); total += n; } os.flush(); }
        catch (Exception e) { try { android.provider.DocumentsContract.deleteDocument(cr, doc); } catch (Exception ignored) {} throw e; }
        String shown = name; try (Cursor c = cr.query(doc, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst()) shown = c.getString(0); } catch (Exception ignored) {}
        JSObject r = new JSObject(); r.put("uri", doc.toString()); r.put("name", shown); r.put("bytes", total); r.put("folder", folderName(tree)); return r;
    }

    /** Ohne Nachfrage speichern: in den gewählten Ordner, sonst Ton unter Musik › MB You, alles andere unter Downloads › MB You. Geht auch bei ausgeschaltetem Bildschirm. */
    @PluginMethod
    public void saveDirect(PluginCall call) {
        final String name = new File(call.getString("name", "MB_You_Datei")).getName(), mime = call.getString("mime", "application/octet-stream"); final File src = cacheFile(call.getString("path", name));
        final boolean keep = Boolean.TRUE.equals(call.getBoolean("keep", false)), ton = mime.startsWith("audio/");
        new Thread(() -> {
            Uri uri = null; android.content.ContentResolver cr = getContext().getContentResolver();
            try {
                if (!src.exists()) throw new Exception("Datei fehlt"); long total = 0; boolean lost = false;
                try { JSObject own = saveToFolder(src, name, mime, ton); if (own != null) { if (!keep) src.delete(); call.resolve(own); return; } lost = places().contains(slot(ton)); }
                catch (Exception e) { lost = true; } // Ordner weg oder voll: lieber im Standardordner sichern als verlieren
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues v = new android.content.ContentValues(); v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name); v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, (ton ? android.os.Environment.DIRECTORY_MUSIC : android.os.Environment.DIRECTORY_DOWNLOADS) + "/MB You"); v.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1);
                    uri = cr.insert(ton ? android.provider.MediaStore.Audio.Media.EXTERNAL_CONTENT_URI : android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); if (uri == null) throw new Exception("kein Speicherplatz zugewiesen");
                } else { File d = new File(getContext().getExternalFilesDir(ton ? android.os.Environment.DIRECTORY_MUSIC : android.os.Environment.DIRECTORY_DOWNLOADS), "MB You"); d.mkdirs(); uri = Uri.fromFile(new File(d, name)); }
                try (InputStream in = new FileInputStream(src); OutputStream os = Build.VERSION.SDK_INT >= 29 ? cr.openOutputStream(uri, "w") : new FileOutputStream(uri.getPath())) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) { os.write(b, 0, n); total += n; } os.flush(); }
                String shown = name;
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues v = new android.content.ContentValues(); v.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0); cr.update(uri, v, null, null);
                    try (Cursor c = cr.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst()) shown = c.getString(0); } catch (Exception ignored) {}
                }
                if (!keep) src.delete();
                JSObject r = new JSObject(); r.put("uri", uri.toString()); r.put("name", shown); r.put("bytes", total); r.put("lost", lost); r.put("folder", (ton ? "Musik" : "Downloads") + " › MB You"); call.resolve(r);
            } catch (Exception e) { if (uri != null && Build.VERSION.SDK_INT >= 29) try { cr.delete(uri, null, null); } catch (Exception ignored) {} call.reject("Speichern fehlgeschlagen: " + e.getMessage()); }
        }).start();
    }

    /** Gespeicherte Datei öffnen oder teilen. */
    @PluginMethod
    public void openSaved(PluginCall call) {
        try {
            Uri uri = Uri.parse(call.getString("uri", "")); String mime = call.getString("mime", "*/*"); boolean share = Boolean.TRUE.equals(call.getBoolean("share", false));
            if ("file".equals(uri.getScheme())) uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", new File(uri.getPath()));
            Intent i = share ? new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri) : new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i = Intent.createChooser(i, share ? "Teilen" : "Öffnen mit"); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getContext().startActivity(i); call.resolve();
        } catch (Exception e) { call.reject("Dafür ist keine passende App installiert."); }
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

    /* ---------- Spracheingabe (Diktat) ---------- */
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SpeechRecognizer rec;
    private int gen = 0, quiet = 0, busy = 0;      // gen: entwertet Rückmeldungen früherer Durchgänge
    private boolean dictating = false, stopping = false;
    private String lang = "de-DE", partial = "";

    private void say(String type, String text) { JSObject o = new JSObject(); o.put("type", type); if (text != null) o.put("error".equals(type) ? "msg" : "text", text); notifyListeners("dictate", o); }

    private Intent recIntent() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
        if (Build.VERSION.SDK_INT >= 33) i.putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY);
        return i;
    }

    @PluginMethod
    public void dictateStart(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) { requestPermissionForAlias("mic", call, "micResult"); return; }
        lang = call.getString("lang", "de-DE");
        ui.post(() -> {
            endDictation();
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                try { startActivityForResult(call, recIntent(), "dictateResult"); }
                catch (Exception e) { call.reject("Auf dem Handy ist keine Spracherkennung aktiv. Bitte die Google-App installieren oder aktivieren."); }
                return;
            }
            dictating = true; stopping = false; quiet = 0; busy = 0; listen(); call.resolve();
        });
    }

    @PermissionCallback
    private void micResult(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) dictateStart(call);
        else call.reject("Bitte das Mikrofon erlauben: Android-Einstellungen › Apps › MB You › Berechtigungen.");
    }

    @ActivityCallback
    private void dictateResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        ArrayList<String> l = result.getData() == null ? null : result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        call.resolve(); if (l != null && !l.isEmpty()) say("final", l.get(0)); say("end", null);
    }

    @PluginMethod
    public void dictateStop(PluginCall call) {
        ui.post(() -> {
            if (dictating && !stopping) {
                stopping = true; final int g = gen; try { rec.stopListening(); } catch (Exception ignored) {}
                ui.postDelayed(() -> { if (dictating && stopping && g == gen) close(null); }, 2500);
            }
            call.resolve();
        });
    }

    private void listen() {
        final int g = ++gen; partial = "";
        try {
            if (rec != null) rec.destroy();
            rec = SpeechRecognizer.createSpeechRecognizer(getContext());
            rec.setRecognitionListener(new RecognitionListener() {
                private boolean off() { return g != gen || !dictating; }
                private String first(Bundle b) { ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); return l == null || l.isEmpty() || l.get(0) == null ? "" : l.get(0).trim(); }
                @Override public void onReadyForSpeech(Bundle b) { if (!off()) { busy = 0; say("ready", null); } }
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float db) { if (off()) return; JSObject o = new JSObject(); o.put("type", "level"); o.put("level", (db + 2) / 12f); notifyListeners("dictate", o); }
                @Override public void onBufferReceived(byte[] b) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onEvent(int t, Bundle b) {}
                @Override public void onPartialResults(Bundle b) { if (off()) return; String t = first(b); if (!t.isEmpty()) { partial = t; say("partial", t); } }
                @Override public void onResults(Bundle b) {
                    if (off()) return; String t = first(b); if (t.isEmpty()) t = partial; partial = "";
                    if (t.isEmpty()) quiet++; else { quiet = 0; say("final", t); }
                    next(0);
                }
                @Override public void onError(int e) {
                    if (off()) return;
                    if (!partial.isEmpty()) { say("final", partial); partial = ""; quiet = 0; }
                    if (stopping) { close(null); return; }
                    switch (e) {
                        case SpeechRecognizer.ERROR_NO_MATCH: case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: quiet++; next(0); return;
                        case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: case SpeechRecognizer.ERROR_CLIENT: case 11: // 11: Verbindung zum Dienst getrennt
                            if (++busy <= 3) { next(500); return; } close("Die Spracherkennung ist gerade belegt. Bitte gleich noch einmal versuchen."); return;
                        case SpeechRecognizer.ERROR_NETWORK: case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: case SpeechRecognizer.ERROR_SERVER: close("Die Spracherkennung braucht gerade Internet und erreicht es nicht."); return;
                        case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: close("Der Google-App fehlt das Mikrofon: Android-Einstellungen › Apps › Google › Berechtigungen."); return;
                        case 12: case 13: close("Deutsch fehlt in der Spracherkennung des Handys. Bitte dort die deutsche Sprache laden."); return;
                        default: close("Die Spracherkennung meldet Fehler " + e + ". Bitte noch einmal versuchen.");
                    }
                }
            });
            rec.startListening(recIntent());
        } catch (Exception e) { close("Die Spracherkennung konnte nicht starten."); }
    }

    /** Nach einer Sprechpause weiter zuhören, bis der Nutzer beendet oder zweimal nichts zu hören war. */
    private void next(int wait) {
        if (stopping || quiet >= 2) { close(null); return; }
        final int g = gen; ui.postDelayed(() -> { if (g != gen || !dictating) return; if (stopping) close(null); else listen(); }, Math.max(60, wait));
    }
    private void close(String error) { if (!dictating) return; if (!partial.isEmpty()) say("final", partial); endDictation(); say(error == null ? "end" : "error", error); }
    private void endDictation() { dictating = false; stopping = false; partial = ""; gen++; if (rec != null) { try { rec.destroy(); } catch (Exception ignored) {} rec = null; } }

    @Override
    protected void handleOnPause() { super.handleOnPause(); ui.post(() -> { if (dictating) close(null); }); }

    @Override
    protected void handleOnDestroy() { ui.post(this::endDictation); if (tts != null) tts.shutdown(); }
}
