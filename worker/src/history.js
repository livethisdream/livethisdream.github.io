// Bought history: when an item that someone marked as bought leaves its list
// (received, or deleted), keep a record of what it was and when it was bought
// and received. Keys: history:<list>:<receivedAt base36>:<id>
//
// Callers: lists.js (a web list saved with the item received/removed) and
// marks.js pruneMarks (Neil's list: the item disappeared from wishlist.json
// after being checked off in Obsidian).

async function findMark(env, list, id) {
  const own = await env.MARKS.getWithMetadata(`mark:${list}:${id}`)
  if (own.value) return { ...own, key: `mark:${list}:${id}` }
  const legacy = await env.MARKS.getWithMetadata(`mark:${id}`)
  if (legacy.value) return { ...legacy, key: null } // shared older mark: leave for pruneMarks
  return null
}

// item: { title, url, image } as it was on the list (may be null if unknown).
export async function recordIfBought(env, list, id, item, reason) {
  const mark = await findMark(env, list, id)
  if (!mark) return false
  let snap = {}
  try {
    snap = JSON.parse(mark.value).item ?? {}
  } catch {
    /* older marks have no snapshot */
  }
  const now = Date.now()
  const entry = {
    list,
    id,
    title: item?.title || snap.title || 'Unknown item',
    url: item?.url ?? snap.url ?? null,
    image: item?.image ?? snap.image ?? null,
    boughtAt: mark.metadata?.at ?? null,
    receivedAt: now,
    reason, // 'received' | 'removed'
  }
  await env.MARKS.put(`history:${list}:${now.toString(36)}:${id}`, JSON.stringify(entry))
  if (mark.key) await env.MARKS.delete(mark.key)
  return true
}

export async function listHistory(env, list) {
  const out = []
  let cursor
  do {
    const page = await env.MARKS.list({ prefix: list ? `history:${list}:` : 'history:', cursor })
    for (const k of page.keys) {
      const e = await env.MARKS.get(k.name, 'json')
      if (e) out.push({ key: k.name, ...e })
    }
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor && out.length < 500)
  return out.sort((a, b) => (b.receivedAt ?? 0) - (a.receivedAt ?? 0))
}
