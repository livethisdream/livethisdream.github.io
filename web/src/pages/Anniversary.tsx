import { useEffect, useRef, useState } from 'react'
import { WEDDING, HER_NAME, FROM, MESSAGE, SIGNOFF, MOMENTS, REASONS } from '../content/anniversary'
import '../styles/anniversary.css'

function useNoIndex(title: string) {
  useEffect(() => {
    const prevTitle = document.title
    document.title = title
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const font = document.createElement('link')
    font.rel = 'stylesheet'
    font.href =
      'https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600;700&family=Playfair+Display:ital,wght@0,600;0,800;1,500&display=swap'
    document.head.appendChild(font)
    return () => {
      document.title = prevTitle
      meta.remove()
      font.remove()
    }
  }, [title])
}

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.anv-reveal')
    if (!('IntersectionObserver' in window)) {
      els.forEach((e) => e.setAttribute('data-in', ''))
      return
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.setAttribute('data-in', '')
            io.unobserve(en.target)
          }
        }),
      { threshold: 0.15 },
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [])
}

function elapsed(now: Date) {
  let years = now.getFullYear() - WEDDING.getFullYear()
  const anniv = new Date(WEDDING)
  anniv.setFullYear(WEDDING.getFullYear() + years)
  if (anniv > now) {
    years -= 1
    anniv.setFullYear(WEDDING.getFullYear() + years)
  }
  let rest = Math.floor((now.getTime() - anniv.getTime()) / 1000)
  const days = Math.floor(rest / 86400)
  rest -= days * 86400
  const hours = Math.floor(rest / 3600)
  rest -= hours * 3600
  const minutes = Math.floor(rest / 60)
  const seconds = rest - minutes * 60
  const totalDays = Math.floor((now.getTime() - WEDDING.getTime()) / 86400000)
  return { years, days, hours, minutes, seconds, totalDays }
}

function Counter() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  const e = elapsed(now)
  const cells: [number, string][] = [
    [e.years, e.years === 1 ? 'year' : 'years'],
    [e.days, e.days === 1 ? 'day' : 'days'],
    [e.hours, 'hours'],
    [e.minutes, 'minutes'],
    [e.seconds, 'seconds'],
  ]
  return (
    <section className="anv-section anv-reveal">
      <h2 className="anv-h2">Married for</h2>
      <div className="anv-counter">
        {cells.map(([n, label]) => (
          <div className="anv-cell" key={label}>
            <span className="anv-num">{String(n).padStart(2, '0')}</span>
            <span className="anv-label">{label}</span>
          </div>
        ))}
      </div>
      <p className="anv-sub">That's {e.totalDays.toLocaleString()} days of you and me.</p>
    </section>
  )
}

function Hearts() {
  // Gentle floating hearts behind the hero.
  const hearts = Array.from({ length: 18 }, (_, i) => ({
    left: (i * 53) % 100,
    delay: (i * 1.7) % 12,
    dur: 10 + ((i * 7) % 9),
    size: 12 + ((i * 11) % 22),
  }))
  return (
    <div className="anv-hearts" aria-hidden="true">
      {hearts.map((h, i) => (
        <span
          key={i}
          style={{
            left: `${h.left}%`,
            animationDelay: `${h.delay}s`,
            animationDuration: `${h.dur}s`,
            fontSize: `${h.size}px`,
          }}
        >
          ♥
        </span>
      ))}
    </div>
  )
}

