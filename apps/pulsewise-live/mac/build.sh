#!/bin/bash
# Builds PulseWise Live.app into ./build (Command Line Tools are enough). A failed build leaves the old app in place.
#   ./build.sh             for this Mac
#   ./build.sh --release   for Apple silicon and Intel, zipped with its sha256 into ../Releases
set -euo pipefail
cd "$(dirname "$0")"
kinds=("$(uname -m)"); [ "${1:-}" = --release ] && kinds=(arm64 x86_64)
APP="build/PulseWise Live.app"
built=()
for kind in "${kinds[@]}"; do
  how=(-c release --triple "$kind-apple-macosx" --scratch-path ".build/$kind")
  if ! swift build "${how[@]}" > .build-log.txt 2>&1; then
    sed "s,\x1b\[[0-9;]*m,,g" .build-log.txt | grep -E "^/.*error:|^error:" | sort -u | head -20; echo "BUILD FAILED ($kind)"; exit 1
  fi
  built+=("$(swift build "${how[@]}" --show-bin-path)/PulseWiseLive")
done
rm -rf "$APP.tmp"; mkdir -p "$APP.tmp/Contents/MacOS" "$APP.tmp/Contents/Resources"
lipo -create "${built[@]}" -output "$APP.tmp/Contents/MacOS/PulseWiseLive"
cp Resources/Info.plist "$APP.tmp/Contents/"; cp Resources/AppIcon.icns "$APP.tmp/Contents/Resources/"
# The names of this Mac's folders, which the compiler leaves in for a debugger, don't ship.
strip -S "$APP.tmp/Contents/MacOS/PulseWiseLive" 2>/dev/null
if grep -qa "/Users/" "$APP.tmp/Contents/MacOS/PulseWiseLive"; then echo "NOT BUILT FOR SHARING: a folder path of this Mac is still inside the app"; [ "${1:-}" != --release ] || exit 1; fi
codesign --force --sign - "$APP.tmp" 2>/dev/null
rm -rf "$APP"; mv "$APP.tmp" "$APP"
echo "built: $PWD/$APP ($(lipo -archs "$APP/Contents/MacOS/PulseWiseLive"))"
[ "${1:-}" = --release ] || exit 0
version="$(plutil -extract CFBundleShortVersionString raw Resources/Info.plist)"; mkdir -p ../Releases
zip="../Releases/PulseWise-Live_$version.zip"
[ ! -e "$zip" ] || { echo "$zip is there already: raise the version in Resources/Info.plist"; exit 1; }
ditto -c -k --norsrc --keepParent "$APP" "$zip"
echo "zipped: $zip"; shasum -a 256 "$zip" | cut -d' ' -f1 | tee "$zip.sha256"
