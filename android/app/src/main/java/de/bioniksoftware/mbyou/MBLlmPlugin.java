package de.bioniksoftware.mbyou;

import android.app.ActivityManager;
import android.app.DownloadManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.ai.edge.litertlm.Backend;
import com.google.ai.edge.litertlm.Contents;
import com.google.ai.edge.litertlm.Conversation;
import com.google.ai.edge.litertlm.ConversationConfig;
import com.google.ai.edge.litertlm.Engine;
import com.google.ai.edge.litertlm.EngineConfig;
import com.google.ai.edge.litertlm.Message;
import com.google.ai.edge.litertlm.MessageCallback;
import com.google.ai.edge.litertlm.SamplerConfig;
import com.google.ai.edge.litertlm.SpeculativeDecodingConfig;
import com.google.ai.edge.litertlm.SpeculativeDecodingMode;

import java.io.File;
import java.io.FileInputStream;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/** MBLlm – KI-Autor, der vollständig auf dem Handy rechnet (Gemma 4 über LiteRT-LM, Apache 2.0). Kein Schlüssel, keine Kosten, kein Internet beim Schreiben. */
@CapacitorPlugin(name = "MBLlm")
public class MBLlmPlugin extends Plugin {
    private static final String[][] MODELS = { // Name, Adresse (fester Stand), Größe, SHA-256
            {"gemma-4-E2B-it", "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/c6a1202a829ddd234650c1adaebfa7215c935c8b/gemma-4-E2B-it.litertlm", "2481831936", "3bbd6af6e175fec302cf1a0ebbbf13a0dd15a446215e20abec980042d9f27415"},
            {"gemma-4-E4B-it", "https://huggingface.co/litert-community/gemma-4-E4B-it-litert-lm/resolve/b36a48015f01c40eb6f973fc4dd3b7e67d1f734e/gemma-4-E4B-it.litertlm", "3486040064", "5fe10535721076d52470ace26f54952b1648fbbaf5e56f707e5432a74dc5bd1d"},
    };
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService idle = Executors.newSingleThreadScheduledExecutor();
    private ScheduledFuture<?> sleep;
    private Engine engine; private String loaded = "", how = "";
    private final java.util.Set<String> skip = new java.util.HashSet<>(); // Rechenarten, die in dieser Sitzung versagt haben
    private volatile Conversation talk; private volatile boolean stop = false;

    private SharedPreferences prefs() { return getContext().getSharedPreferences("mbllm", Context.MODE_PRIVATE); }
    private String[] model(String n) { for (String[] m : MODELS) if (m[0].equals(n)) return m; return MODELS[0]; }
    private File dir() { File d = new File(getContext().getExternalFilesDir(null), "ki"); d.mkdirs(); return d; }
    private File done(String[] m) { return new File(dir(), m[0] + ".litertlm"); }
    private File part(String[] m) { return new File(dir(), m[0] + ".part"); }
    private boolean have(String[] m) { return done(m).length() == Long.parseLong(m[2]); }
    private DownloadManager dm() { return (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE); }
    private int thermal() { if (Build.VERSION.SDK_INT < 29) return 0; try { return ((PowerManager) getContext().getSystemService(Context.POWER_SERVICE)).getCurrentThermalStatus(); } catch (Exception e) { return 0; } }