function Timeline() {
  const moments = MOMENTS.filter((m) => m.src)
  if (!moments.length) return null
  const solo = moments.length === 1
  return (
    <section className="anv-section">
      <h2 className="anv-h2 anv-reveal">{solo ? 'Where forever started' : 'How forever started'}</h2>
      <ol className={`anv-timeline ${solo ? 'solo' : ''}`}>
        {moments.map((m, i) => (
          <li key={i} className={`anv-moment anv-reveal ${solo ? 'solo' : i % 2 ? 'right' : 'left'}`}>
            <figure>
              {m.src ? (
                <img src={m.src} alt={m.caption} loading="lazy" className={m.tall ? 'tall' : undefined} />
              ) : (
                <div className="anv-ph">♥</div>
              )}
              <figcaption>
                {m.year && <strong>{m.year}</strong>}
                {m.caption}
              </figcaption>
            </figure>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Reasons() {
  const [flipped, setFlipped] = useState<Set<number>>(new Set())
  const toggle = (i: number) =>
    setFlipped((s) => {
      const n = new Set(s)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })
  if (!REASONS.length) return null
  return (
    <section className="anv-section">
      <h2 className="anv-h2 anv-reveal">Reasons I love you</h2>
      <p className="anv-sub anv-reveal">Tap a card.</p>
      <div className="anv-reasons">
        {REASONS.map((r, i) => (
          <button
            key={i}
            className={`anv-flip anv-reveal ${i === REASONS.length - 1 ? 'anv-last' : ''} ${flipped.has(i) ? 'is-flipped' : ''}`}
            onClick={() => toggle(i)}
            aria-label={flipped.has(i) ? r : `Reason ${i + 1}`}
          >
            <span className="anv-flip-inner">
              <span className="anv-face anv-front">
                <span className="anv-big">{i + 1}</span>
              </span>
              <span className="anv-face anv-back">{r}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

function Confetti({ burst }: { burst: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!burst) return
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    c.width = innerWidth * dpr
    c.height = innerHeight * dpr
    ctx.scale(dpr, dpr)
    const colors = ['#5f7d5b', '#a9bfa2', '#d9e2d3', '#b08d57', '#f5f1e8']
    const parts = Array.from({ length: 160 }, () => ({
      x: innerWidth / 2,
      y: innerHeight * 0.75,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 16 - 6,
      r: Math.random() * 6 + 4,
      rot: Math.random() * 6.28,
      vr: (Math.random() - 0.5) * 0.3,
      color: colors[Math.floor(Math.random() * colors.length)],
      heart: Math.random() < 0.35,
    }))
    let raf = 0
    const start = performance.now()
    const tick = (t: number) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight)
      for (const p of parts) {
        p.vy += 0.35
        p.vx *= 0.99
        p.x += p.vx
        p.y += p.vy
        p.rot += p.vr
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        if (p.heart) {
          ctx.font = `${p.r * 3}px serif`
          ctx.fillText('♥', -p.r, p.r)
        } else {
          ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2)
        }
        ctx.restore()
      }
      if (t - start < 4500) raf = requestAnimationFrame(tick)
      else ctx.clearRect(0, 0, innerWidth, innerHeight)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [burst])
  return <canvas ref={ref} className="anv-confetti" aria-hidden="true" />
}

export default function Anniversary() {
  useNoIndex(`Happy 21st, ${HER_NAME}`)
  useReveal()
  const [burst, setBurst] = useState(0)
  const [open, setOpen] = useState(false)

  return (
    <div className="anv">
      <Confetti burst={burst} />

      <header className="anv-hero">
        <Hearts />
        <p className="anv-kicker">December 10, 2005 – forever</p>
        <h1 className="anv-title">
          <span className="anv-21">21</span>
          <span>years</span>
        </h1>
        <p className="anv-hello">Happy anniversary, {HER_NAME}</p>
        <a className="anv-scroll" href="#card">
          ↓
        </a>
      </header>

      <section id="card" className="anv-section anv-reveal">
        <div
          className={`anv-envelope ${open ? 'is-open' : ''}`}
          onClick={() => {
            if (!open) {
              setOpen(true)
              setBurst((b) => b + 1)
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !open) {
              setOpen(true)
              setBurst((b) => b + 1)
            }
          }}
        >
          <div className="anv-flap" />
          <div className="anv-letter">
            <p className="anv-dear">{HER_NAME.charAt(0).toUpperCase() + HER_NAME.slice(1)},</p>
            {MESSAGE.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            <p className="anv-sign">
              {SIGNOFF}
              <br />— {FROM}
            </p>
          </div>
          <div className="anv-pocket">
            <span>{open ? '' : 'Tap to open'}</span>
          </div>
        </div>
      </section>

      <Counter />
      <Timeline />
      <Reasons />

      <footer className="anv-section anv-end anv-reveal">
        <p className="anv-hello">Here's to the next 21.</p>
        <button className="anv-btn" onClick={() => setBurst((b) => b + 1)}>
          Celebrate ♥
        </button>
      </footer>
    </div>
  )
}
