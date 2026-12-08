import { Link } from 'react-router-dom'

interface Writeup {
  to: string
  // Static pages under public/ (e.g. slide decks) sit outside the router.
  external?: boolean
  title: string
  blurb: string
  date: string
}

const writeups: Writeup[] = [
  {
    to: 'https://livethisdream.github.io/sdr-flex/',
    external: true,
    title: 'SDR Flex — Browser Signal Analysis',
    blurb:
      'Start at the spectrum and drill in: drag across the waterfall to select a signal, demodulate ' +
      'and decode it, and get a GNU Radio flowgraph built behind you. Runs in the browser on a ' +
      'synthetic scene and fourteen example captures; nothing to install.',
    date: '2026-12-02',
  },
  {
    to: 'https://livethisdream.github.io/phaser/',
    external: true,
    title: 'Phaser Simulator — X-Band Beamforming',
    blurb:
      'The browser dashboard for the ADALM-PHASER 8-element phased array, driven by an in-page ' +
      'physics simulator: steer the beam, taper the array, and watch the pattern.',
    date: '2026-11-17',
  },
  {
    to: 'https://livethisdream.github.io/phaser/radar/',
    external: true,
    title: 'Phaser Radar Simulator — CW Doppler & FMCW',
    blurb:
      'The Phaser kit\'s radar app, run against a simulated scene in the browser: CW Doppler and ' +
      'FMCW modes, range-Doppler maps, and moving targets, processed the same way as on the hardware.',
    date: '2026-11-17',
  },
  {
    to: '/slides/grcon26-ctf/',
    external: true,
    title: 'GRCon 26 CTF Walkthrough Slides (spoilers)',
    blurb:
      'Step-by-step solution deck for the 2026 GNURadio Conference CTF — SigID, CDMA gold codes, ' +
      'HD Radio, drone telemetry, LoRa and more. Flag values are redacted. Press P to present.',
    date: '2026-09-28',
  },
  {
    to: '/posts/grcon25-ctf',
    title: 'GRCon 25 CTF Challenges (spoilers)',
    blurb:
      'Walkthrough of every 2025 GNURadio Conference CTF challenge — ATSC video, FSK audio subcarriers, ' +
      'CW decoding, APRS, and a handful of custom signal-identification puzzles.',
    date: '2025-09-30',
  },
]

export default function Projects() {
  return (
    <div className="article">
      <h1>Writeups &amp; Projects</h1>

      <p>
        Long-form technical notes — CTF walkthroughs, teardowns, projects that
        would rather be a blog post than a repo README.
      </p>

      <div className="block-grid" style={{ marginTop: 24 }}>
        {writeups.map((w) => {
          const body = (
            <>
              <h3>{w.title}</h3>
              <p>{w.blurb}</p>
              <footer>{w.date}</footer>
            </>
          )
          return w.external ? (
            <a key={w.to} href={w.to} className="block-card">{body}</a>
          ) : (
            <Link key={w.to} to={w.to} className="block-card">{body}</Link>
          )
        })}
      </div>
    </div>
  )
}
