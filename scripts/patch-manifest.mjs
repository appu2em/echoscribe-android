// Idempotently adds what Android needs for speech recognition.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const file = 'android/app/src/main/AndroidManifest.xml';
if (!existsSync(file)) { console.error(`${file} not found — run "npm run android:add" first.`); process.exit(1); }
let xml = readFileSync(file, 'utf8');
const add = [];
const need = (marker, snippet) => { if (!xml.includes(marker)) add.push(snippet); };
need('android.permission.INTERNET', '<uses-permission android:name="android.permission.INTERNET" />');
need('android.permission.RECORD_AUDIO', '<uses-permission android:name="android.permission.RECORD_AUDIO" />');
need('android.hardware.microphone', '<uses-feature android:name="android.hardware.microphone" android:required="false" />');
// Android 11+ package visibility: lets the app find the phone's speech recognizer.
need('android.speech.RecognitionService', `<queries>
        <intent><action android:name="android.speech.RecognitionService" /></intent>
    </queries>`);
if (add.length) {
  xml = xml.replace('<application', `${add.join('\n    ')}\n\n    <application`);
  writeFileSync(file, xml);
  console.log('Patched AndroidManifest.xml:', add.length, 'item(s) added');
} else console.log('AndroidManifest.xml already patched');
import { copyFileSync } from 'node:fs';

const javaDir = 'android/app/src/main/java/app/echoscribe/offline/';
copyFileSync('native/VoiceInterpreterPlugin.java', javaDir + 'VoiceInterpreterPlugin.java');
patch('android/app/build.gradle', 'com.google.mlkit:translate:', /dependencies\s*\{/, match =>
  match + '\n    implementation "com.google.mlkit:translate:17.0.3"');
patch(javaDir + 'MainActivity.java', 'registerPlugin(VoiceInterpreterPlugin.class)', /extends BridgeActivity\s*\{/, match =>
  match + '\n    @Override public void onCreate(android.os.Bundle state) {\n        registerPlugin(VoiceInterpreterPlugin.class);\n        super.onCreate(state);\n    }');
patch(file, 'android.intent.action.TTS_SERVICE', /<queries>/, match =>
  match + '\n        <intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>');

function patch(path, marker, pattern, transform) {
  const current = readFileSync(path, 'utf8');
  if (current.includes(marker)) return;
  if (!pattern.test(current)) throw new Error('Cannot configure interpreter in ' + path);
  writeFileSync(path, current.replace(pattern, transform));
}
const speechJava = 'node_modules/@capacitor-community/speech-recognition/android/src/main/java/com/getcapacitor/community/speechrecognition/SpeechRecognition.java';
// The pinned plugin never resolves stop(), and sends final results as partial results.
patch(speechJava, 'SpeechRecognizer current = speechRecognizer;', /public void stop\(final PluginCall call\) \{[\s\S]*?\n    \}/, () => `public void stop(final PluginCall call) {
        bridge.getWebView().post(() -> {
            lock.lock();
            try {
                SpeechRecognizer current = speechRecognizer;
                speechRecognizer = null;
                listening(false);
                if (current != null) {
                    current.cancel();
                    current.destroy();
                }
                call.resolve();
            } catch (Exception error) {
                call.reject(error.getMessage());
            } finally {
                lock.unlock();
            }
        });
    }`);
patch(speechJava, 'notifyListeners("echoFinal"', /ret\.put\("matches", jsArray\);\s*notifyListeners\("partialResults", ret\);/, () =>
  'ret.put("matches", jsArray);\n                        ret.put("echoSessionId", call.getInt("echoSessionId"));\n                        notifyListeners("echoFinal", ret);');
patch(speechJava, 'notifyListeners("echoError"', /SpeechRecognition\.this\.stopListening\(\);\s*String errorMssg = getErrorText\(error\);/, () =>
  'String errorMssg = getErrorText(error);\n            if (call != null && partialResults) {\n                JSObject result = new JSObject();\n                result.put("echoSessionId", call.getInt("echoSessionId"));\n                result.put("message", errorMssg);\n                notifyListeners("echoError", result);\n                return;\n            }\n            SpeechRecognition.this.stopListening();');
patch(speechJava, 'call == null || !this.partialResults', /public void onPartialResults\(Bundle partialResults\) \{/, match =>
  match + '\n            if (call == null || !this.partialResults) return;');
patch(speechJava, 'ret.put("echoSessionId", call.getInt("echoSessionId"));\n                    notifyListeners("partialResults"', /ret\.put\("matches", previousPartialResults\);/, match =>
  match + '\n                    ret.put("echoSessionId", call.getInt("echoSessionId"));');
patch(speechJava, 'previousPartialResults = new JSONArray();\n                        speechRecognizer.startListening', /speechRecognizer\.startListening\(intent\);/, match =>
  'previousPartialResults = new JSONArray();\n                        ' + match);
patch('android/app/build.gradle', 'versionCode 2', /versionCode\s+1\b/, () => 'versionCode 2');
patch('android/app/build.gradle', 'versionName "1.1"', /versionName\s+"1\.0"/, () => 'versionName "1.1"');
