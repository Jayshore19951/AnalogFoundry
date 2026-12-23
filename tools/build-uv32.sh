#!/bin/sh
# Development build only. Does not open a serial device or flash a radio.
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
if command -v brew >/dev/null 2>&1; then
  if prefix=$(brew --prefix llvm 2>/dev/null); then PATH="$prefix/bin:$PATH"; fi
  if prefix=$(brew --prefix lld 2>/dev/null); then PATH="$prefix/bin:$PATH"; fi
  export PATH
fi
for tool in clang ld.lld llvm-objcopy; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. On macOS: brew install llvm lld; on Ubuntu: sudo apt install clang lld llvm" >&2; exit 1; }
done
cd "$root/firmware/uv32/src"
grep -Fq 'wxcfg_ = { 0x46435857u, 0, 1, 0 }' main.c || { echo 'Development RX lock missing; refusing build' >&2; exit 1; }
sh build.sh
mkdir -p "$root/build/uv32"
cp wavex-uv32.bin "$root/build/uv32/analogfoundry-uv32-dev.bin"
echo "Receive-only developer artifact: build/uv32/analogfoundry-uv32-dev.bin"
echo "UNTESTED HARDWARE IMAGE. Do not flash. No installation tool is provided."
