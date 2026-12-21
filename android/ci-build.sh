#!/usr/bin/env bash
# يبني APK موقّع على GitHub Actions من غير أي أدوات على اللاب
set -euo pipefail
cd "$(dirname "$0")"

echo "== java"
if [ -z "${JAVA_HOME:-}" ] || ! "${JAVA_HOME}/bin/java" -version 2>&1 | grep -q '17'; then
  for j in /usr/lib/jvm/*17*; do
    if [ -x "$j/bin/java" ]; then export JAVA_HOME="$j"; fi
  done
fi
export PATH="$JAVA_HOME/bin:$PATH"
java -version 2>&1 | head -3

echo "== gradle"
GRADLE_VER=8.7
if ! command -v gradle >/dev/null 2>&1; then
  curl -sSL "https://services.gradle.org/distributions/gradle-${GRADLE_VER}-bin.zip" -o /tmp/gradle.zip
  unzip -q /tmp/gradle.zip -d /tmp/gradle-dist
  export PATH="/tmp/gradle-dist/gradle-${GRADLE_VER}/bin:$PATH"
fi
gradle --version | head -6

echo "== keystore"
if [ -n "${USTA_KEYSTORE_B64:-}" ]; then
  echo "$USTA_KEYSTORE_B64" | base64 -d > "${RUNNER_TEMP:-/tmp}/usta.jks"
  export USTA_KEYSTORE_PATH="${RUNNER_TEMP:-/tmp}/usta.jks"
  keytool -list -keystore "$USTA_KEYSTORE_PATH" -storepass "$USTA_KEYSTORE_PASS" -alias "$USTA_KEY_ALIAS" | tail -3
else
  echo "no keystore secret found"; exit 1
fi

echo "== build"
gradle :app:assembleRelease --no-daemon --console=plain

APK=app/build/outputs/apk/release/app-release.apk
ls -la "$APK"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
echo "build-tools: $BT"

echo "== apksigner"
"$BT/apksigner" verify --print-certs --verbose "$APK"

echo "== badging"
"$BT/aapt2" dump badging "$APK" | head -20

mkdir -p out
cp "$APK" out/usta.apk
echo "== sha256"
sha256sum out/usta.apk
echo "== size"
du -h out/usta.apk