    /* ---------------- Modell herunterladen ---------------- */
    @PluginMethod
    public void status(PluginCall call) {
        String[] m = model(call.getString("model", "")); JSObject r = new JSObject(); long total = Long.parseLong(m[2]);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo(); ((ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(mi);
        r.put("total", total); r.put("ram", mi.totalMem); r.put("free", dir().getUsableSpace()); r.put("thermal", thermal()); r.put("how", how); r.put("bytes", 0);
        String state = have(m) ? "ready" : "none"; long id = prefs().getLong("dl_" + m[0], -1);
        if (state.equals("none") && id >= 0) {
            try (Cursor c = dm().query(new DownloadManager.Query().setFilterById(id))) {
                if (c != null && c.moveToFirst()) {
                    int s = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)), why = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                    r.put("bytes", c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)));
                    if (s == DownloadManager.STATUS_SUCCESSFUL) { state = "check"; finish(m, id); }
                    else if (s == DownloadManager.STATUS_FAILED) { state = "failed"; r.put("why", why); drop(m, id); }
                    else if (s == DownloadManager.STATUS_PAUSED) { state = "paused"; r.put("why", why); }
                    else state = "loading";
                } else drop(m, id);
            } catch (Exception e) { state = "failed"; }
        }
        r.put("state", state); if (bad.equals(m[0])) { r.put("state", "failed"); r.put("why", -1); bad = ""; } call.resolve(r);
    }
    private volatile String bad = ""; private volatile boolean checking = false;
    private void drop(String[] m, long id) { prefs().edit().remove("dl_" + m[0]).apply(); try { dm().remove(id); } catch (Exception ignored) {} part(m).delete(); }
    private void finish(String[] m, long id) { // Prüfsumme vergleichen, dann freigeben
        if (checking) return; checking = true;
        new Thread(() -> {
            try {
                MessageDigest d = MessageDigest.getInstance("SHA-256"); byte[] b = new byte[1 << 20]; int n;
                try (FileInputStream in = new FileInputStream(part(m))) { while ((n = in.read(b)) > 0) d.update(b, 0, n); }
                StringBuilder h = new StringBuilder(); for (byte x : d.digest()) h.append(String.format("%02x", x));
                if (h.toString().equals(m[3]) && part(m).renameTo(done(m))) { prefs().edit().remove("dl_" + m[0]).apply(); try { dm().remove(id); } catch (Exception ignored) {} }
                else { bad = m[0]; drop(m, id); }
            } catch (Exception e) { bad = m[0]; drop(m, id); } finally { checking = false; }
        }).start();
    }

    @PluginMethod
    public void download(PluginCall call) {
        String[] m = model(call.getString("model", "")); if (have(m)) { call.resolve(); return; }
        if (dir().getUsableSpace() < Long.parseLong(m[2]) + 600_000_000L) { call.reject("Auf dem Handy ist nicht genug Speicher frei."); return; }
        long old = prefs().getLong("dl_" + m[0], -1); if (old >= 0) drop(m, old); part(m).delete();
        try {
            DownloadManager.Request q = new DownloadManager.Request(Uri.parse(m[1])).setTitle("MB You: KI auf dem Handy").setDescription("Wird einmalig geladen")
                    .setDestinationUri(Uri.fromFile(part(m))).setAllowedOverMetered(Boolean.TRUE.equals(call.getBoolean("mobile", false))).setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            prefs().edit().putLong("dl_" + m[0], dm().enqueue(q)).apply(); call.resolve();
        } catch (Exception e) { call.reject("Der Download konnte nicht starten: " + e.getMessage()); }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String[] m = model(call.getString("model", "")); long id = prefs().getLong("dl_" + m[0], -1); if (id >= 0) drop(m, id);
        halt(); worker.execute(() -> { if (loaded.equals(m[0])) unloadNow(); done(m).delete(); call.resolve(); });
    }

    /* ---------------- Schreiben ---------------- */
    private void unloadNow() { if (engine != null) { try { engine.close(); } catch (Throwable ignored) {} engine = null; loaded = ""; } }

    private void open(String[] m) throws Exception {
        if (engine != null && loaded.equals(m[0])) return; unloadNow();
        if (!have(m)) throw new Exception("Die KI ist noch nicht geladen. Bitte in den Einstellungen unter KI-Autor herunterladen.");
        String dir = new File(getContext().getCacheDir(), "ki").getPath(); new File(dir).mkdirs(); SharedPreferences p = prefs();
        // Stürzt ein Grafiktreiber beim Laden ab, steht hier noch die begonnene Art; sie wird dann übersprungen.
        String crashed = p.getString("trying", ""); if (!crashed.isEmpty()) p.edit().putBoolean("bad_" + crashed, true).remove("trying").commit();
        Throwable last = null;
        for (String way : new String[]{"gpu-mtp", "gpu", "cpu"}) {
            if ((p.getBoolean("bad_" + way, false) || skip.contains(way)) && !way.equals("cpu")) continue;
            p.edit().putString("trying", way).commit();
            try {
                SpeculativeDecodingConfig spec = new SpeculativeDecodingConfig(way.equals("gpu-mtp") ? SpeculativeDecodingMode.ADAPTIVE : SpeculativeDecodingMode.OFF);
                Backend b = way.equals("cpu") ? new Backend.CPU(null, null) : new Backend.GPU();
                Engine e = new Engine(new EngineConfig(done(m).getPath(), b, null, null, 16384, null, dir, null, spec));
                e.initialize(); engine = e; loaded = m[0]; how = way; p.edit().remove("trying").commit(); return;
            } catch (Throwable t) { last = t; p.edit().remove("trying").commit(); }
        }
        throw new Exception("Die KI konnte auf diesem Handy nicht starten: " + (last == null ? "" : last.getMessage()));
    }

    @PluginMethod
    public void generate(PluginCall call) {
        final String[] m = model(call.getString("model", "")); final String id = call.getString("id", "");
        stop = false; if (sleep != null) sleep.cancel(false);
        worker.execute(() -> {
            long t0 = System.currentTimeMillis(); final StringBuilder out = new StringBuilder(); final Throwable[] err = {null}; final long[] first = {0}; Conversation c = null;
            try {
              while (true) { // Manche Grafikchips melden erst beim ersten Satz einen Fehler: dann mit der nächsten Rechenart neu beginnen
                err[0] = null; first[0] = 0; out.setLength(0);
                open(m); long t1 = System.currentTimeMillis(); if (stop) throw new Exception("Abgebrochen");
                int max = call.getInt("maxTokens", 2000);
                c = engine.createConversation(new ConversationConfig(Contents.Companion.of(call.getString("system", "")), Collections.emptyList(), Collections.emptyList(),
                        new SamplerConfig(64, 0.95, call.getDouble("temperature", 0.8), (int) (System.nanoTime() & 0x7fffffff)), true, null, Collections.emptyMap(), null, false, max));
                talk = c; final CountDownLatch l = new CountDownLatch(1); final long[] sent = {0}; if (Build.VERSION.SDK_INT >= 24) prefs().edit().putString("trying", how).commit();
                c.sendMessageAsync(call.getString("user", ""), new MessageCallback() {
                    @Override public void onMessage(Message x) {
                        String t = x.getContents().toString(); if (t.isEmpty()) return; if (first[0] == 0) { first[0] = System.currentTimeMillis(); prefs().edit().remove("trying").apply(); }
                        out.append(t); long now = System.currentTimeMillis();
                        if (now - sent[0] > 400) { sent[0] = now; JSObject o = new JSObject(); o.put("id", id); o.put("text", out.toString()); notifyListeners("llm", o); }
                    }
                    @Override public void onDone() { l.countDown(); }
                    @Override public void onError(Throwable t) { err[0] = t; l.countDown(); }
                });
                if (!l.await(20, TimeUnit.MINUTES)) { c.cancelProcess(); throw new Exception("Die KI auf dem Handy hat zu lange gebraucht."); }
                if (stop) throw new Exception("Abgebrochen");
                if (err[0] != null && first[0] == 0 && !how.equals("cpu")) { skip.add(how); prefs().edit().remove("trying").commit(); talk = null; try { c.close(); } catch (Throwable ignored) {} c = null; unloadNow(); continue; }
                if (err[0] != null) throw new Exception("KI auf dem Handy: " + err[0].getMessage());
                JSObject r = new JSObject(); r.put("text", out.toString()); r.put("tokens", c.getTokenCount()); r.put("loadMs", t1 - t0); r.put("firstMs", first[0] - t1); r.put("ms", System.currentTimeMillis() - t1); r.put("how", how); r.put("thermal", thermal()); call.resolve(r); break;
              }
            } catch (Throwable e) { call.reject(e.getMessage() == null ? "Die KI auf dem Handy ist ausgefallen." : e.getMessage()); }
            finally {
                prefs().edit().remove("trying").apply(); talk = null; if (c != null) try { c.close(); } catch (Throwable ignored) {}
                try { sleep = idle.schedule(() -> worker.execute(this::unloadNow), 3, TimeUnit.MINUTES); } catch (Exception ignored) {} // gibt den Arbeitsspeicher wieder frei
            }
        });
    }

    private void halt() { stop = true; Conversation c = talk; if (c != null) try { c.cancelProcess(); } catch (Throwable ignored) {} }
    @PluginMethod public void cancel(PluginCall call) { halt(); call.resolve(); }
    /** Nach einem Fehlversuch die schnelle Rechenart (Grafikchip) erneut zulassen. */
    @PluginMethod public void retryFast(PluginCall call) { prefs().edit().remove("bad_gpu-mtp").remove("bad_gpu").apply(); worker.execute(() -> { if (!skip.isEmpty() || how.equals("cpu")) { skip.clear(); unloadNow(); } call.resolve(); }); }

    @Override protected void handleOnDestroy() { halt(); idle.shutdownNow(); worker.execute(this::unloadNow); worker.shutdown(); }
}
