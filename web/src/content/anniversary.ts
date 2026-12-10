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

// tall: portrait photo (3:4) instead of the default 4:3
export type Moment = { year: string; caption: string; src?: string; tall?: boolean }

export const MOMENTS: Moment[] = [
  { year: 'March 2004', caption: 'When I knew we were starting forever', src: '/anniversary/2004-forever.jpg' },
  { year: 'December 10, 2005', caption: "Then I couldn't wait to put a ring on it", src: '/anniversary/2005-wedding.jpg' },
  { year: 'The beach', caption: 'And how I would love to take you back to the beach', src: '/anniversary/beach.jpg' },
  { year: 'Always', caption: "The pictures weren't always high def, but our love was", src: '/anniversary/high-def.jpg' },
  { year: 'Date night', caption: 'We had a lot of great dates', src: '/anniversary/date-night.jpg' },
  { year: "Andrea's wedding", caption: 'And we saw some other friends get married too', src: '/anniversary/friends-wedding.jpg' },
  { year: 'Great Wall of China · 2016', caption: 'Visited some cool places together!', src: '/anniversary/great-wall.jpg', tall: true },
  { year: 'April 2005', caption: 'So many incredible adventures!', src: '/anniversary/adventures.jpg' },
  { year: 'Road trips · 2017', caption: 'Took some road trips - I love our road trips together!', src: '/anniversary/road-trip.jpg' },
  { year: 'The great outdoors · 2018', caption: 'Made some good memories exploring the great outdoors', src: '/anniversary/outdoors.jpg' },
  { year: 'N2B · 2019', caption: 'One of my favorites of us at N2B. So close to the front row!', src: '/anniversary/n2b.jpg' },
  { year: 'Showtime · 2024', caption: 'Saw some incredible shows', src: '/anniversary/shows.jpg' },
  { year: 'The beard experiment · 2025', caption: 'And you stuck with me through the beard experiment', src: '/anniversary/beard.jpg' },
  { year: 'Nights in', caption: 'Got dressed for no reason except because we could. Binge watched 24 before binge watching was a thing.', src: '/anniversary/dressed-up.jpg' },
  { year: 'Becoming a family', caption: 'Built a family and looked like rock stars doing it.', src: '/anniversary/family.jpg' },
  { year: 'Family photos', caption: 'Not everything went perfectly...but it was great anyway!', src: '/anniversary/family-steps.jpg' },
  { year: 'Our family · 2019', caption: 'Look at how amazing our family is', src: '/anniversary/our-family.jpg', tall: true },
  { year: 'Cover shoot', caption: 'I mean, we could be on the cover of a magazine', src: '/anniversary/magazine.jpg', tall: true },
  { year: 'Slowing down', caption: 'I absolutely love relaxing with you!', src: '/anniversary/relaxing.jpg' },
  { year: 'Paradise', caption: 'One of my favorite trips', src: '/anniversary/favorite-trip.jpg', tall: true },
  { year: 'You', caption: 'Look at how you shine.', src: '/anniversary/shine.jpg', tall: true },
  { year: 'Mom', caption: 'What a beautiful mother you are!!!', src: '/anniversary/beautiful-mother.jpg', tall: true },
  { year: 'December 2025', caption: "I'd say we've aged pretty well", src: '/anniversary/aged-well.jpg' },
  { year: 'North Carolina · November 2026', caption: "And most recently...a nice relaxing trip to NC. No one I'd rather travel with.", src: '/anniversary/nc-trip.jpg' },
  { year: 'The early days', caption: "Look at those kids. They have no idea what a life they're building.", src: '/anniversary/those-kids.jpg' },
]

// Add reasons here; the section stays hidden while this is empty.
export const REASONS: string[] = [
  "I love that you put Jesus first in our family.",
  "I love how wise you are in parenting our children. They hit the jackpot and don't even know the half of it.",
  "I love that you are such an amazing teacher. Our homeschooling journey has been perfect for our family, and you made it happen.",
  "I love that you put up with my spontaneity.",
  "I love that you have stuck with me in spite of my shortcomings and grumpiness.",
  "I love reflecting on all the years we've spent together.",
  "I love that you support me, even when you don't always agree with me.",
  "I love that you are willing to challenge me when I'm wrong or not seeing the full picture.",
  "I absolutely love seeing the relationship you have with our kids. They adore you and look up to you so much.",
  "I think you're still hottt. 🔥",
  "I love that you trust me with our finances and long-term planning.",
  "I love how patient you are with me when we work on projects around the house.",
  "I love watching you flourish teaching at Trace and in Challenge A.",
  "I love going on vacation with just you.",
  "I have loved moving into our new house and making it our home together.",
  "I love being home and seeing you randomly throughout the day.",
  "I love that you still choose me every day.",
  "I love planning our future together and thinking about what could be.",
  "I love going to concerts together, but also just coffee dates.",
  "I love that you put up with my nerdiness and my tendency to get lost in it.",
  "I love that you listen when I have something I want to talk about.",
]
