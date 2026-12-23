import { useEffect, useState } from "react"

const BLINK_MS = 750

/** Swaps the two pictures on a timer, until someone takes over. */
export function useBlink(isActive: boolean, startsPlaying: boolean) {
  const [isPlaying, setIsPlaying] = useState(startsPlaying)
  const [showsBefore, setShowsBefore] = useState(false)

  useEffect(() => {
    if (!isActive || !isPlaying) {
      return
    }

    const timer = setInterval(() => setShowsBefore((isBefore) => !isBefore), BLINK_MS)

    return () => clearInterval(timer)
  }, [isActive, isPlaying])

  return {
    isPlaying,
    showsBefore: isActive && showsBefore,
    togglePlaying: () => setIsPlaying(!isPlaying),
    /** Swaps once, and stops the timer. */
    swap() {
      setIsPlaying(false)
      setShowsBefore(!showsBefore)
    }
  }
}
