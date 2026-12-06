#!/usr/bin/env bash
# Prepares the worktree in the current directory. Ignored generated outputs
# are copied from the source checkout (default: the main worktree) when it has
# a data build; otherwise only the cached downloads are copied and rebuilt.
set -euo pipefail

target=$(git rev-parse --show-toplevel)
source=${1:-$(git worktree list --porcelain | sed -n '1s/^worktree //p')}
source=$(cd -- "$source" && pwd -P)

copy_ignored() {
  git -C "$source" ls-files -z --others --ignored --exclude-standard -- "$@" |
    tar -C "$source" --null -T - -cf - | tar -C "$target" -xpf -
}

built=false
if [[ "$source" != "$target" ]]; then
  if [[ -f "$source/app/assets/data/chars.json" ]]; then
    copy_ignored data app public
    built=true
  else
    copy_ignored data/raw
  fi
fi

cd "$target"
pnpm install
if [[ "$built" != true && ! -f app/assets/data/chars.json ]]; then
  pnpm build:data
fi
