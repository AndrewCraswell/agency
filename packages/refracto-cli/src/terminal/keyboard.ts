import { emitKeypressEvents, type Key } from "node:readline"

export interface Keyboard {
  /** Waits for the next key. Returns its letter or sign, or a name such as "left". */
  read(this: void): Promise<string>
  /**
   * For when something new appears. Forgets what was typed before, and ignores letters and numbers for a short moment, so
   * nobody answers what they haven't seen. A wish to stop always counts.
   */
  startOver(this: void): void
  close(this: void): void
}

/** What a terminal types into. */
type KeyInput = NodeJS.ReadableStream & { setRawMode(isRaw: boolean): void }

/** How long something new has to be visible before a letter or a number counts. */
const EARLY_MS = 300

/** While someone holds a key, the terminal repeats it faster than this. */
const REPEAT_MS = 100

/** The longest time between pressing a key and its first repetition. */
const FIRST_REPEAT_MS = 1100

/**
 * Reads single keys, without anyone having to press Enter. A letter or a number that someone holds counts only once,
 * because it can be a decision. Arrows repeat.
 */
export function openKeyboard(input: KeyInput): Keyboard {
  const pressed: string[] = []
  let waiting: ((key: string) => void) | null = null
  let last = { key: "", at: -Infinity }
  let ignoredUntil = -Infinity
  let undecided: NodeJS.Timeout | undefined

  const deliver = (key: string) => {
    if (waiting) {
      waiting(key)
      waiting = null
    } else {
      pressed.push(key)
    }
  }

  const press = (character: string | undefined, { name, ctrl = false }: Key) => {
    // In this mode, nothing else reacts to Ctrl+C.
    const key =
      ctrl && (name === "c" || name === "d") ? "q" : ((name?.length ?? 0) > 1 ? name : character)?.toLowerCase()

    if (key === undefined) {
      return
    }

    if (key.length > 1 || key === "q") {
      deliver(key)

      return
    }

    const now = performance.now()
    const pause = key === last.key ? now - last.at : Infinity
    last = { key, at: now }

    if (now < ignoredUntil) {
      return
    }

    if (pause < REPEAT_MS) {
      clearTimeout(undecided)
    } else if (pause < FIRST_REPEAT_MS) {
      // Someone presses it again, or still holds it. In that case, the next repetition follows at once.
      undecided = setTimeout(() => deliver(key), REPEAT_MS)
    } else {
      deliver(key)
    }
  }

  emitKeypressEvents(input)
  input.setRawMode(true)
  input.on("keypress", press)
  input.resume()

  return {
    read: () => {
      const key = pressed.shift()

      return key === undefined ? new Promise((resolve) => (waiting = resolve)) : Promise.resolve(key)
    },
    startOver() {
      clearTimeout(undecided)
      ignoredUntil = performance.now() + EARLY_MS
      pressed.splice(0, pressed.length, ...pressed.filter((key) => key === "q"))
    },
    close() {
      clearTimeout(undecided)
      input.off("keypress", press)
      input.setRawMode(false)
      input.pause()
    }
  }
}
