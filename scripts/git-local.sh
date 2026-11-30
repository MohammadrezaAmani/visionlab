#!/usr/bin/env sh
# This workspace reserves .git as read-only. A regular clone uses normal Git.
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
if [ -f "$root/.git-local/HEAD" ]; then
  exec git --git-dir="$root/.git-local" --work-tree="$root" "$@"
fi
exec git -C "$root" "$@"
