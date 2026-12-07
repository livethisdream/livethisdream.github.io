// Fill in photos for web-list items that have a link but no photo.
// Runs every 3 hours (cron in wrangler.toml) and right after a list is saved.
// An item whose photo was removed on purpose (noPhoto) is left alone.
import { preview } from './preview.js'

export async function backfillList(env, slug, limit = 8) {
  const doc = await env.MARKS.get(`list:${slug}`, 'json')
  if (!doc) return 0
  const targets = doc.sections
    .flatMap((s) => s.items)
    .filter((i) => !i.received && i.url && !i.image && !i.noPhoto)
    .slice(0, limit)
  if (!targets.length) return 0

  const found = {}
  for (const it of targets) {
    const p = await preview(it.url).catch(() => null)
    if (p?.image) found[it.id] = p
  }
  if (!Object.keys(found).length) return 0

  // Re-read just before writing so a save made meanwhile isn't lost.
  const latest = await env.MARKS.get(`list:${slug}`, 'json')
  if (!latest) return 0
  let n = 0
  for (const s of latest.sections)
    for (const i of s.items) {
      const p = found[i.id]
      if (p && !i.image && !i.noPhoto) {
        i.image = p.image
        if (!i.description) i.description = p.description ?? ''
        n++
      }
    }
  if (n) await env.MARKS.put(`list:${slug}`, JSON.stringify(latest))
  return n
}
