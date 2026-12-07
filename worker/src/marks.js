// "Someone bought this" marks. Each mark belongs to one list, so the same
// product on two people's lists (or two items both called "Socks") are
// separate. Anyone with the link can mark an item; the browser that marked
// it gets an undo token for UNDO_MINUTES.
//
//   GET    /marks?list=<list>       -> { marks: { <id>: { at } } }
//   POST   /marks/<list>/<id>       -> { token, at }      (409 if already marked)
//   DELETE /marks/<list>/<id>       header X-Undo-Token   (within the undo window)
//
// <list> is "nr" (Neil's, from wishlist.json) or a web list's name.
// Keys: mark:<list>:<id>. Older marks were stored as mark:<id> (no list);
// they still count, for every list holding that id, until cleared on the
// manage page. Old clients' /marks and /marks/<id> routes keep working.
import { json, sha256, rateLimited, clientIp } from './util.js'
import { allListItemIds, allowedSlugs } from './lists.js'
import { recordIfBought } from './history.js'

const UNDO_MINUTES = 10
const MARKS_PER_HOUR = 10
const ID = /^[0-9a-f]{12}$/
const LIST = /^[a-z0-9][a-z0-9-]{0,31}$/

const snapshot = (i, base) => ({
  title: i.title,
  url: i.url ?? null,
  image: i.image ? new URL(i.image, base).href : null, // Neil's photos are site-relative
})

// Open items on one list: id -> { title, url, image }.
export async function itemsFor(env, list) {
  if (list === 'nr') {
    const res = await fetch(env.WISHLIST_URL, { cf: { cacheTtl: 300, cacheEverything: true } })
    if (!res.ok) throw new Error('wishlist fetch failed')
    const data = await res.json()
    return new Map(data.sections.flatMap((s) => s.items).map((i) => [i.id, snapshot(i, env.WISHLIST_URL)]))
  }
  if (!allowedSlugs(env).includes(list)) return new Map()
  const doc = await env.MARKS.get(`list:${list}`, 'json')
  return new Map((doc?.sections ?? []).flatMap((s) => s.items.filter((i) => !i.received)).map((i) => [i.id, snapshot(i, env.WISHLIST_URL)]))
}

async function neilIds(env) {
  return new Set((await itemsFor(env, 'nr')).keys())
}

// Item IDs that may be marked on one list (open items only).
export async function idsFor(env, list) {
  return new Set((await itemsFor(env, list)).keys())
}

async function allMarkKeys(env) {
  const keys = []
  let cursor
  do {
    const page = await env.MARKS.list({ prefix: 'mark:', cursor })
    keys.push(...page.keys)
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor)
  return keys
}

// mark:<id> -> { id, legacy: true }; mark:<list>:<id> -> { list, id }
const parseKey = (name) => {
  const parts = name.split(':')
  return parts.length === 2 ? { id: parts[1], legacy: true } : { list: parts[1], id: parts[2], legacy: false }
}

// Marks for one list: its own, plus legacy marks on ids it holds.
export async function marksFor(env, list) {
  const ids = await idsFor(env, list)
  const out = {}
  for (const k of await allMarkKeys(env)) {
    const m = parseKey(k.name)
    if ((m.legacy || m.list === list) && ids.has(m.id)) out[m.id] = { at: k.metadata?.at ?? null, legacy: m.legacy }
  }
  return out
}

// Drop marks whose item is gone (received, deleted, or list removed).
export async function pruneMarks(env) {
  const legacyKnown = new Set([...(await neilIds(env).catch(() => [])), ...(await allListItemIds(env))])
  const perList = new Map()
  let removed = 0
  for (const k of await allMarkKeys(env)) {
    const m = parseKey(k.name)
    let keep
    if (m.legacy) keep = legacyKnown.has(m.id)
    else {
      if (!perList.has(m.list)) perList.set(m.list, await idsFor(env, m.list).catch(() => null))
      const ids = perList.get(m.list)
      keep = ids === null || ids.has(m.id) // null: couldn't check, keep
    }
    if (!keep) {
      // A marked item left its list: keep it in the bought history (this also
      // deletes the mark). Neil's items leave when checked off in Obsidian.
      if (!m.legacy) await recordIfBought(env, m.list, m.id, null, m.list === 'nr' ? 'received' : 'removed')
      await env.MARKS.delete(k.name)
      removed++
    }
  }
  return removed
}

export async function handleMarks(req, env, cors, originOk, path) {
  const noStore = { ...cors, 'cache-control': 'no-store' }

  if (req.method === 'GET' && path === '/marks') {
    const list = new URL(req.url).searchParams.get('list')
    if (list) {
      if (!LIST.test(list)) return json({ error: 'not found' }, 404, cors)
      const marks = await marksFor(env, list)
      for (const id of Object.keys(marks)) delete marks[id].legacy
      return json({ marks }, 200, noStore)
    }
    // Old clients: every mark, flattened by id.
    const marks = {}
    for (const k of await allMarkKeys(env)) marks[parseKey(k.name).id] = { at: k.metadata?.at ?? null }
    return json({ marks }, 200, noStore)
  }

  // /marks/<list>/<id>  or legacy /marks/<id>
  const m = path.match(/^\/marks\/(?:([a-z0-9][a-z0-9-]{0,31})\/)?([0-9a-f]{12})$/)
  if (!m) return json({ error: 'not found' }, 404, cors)
  const [, list, id] = m
  const key = list ? `mark:${list}:${id}` : `mark:${id}`

  if (req.method === 'POST') {
    if (!originOk) return json({ error: 'forbidden' }, 403, cors)
    const items = list ? await itemsFor(env, list) : null
    const ids = list ? new Set(items.keys()) : new Set([...(await neilIds(env)), ...(await allListItemIds(env))])
    if (!ids.has(id)) return json({ error: 'unknown item' }, 404, cors)
    if ((await env.MARKS.get(key)) || (list && (await env.MARKS.get(`mark:${id}`)) && ids.has(id)))
      return json({ error: 'already marked' }, 409, cors)
    if (await rateLimited(env, 'mark', clientIp(req), MARKS_PER_HOUR)) return json({ error: 'slow down' }, 429, cors)
    const token = crypto.randomUUID()
    const at = Date.now()
    // Snapshot the item so the bought history can show it after it's gone.
    const item = items?.get(id) ?? null
    await env.MARKS.put(key, JSON.stringify({ tokenHash: await sha256(token), item }), { metadata: { at } })
    return json({ token, at }, 201, noStore)
  }

  if (req.method === 'DELETE') {
    const { value, metadata } = await env.MARKS.getWithMetadata(key)
    if (!value) return json({ ok: true }, 200, cors)
    const { tokenHash } = JSON.parse(value)
    if ((await sha256(req.headers.get('x-undo-token') ?? '')) !== tokenHash) return json({ error: 'forbidden' }, 403, cors)
    if (Date.now() - (metadata?.at ?? 0) > UNDO_MINUTES * 60_000) return json({ error: 'undo window closed' }, 410, cors)
    await env.MARKS.delete(key)
    return json({ ok: true }, 200, cors)
  }

  return json({ error: 'method not allowed' }, 405, cors)
}
