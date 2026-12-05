#!/usr/bin/env bash
# Builds and packs auto-mode, the one package at the repo root, and lists its tarball with its
# SHA-256. The pack job in main.yml runs it with no credential, so the build never shares a runner
# with one; the shared npm-publish.yml only checks the digest and publishes the tarball.
# zgeoff/tools' scripts/src/release/pack-npm-tarballs.sh packs each package under packages/, which
# auto-mode lacks, so this script packs the root in the same output shape.
# Run from the repo root. Usage: pack-npm-tarballs.sh
# Env: TARBALLS, the folder to write the tarball to, in an auto-mode/ subfolder;
#      GITHUB_OUTPUT, the step's output file (unset: no output).
# Writes packed=<JSON array> to $GITHUB_OUTPUT: one entry, with folder, name, version, file
# (relative to $TARBALLS) and sha256.
set -euo pipefail

out=${TARBALLS:?TARBALLS is not set}
name=$(jq -r .name package.json)
version=$(jq -r .version package.json)

bun run build

mkdir -p "$out/$name"
bun pm pack --destination "$out/$name"

file=$(cd "$out" && ls "$name"/*.tgz)
sha256=$(sha256sum "$out/$file" | cut -d' ' -f1)
echo "packed $name@$version: $file $sha256"

packed=$(jq -nc --arg name "$name" --arg version "$version" --arg file "$file" --arg sha256 "$sha256" \
  '[{folder: ".", name: $name, version: $version, file: $file, sha256: $sha256}]')

if [ -n "${GITHUB_OUTPUT:-}" ]; then
  echo "packed=$packed" >> "$GITHUB_OUTPUT"
fi
