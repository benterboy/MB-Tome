package de.bioniksoftware.mbyou;

import android.content.Context;
import android.content.Intent;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.os.Build;
import android.os.PowerManager;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.k2fsa.sherpa.onnx.GeneratedAudio;
import com.k2fsa.sherpa.onnx.GenerationConfig;
import com.k2fsa.sherpa.onnx.OfflineTts;
import com.k2fsa.sherpa.onnx.OfflineTtsConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsSupertonicModelConfig;

import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** MBVoice – fest eingebaute neuronale Sprecherstimmen (offline, 44,1 kHz). Bionik-Software · Michael Benter */
@CapacitorPlugin(name = "MBVoice")
public class MBVoicePlugin extends Plugin {
    private static final String DIR = "voice/";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private OfflineTts tts;
    private int threads = 2;
    private static MBVoicePlugin live;
    private static boolean asked = false;

    @Override
    public void load() { live = this; }

    static void control(String what) { MBVoicePlugin p = live; if (p != null) { JSObject o = new JSObject(); o.put("what", what); p.notifyListeners("control", o); } }

    /** 0 normal, 1 leicht, 2 warm, 3 heiß, 4+ kritisch */
    private int thermal() {
        if (Build.VERSION.SDK_INT < 29) return 0;
        try { return ((PowerManager) getContext().getSystemService(Context.POWER_SERVICE)).getCurrentThermalStatus(); } catch (Exception e) { return 0; }
    }

    private OfflineTts engine() {
        if (tts == null) {
            OfflineTtsSupertonicModelConfig m = new OfflineTtsSupertonicModelConfig();
            m.setDurationPredictor(DIR + "duration_predictor.int8.onnx");
            m.setTextEncoder(DIR + "text_encoder.int8.onnx");
            m.setVectorEstimator(DIR + "vector_estimator.int8.onnx");
            m.setVocoder(DIR + "vocoder.int8.onnx");
            m.setTtsJson(DIR + "tts.json");
            m.setUnicodeIndexer(DIR + "unicode_indexer.bin");
            m.setVoiceStyle(DIR + "voice.bin");
            OfflineTtsModelConfig mc = new OfflineTtsModelConfig();
            mc.setSupertonic(m);
            mc.setNumThreads(threads);
            OfflineTtsConfig c = new OfflineTtsConfig();
            c.setModel(mc);
            tts = new OfflineTts(getContext().getAssets(), c);
        }
        return tts;
    }

    /** Modell im Hintergrund laden, damit das Vorlesen sofort beginnt. */
    @PluginMethod
    public void prepare(PluginCall call) {
        worker.execute(() -> {
            try {
                long t0 = System.currentTimeMillis();
                OfflineTts t = engine();
                JSObject r = new JSObject(); r.put("ok", true); r.put("speakers", t.numSpeakers()); r.put("sampleRate", t.sampleRate()); r.put("ms", System.currentTimeMillis() - t0);
                call.resolve(r);
            } catch (Throwable e) { call.reject("Sprecherstimme konnte nicht geladen werden: " + e.getMessage()); }
        });
    }

    /** Text → WAV (16 Bit, mono) als Base64. */
    @PluginMethod
    public void synth(PluginCall call) {
        final String text = call.getString("text", "");
        final int sid = call.getInt("sid", 9);
        final float speed = call.getFloat("speed", 1f);
        final int steps = call.getInt("steps", 8); final int want = Math.max(1, Math.min(4, call.getInt("threads", 2)));
        worker.execute(() -> {
            try {
                if (want != threads) { threads = want; if (tts != null) { tts.release(); tts = null; } engine(); }
                long t0 = System.currentTimeMillis();
                GenerationConfig g = new GenerationConfig();
                g.setSid(sid); g.setSpeed(speed); g.setNumSteps(steps); g.setSilenceScale(0.2f);
                Map<String, String> extra = new HashMap<>(); extra.put("lang", "de"); g.setExtra(extra);
                GeneratedAudio a = engine().generateWithConfig(text, g);
                float[] s = a.getSamples(); int sr = a.getSampleRate();
                ByteBuffer b = ByteBuffer.allocate(44 + s.length * 2).order(ByteOrder.LITTLE_ENDIAN);
                b.put("RIFF".getBytes()).putInt(36 + s.length * 2).put("WAVEfmt ".getBytes()).putInt(16).putShort((short) 1).putShort((short) 1)
                        .putInt(sr).putInt(sr * 2).putShort((short) 2).putShort((short) 16).put("data".getBytes()).putInt(s.length * 2);
                for (float v : s) b.putShort((short) (Math.max(-1f, Math.min(1f, v)) * 32767));
                JSObject r = new JSObject(); r.put("wav", Base64.encodeToString(b.array(), Base64.NO_WRAP)); r.put("ms", System.currentTimeMillis() - t0); r.put("thermal", thermal());
                call.resolve(r);
            } catch (Throwable e) { call.reject("Sprecherstimme: " + e.getMessage()); }
        });
    }

