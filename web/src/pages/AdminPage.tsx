import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { API, LISTS, LOGIN, apiFetch, loginHost, ownerName, readAdminKey, saveAdminKey, signOutUrl, whoAmI, type Me } from '../lib/wishlist'
import '../styles/wishlist.css'

/*
 * /wishlist/admin: the owner's master link. One bookmark that opens every
 * web-managed list's editor, sets lists up, and issues (or replaces) the
 * personal edit link for anyone who should edit their own list.
 */

type Row = { slug: string; setUp: boolean; title: string | null; count: number; updated: string | null; personalLink: boolean }
type State = 'loading' | 'claim' | 'nokey' | 'badkey' | 'signin' | 'firstowner' | 'notowner' | 'ready' | 'error'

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
  const [me, setMe] = useState<Me | null>(null)
  const [meChecked, setMeChecked] = useState(!loginHost())
  const [state, setState] = useState<State>('loading')

  // On the self-hosted site an owner signed in by email needs no master link.
  useEffect(() => {
    if (!loginHost()) return
    const linkInUrl = new URLSearchParams(window.location.hash.slice(1)).has('key')
    whoAmI().then((m) => {
      setMe(m)
      if (m?.owner && !linkInUrl) setKey(LOGIN)
      else if (!linkInUrl) setKey(null) // this site signs in by email, not by a remembered link
      setMeChecked(true)
    })
  }, [])
  const [rows, setRows] = useState<Row[]>([])
  const [justClaimed, setJustClaimed] = useState(false)
  const [issued, setIssued] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [openMarks, setOpenMarks] = useState<string | null>(null)
  const toggleMarks = (slug: string) => setOpenMarks((cur) => (cur === slug ? null : slug))

  const load = useCallback(async () => {
    if (!API) return setState('error')
    if (!meChecked) return
    if (!key && loginHost()) return setState(me ? (me.needsOwner ? 'firstowner' : 'notowner') : 'signin')
    if (!key) {
      const r = await fetch(`${API}/admin`).catch(() => null)
      if (!r?.ok) return setState('error')
      const { claimed } = (await r.json()) as { claimed: boolean }
      return setState(claimed ? 'nokey' : 'claim')
    }
    const r = await apiFetch('/admin/lists', key).catch(() => null)
    if (!r) return setState('error')
    if (key === LOGIN && (r.status === 401 || r.type === 'opaqueredirect')) return setState('signin')
    if (r.status === 403) return setState('badkey')
    if (!r.ok) return setState('error')
    setRows(((await r.json()) as { lists: Row[] }).lists)
    setState('ready')
  }, [key, me, meChecked])

  useEffect(() => {
    load()
  }, [load])

  async function claimOwner() {
    const r = await apiFetch('/claim-owner', LOGIN, { method: 'POST' }).catch(() => null)
    if (!r?.ok) return alert(r?.status === 409 ? 'Someone is already the owner. Ask them to add you.' : 'Could not set that up. Please try again.')
    setMe((await r.json()) as Me)
    setKey(LOGIN)
  }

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
      const r = await apiFetch(`/admin/lists/${slug}/${action}`, key, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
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

  // The master link (if this browser has it), even while signed in by email.
  const master = key && key !== LOGIN ? key : readAdminKey()
  const masterUrl = master && !loginHost() ? `${window.location.origin}/wishlist/admin#key=${master}` : ''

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
        ) : state === 'firstowner' && me ? (
          <>
            <p>
              You’re signed in as <strong>{me.email}</strong>. Nobody manages the wishlists here yet. The owner can edit
              every list and choose who else can.
            </p>
            <button type="button" className="wl-btn wle-big" onClick={claimOwner}>
              Make me the owner
            </button>
          </>
        ) : state === 'notowner' && me ? (
          <>
            <p>
              You’re signed in as {me.email}. {me.lists.length ? 'You can edit:' : 'Ask an owner to add you to a list.'}
            </p>
            <p className="wla-actions">
              {me.lists.map((l) => (
                <Link key={l} className="wle-mini" to={`/wishlist/${l}/edit`}>
                  {ownerName(l)}'s list
                </Link>
              ))}
            </p>
            <p className="wl-meta">
              <a href={signOutUrl()}>Sign out</a>
            </p>
          </>
        ) : (
          <>
            <p>
              {state === 'error'
                ? 'Could not reach the wishlist server. Please try again.'
                : state === 'signin'
                  ? 'Sign in with your email to manage the wishlists.'
                  : 'This page needs your master link. Open the link you bookmarked when you set it up.'}
            </p>
            {state === 'signin' && (
              <button type="button" className="wl-btn wle-big" onClick={() => window.location.reload()}>
                Sign in
              </button>
            )}
          </>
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
          {key === LOGIN && me && (
            <p className="wl-meta">
              Signed in as {me.email} · <a href={signOutUrl()}>Sign out</a>
            </p>
          )}
        </div>
        <div className="wle-head-links">
          {/* Only a browser that already holds the master link sees it. */}
          {masterUrl && <CopyButton text={masterUrl} label="Copy master link" />}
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
                      {!loginHost() && (r.personalLink ? ' · has a personal link' : ' · you manage it')}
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
                {!loginHost() && (
                  <button type="button" className="wle-mini" disabled={busy === r.slug} onClick={() => act(r.slug, 'reset')}>
                    {r.personalLink ? 'New personal link' : 'Make personal link'}
                  </button>
                )}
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
      <Logins adminKey={key ?? ''} />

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
    const [mr, lr] = await Promise.all([apiFetch(`/admin/marks?list=${slug}`, adminKey), apiFetch(`/lists/${slug}`, adminKey)])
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
    await apiFetch(`/admin/marks/${slug}/${m.id}`, adminKey, { method: 'DELETE' })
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
    const r = await apiFetch('/admin/history', adminKey)
    setEntries(r.ok ? ((await r.json()) as { entries: E[] }).entries : [])
  }, [adminKey])

  useEffect(() => {
    load()
  }, [load])

  async function remove(e: E) {
    if (!API || !confirm(`Remove "${e.title}" from the history?`)) return
    await apiFetch(`/admin/history?key=${encodeURIComponent(e.key)}`, adminKey, { method: 'DELETE' })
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

// Who can sign in by email on the self-hosted site, and what they can edit.
// Saved in the Worker (never in the repo). The same emails go in the
// Cloudflare Access policy, which handles the actual sign-in.
function Logins({ adminKey }: { adminKey: string }) {
  type Ed = { owners: string[]; lists: Record<string, string[]>; loginReady: boolean }
  const [ed, setEd] = useState<Ed | null>(null)
  const [owners, setOwners] = useState('')
  const [lists, setLists] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState('')
  const slugs = LISTS.filter((l) => l.source === 'web').map((l) => l.slug)

  useEffect(() => {
    apiFetch('/admin/editors', adminKey)
      .then(async (r) => {
        if (!r.ok) return
        const d = (await r.json()) as Ed
        setEd(d)
        setOwners(d.owners.join(', '))
        setLists(Object.fromEntries(slugs.map((s) => [s, (d.lists[s] ?? []).join(', ')])))
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  async function save() {
    setSaved('Saving…')
    const r = await apiFetch('/admin/editors', adminKey, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ owners, lists }),
    })
    if (r.status === 400) return setSaved('Keep at least one owner.')
    if (!r.ok) return setSaved('Couldn’t save. Try again.')
    const d = (await r.json()) as Ed
    setEd(d)
    setOwners(d.owners.join(', '))
    setLists(Object.fromEntries(slugs.map((s) => [s, (d.lists[s] ?? []).join(', ')])))
    setSaved('Saved ✓')
    setTimeout(() => setSaved(''), 2500)
  }

  if (!ed) return null
  return (
    <section className="wl-section wla-logins">
      <h2 className="wl-section-title">Logins</h2>
      <p className="wle-empty">
        Email sign-in for editing on <strong>wishlist.neilandkristi.net</strong>.{' '}
        {ed.loginReady
          ? 'It’s switched on.'
          : 'It isn’t switched on yet: finish the Cloudflare Access steps first. You can fill this in now.'}{' '}
        Add the same emails to the Access policy in Cloudflare.
      </p>
      <label className="wle-field">
        <span>Owners (edit every list, use this page)</span>
        <input value={owners} onChange={(e) => setOwners(e.target.value)} placeholder="you@example.com" inputMode="email" autoCapitalize="off" />
      </label>
      {slugs.map((slug) => (
        <label key={slug} className="wle-field">
          <span>{ownerName(slug)}'s list</span>
          <input
            value={lists[slug] ?? ''}
            onChange={(e) => setLists((m) => ({ ...m, [slug]: e.target.value }))}
            placeholder="email (optional; owners can always edit)"
            inputMode="email"
            autoCapitalize="off"
          />
        </label>
      ))}
      <div className="wle-add-row">
        <button type="button" className="wl-btn wle-add-btn" onClick={save}>
          Save logins
        </button>
        {saved && <span className="wl-meta">{saved}</span>}
      </div>
    </section>
  )
}
