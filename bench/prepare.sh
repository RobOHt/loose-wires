#!/bin/sh
# Makes the two copies of the App Kit template that bench/run.ts gives to the agents:
#   asis2    main (3e120a0) with pull request 7 (d41c297) merged, the best version there is
#   patched  the same, with patches/app-kit-template.patch
# Usage: RUNS_DIR=runs sh bench/prepare.sh
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
out=${RUNS_DIR:-$root/runs}/templates
mkdir -p "$out"
work=$(mktemp -d)
git clone -q https://github.com/taskade/app-kit-template.git "$work/kit"
cd "$work/kit"
git checkout -q 3e120a0
git fetch -q origin pull/7/head
git merge -q --no-edit d41c2972347e0d1f53cfcd8b0201cd88f26a801a
npm ci --ignore-scripts --no-audit --no-fund --silent
for arm in asis2 patched; do
  rm -rf "$out/$arm"
  cp -R "$work/kit" "$out/$arm"
  cd "$out/$arm"
  if [ "$arm" = patched ]; then git apply "$root/patches/app-kit-template.patch"; fi
  # Each agent gets a clean history, as "Use this template" gives a person.
  rm -rf .git dist
  git init -q -b main && git add -A && git commit -q -m "Initial commit"
done
echo "ready: $out/asis2 and $out/patched"