    /** Vordergrunddienst: Android beendet die App beim Vorlesen dann nicht mehr, auch bei ausgeschaltetem Bildschirm. */
    @PluginMethod
    public void session(PluginCall call) {
        try {
            Intent i = new Intent(getContext(), ReadService.class);
            boolean on = Boolean.TRUE.equals(call.getBoolean("on", false)); final boolean keep = on && Boolean.TRUE.equals(call.getBoolean("keep", false));
            getActivity().runOnUiThread(() -> { if (getBridge().getWebView() instanceof MBWebView) ((MBWebView) getBridge().getWebView()).setKeep(keep); });
            if (on && Build.VERSION.SDK_INT >= 33 && !asked && getContext().checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) { asked = true; getActivity().requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 77); }
            if (on) {
                boolean job = "job".equals(call.getString("mode", "read")); String t = call.getString("title", ""), h = call.getString("head", ""); int p = call.getInt("progress", -1);
                if (ReadService.live != null) ReadService.live.show(t, h, job, p); // läuft schon: nur die Anzeige erneuern (ein Neustart wäre im Hintergrund nicht erlaubt)
                else { i.putExtra("title", t).putExtra("head", h).putExtra("job", job).putExtra("progress", p); if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i); else getContext().startService(i); }
            } else getContext().stopService(i);
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    /** Meldung „fertig“ bzw. „angehalten“, wenn die App gerade nicht zu sehen ist. */
    @PluginMethod
    public void notifyDone(PluginCall call) {
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new android.app.NotificationChannel("fertig", "Fertige Aufgaben", android.app.NotificationManager.IMPORTANCE_DEFAULT));
            android.app.PendingIntent open = android.app.PendingIntent.getActivity(getContext(), 3, new Intent(getContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
            String text = call.getString("text", "");
            nm.notify((int) (System.currentTimeMillis() % 100000) + 100, new androidx.core.app.NotificationCompat.Builder(getContext(), "fertig").setSmallIcon(android.R.drawable.stat_sys_download_done).setContentTitle(call.getString("title", "MB You")).setContentText(text)
                    .setStyle(new androidx.core.app.NotificationCompat.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true).build());
        } catch (Exception ignored) {}
        call.resolve();
    }

    /* ---------------- Hörbuch: Ton → AAC in .m4a ---------------- */
    private final ExecutorService audio = Executors.newSingleThreadExecutor();
    private MediaCodec enc; private MediaMuxer mux; private int track = -1; private long samples = 0; private int rate = 44100; private File file; private boolean started = false;

    @PluginMethod
    public void audioBegin(PluginCall call) {
        audio.execute(() -> {
            try {
                closeAudio();
                File dir = new File(getContext().getCacheDir(), "export"); dir.mkdirs();
                file = new File(dir, new File(call.getString("path", "hoerbuch.m4a")).getName());
                rate = call.getInt("sampleRate", 44100); samples = 0; track = -1; started = false;
                MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, rate, 1);
                f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
                f.setInteger(MediaFormat.KEY_BIT_RATE, 96000); f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 65536);
                enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
                enc.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); enc.start();
                mux = new MediaMuxer(file.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
                call.resolve();
            } catch (Throwable e) { closeAudio(); call.reject("Hörbuch: " + e.getMessage()); }
        });
    }

    private void drain(boolean end) {
        MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo(); long limit = System.currentTimeMillis() + 10000;
        while (System.currentTimeMillis() < limit) {
            int o = enc.dequeueOutputBuffer(bi, end ? 10000 : 0);
            if (o == MediaCodec.INFO_TRY_AGAIN_LATER) { if (!end) return; continue; }
            if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { track = mux.addTrack(enc.getOutputFormat()); mux.start(); started = true; continue; }
            if (o < 0) continue;
            ByteBuffer b = enc.getOutputBuffer(o);
            if ((bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && bi.size > 0 && started) { b.position(bi.offset); b.limit(bi.offset + bi.size); mux.writeSampleData(track, b, bi); }
            enc.releaseOutputBuffer(o, false);
            if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
        }
    }

    @PluginMethod
    public void audioAppend(PluginCall call) {
        final byte[] pcm = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        audio.execute(() -> {
            try {
                if (enc == null) throw new IllegalStateException("nicht begonnen");
                int p = 0;
                while (p < pcm.length) {
                    int in = enc.dequeueInputBuffer(10000);
                    if (in >= 0) { ByteBuffer b = enc.getInputBuffer(in); b.clear(); int n = Math.min(pcm.length - p, Math.min(b.capacity(), 32768)) & ~1; b.put(pcm, p, n); enc.queueInputBuffer(in, 0, n, samples * 1000000L / rate, 0); samples += n / 2; p += n; }
                    drain(false);
                }
                call.resolve();
            } catch (Throwable e) { closeAudio(); call.reject("Hörbuch: " + e.getMessage()); }
        });
    }

    @PluginMethod
    public void audioEnd(PluginCall call) {
        audio.execute(() -> {
            try {
                int in = -1; for (int k = 0; k < 200 && in < 0; k++) { in = enc.dequeueInputBuffer(10000); if (in < 0) drain(false); }
                enc.queueInputBuffer(in, 0, 0, samples * 1000000L / rate, MediaCodec.BUFFER_FLAG_END_OF_STREAM); drain(true);
                String name = file.getName(); closeAudio();
                JSObject r = new JSObject(); r.put("path", name); r.put("bytes", new File(new File(getContext().getCacheDir(), "export"), name).length()); r.put("seconds", samples / (double) rate); call.resolve(r);
            } catch (Throwable e) { closeAudio(); call.reject("Hörbuch: " + e.getMessage()); }
        });
    }

    private void closeAudio() {
        try { if (enc != null) { enc.stop(); enc.release(); } } catch (Exception ignored) {} enc = null;
        try { if (mux != null) { if (started) mux.stop(); mux.release(); } } catch (Exception ignored) {} mux = null; started = false;
    }

    @Override
    protected void handleOnDestroy() { live = null; try { getContext().stopService(new Intent(getContext(), ReadService.class)); } catch (Exception ignored) {} worker.execute(() -> { if (tts != null) { tts.release(); tts = null; } }); worker.shutdown(); audio.execute(this::closeAudio); audio.shutdown(); }
}
