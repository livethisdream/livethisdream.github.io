// The owner's master key: one private link that manages every web list.
//   adminkey (KV) -> sha256 of the master key
//
//   GET  /admin                        -> { claimed }
//   POST /admin/claim                  one time: returns { key }
//   GET  /admin/lists                  X-Admin-Key: status of every allowed list
//   POST /admin/lists/<name>/setup     X-Admin-Key: create the list (no personal link)
//   POST /admin/lists/<name>/reset     X-Admin-Key: new personal edit link { key };
//                                      the old one stops working
// The master key also works as X-Edit-Key on /lists/<name> (see lists.js).
// Lost it? Delete `adminkey` in the KV namespace and claim again.
import { json, sha256, rateLimited, clientIp } from './util.js'
import { allowedSlugs, newKey, isAdmin, cleanName, newListDoc } from './lists.js'

export async function handleAdmin(req, env, cors, originOk, path) {
  const noStore = { ...cors, 'cache-control': 'no-store' }

  if (path === '/admin' && req.method === 'GET') {
    return json({ claimed: Boolean(await env.MARKS.get('adminkey')) }, 200, noStore)
  }

  if (!originOk) return json({ error: 'forbidden' }, 403, cors)

  if (path === '/admin/claim' && req.method === 'POST') {
    if (await rateLimited(env, 'claim', clientIp(req), 5)) return json({ error: 'slow down' }, 429, cors)
    if (await env.MARKS.get('adminkey')) return json({ error: 'already set up' }, 409, cors)
    const key = newKey()
    await env.MARKS.put('adminkey', await sha256(key))
    return json({ key }, 201, noStore)
  }

  const key = req.headers.get('x-admin-key') ?? ''
  if (!(await isAdmin(env, key))) return json({ error: 'wrong master link' }, 403, cors)

  if (path === '/admin/lists' && req.method === 'GET') {
    const lists = []
    for (const slug of allowedSlugs(env)) {
      const doc = await env.MARKS.get(`list:${slug}`, 'json')
      const items = doc ? doc.sections.flatMap((s) => s.items) : []
      lists.push({
        slug,
        setUp: Boolean(doc),
        title: doc?.title ?? null,
        count: items.filter((i) => !i.received).length,
        updated: doc?.updated ?? null,
        personalLink: Boolean(await env.MARKS.get(`listkey:${slug}`)),
      })
    }
    return json({ lists }, 200, noStore)
  }

  const m = path.match(/^\/admin\/lists\/([a-z0-9-]{1,32})\/(setup|reset)$/)
  if (m && req.method === 'POST') {
    const [, slug, action] = m
    if (!allowedSlugs(env).includes(slug)) return json({ error: 'not found' }, 404, cors)
    const sent = await req.json().catch(() => ({}))
    let doc = await env.MARKS.get(`list:${slug}`, 'json')
    if (!doc) {
      doc = newListDoc(cleanName(sent?.name, slug))
      await env.MARKS.put(`list:${slug}`, JSON.stringify(doc))
    }
    if (action === 'setup') return json({ list: doc }, 200, noStore)
    const personal = newKey()
    await env.MARKS.put(`listkey:${slug}`, await sha256(personal))
    return json({ key: personal }, 200, noStore)
  }

  return json({ error: 'not found' }, 404, cors)
}
