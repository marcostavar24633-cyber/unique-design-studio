#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:?Set ANDROID_HOME}"
tools="${BUILD_TOOLS:-$sdk/build-tools/35.0.0}"
platform="${ANDROID_JAR:-$sdk/platforms/android-35/android.jar}"
out=build/android
mkdir -p "$out/res/drawable-nodpi" "$out/classes"
node --input-type=module -e "import {makeIcon} from './scripts/pwa-icons.mjs';import {writeFileSync} from 'node:fs';writeFileSync('$out/res/drawable-nodpi/studio.png',makeIcon(192))"
"$tools/aapt2" compile --dir "$out/res" -o "$out/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest android/AndroidManifest.xml -o "$out/base.apk" "$out/resources.zip"
compiler=(javac)
if [[ -n ${ECJ_JAR:-} ]]; then compiler=(java -jar "$ECJ_JAR" -proc:none); fi
"${compiler[@]}" -source 8 -target 8 -bootclasspath "$platform" -d "$out/classes" android/StudioActivity.java
"$tools/d8" --min-api 23 --lib "$platform" --output "$out" "$out"/classes/io/github/*/unique/studio/StudioActivity.class
(cd "$out" && zip -q base.apk classes.dex)
"$tools/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
if [[ ! -f "$out/debug.jks" ]]; then
  keytool -genkeypair -keystore "$out/debug.jks" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Android Debug"
fi
"$tools/apksigner" sign --ks "$out/debug.jks" --ks-pass pass:android --out "$out/Unique-debug.apk" "$out/aligned.apk"
"$tools/apksigner" verify --verbose "$out/Unique-debug.apk"
"$tools/aapt" dump badging "$out/Unique-debug.apk" | grep -E '^(package|launchable-activity|sdkVersion|targetSdkVersion)'
