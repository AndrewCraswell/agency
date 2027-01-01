#!/usr/bin/env bash
# Build once for the Linux x64 publisher. The published package includes the addon.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

if [[ "$(uname -sm)" != "Linux x86_64" ]]; then
  echo "Build the publisher's native encoder on Linux x64." >&2
  exit 1
fi
if ! pkg-config --exists libpng && [[ "${GITHUB_ACTIONS:-}" == true ]]; then
  sudo apt-get update
  sudo apt-get install --yes libpng-dev
fi

# Use the same libwebp as the benchmark. Keep its symbols private so other
# codecs in this process can use their own versions.
archive=libwebp-1.6.0-linux-x86-64.tar.gz
curl --fail --silent --show-error --retry 3 \
  "https://storage.googleapis.com/downloads.webmproject.org/releases/webp/$archive" -o "$work/$archive"
echo "1c5ffab71efecefa0e3c23516c3a3a1dccb45cc310ae1095c6f14ae268e38067  $work/$archive" | sha256sum --check
tar -xzf "$work/$archive" --strip-components=1 -C "$work"

node_headers=$(node -p 'require("node:path").resolve(process.execPath, "../../include/node")')
cc -std=c17 -Wall -Werror -O3 -fPIC -shared -I"$node_headers" -I"$work/include" \
  encode.c -Wl,--exclude-libs,ALL "$work/lib/libwebp.a" "$work/lib/libsharpyuv.a" \
  $(pkg-config --cflags --libs libpng) -lm -pthread -o "$work/encode.node"
node -e 'require(process.argv[1])' "$work/encode.node"
mkdir -p ../dist/native
cp libwebp-COPYING ../dist/native/
mv "$work/encode.node" ../dist/native/encode-linux-x64.node
