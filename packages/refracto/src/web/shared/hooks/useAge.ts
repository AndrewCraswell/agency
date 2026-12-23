import { useInterval } from "@mantine/hooks"
import { useState } from "react"
import { formatAge } from "../format.ts"

const REFRESH_MS = 30_000

/** Returns a function that says how long ago something was, and keeps the page up to date. */
export function useAge() {
  const [now, setNow] = useState(() => new Date())
  useInterval(() => setNow(new Date()), REFRESH_MS, { autoInvoke: true })

  return (time: string) => formatAge(time, now)
}
