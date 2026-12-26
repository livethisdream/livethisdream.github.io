// Wishlist API (Cloudflare Worker): bought marks for every list, plus
// storage for web-managed lists. See marks.js and lists.js.
import { json } from './util.js'
import { handleMarks, pruneMarks } from './marks.js'
import { handleLists, allowedSlugs } from './lists.js'
import { backfillList } from './backfill.js'
import { handleAdmin } from './admin.js'

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('origin') ?? ''
    const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim())
    const originOk = allowed.includes(origin)
    const cors = {
      'access-control-allow-origin': originOk ? origin : allowed[0],
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': 'content-type, x-undo-token, x-edit-key, x-admin-key',
      vary: 'origin',
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

    const { pathname } = new URL(req.url)
    try {
      if (pathname === '/marks' || pathname.startsWith('/marks/')) return await handleMarks(req, env, cors, originOk, pathname)
      if (pathname.startsWith('/lists/')) return await handleLists(req, env, cors, originOk, pathname, ctx)
      if (pathname === '/admin' || pathname.startsWith('/admin/')) return await handleAdmin(req, env, cors, originOk, pathname)
    } catch (e) {
      return json({ error: 'server error', detail: String(e?.message ?? e) }, 500, cors)
    }
    return json({ error: 'not found' }, 404, cors)
  },

  // Every 3 hours (see [triggers] in wrangler.toml): look up one missing
  // photo per web list (the free plan allows ~50 outbound requests per run,
  // and one lookup can take ~10), then drop marks for items that are gone.
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        for (const slug of allowedSlugs(env)) await backfillList(env, slug, 1).catch(() => 0)
        await pruneMarks(env).catch(() => 0)
      })(),
    )
  },
}
