import { formatAge } from "../format.ts"
import { useNow } from "./useNow.ts"

/** Returns a function that says how long ago something was, and keeps the page up to date. */
export function useAge() {
  const now = useNow()

  return (time: string) => formatAge(time, now)
}
