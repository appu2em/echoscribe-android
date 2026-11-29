# Echoscribe (Android, no API key)

Uses the phone's built-in speech recognizer. Needs no account, key or server.

## Get the APK without installing Android Studio
1. Create a GitHub repo and upload everything in this folder (keep the `.github` folder).
2. Repo → Actions → "Build Android APK" → Run workflow.
3. When it finishes (~5 min), download the `echoscribe-debug-apk` artifact, unzip it, and install `app-debug.apk` on your phone (allow "Install unknown apps").

## Or build locally (JDK 21 + Android SDK platform 35 + Node 20)
    npm ci
    npm run android:add
    npm run android:apk
    # output: android/app/build/outputs/apk/debug/app-debug.apk
