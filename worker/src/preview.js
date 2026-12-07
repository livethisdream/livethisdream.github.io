// Title / photo / description for a product link. Shared by the Worker (list
// editor previews) and the site build (web/scripts/find-image.mjs), so both
// get the same fixes. Never throws; returns whatever it found.
//
// Order: Amazon product image by ASIN (no scraping) -> Shopify product JSON
// -> page JSON-LD / og:image -> first real image on the page -> Microlink
// (a hosted real-browser preview) for stores that block plain requests.
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const HEADERS = {
  'user-agent': UA,
  accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9',
}
const TIMEOUT_MS = 9000

export const looksLikeLogo = (u = '') =>
  /logo|favicon|placeholder|sprite|icon[-_.]|\/icons?\/|spacer|pixel|blank\.|1x1|tracking|avatar|badge|payment|flag/i.test(u)

const decode = (s = '') =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&#8217;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')

export function clean(s = '', max = 280) {
  const t = decode(String(s).replace(/<[^>]+>/g, ' ')).replace(/&[a-z]+;|&#\d+;/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length > max ? t.slice(0, max - 3).replace(/\s+\S*$/, '') + '…' : t
}

function abs(src, base) {
  if (!src) return null
  try {
    const u = new URL(decode(String(src).trim()), base)
    if (u.protocol === 'http:') u.protocol = 'https:'
    return u.protocol === 'https:' && !looksLikeLogo(u.href) ? u.href : null
  } catch {
    return null
  }
}

async function get(url, init = {}) {
  return fetch(url, { headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS), ...init })
}

// A real photo, not an error page or a 1x1 placeholder.
export async function isRealImage(src) {
  try {
    const r = await get(src, { headers: { ...HEADERS, accept: 'image/avif,image/webp,image/*;q=0.9' } })
    if (!r.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) return false
    const len = Number(r.headers.get('content-length') ?? 0)
    if (len) {
      r.body?.cancel?.()
      return len >= 2000
    }
    return (await r.arrayBuffer()).byteLength >= 2000
  } catch {
    return false
  }
}

