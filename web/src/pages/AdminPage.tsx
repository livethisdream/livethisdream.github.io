import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { API, LISTS, ownerName, readAdminKey, saveAdminKey } from '../lib/wishlist'
import '../styles/wishlist.css'

/*
 * /wishlist/admin: the owner's master link. One bookmark that opens every
 * web-managed list's editor, sets lists up, and issues (or replaces) the
 * personal edit link for anyone who should edit their own list.
 */

type Row = { slug: string; setUp: boolean; title: string | null; count: number; updated: string | null; personalLink: boolean }
type State = 'loading' | 'claim' | 'nokey' | 'badkey' | 'ready' | 'error'

function readKey(): string | null {
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get('key')
  if (fromHash) {
    saveAdminKey(fromHash)
    return fromHash
  }
  return readAdminKey()
}

const fmt = (iso: string | null) =>
  iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null

export default function AdminPage() {
  const [key, setKey] = useState<string | null>(() => readKey())
  const [state, setState] = useState<State>('loading')
  const [rows, setRows] = useState<Row[]>([])
  const [justClaimed, setJustClaimed] = useState(false)
  const [issued, setIssued] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [openMarks, setOpenMarks] = useState<string | null>(null)
  const toggleMarks = (slug: string) => setOpenMarks((cur) => (cur === slug ? null : slug))

  const load = useCallback(async () => {
    if (!API) return setState('error')
    if (!key) {
      const r = await fetch(`${API}/admin`).catch(() => null)
      if (!r?.ok) return setState('error')
      const { claimed } = (await r.json()) as { claimed: boolean }
      return setState(claimed ? 'nokey' : 'claim')
    }
    const r = await fetch(`${API}/admin/lists`, { headers: { 'x-admin-key': key } }).catch(() => null)
    if (!r) return setState('error')
    if (r.status === 403) return setState('badkey')
    if (!r.ok) return setState('error')
    setRows(((await r.json()) as { lists: Row[] }).lists)
    setState('ready')
  }, [key])

  useEffect(() => {
    load()
  }, [load])

  async function claim() {
    if (!API) return
    const r = await fetch(`${API}/admin/claim`, { method: 'POST' })
    if (!r.ok) return alert(r.status === 409 ? 'The master link was already set up.' : 'Could not set it up.')
    const { key: k } = (await r.json()) as { key: string }
    window.history.replaceState(null, '', `#key=${k}`)
    saveAdminKey(k)
    setJustClaimed(true)
    setKey(k)
  }

  async function act(slug: string, action: 'setup' | 'reset') {
    if (!API || !key) return
    if (action === 'reset') {
      const row = rows.find((x) => x.slug === slug)
      const warn = row?.personalLink
        ? `Make a new personal edit link for ${ownerName(slug)}? Their old link will stop working.`
        : `Make a personal edit link for ${ownerName(slug)} so they can edit their own list?`
      if (!confirm(warn)) return
    }
    setBusy(slug)
    try {
      const r = await fetch(`${API}/admin/lists/${slug}/${action}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-admin-key': key },
        body: JSON.stringify({ name: ownerName(slug) }),
      })
      if (!r.ok) return alert('Something went wrong. Please try again.')
      if (action === 'reset') {
        const { key: personal } = (await r.json()) as { key: string }
        setIssued((m) => ({ ...m, [slug]: `${window.location.origin}/wishlist/${slug}/edit#key=${personal}` }))
      }
      await load()
    } finally {
      setBusy(null)
    }
  }

  const masterUrl = key ? `${window.location.origin}/wishlist/admin#key=${key}` : ''

  if (state === 'loading') return <article className="article wl"><p className="wl-loading">Loading…</p></article>
  if (state !== 'ready')
    return (
      <article className="article wl wle">
        <h1>Manage wishlists</h1>
        {state === 'claim' ? (
          <>
            <p>Set up your master link: one private bookmark that can edit every wishlist and hand out personal edit links.</p>
            <button type="button" className="wl-btn wle-big" onClick={claim}>
              Create my master link
            </button>
          </>
        ) : (
          <p>
            {state === 'error'
              ? 'Could not reach the wishlist server. Please try again.'
              : 'This page needs your master link. Open the link you bookmarked when you set it up.'}
          </p>
        )}
      </article>
    )

  return (
    <article className="article wl wle">
      <header className="wle-head">
        <div>
          <Link className="wl-back" to="/wishlist">
            ← All wishlists
          </Link>
          <h1>Manage wishlists</h1>
        </div>
        <div className="wle-head-links">
          {/* Only a browser that already holds the master link gets here. */}
          <CopyButton text={masterUrl} label="Copy master link" />
        </div>
      </header>

      {justClaimed && (
        <div className="wle-note">
          <strong>Bookmark this page now.</strong> It's your master link: anyone with it can edit every list. This
          browser will also remember it.
          <div className="wle-note-actions">
            <CopyButton text={masterUrl} label="Copy master link" />
          </div>
        </div>
      )}

      <ul className="wla-list">
        {rows.map((r) => {
          const name = ownerName(r.slug)
          return (
            <li key={r.slug} className="wla-row">
              <div className="wla-main">
                <span className="wla-name">{r.title ?? `${name}'s Wishlist`}</span>
                <span className="wla-meta">
                  {r.setUp ? (
                    <>
                      {r.count} {r.count === 1 ? 'idea' : 'ideas'}
                      {fmt(r.updated) && <> · updated {fmt(r.updated)}</>}
                      {' · '}
                      {r.personalLink ? 'has a personal link' : 'you manage it'}
                    </>
                  ) : (
                    'Not set up yet'
                  )}
                </span>
              </div>
              <div className="wla-actions">
                {r.setUp ? (
                  <>
                    <Link className="wle-mini" to={`/wishlist/${r.slug}/edit`}>
                      Edit
                    </Link>
                    <a className="wle-mini" href={`/wishlist/${r.slug}`} target="_blank" rel="noopener noreferrer">
                      View
                    </a>
                  </>
                ) : (
                  <button type="button" className="wle-mini is-good" disabled={busy === r.slug} onClick={() => act(r.slug, 'setup')}>
                    Set up
                  </button>
                )}
                <button type="button" className="wle-mini" disabled={busy === r.slug} onClick={() => act(r.slug, 'reset')}>
                  {r.personalLink ? 'New personal link' : 'Make personal link'}
                </button>
                {r.setUp && (
                  <button type="button" className="wle-mini" onClick={() => toggleMarks(r.slug)}>
                    {openMarks === r.slug ? 'Hide bought' : 'Bought marks'}
                  </button>
                )}
              </div>
              {openMarks === r.slug && <MarksPanel slug={r.slug} adminKey={key ?? ''} name={name} />}
              {issued[r.slug] && (
                <div className="wla-issued">
                  <span>
                    Send this to {name}. It only shows once; you can always make a new one.
                  </span>
                  <code>{issued[r.slug]}</code>
                  <CopyButton text={issued[r.slug]} label="Copy link" />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <History adminKey={key ?? ''} />

      <p className="wle-empty">
        Lists come from <code>ALLOWED_LISTS</code> in <code>worker/wrangler.toml</code>; your own list ({LISTS.find((l) => l.source === 'static')?.name}'s)
        updates from Obsidian.
      </p>
    </article>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="wl-toggle"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
          setTimeout(() => setDone(false), 1800)
        } catch {
          prompt('Copy this link:', text)
        }
      }}
    >
      {done ? 'Copied ✓' : label}
    </button>
  )
}

// A list's bought marks, so the owner can clear ones that are wrong (e.g.
// older marks that showed on every list holding the same item).
function MarksPanel({ slug, adminKey, name }: { slug: string; adminKey: string; name: string }) {
  type M = { id: string; at: number | null; legacy: boolean; title: string }
  const [marks, setMarks] = useState<M[] | null>(null)

  const load = useCallback(async () => {
    if (!API) return
    const headers = { 'x-admin-key': adminKey }
    const [mr, lr] = await Promise.all([
      fetch(`${API}/admin/marks?list=${slug}`, { headers }),
      fetch(`${API}/lists/${slug}`, { headers: { 'x-edit-key': adminKey } }),
    ])
    if (!mr.ok || !lr.ok) return setMarks([])
    const { marks: raw } = (await mr.json()) as { marks: Omit<M, 'title'>[] }
    const doc = (await lr.json()) as { sections: { items: { id: string; title: string }[] }[] }
    const titles = new Map(doc.sections.flatMap((s) => s.items).map((i) => [i.id, i.title]))
    setMarks(raw.map((m) => ({ ...m, title: titles.get(m.id) ?? m.id })).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)))
  }, [slug, adminKey])

  useEffect(() => {
    load()
  }, [load])

  async function clear(m: M) {
    const warn = m.legacy
      ? `Clear the bought mark on "${m.title}"? This older mark also shows on any other list with the same item, so it clears there too.`
      : `Clear the bought mark on "${m.title}"?`
    if (!API || !confirm(warn)) return
    await fetch(`${API}/admin/marks/${slug}/${m.id}`, { method: 'DELETE', headers: { 'x-admin-key': adminKey } })
    load()
  }

  return (
    <div className="wla-issued">
      {marks === null ? (
        <span>Loading…</span>
      ) : marks.length === 0 ? (
        <span>Nothing on {name}'s list is marked as bought.</span>
      ) : (
        <>
          <span>
            Marked as bought on {name}'s list. Clear any that aren't real. Marks labeled "older" were saved before
            marks belonged to one list, so they may have come from someone else's list.
          </span>
          <ul className="wla-marks">
            {marks.map((m) => (
              <li key={m.id}>
                <span className="wla-mark-title">{m.title}</span>
                <span className="wla-meta">
                  {m.at ? new Date(m.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}
                  {m.legacy ? ' · older' : ''}
                </span>
                <button type="button" className="wle-mini is-danger" onClick={() => clear(m)}>
                  Clear
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

// Bought history: items someone marked as bought that have since been
// received (or deleted). Newest first, filterable by person.
function History({ adminKey }: { adminKey: string }) {
  type E = { key: string; list: string; id: string; title: string; url: string | null; image: string | null; boughtAt: number | null; receivedAt: number; reason: 'received' | 'removed' }
  const [entries, setEntries] = useState<E[] | null>(null)
  const [who, setWho] = useState('')

  const load = useCallback(async () => {
    if (!API) return
    const r = await fetch(`${API}/admin/history`, { headers: { 'x-admin-key': adminKey } })
    setEntries(r.ok ? ((await r.json()) as { entries: E[] }).entries : [])
  }, [adminKey])

  useEffect(() => {
    load()
  }, [load])

  async function remove(e: E) {
    if (!API || !confirm(`Remove "${e.title}" from the history?`)) return
    await fetch(`${API}/admin/history?key=${encodeURIComponent(e.key)}`, { method: 'DELETE', headers: { 'x-admin-key': adminKey } })
    load()
  }

  const day = (t: number | null) =>
    t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'unknown'
  const people = [...new Set((entries ?? []).map((e) => e.list))]
  const shown = (entries ?? []).filter((e) => !who || e.list === who)

  return (
    <section className="wl-section wla-history">
      <h2 className="wl-section-title">
        Bought history
        <span className="wl-count">{entries?.length ?? 0}</span>
      </h2>
      {entries === null ? (
        <p className="wle-empty">Loading…</p>
      ) : entries.length === 0 ? (
        <p className="wle-empty">
          Nothing yet. When an item someone marked as bought is received (checked off or marked Received), it's
          saved here.
        </p>
      ) : (
        <>
          {people.length > 1 && (
            <label className="wle-field wla-filter">
              <span>Show</span>
              <select value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="">Everyone</option>
                {people.map((p) => (
                  <option key={p} value={p}>
                    {ownerName(p)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ul className="wla-hist">
            {shown.map((e) => (
              <li key={e.key}>
                <HistThumb image={e.image} title={e.title} />
                <span className="wla-hist-main">
                  <span className="wla-mark-title">
                    {e.url ? (
                      <a href={e.url} target="_blank" rel="noopener noreferrer">
                        {e.title}
                      </a>
                    ) : (
                      e.title
                    )}
                  </span>
                  <span className="wla-meta">
                    {ownerName(e.list)} · bought {day(e.boughtAt)} · {e.reason === 'received' ? 'received' : 'removed'} {day(e.receivedAt)}
                  </span>
                </span>
                <button type="button" className="wle-mini" aria-label={`Remove ${e.title} from history`} onClick={() => remove(e)}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function HistThumb({ image, title }: { image: string | null; title: string }) {
  const [ok, setOk] = useState(true)
  return (
    <span className="wle-thumb" aria-hidden="true">
      {image && ok ? (
        <img src={image} alt="" referrerPolicy="no-referrer" onError={() => setOk(false)} />
      ) : (
        <span>{title.charAt(0).toUpperCase()}</span>
      )}
    </span>
  )
}
