// Email login for editing on the self-hosted site (wishlist.neilandkristi.net),
// via Cloudflare Access (one-time email code).
//
// Access protects /api/edit/*, /wishlist/*/edit and /wishlist/admin there and
// passes the signed-in user's identity as a JWT (Cf-Access-Jwt-Assertion).
// We verify it (team certs, audience, expiry) and look the email up in the
// editors map kept in KV ("editors", set on the manage page):
//   { owners: [email], lists: { <name>: [email] } }
// Owners edit every list and use the manage page; others edit their lists.
// Emails live only in KV and in the Access policy, never in the repo.
//
//   /api/edit/me                 -> { email, owner, lists, needsOwner }
//   /api/edit/claim-owner (POST) -> first signed-in person becomes the owner
//   /api/edit/lists/<name>[...]  -> same as /lists/<name>[...], no key needed
//   /api/edit/admin/...          -> same as /admin/..., owners only
import { json } from './util.js'
import { allowedSlugs, handleLists } from './lists.js'
import { handleAdmin } from './admin.js'

const b64urlBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0))
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)))

const teamHost = (env) => {
  const t = (env.ACCESS_TEAM_DOMAIN ?? '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  return !t ? '' : t.includes('.') ? t : `${t}.cloudflareaccess.com`
}
export const loginConfigured = (env) => Boolean(teamHost(env) && (env.ACCESS_AUD ?? '').trim())

let certCache = { host: '', at: 0, keys: [] }
async function certs(host, force = false) {
  if (!force && certCache.host === host && Date.now() - certCache.at < 3600_000) return certCache.keys
  const r = await fetch(`https://${host}/cdn-cgi/access/certs`)
  if (!r.ok) throw new Error('certs fetch failed')
  const { keys } = await r.json()
  certCache = { host, at: Date.now(), keys }
  return keys
}

function readCookie(req, name) {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return ''
}

// The verified, lower-cased email of the signed-in user, or null.
export async function accessEmail(req, env) {
  if (!loginConfigured(env)) return null
  const token = req.headers.get('cf-access-jwt-assertion') || readCookie(req, 'CF_Authorization')
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const header = b64urlJson(parts[0])
    const payload = b64urlJson(parts[1])
    const host = teamHost(env)
    let jwk = (await certs(host)).find((k) => k.kid === header.kid)
    if (!jwk) jwk = (await certs(host, true)).find((k) => k.kid === header.kid)
    if (!jwk || header.alg !== 'RS256') return null
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`))
    if (!ok) return null
    const aud = [].concat(payload.aud ?? [])
    if (!aud.includes(env.ACCESS_AUD.trim())) return null
    if (payload.iss !== `https://${host}`) return null
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null
    return typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : null
  } catch {
    return null
  }
}

export async function readEditors(env) {
  const e = (await env.MARKS.get('editors', 'json')) ?? {}
  return { owners: Array.isArray(e.owners) ? e.owners : [], lists: e.lists && typeof e.lists === 'object' ? e.lists : {} }
}

const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,}$/i
const cleanEmails = (v) =>
  [...new Set((Array.isArray(v) ? v : String(v ?? '').split(/[\s,;]+/)).map((s) => String(s).trim().toLowerCase()).filter((s) => EMAIL.test(s)))].slice(0, 10)

export function sanitizeEditors(env, body) {
  const lists = {}
  for (const slug of allowedSlugs(env)) {
    const emails = cleanEmails(body?.lists?.[slug])
    if (emails.length) lists[slug] = emails
  }
  return { owners: cleanEmails(body?.owners), lists }
}

export async function permissions(env, email) {
  const ed = await readEditors(env)
  const owner = ed.owners.includes(email)
  const lists = owner ? allowedSlugs(env) : allowedSlugs(env).filter((s) => (ed.lists[s] ?? []).includes(email))
  // needsOwner: nobody is an owner yet, so the first person to sign in may claim it.
  return { email, owner, lists, needsOwner: ed.owners.length === 0 }
}

export async function handleEdit(req, env, cors, originOk, path, ctx) {
  const noStore = { ...cors, 'cache-control': 'no-store' }
  if (!loginConfigured(env)) return json({ error: 'login not set up' }, 503, noStore)
  const email = await accessEmail(req, env)
  if (!email) return json({ error: 'not signed in' }, 401, noStore)
  const me = await permissions(env, email)

  if (path === '/me') return json(me, 200, noStore)

  // First-time setup without a master link: only while there is no owner, and
  // only for someone the Access policy already let in.
  if (path === '/claim-owner' && req.method === 'POST') {
    if (!originOk) return json({ error: 'forbidden' }, 403, noStore)
    const ed = await readEditors(env)
    if (ed.owners.length) return json({ error: 'already has an owner' }, 409, noStore)
    await env.MARKS.put('editors', JSON.stringify({ ...ed, owners: [email] }))
    return json({ email, owner: true, lists: allowedSlugs(env), needsOwner: false }, 200, noStore)
  }

  if (path === '/admin' || path.startsWith('/admin/')) {
    if (!me.owner) return json({ error: 'owners only' }, 403, noStore)
    return handleAdmin(req, env, cors, originOk, path, { trusted: true })
  }

  const m = path.match(/^\/lists\/([^/]+)/)
  if (m) {
    const slug = decodeURIComponent(m[1]).toLowerCase()
    if (!me.lists.includes(slug)) return json({ error: 'not your list' }, 403, noStore)
    return handleLists(req, env, cors, originOk, path, ctx, { trusted: true })
  }
  return json({ error: 'not found' }, 404, noStore)
}
