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
