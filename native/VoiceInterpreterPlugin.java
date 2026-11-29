package app.echoscribe.offline;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.nl.translate.Translation;
import com.google.mlkit.nl.translate.Translator;
import com.google.mlkit.nl.translate.TranslatorOptions;
import java.util.Locale;
import java.util.Set;

@CapacitorPlugin(name = "VoiceInterpreter")
public class VoiceInterpreterPlugin extends Plugin {
    private Translator englishToTamil;
    private Translator tamilToEnglish;
    private TextToSpeech tts;
    private boolean voiceReady;
    private PluginCall playback;
    private int utterance;

    @Override public void load() {
        englishToTamil = translator("en", "ta");
        tamilToEnglish = translator("ta", "en");
        tts = new TextToSpeech(getContext(), status -> getActivity().runOnUiThread(() -> {
            voiceReady = status == TextToSpeech.SUCCESS;
        }));
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) { finish(id, null); }
            @Override public void onError(String id) { finish(id, "Android could not speak the translation."); }
        });
    }

    private Translator translator(String from, String to) {
        return Translation.getClient(new TranslatorOptions.Builder()
            .setSourceLanguage(from).setTargetLanguage(to).build());
    }

    @PluginMethod public void copy(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            ClipboardManager clipboard = getContext().getSystemService(ClipboardManager.class);
            if (clipboard == null) {
                call.reject("Android clipboard unavailable.");
                return;
            }
            clipboard.setPrimaryClip(ClipData.newPlainText("EchoScribe transcript", call.getString("text", "")));
            call.resolve();
        });
    }

    @PluginMethod public void prepare(PluginCall call) {
        englishToTamil.downloadModelIfNeeded()
            .addOnSuccessListener(value -> call.resolve())
            .addOnFailureListener(error -> call.reject("Translation model unavailable. Connect to the internet and retry.", error))
            .addOnCanceledListener(() -> call.reject("Translation model download was cancelled."));
    }

    @PluginMethod public void translate(PluginCall call) {
        String from = call.getString("from", "");
        String to = call.getString("to", "");
        String text = call.getString("text", "").trim();
        Translator selected;
        if ("en-IN".equals(from) && "ta-IN".equals(to)) {
            selected = englishToTamil;
        } else if ("ta-IN".equals(from) && "en-IN".equals(to)) {
            selected = tamilToEnglish;
        } else {
            call.reject("Select English and Tamil.");
            return;
        }
        if (text.isEmpty()) {
            call.reject("There is no speech to translate.");
            return;
        }
        selected.translate(text)
            .addOnSuccessListener(value -> {
                String normalized = normalize(value);
                if (normalized.isEmpty() || normalized.equals(normalize(text))) {
                    call.reject("ML Kit returned no distinct translation.");
                    return;
                }
                JSObject result = new JSObject();
                result.put("text", value.trim());
                call.resolve(result);
            })
            .addOnFailureListener(error -> call.reject("ML Kit could not translate this phrase.", error))
            .addOnCanceledListener(() -> call.reject("Translation was cancelled."));
    }

    private static String normalize(String text) {
        return text.toLowerCase(Locale.ROOT).replaceAll("[\\s\\p{Punct}]+", "");
    }

    @PluginMethod public void speak(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String language = call.getString("language", "");
            Locale locale = Locale.forLanguageTag(language);
            if (!voiceReady || tts.setLanguage(locale) < TextToSpeech.LANG_AVAILABLE) {
                call.reject("Install the " + locale.getDisplayLanguage() + " voice in Android text-to-speech settings.");
                return;
            }
            Set<Voice> voices = tts.getVoices();
            if (voices != null) {
                for (Voice voice : voices) {
                    if (locale.getLanguage().equals(voice.getLocale().getLanguage())
                        && !voice.isNetworkConnectionRequired()
                        && (voice.getFeatures() == null || !voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))
                        && tts.setVoice(voice) == TextToSpeech.SUCCESS) break;
                }
            }
            cancelPlayback();
            playback = call;
            String id = Integer.toString(++utterance);
            if (tts.speak(call.getString("text", ""), TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.ERROR) {
                finish(id, "Android could not speak the translation.");
            }
        });
    }

    private void finish(String id, String error) {
        getActivity().runOnUiThread(() -> {
            if (playback == null || !Integer.toString(utterance).equals(id)) return;
            PluginCall call = playback;
            playback = null;
            if (error == null) call.resolve();
            else call.reject(error);
        });
    }

    private void cancelPlayback() {
        PluginCall call = playback;
        playback = null;
        if (call != null) {
            tts.stop();
            call.resolve();
        }
    }

    @PluginMethod public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            cancelPlayback();
            call.resolve();
        });
    }

    @Override protected void handleOnStop() { cancelPlayback(); }

    @Override protected void handleOnDestroy() {
        cancelPlayback();
        tts.shutdown();
        englishToTamil.close();
        tamilToEnglish.close();
    }
}
