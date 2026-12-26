# Handoff: wishlists

> **Replaced (Dec 2026):** wishlist.neilandkristi.net is a separate app with its
> own accounts and its own `/api`, kept in the private Gitea repo
> `nrogers/wishlist`. The mirror described here isn't in use. Don't route this
> repo's Worker onto that hostname or put Cloudflare Access in front of it.

Context for whoever picks this up next (a person or a Claude Code session,
e.g. one running on **hermes**). Last updated 2026-12-04.

## What exists

| Piece | Where | Notes |
|---|---|---|
| Site (React + Vite SPA) | `web/` | Deployed by `.github/workflows/pages-deploy.yml` to **livethisdream.github.io** on every push to `main`. |
| Overview | `/wishlist` | A card per list, from `LISTS` in `web/src/lib/wishlist.ts`. |
| Neil's list | `/wishlist/nr` | Built from `pages/wishlist.md`, the raw Obsidian note, by `web/scripts/build-wishlist.mjs`. Photos come from the shared lookup in `worker/src/preview.js`; pin one with `![](image-link)` on the item's line. |
| Obsidian sync | `gitea/wishlist-sync.yml` | Gitea Action in the vault repo pushes `_Wishlist.md` to `pages/wishlist.md` (token: `GH_WISHLIST_TOKEN`). One-way. |
| Web-managed lists | `/wishlist/<name>`, editor at `/wishlist/<name>/edit` (Photo link field, Find photo, Find missing photos) | Stored in the Worker's KV. Names allowed by `ALLOWED_LISTS` in `worker/wrangler.toml`: kmr, avi, luka, ezra, judah. |
| Manage page | `/wishlist/admin` | The owner's **master link** (`#key=…`) edits every list, sets lists up, and issues or replaces personal edit links. Lost? Delete KV key `adminkey` and create it again. |
| Bought history | `/wishlist/admin` → Bought history | When a marked item is received or deleted (web lists: on save; Neil's: next cron after it's checked off), it's kept as `history:<list>:…`. |
| Bought marks | Worker `/marks?list=<list>` | Per list (`mark:<list>:<id>`); older list-less `mark:<id>` keys still count until cleared on the manage page (**Bought marks**). Hidden by default. |
| Worker (API) | `worker/` (cron every 3 h: missing-photo backfill + mark cleanup) | Cloudflare Worker + KV namespace `wishlist-marks`. Deployed by `.github/workflows/worker-deploy.yml` (secret `CLOUDFLARE_API_TOKEN`) on pushes touching `worker/`. The site finds its URL at build time. |
| Self-hosted mirror | `deploy/hermes/` | **wishlist.neilandkristi.net**: same site, same Worker and data, served from hermes through the Cloudflare Tunnel. Pulls the `site-dist` branch, which each Pages build force-pushes. |
| 404 page | `web/src/pages/NotFound.tsx` | Spectrum waterfall painting "404 PAGE NOT FOUND". |

Keys are only ever stored hashed (SHA-256). Nothing secret is in this repo.

## Next steps

### 1. Bring up the mirror on hermes  ← in progress
On hermes (Docker Compose; Caddy already runs there for other things; the
tunnel is managed from the Cloudflare dashboard; 8088 may be taken):

```sh
git clone https://github.com/livethisdream/livethisdream.github.io.git
cd livethisdream.github.io/deploy/hermes
./setup.sh          # picks a free port, starts the stack, checks it, prints tunnel settings
```

Then add the tunnel public hostname it prints (`wishlist.neilandkristi.net`
→ `HTTP localhost:<port>`), and open https://wishlist.neilandkristi.net.

- `setup.sh` fails with "site-dist doesn't exist": the first Pages build
  after PR #30 hasn't finished yet. Re-run in a few minutes.
- cloudflared runs in Docker: `setup.sh` explains the host-IP or shared-network
  options.
- Prefer the existing Caddy? See `deploy/hermes/README.md`.

### 2. Login for editing on the mirror (Cloudflare Access)  ← not started
Agreed design: **public viewing, login-protected editing**, only on
wishlist.neilandkristi.net. github.io keeps the link-based editing.

- Add a Worker **route** `wishlist.neilandkristi.net/api/*` (zone
  neilandkristi.net is in the same Cloudflare account) so the site calls
  same-origin `/api/…`. Strip `/api` in the Worker router.
- Add a Cloudflare Access application (one-time email code) covering the
  editing and admin API paths, plus `/wishlist/*/edit` and `/wishlist/admin`
  for the UI. Leave viewing and `/api/marks` public.
- In the Worker, verify the `Cf-Access-Jwt-Assertion` JWT (team domain + AUD,
  set as Worker vars) and map **email → lists**: owner email = all lists, KMR =
  `kmr`, kids' lists managed by the owner unless they get emails. Accept this
  alongside the existing keys.
- **Needed from Neil:** the email addresses for each editor.

## How we work

- Branch `ccr-c696d478-bh68p5` → PR to `main`. Merge only when Neil says
  "merge" (squash). Use `gh api` REST for GitHub; `gh pr` is unavailable.
- Before pushing: in `web/`, run `npm run build` and `npm run lint`. For UI
  changes, take Playwright screenshots at phone width (390px) and desktop, in
  light and dark mode.
- Test Worker changes with `npx wrangler@4 dev` and curl or Playwright
  (`--var ALLOWED_LISTS:… --var WISHLIST_URL:…`).
- Neil prefers brief answers (a few bullets and a recommendation) and calm
  visuals: site blue, tinted panels, no rainbow colors.
- Adding a person: append to `ALLOWED_LISTS` and `LISTS`, merge, then use
  **Set up** on `/wishlist/admin`.
