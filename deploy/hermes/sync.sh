#!/bin/sh
# Keep /srv/site at the newest build on the site-dist branch.
set -u
DEST=/srv/site
while true; do
  if [ -d "$DEST/.git" ]; then
    if git -C "$DEST" fetch -q --depth 1 origin "$BRANCH"; then
      old=$(git -C "$DEST" rev-parse HEAD)
      git -C "$DEST" reset -q --hard FETCH_HEAD && git -C "$DEST" clean -qfdx
      new=$(git -C "$DEST" rev-parse HEAD)
      [ "$old" != "$new" ] && echo "$(date -u +%FT%TZ) updated to $(git -C "$DEST" log -1 --format=%s)"
    else
      echo "$(date -u +%FT%TZ) fetch failed; keeping current site" >&2
    fi
  else
    # First run: the volume may be empty or hold leftovers.
    find "$DEST" -mindepth 1 -maxdepth 1 -exec rm -rf {} + 2>/dev/null
    if git clone -q --depth 1 -b "$BRANCH" "$REPO" "$DEST"; then
      echo "$(date -u +%FT%TZ) cloned $(git -C "$DEST" log -1 --format=%s)"
    else
      echo "$(date -u +%FT%TZ) clone failed; retrying" >&2
      sleep 30
      continue
    fi
  fi
  sleep "$INTERVAL"
done
