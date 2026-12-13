#!/usr/bin/env bash
# Rebuild the BannerHub v7 PC Engine plugin <PLUGIN_VERSION>-50 (default 202) from XiaoJi's 200-50.
#
#   build.sh <pcengine-200-50.apk> <bannerhub.keystore> <out-dir>
#
# Input: stock plugin from a GameHub 7.0.0 install
#   files/plugin_artifacts/pcengine/200-arm64-v8a-<sha>/base.apk
#   sha256 f3d43aded5afda33f28d6e7724c3560bb4b1f4fe10b50b99f36fd24ca06771e4
# Needs: java, python3, zip, zipalign, apksigner and apktool 3.0.3
#   (iBotPeaches release jar, sha256 dbf930b0...14f9423) in $APKTOOL.
# Works under PRoot: apktool decodes with -r (no resources) and builds with
# raw resources, so aapt2 (SIGILL under PRoot) is never run. Only classes.dex
# and classes2.dex are taken from the apktool build; every other entry is
# copied raw from the stock APK.
set -euo pipefail
STOCK=$1 KS=$2 OUT=$3
PV=${PLUGIN_VERSION:-202}; export PLUGIN_VERSION=$PV
HERE=$(cd "$(dirname "$0")" && pwd)
APKTOOL=${APKTOOL:-/root/tools/smalitool/apktool_3.0.3.jar}
BADGE=${BADGE:-$HERE/uy-bannerhub.png}   # 240x72 launch badge (res/uy.png = drawable/wine_logo)
W=$(mktemp -d)
echo "work dir $W"
[ "$(sha256sum < "$STOCK" | cut -d' ' -f1)" = f3d43aded5afda33f28d6e7724c3560bb4b1f4fe10b50b99f36fd24ca06771e4 ] \
  || { echo "not the expected 200-50 base.apk"; exit 1; }

java -Xmx4g -jar "$APKTOOL" d -r -f -o "$W/src" "$STOCK"
sed -i 's/minSdkVersion: .*/minSdkVersion: 29/' "$W/src/apktool.yml"   # keep dex 039
rm -rf "$W/src/smali_classes3" "$W/src/assets" "$W/src/lib" "$W/src/unknown"
python3 -I "$HERE/patch_smali.py" "$W/src" "$HERE"
java -Xmx6g -jar "$APKTOOL" b "$W/src" -o "$W/dex.apk"

mkdir -p "$W/stage/res"
(cd "$W/stage" && unzip -q "$W/dex.apk" classes.dex classes2.dex && unzip -q "$STOCK" AndroidManifest.xml)
python3 -I "$HERE/axml_version.py" "$W/stage/AndroidManifest.xml" "$W/stage/AndroidManifest.xml.new" "$PV" "$PV-50-bannerhub-v7"
mv "$W/stage/AndroidManifest.xml.new" "$W/stage/AndroidManifest.xml"
cp "$BADGE" "$W/stage/res/uy.png"

sign() {  # $1 unsigned zip, $2 output apk
  zipalign -f -p 4 "$1" "$1.aligned"
  apksigner sign --ks "$KS" --ks-pass pass:bannerhub --key-pass pass:bannerhub --ks-key-alias bannerhub \
    --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false \
    --out "$2" "$1.aligned"
  apksigner verify --print-certs "$2" | grep 'SHA-256'
}
cp "$STOCK" "$W/patched.zip"
zip -q -d "$W/patched.zip" META-INF/EGGGAME.SF META-INF/EGGGAME.RSA META-INF/MANIFEST.MF \
  classes.dex classes2.dex AndroidManifest.xml res/uy.png
(cd "$W/stage" && zip -q -9 -X "$W/patched.zip" AndroidManifest.xml classes.dex classes2.dex && zip -q -0 -X "$W/patched.zip" res/uy.png)
cp "$STOCK" "$W/genuine.zip"
zip -q -d "$W/genuine.zip" META-INF/EGGGAME.SF META-INF/EGGGAME.RSA META-INF/MANIFEST.MF

mkdir -p "$OUT"
sign "$W/patched.zip" "$OUT/pcengine-$PV-50-bannerhub-v7.apk"
sign "$W/genuine.zip" "$OUT/pcengine-200-50-bannerhub-v7-resigned.apk"
for f in "$OUT"/pcengine-$PV-50-bannerhub-v7.apk "$OUT"/pcengine-200-50-bannerhub-v7-resigned.apk; do
  echo "$(basename "$f") size=$(stat -c %s "$f") md5=$(md5sum < "$f" | cut -d' ' -f1) sha256=$(sha256sum < "$f" | cut -d' ' -f1)"
done