// ---- Amazon ---------------------------------------------------------------
const AMAZON_HOST = /(^|\.)amazon\.[a-z.]+$/i
const AMAZON_SHORT = /^(a\.co|amzn\.to|amzn\.eu|amzn\.com)$/i
export const asinOf = (url) =>
  url.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/asin|o\/ASIN)\/([A-Z0-9]{10})(?:[/?#]|$)/i)?.[1]?.toUpperCase() ?? null

// Follow a short link's redirects without loading the (bot-blocked) page.
async function resolveRedirects(url, hops = 5) {
  let cur = url
  for (let i = 0; i < hops; i++) {
    let r
    try {
      r = await get(cur, { redirect: 'manual', method: 'GET' })
    } catch {
      return cur
    }
    r.body?.cancel?.()
    const loc = r.headers.get('location')
    if (r.status < 300 || r.status >= 400 || !loc) return cur
    cur = new URL(loc, cur).href
    if (asinOf(cur)) return cur
  }
  return cur
}

async function amazon(url) {
  const asin = asinOf(url)
  if (!asin) return null
  const image = `https://m.media-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_SX500_.jpg`
  return (await isRealImage(image)) ? { image } : null
}

// ---- Shopify --------------------------------------------------------------
async function shopify(url) {
  const u = new URL(url)
  if (!/\/products\/[^/]+/.test(u.pathname)) return null
  const res = await get(`${u.origin}${u.pathname.replace(/\/+$/, '')}.js`, { headers: { ...HEADERS, accept: 'application/json' } })
  if (!res.ok || !/json|javascript/.test(res.headers.get('content-type') ?? '')) return null
  const p = await res.json()
  const variant = u.searchParams.get('variant')
  const v = variant && p.variants?.find((x) => String(x.id) === variant)
  const image = abs(v?.featured_image?.src ?? p.featured_image ?? p.images?.[0], url)
  return image ? { title: clean(p.title, 200), image, description: clean(p.description) } : null
}

// ---- The product page itself ----------------------------------------------
export function fromHtml(html, base) {
  const out = { title: '', image: null, description: '' }
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let stack
    try {
      stack = [JSON.parse(m[1].trim())]
    } catch {
      continue
    }
    while (stack.length) {
      const n = stack.pop()
      if (!n || typeof n !== 'object') continue
      if (Array.isArray(n)) { stack.push(...n); continue }
      const type = [].concat(n['@type'] ?? [])
      if (type.includes('Product') || type.includes('ProductGroup') || type.includes('Book')) {
        const img = [].concat(n.image ?? [])[0]
        out.image ||= abs(typeof img === 'string' ? img : img?.url ?? img?.contentUrl, base)
        out.title ||= clean(n.name ?? '', 200)
        out.description ||= clean(n.description ?? '')
      }
      if (n['@graph']) stack.push(n['@graph'])
      if (n.hasVariant) stack.push(n.hasVariant)
    }
  }
  const tags = html.match(/<(meta|link)\b[^>]*>/gi) ?? []
  const attr = (t, n) => t.match(new RegExp(`\\b${n}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]
  const meta = (keys) => {
    for (const k of keys) for (const t of tags) if ((attr(t, 'property') ?? attr(t, 'name'))?.toLowerCase() === k && attr(t, 'content')) return attr(t, 'content')
    return ''
  }
  out.image ||= abs(meta(['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']), base)
  if (!out.image) for (const t of tags) if (attr(t, 'rel')?.toLowerCase() === 'image_src') { out.image = abs(attr(t, 'href'), base); break }
  out.title ||= clean(meta(['og:title', 'twitter:title']), 200) || clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '', 200)
  out.description ||= clean(meta(['og:description', 'description', 'twitter:description']))
  return out
}

// Candidate <img>s that look like content: not icons/logos, not tiny.
export function imageCandidates(html, base, limit = 6) {
  const out = []
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const attr = (n) => tag.match(new RegExp(`\\b${n}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]
    const w = Number(attr('width') ?? 0)
    const h = Number(attr('height') ?? 0)
    if ((w && w < 150) || (h && h < 150)) continue
    const srcset = attr('srcset') ?? attr('data-srcset')
    const fromSet = srcset?.split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean).pop()
    const src = abs(attr('data-src') ?? attr('data-original') ?? fromSet ?? attr('src'), base)
    if (!src || /\.svg(\?|$)|data:/i.test(src) || /logo|icon/i.test(attr('alt') ?? '') || out.includes(src)) continue
    out.push(src)
    if (out.length >= limit) break
  }
  return out
}

async function page(url) {
  const res = await get(url)
  if (!res.ok) return { blocked: true }
  const html = (await res.text()).slice(0, 2_000_000)
  const base = res.url || url
  const found = fromHtml(html, base)
  if (!found.image) {
    for (const c of imageCandidates(html, base)) {
      if (await isRealImage(c)) { found.image = c; found.via = 'page-img'; break }
    }
  }
  return { ...found, finalUrl: base }
}

// ---- Microlink: real-browser fetch for stores that block us ---------------
async function microlink(url) {
  try {
    const r = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    })
    if (!r.ok) return null
    const j = await r.json()
    if (j.status !== 'success') return null
    const image = abs(j.data?.image?.url, url)
    return { title: clean(j.data?.title ?? '', 200), image, description: clean(j.data?.description ?? '') }
  } catch {
    return null
  }
}

export async function preview(rawUrl, { useMicrolink = true } = {}) {
  let url = rawUrl
  try {
    if (AMAZON_SHORT.test(new URL(url).host)) url = await resolveRedirects(url)
  } catch {
    /* keep the original */
  }
  const out = { url, host: new URL(url).host, title: '', image: null, description: '', via: null }
  const fill = (r, via) => {
    if (!r) return
    out.title ||= r.title ?? ''
    out.description ||= r.description ?? ''
    if (!out.image && r.image) { out.image = r.image; out.via = r.via ?? via }
  }

  if (AMAZON_HOST.test(out.host)) fill(await amazon(url).catch(() => null), 'amazon')
  if (!out.image) fill(await shopify(url).catch(() => null), 'shopify')
  if (!out.image) {
    const p = await page(url).catch(() => ({ blocked: true }))
    if (p.finalUrl && p.finalUrl !== url) { out.url = p.finalUrl; out.host = new URL(p.finalUrl).host }
    fill(p, p.via ?? 'page')
  }
  if ((!out.image || !out.title) && useMicrolink) fill(await microlink(url), 'microlink')
  return out
}
