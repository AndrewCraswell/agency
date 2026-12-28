import { useInterval } from "@mantine/hooks"
import { useState } from "react"

const TICK_MS = 1000

/** Counts the seconds until something is possible again. It asks the clock, because a hidden tab counts slowly. */
export function useCountdown(firstSeconds = 0) {
  const [now, setNow] = useState(() => Date.now())
  const [end, setEnd] = useState(() => now + firstSeconds * 1000)
  const { start, stop } = useInterval(tick, TICK_MS, { autoInvoke: firstSeconds > 0 })
  const seconds = Math.max(0, Math.ceil((end - now) / 1000))

  function tick() {
    const time = Date.now()
    setNow(time)

    if (time >= end) {
      stop()
    }
  }

  function begin(length: number) {
    const time = Date.now()
    setNow(time)
    setEnd(time + length * 1000)
    start()
  }

  return { seconds, begin }
}
