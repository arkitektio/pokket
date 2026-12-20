#!/usr/bin/env bash
# Sign the app into a konstruktor test hub on a running emulator, and check it
# stays up: launch, type the hub's address on the login screen, connect, let
# scripts/ci/hub-approve.py accept the code as the hub's user, and wait on
# Home. A crash at any point fails the run; logcat, screen dumps and
# screenshots land in <out-dir> either way.
#
#   hub-e2e-android.sh <apk> <hub-dir> <out-dir>
#
# The hub advertises localhost; `adb reverse` makes that the runner's hub on
# the emulator too, for the gateway and every service behind it.
set -uo pipefail

APK="$1"
HUB="$2"
OUT="$3"
PKG=live.arkitekt.pokket
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"

GATEWAY="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["gateway_url"])' "$HUB/secrets/access.json")"
PORT="$(python3 -c 'import sys,urllib.parse;print(urllib.parse.urlparse(sys.argv[1]).port or 80)' "$GATEWAY")"
step=0

shot() {
  step=$((step + 1))
  local name; name="$(printf '%02d-%s' "$step" "$1")"
  adb exec-out screencap -p >"$OUT/$name.png" 2>/dev/null || true
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml "$OUT/$name.xml" >/dev/null 2>&1 || true
}

launch() { adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; }

alive() { adb shell pidof "$PKG" >/dev/null 2>&1; }

finish() {
  local verdict="$1" reason="$2"
  shot "end"
  adb logcat -d >"$OUT/logcat.txt" 2>/dev/null || true
  # What a crash leaves: Java's, React Native's, and native (tombstone) traces.
  grep -E "AndroidRuntime|ReactNativeJS|ReactNative|FATAL|libc  |DEBUG   |Reanimated|Worklets|expo-updates|ExpoUpdates" "$OUT/logcat.txt" >"$OUT/crash.txt" || true
  echo "::group::app log (crash, JS, React Native)"
  tail -n 300 "$OUT/crash.txt"
  echo "::endgroup::"
  if [ "$verdict" = pass ]; then echo "PASS: $reason"; exit 0; fi
  echo "::error::$reason"
  exit 1
}

# The center of the first node whose attribute matches, from a fresh dump.
center_of() {
  local attr="$1" value="$2"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml "$OUT/last-dump.xml" >/dev/null 2>&1
  python3 - "$OUT/last-dump.xml" "$attr" "$value" <<'PY'
import re, sys, xml.etree.ElementTree as ET
path, attr, value = sys.argv[1:]
for node in ET.parse(path).iter("node"):
    if re.fullmatch(value, node.get(attr, "")):
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
        print((x1 + x2) // 2, (y1 + y2) // 2)
        break
PY
}

tap() {
  local attr="$1" value="$2" tries="${3:-20}" at
  for _ in $(seq "$tries"); do
    at="$(center_of "$attr" "$value")"
    if [ -n "$at" ]; then adb shell input tap $at; return 0; fi
    alive || finish fail "the app closed while waiting for $value"
    sleep 1.5
  done
  return 1
}

adb reverse "tcp:$PORT" "tcp:$PORT"
adb install -r -g "$APK" >/dev/null || finish fail "could not install $APK"
adb logcat -c
launch

# 1. It opens on the login screen, and stays open.
sleep 15
alive || finish fail "the app closed at launch, before signing in"
shot "launched"

# The login screen's words: the released app's ("Advanced", "Connect") and
# this one's ("Change" opens the server sheet, "Sign in to <host>"), since
# this script runs against both.
OPEN_ADDRESS='Advanced|Change'
SIGN_IN='Connect|Sign in to .*'
ON_LOGIN='Advanced|Connect|Change|Sign in|Sign in to .*|Signing in'

# 2. Type the hub's address (under "Advanced", or in "Change"'s sheet), and sign in.
tap text "$OPEN_ADDRESS" 30 || finish fail "no login screen (no 'Advanced' or 'Change')"
sleep 1
tap class 'android.widget.EditText' || finish fail "no address field"
adb shell input keycombination 113 29 2>/dev/null || true # ctrl+a
adb shell input keyevent KEYCODE_DEL
adb shell input text "$GATEWAY"
adb shell input keyevent KEYCODE_BACK # the keyboard
sleep 1
shot "address"
since="$(date +%s)"
tap text "$SIGN_IN" || finish fail "no 'Connect' or 'Sign in to' button"

# 3. The app asks for a code and opens the configure page (a browser, if the
#    image has one); approve it as the hub's user, then come back to the app.
python3 "$HERE/hub-approve.py" "$HUB" --since "$((since - 5))" --timeout 120 || finish fail "the sign-in was not approved"
sleep 3
launch

# 4. Signed in: the login screen goes, and the app stays up on Home.
for _ in $(seq 40); do
  alive || finish fail "the app closed after signing in"
  if ! center_of text "$ON_LOGIN" | grep -q .; then break; fi
  sleep 2
done
shot "signed-in"
sleep 20
alive || finish fail "the app closed on Home"
shot "home"

# 5. Relaunch, signed in: the start a phone sees every day.
adb shell am force-stop "$PKG"
launch
sleep 20
alive || finish fail "the app closed when relaunched signed in"
shot "relaunched"

center_of text "$ON_LOGIN" | grep -q . && finish fail "still on the login screen after approving"
finish pass "signed in, Home stays up, and a relaunch too"
