// Product photo + short description for a wishlist URL, for the site build.
// The lookup itself is shared with the Worker's editor previews:
// worker/src/preview.js (Amazon by ASIN, Shopify JSON, JSON-LD/og:image,
// first real page image, Microlink for stores that block plain requests).
import { preview, looksLikeLogo } from '../../worker/src/preview.js'

export { looksLikeLogo }

export async function findImage(url) {
  const p = await preview(url)
  if (!p.image && !p.description) return null
  return { src: p.image, via: p.via ?? 'none', description: p.description }
}

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' }

// Download so the site serves its own copy (no hotlink blocks, no mixed content).
export async function download(src) {
  const res = await fetch(src, {
    headers: { 'user-agent': UA, accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`${res.status} ${src}`)
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
  const ext = EXT[type]
  if (!ext) throw new Error(`not an image (${type || 'no type'})`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length < 1024 || buf.length > 8_000_000) throw new Error(`bad size ${buf.length}`)
  return { buf, ext }
}
