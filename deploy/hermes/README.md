# wishlist.neilandkristi.net on hermes

A second home for the wishlists: same site, **same lists** (it uses the same
Cloudflare Worker as livethisdream.github.io), served from hermes through the
Cloudflare Tunnel.

How it updates: every GitHub Pages build also force-pushes the built site to
the `site-dist` branch. The `sync` container pulls that branch every 5 minutes;
the `web` container (Caddy) serves it on `127.0.0.1:8088`.

## Set up (one time)

Quickest: `./setup.sh` in this folder does steps 1 and prints step 2's
settings (free port, start, checks). Or by hand:


1. On hermes, copy this folder somewhere (e.g. `~/wishlist`) and start it:
   ```sh
   echo WISHLIST_PORT=8088 > .env  # any free port
   docker compose up -d
   docker compose logs -f sync     # should say "cloned Site build …"
   curl -I http://127.0.0.1:8088/wishlist   # 200 (use your port)
   ```
2. Cloudflare dashboard → Zero Trust → Networks → Tunnels → your hermes
   tunnel → **Public Hostname** → Add:
   - Subdomain `wishlist`, domain `neilandkristi.net`
   - Service: `HTTP` → `localhost:<your port>` (8088 by default)
     (if cloudflared runs in Docker rather than on the host, use the host's
     LAN IP, or put cloudflared on this compose network and use `web:80`)
3. Open https://wishlist.neilandkristi.net — it redirects to `/wishlist`.

Port 8088 taken? Find a free one (`ss -ltn | grep :8090` prints nothing if
8090 is free), put `WISHLIST_PORT=8090` in a `.env` file next to
`docker-compose.yml`, run `docker compose up -d`, and point the tunnel at
`localhost:8090`. Already running Caddy for other sites? You can instead add
the `:80 { … }` block from `Caddyfile` to it as `http://wishlist.neilandkristi.net`
with `root` pointing at the synced folder; the compose file is just the
simplest self-contained option.

## Notes

- Editing works the same as on github.io for now (master link / personal
  links). Links made on one site work on the other; each browser remembers
  them per site, so open your master link once on each.
- Updates from Obsidian or the editor show here as soon as the next GitHub
  build lands (bought marks and web-list edits are instant on both sites).

## Email login for editing (Cloudflare Access)

Viewing stays public; the editors and the manage page on this hostname ask
for a one-time email code. The Worker answers same-origin at `/api/*` here
(route in `worker/wrangler.toml`) and checks the signed-in email against the
**Logins** section of the manage page.

1. Cloudflare dashboard → **Zero Trust** → Access → Applications → **Add an
   application** → **Self-hosted**.
   - Name: `Wishlist editing`; Session duration: `1 month`
   - Destinations (add three, all on `wishlist.neilandkristi.net`):
     `api/edit/*`, `wishlist/admin`, `wishlist/*/edit`
   - Policy: **Allow**, Include → **Emails** → everyone who should edit
   - Login methods: **One-time PIN**
2. From the application's overview copy the **Application Audience (AUD)
   tag**, and from Zero Trust → Settings the **team domain**
   (`<team>.cloudflareaccess.com`).
3. GitHub → repo Settings → Secrets and variables → Actions → **Variables**:
   `ACCESS_TEAM_DOMAIN` = the team domain, `ACCESS_AUD` = the AUD tag. Then
   Actions → **Deploy wishlist Worker** → Run workflow.
4. On the manage page (`/wishlist/admin`), fill in **Logins**: owners (edit
   every list and this page) and each person's list, then Save. The note
   there says "switched on" once step 3 has deployed.

Master and personal links keep working on both sites.
