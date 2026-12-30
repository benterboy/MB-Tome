#!/usr/bin/env bash
# Lädt die eingebaute Sprecherstimme (Supertonic 3, int8) und die Laufzeit sherpa-onnx – mit Prüfsummen.
set -euo pipefail; cd "$(dirname "$0")/.."
B=https://github.com/k2-fsa/sherpa-onnx/releases/download; M=sherpa-onnx-supertonic-3-tts-int8-2026-05-11; V=2.0.4; T=$(mktemp -d)
curl -fsSL --retry 5 -o "$T/m.tar.bz2" "$B/tts-models/$M.tar.bz2"; curl -fsSL --retry 5 -o "$T/s.aar" "$B/v$V/sherpa-onnx-$V.aar"
echo "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427  $T/m.tar.bz2" | sha256sum -c -
echo "1a0408dd0b315e20c2f7a340476c56e5581e923f44e0dc38e9f7750640905efc  $T/s.aar" | sha256sum -c -
mkdir -p android/app/src/main/assets/voice android/app/libs; tar xjf "$T/m.tar.bz2" -C "$T"
cp "$T/$M"/{*.onnx,*.bin,tts.json,LICENSE} android/app/src/main/assets/voice/; cp "$T/s.aar" "android/app/libs/sherpa-onnx-$V.aar"; rm -rf "$T"
