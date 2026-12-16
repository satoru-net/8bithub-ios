#!/bin/bash
# シミュレータ用に ビルドする。使い方: scripts/build_sim.sh ["iPhone 8"]
set -euo pipefail
cd "$(dirname "$0")/.."
DEVICE="${1:-iPhone 17 Pro Max}"
# ストア用と 同じ iOS 16.0 (古い Mac で iOS 15 の シミュレータを 使う ときは HUB_IOS_MIN=15.0)
export HUB_IOS_MIN="${HUB_IOS_MIN:-16.0}"
python3 scripts/gen_xcodeproj.py
xcodebuild -project EightBitHub.xcodeproj -scheme EightBitHub -configuration Debug \
  -sdk iphonesimulator -destination "platform=iOS Simulator,name=$DEVICE" \
  -derivedDataPath build/DerivedData build 2>&1 | grep -E "error:|warning: |BUILD (SUCCEEDED|FAILED)" || true
test -d build/DerivedData/Build/Products/Debug-iphonesimulator/EightBitHub.app
echo "app: $(pwd)/build/DerivedData/Build/Products/Debug-iphonesimulator/EightBitHub.app"
