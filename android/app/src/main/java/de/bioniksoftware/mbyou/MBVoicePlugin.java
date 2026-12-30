package de.bioniksoftware.mbyou;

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
            mc.setNumThreads(Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() / 2)));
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
        final int steps = call.getInt("steps", 12);
        worker.execute(() -> {
            try {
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
                JSObject r = new JSObject(); r.put("wav", Base64.encodeToString(b.array(), Base64.NO_WRAP)); r.put("ms", System.currentTimeMillis() - t0);
                call.resolve(r);
            } catch (Throwable e) { call.reject("Sprecherstimme: " + e.getMessage()); }
        });
    }

    @Override
    protected void handleOnDestroy() { worker.execute(() -> { if (tts != null) { tts.release(); tts = null; } }); worker.shutdown(); }
}
