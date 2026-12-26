#!/usr/bin/env bash
# Build the engine for Android and put it where the app picks it up.
#   ./build-android.sh                  64-bit ARM, the tablets people have
#   ./build-android.sh x86_64           the emulator
# Needs ANDROID_HOME with an NDK in it, and `rustup target add` for the targets.
set -euo pipefail
cd "$(dirname "$0")"
ndk=${ANDROID_NDK_HOME:-$(ls -d "$ANDROID_HOME"/ndk/* | sort -V | tail -1)}
bin=$ndk/toolchains/llvm/prebuilt/$(uname -s | tr '[:upper:]' '[:lower:]')-x86_64/bin
api=29
for abi in "${@:-arm64-v8a}"; do
  case $abi in
    arm64-v8a) target=aarch64-linux-android ;;
    x86_64) target=x86_64-linux-android ;;
    *) echo "unknown ABI: $abi" >&2; exit 1 ;;
  esac
  key=${target//-/_}
  export "CC_$key=$bin/$target$api-clang" "CXX_$key=$bin/$target$api-clang++" "AR_$key=$bin/llvm-ar"
  export "CARGO_TARGET_${key^^}_LINKER=$bin/$target$api-clang"
  # Google Play needs native code that loads on tablets with 16 KB memory pages.
  export "CARGO_TARGET_${key^^}_RUSTFLAGS=-Clink-arg=-Wl,-z,max-page-size=16384"
  export ANDROID_NDK_HOME=$ndk ANDROID_NDK_ROOT=$ndk
  cargo build --lib --profile dist --target "$target"
  mkdir -p "../app/src/main/jniLibs/$abi"
  cp "target/$target/dist/libbrushflow_engine.so" "../app/src/main/jniLibs/$abi/"
done
