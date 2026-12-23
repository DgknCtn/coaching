import { useState } from 'react'

/** Alt sayfa kapanırken içeriği kaybolmasın: son gösterilen öğe sayfa inene kadar durur. */
export function useLastShown<T>(item: T | null): T | null {
  const [last, setLast] = useState(item)
  if (item && item !== last) setLast(item)
  return item ?? last
}
