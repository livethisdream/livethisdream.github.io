#!/usr/bin/env bash
# One-command setup for the wishlist mirror on hermes.
# Run from this folder:   ./setup.sh            (or WISHLIST_PORT=8095 ./setup.sh)
#
# Checks Docker, picks a free local port (or keeps the one in .env), starts the
# stack, waits for the first sync, checks the site answers, and prints the
# Cloudflare Tunnel settings to use. Safe to re-run.
set -euo pipefail
cd "$(dirname "$0")"

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf '\n\033[31mError:\033[0m %s\n' "$*" >&2; exit 1; }

say "1/5 Checking Docker"
command -v docker >/dev/null || die "docker is not installed."
docker compose version >/dev/null 2>&1 || die "'docker compose' (v2) is not available."
docker info >/dev/null 2>&1 || die "can't talk to Docker. Try: sudo usermod -aG docker \$USER (then log in again), or run with sudo."
echo "ok: $(docker compose version --short 2>/dev/null || echo compose v2)"

# Is something already listening on this TCP port (any address)?
port_busy() {
  local p=$1
  if command -v ss >/dev/null; then
    ss -Hltn "sport = :$p" 2>/dev/null | grep -q .
  else
    # /proc/net/tcp{,6}: state 0A = LISTEN; local port is hex after the colon.
    local hex f files=()
    hex=$(printf '%04X' "$p")
    for f in /proc/net/tcp /proc/net/tcp6; do [ -r "$f" ] && files+=("$f"); done
    [ ${#files[@]} -gt 0 ] || return 1
    awk -v h="$hex" '$4=="0A" { n=split($2,a,":"); if (a[n]==h) found=1 } END { exit found ? 0 : 1 }' "${files[@]}"
  fi
}

say "2/5 Choosing a local port"
PORT="${WISHLIST_PORT:-}"
if [ -z "$PORT" ] && [ -f .env ]; then PORT=$(sed -n 's/^WISHLIST_PORT=//p' .env | tail -n1); fi
# If our own container already holds the port, that's fine (re-run).
ours=$(docker compose ps -q web 2>/dev/null || true)
if [ -n "$PORT" ] && port_busy "$PORT" && [ -z "$ours" ]; then
  echo "port $PORT is in use by something else; picking another"
  PORT=""
fi
if [ -z "$PORT" ]; then
  for p in $(seq 8088 8199); do
    if ! port_busy "$p"; then PORT=$p; break; fi
  done
  [ -n "$PORT" ] || die "no free port between 8088 and 8199; set WISHLIST_PORT=<port> and re-run."
fi
echo "WISHLIST_PORT=$PORT" > .env
echo "using 127.0.0.1:$PORT (saved in .env)"

say "3/5 Starting the stack"
docker compose pull -q
docker compose up -d

say "4/5 Waiting for the first sync (up to 2 minutes)"
ok=""
for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/wishlist.json" 2>/dev/null; then ok=1; break; fi
  sleep 2
done
if [ -z "$ok" ]; then
  docker compose logs --tail 20 sync || true
  die "site didn't come up. If the log says the branch 'site-dist' doesn't exist, the first GitHub build after merging hasn't finished yet: wait a few minutes and re-run."
fi
docker compose logs --tail 3 sync | sed 's/^/  /'

say "5/5 Checking pages"
check() { # path, expected code
  local code; code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT$1")
  printf '  %-22s %s\n' "$1" "$code"
  [ "$code" = "$2" ]
}
fail=0
check /wishlist 200 || fail=1
check /wishlist/nr 200 || fail=1
check /wishlist.json 200 || fail=1
check /.git/config 404 || fail=1
code=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "http://127.0.0.1:$PORT/")
printf '  %-22s %s\n' "/" "$code"
[ "$fail" = 0 ] || die "a page check failed (see above)."

# How does cloudflared reach this port?
target="localhost:$PORT"
if docker ps --format '{{.Image}} {{.Names}}' 2>/dev/null | grep -qi cloudflared; then
  ip=$(hostname -I 2>/dev/null | awk '{print $1}')
  target="${ip:-<hermes LAN IP>}:$PORT"
  note="cloudflared runs in Docker here, so 'localhost' would mean its own container. Either use the
  host IP above and change the port line in docker-compose.yml from 127.0.0.1:... to ${ip:-<LAN IP>}:...,
  or attach cloudflared to this compose network and use web:80."
fi

say "Done. The mirror is running on 127.0.0.1:$PORT"
cat <<EOF

Now add the tunnel hostname (one time):
  Cloudflare dashboard -> Zero Trust -> Networks -> Tunnels -> (hermes tunnel)
  -> Public Hostname -> Add a public hostname
      Subdomain:  wishlist
      Domain:     neilandkristi.net
      Service:    HTTP   ${target}
${note:+
  Note: $note
}
Then open https://wishlist.neilandkristi.net (it should redirect to /wishlist).
Updates arrive automatically within ~5 minutes of each GitHub build.
EOF
