// Content for the unlisted anniversary page (/kristi-21).
// Photos live in web/public/anniversary/. Leave `src` empty to show a placeholder tile.

export const WEDDING = new Date(2005, 11, 10) // Dec 10, 2005, local time
export const HER_NAME = 'sweet girl'
export const FROM = 'Neil'

export const MESSAGE = [
  "I can't believe it's been 21 years.",
  "What a wild and unpredictable ride it's been! I'm so thankful for all those minutes and memories.",
  "It's my honor to choose you every day!!!",
]
export const SIGNOFF = 'IBATTHY TDDUP'

export type Moment = { year: string; caption: string; src?: string }

export const MOMENTS: Moment[] = [
  { year: '2005', caption: 'The day it all started' },
  { year: '', caption: 'Photo coming soon' },
  { year: '', caption: 'Photo coming soon' },
  { year: '', caption: 'Photo coming soon' },
  { year: '', caption: 'Photo coming soon' },
  { year: '2026', caption: 'Still choosing you' },
]

export const REASONS: string[] = [
  'Reason coming soon',
  'Reason coming soon',
  'Reason coming soon',
  'Reason coming soon',
  'Reason coming soon',
  'Reason coming soon',
]
