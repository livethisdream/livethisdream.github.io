import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const SITE = 'https://wishlist.neilandkristi.net'

/** Sends old wishlist links to the same page on the new site. */
export default function WishlistMoved() {
  const { pathname } = useLocation()
  // Path only: old edit and master links carry secret keys after the "#".
  const to = SITE + (pathname.startsWith('/nr-wishlist') ? '/wishlist/nr' : pathname)
  useEffect(() => window.location.replace(to), [to])
  return (
    <p>
      The wishlists have moved to <a href={to}>wishlist.neilandkristi.net</a>.
    </p>
  )
}
