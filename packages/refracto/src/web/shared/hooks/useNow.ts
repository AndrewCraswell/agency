import { useInterval } from "@mantine/hooks"
import { useState } from "react"

const REFRESH_MS = 30_000

/** The time, close enough to say how long ago something was. It keeps the page up to date. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useInterval(() => setNow(new Date()), REFRESH_MS, { autoInvoke: true })

  return now
}
