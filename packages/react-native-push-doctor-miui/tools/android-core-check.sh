#!/bin/sh
# Compiles the Android-free probe core (android/src/main/java/com/pushdoctor/miui/core) and runs
# its JUnit tests on the JVM. No device, no Android SDK needed.
# Uses the monorepo example app's Gradle wrapper and the shared rn-oss Gradle home.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)            # push-doctor/
: "${GRADLE_USER_HOME:=$(cd "$ROOT/.." && pwd)/.gradle-home}"
export GRADLE_USER_HOME
export GRADLE_OPTS="${GRADLE_OPTS:--Xmx2g}"
if [ -z "${JAVA_HOME:-}" ] && [ -d /opt/homebrew/opt/openjdk@17 ]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
fi
exec "$ROOT/example/android/gradlew" -p "$HERE/android-core-check" --no-daemon test "$@"
