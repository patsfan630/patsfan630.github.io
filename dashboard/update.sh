#!/usr/bin/env bash
# Fetches the newest version of the dashboard from GitHub.
# Runs by itself every 30 minutes once install.sh has been run.
# The page on the TV reloads on its own when its files change.
set -uo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR" || exit 0

before="$(git rev-parse HEAD 2>/dev/null)" || { echo "Not a git folder; nothing to update."; exit 0; }
if ! git pull --ff-only --quiet; then
  echo "Could not update just now (no internet, or files were changed by hand). Will try again later."
  exit 0
fi
after="$(git rev-parse HEAD)"
[[ "$before" == "$after" ]] && exit 0
echo "Updated from ${before:0:7} to ${after:0:7}"

# New calendar tools needed?
if ! git diff --quiet "$before" "$after" -- requirements.txt && [[ -x "$DIR/.venv/bin/pip" ]]; then
  "$DIR/.venv/bin/pip" install --quiet -r "$DIR/requirements.txt" || echo "Could not install the updated calendar tools."
fi
# The helper program itself changed: restart it so the new version runs.
if ! git diff --quiet "$before" "$after" -- dashboard.py requirements.txt; then
  systemctl --user restart family-dashboard.service && echo "Helper program restarted."
fi
exit 0
