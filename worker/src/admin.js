// The owner's master key: one private link that manages every web list.
//   adminkey (KV) -> sha256 of the master key
//
//   GET  /admin                        -> { claimed }
//   POST /admin/claim                  one time: returns { key }
//   GET  /admin/lists                  X-Admin-Key: status of every allowed list
//   POST /admin/lists/<name>/setup     X-Admin-Key: create the list (no personal link)
//   POST /admin/lists/<name>/reset     X-Admin-Key: new personal edit link { key };
//                                      the old one stops working
//   GET  /admin/marks?list=<name>      X-Admin-Key: { marks: [{ id, at, legacy }] }
//   DELETE /admin/marks/<name>/<id>    X-Admin-Key: clear a bought mark (also the
//                                      older list-less mark for that item)
//   GET  /admin/history[?list=<name>]  X-Admin-Key: { entries: [...] } newest first
//   DELETE /admin/history?key=<key>    X-Admin-Key: remove one history entry
//   GET/PUT /admin/editors             X-Admin-Key: who may sign in (access.js)
// The master key also works as X-Edit-Key on /lists/<name> (see lists.js).
// Lost it? Delete `adminkey` in the KV namespace and claim again.
import { json, sha256, rateLimited, clientIp } from './util.js'
import { allowedSlugs, newKey, isAdmin, cleanName, newListDoc } from './lists.js'
import { marksFor } from './marks.js'
import { listHistory } from './history.js'
import { readEditors, sanitizeEditors, loginConfigured } from './access.js'

// trusted: the caller already verified a signed-in owner (access.js).
export async function handleAdmin(req, env, cors, originOk, path, { trusted = false } = {}) {
  const noStore = { ...cors, 'cache-control': 'no-store' }

  if (path === '/admin' && req.method === 'GET') {
    return json({ claimed: Boolean(await env.MARKS.get('adminkey')) }, 200, noStore)
  }

  if (!originOk) return json({ error: 'forbidden' }, 403, cors)

  if (path === '/admin/claim' && req.method === 'POST' && !trusted) {
    if (await rateLimited(env, 'claim', clientIp(req), 5)) return json({ error: 'slow down' }, 429, cors)
    if (await env.MARKS.get('adminkey')) return json({ error: 'already set up' }, 409, cors)
    const key = newKey()
    await env.MARKS.put('adminkey', await sha256(key))
    return json({ key }, 201, noStore)
  }

  const key = req.headers.get('x-admin-key') ?? ''
  if (!trusted && !(await isAdmin(env, key))) return json({ error: 'wrong master link' }, 403, cors)

  // Who may sign in and edit what (emails stay in KV, never in the repo).
  if (path === '/admin/editors') {
    if (req.method === 'GET') return json({ ...(await readEditors(env)), loginReady: loginConfigured(env) }, 200, noStore)
    if (req.method === 'PUT') {
      const body = await req.json().catch(() => null)
      if (!body) return json({ error: 'bad body' }, 400, cors)
      const ed = sanitizeEditors(env, body)
      // Never drop to zero owners: that would let the next person claim it.
      if (!ed.owners.length && (await readEditors(env)).owners.length)
        return json({ error: 'keep at least one owner' }, 400, noStore)
      await env.MARKS.put('editors', JSON.stringify(ed))
      return json({ ...ed, loginReady: loginConfigured(env) }, 200, noStore)
    }
  }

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

  if (path === '/admin/history') {
    const q = new URL(req.url).searchParams
    if (req.method === 'GET') return json({ entries: await listHistory(env, q.get('list') || null) }, 200, noStore)
    if (req.method === 'DELETE') {
      const k = q.get('key') ?? ''
      if (!/^history:[a-z0-9-]{1,32}:[0-9a-z]+:[0-9a-f]{12}$/.test(k)) return json({ error: 'bad key' }, 400, cors)
      await env.MARKS.delete(k)
      return json({ ok: true }, 200, noStore)
    }
  }

  if (path === '/admin/marks' && req.method === 'GET') {
    const list = new URL(req.url).searchParams.get('list') ?? ''
    if (!allowedSlugs(env).includes(list)) return json({ error: 'not found' }, 404, cors)
    const marks = Object.entries(await marksFor(env, list)).map(([id, v]) => ({ id, at: v.at, legacy: v.legacy }))
    return json({ marks }, 200, noStore)
  }
  const mm = path.match(/^\/admin\/marks\/([a-z0-9-]{1,32})\/([0-9a-f]{12})$/)
  if (mm && req.method === 'DELETE') {
    const [, list, id] = mm
    if (!allowedSlugs(env).includes(list)) return json({ error: 'not found' }, 404, cors)
    await env.MARKS.delete(`mark:${list}:${id}`)
    await env.MARKS.delete(`mark:${id}`)
    return json({ ok: true }, 200, noStore)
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
