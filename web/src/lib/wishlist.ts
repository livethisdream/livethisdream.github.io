// Shared bits for the wishlist pages.
export const API = (import.meta.env.VITE_WISHLIST_API as string | undefined)?.replace(/\/+$/, '')
// Display name for a list: from LISTS below if present, else capitalized.
export const ownerName = (slug: string) =>
  LISTS.find((l) => l.slug === slug)?.name ?? slug.charAt(0).toUpperCase() + slug.slice(1)

// Lists shown on /wishlist. "static" = built from Obsidian into /wishlist.json;
// "web" = managed in the browser and stored by the Worker.
export type ListRef = { slug: string; name: string; source: 'static' | 'web' }
export const LISTS: ListRef[] = [
  { slug: 'nr', name: 'Neil', source: 'static' },
  { slug: 'kmr', name: 'KMR', source: 'web' },
  { slug: 'avi', name: 'Avi', source: 'web' },
  { slug: 'luka', name: 'Luka', source: 'web' },
  { slug: 'ezra', name: 'Ezra', source: 'web' },
  { slug: 'judah', name: 'Judah', source: 'web' },
]

// Color family for a priority section: high / medium / low, else neutral.
export function priorityTone(name: string): 'high' | 'medium' | 'low' | 'other' {
  const n = name.trim().toLowerCase()
  if (/^(high|top|must)/.test(n)) return 'high'
  if (/^(med|mid)/.test(n)) return 'medium'
  if (/^low/.test(n)) return 'low'
  return 'other'
}

// The owner's master link (/wishlist/admin#key=...), remembered per browser.
const ADMIN_STORE = 'wishlist-admin-key'
export function readAdminKey(): string | null {
  try {
    return localStorage.getItem(ADMIN_STORE)
  } catch {
    return null
  }
}
export function saveAdminKey(key: string) {
  try {
    localStorage.setItem(ADMIN_STORE, key)
  } catch {
    /* the bookmarked link still works */
  }
}

// ---- Email login (Cloudflare Access) on the self-hosted site -------------
// On these hosts the Worker also answers same-origin at /api/*, and editing
// can use the signed-in email instead of a secret link.
export const LOGIN_HOSTS = ['wishlist.neilandkristi.net']
export const loginHost = () => typeof location !== 'undefined' && LOGIN_HOSTS.includes(location.hostname)
// Sentinel "key" meaning "use the email login" (never stored).
export const LOGIN = '@login'

export type Me = { email: string; owner: boolean; lists: string[]; needsOwner?: boolean }
export async function whoAmI(): Promise<Me | null> {
  if (!loginHost()) return null
  try {
    // redirect: 'manual' so an expired login (Access redirect) reads as signed out.
    const r = await fetch('/api/edit/me', { credentials: 'same-origin', redirect: 'manual' })
    return r.ok ? ((await r.json()) as Me) : null
  } catch {
    return null
  }
}
export const signOutUrl = () => '/cdn-cgi/access/logout'

// One way to call the Worker as an editor: with the login, a list's edit
// link, or the master link (for /admin paths, sent as X-Admin-Key).
export function apiFetch(path: string, key: string | null, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  if (key === LOGIN) return fetch(`/api/edit${path}`, { ...init, headers, credentials: 'same-origin', redirect: 'manual' })
  if (key) headers.set(path.startsWith('/admin') ? 'x-admin-key' : 'x-edit-key', key)
  return fetch(`${API}${path}`, { ...init, headers })
}
