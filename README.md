# EchoScribe Android

The interpreter uses the existing Android speech recognizer for live partial transcripts, Google ML Kit for English and Tamil translation, and Android text-to-speech for playback. It requires no account, API key or subscription.

The first Start downloads the translation model over an internet connection. The model works in both directions. Swap the language pair between recordings. The microphone pauses for translated playback and resumes afterward. Android recognition and voice availability depend on the phone's installed speech services and language data.

The Build Android APK workflow runs the speech lifecycle tests and uploads app-debug.apk in the machantalk-v2-debug-apk artifact.

## Local build (JDK 21, Android SDK and Node 20)

    npm ci
    node --test tests/*.test.mjs
    npm run android:add
    npm run android:apk

The APK is at android/app/build/outputs/apk/debug/app-debug.apk.
