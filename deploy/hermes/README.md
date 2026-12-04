# wishlist.neilandkristi.net on hermes

A second home for the wishlists: same site, **same lists** (it uses the same
Cloudflare Worker as livethisdream.github.io), served from hermes through the
Cloudflare Tunnel.

How it updates: every GitHub Pages build also force-pushes the built site to
the `site-dist` branch. The `sync` container pulls that branch every 5 minutes;
the `web` container (Caddy) serves it on `127.0.0.1:8088`.

## Set up (one time)

1. On hermes, copy this folder somewhere (e.g. `~/wishlist`) and start it:
   ```sh
   docker compose up -d
   docker compose logs -f sync     # should say "cloned Site build …"
   curl -I http://127.0.0.1:8088/wishlist   # 200
   ```
2. Cloudflare dashboard → Zero Trust → Networks → Tunnels → your hermes
   tunnel → **Public Hostname** → Add:
   - Subdomain `wishlist`, domain `neilandkristi.net`
   - Service: `HTTP` → `localhost:8088`
     (if cloudflared runs in Docker rather than on the host, use the host's
     LAN IP, or put cloudflared on this compose network and use `web:80`)
3. Open https://wishlist.neilandkristi.net — it redirects to `/wishlist`.

Port 8088 taken? Change the left side of `127.0.0.1:8088:80` and the tunnel
service to match. Already running Caddy for other sites? You can instead add
the `:80 { … }` block from `Caddyfile` to it as `http://wishlist.neilandkristi.net`
with `root` pointing at the synced folder; the compose file is just the
simplest self-contained option.

## Notes

- Editing works the same as on github.io for now (master link / personal
  links). Links made on one site work on the other; each browser remembers
  them per site, so open your master link once on each.
- Updates from Obsidian or the editor show here as soon as the next GitHub
  build lands (bought marks and web-list edits are instant on both sites).
