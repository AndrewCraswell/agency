import { emitKeypressEvents, type Key } from "node:readline"

export interface Keyboard {
  /** Waits for the next key. Returns its letter or sign, or a name such as "left". */
  read(this: void): Promise<string>
  close(this: void): void
}

/** What a terminal types into. */
type KeyInput = NodeJS.ReadableStream & { setRawMode(isRaw: boolean): void }

/** Reads single keys, without anyone having to press Enter. */
export function openKeyboard(input: KeyInput): Keyboard {
  const pressed: string[] = []
  let waiting: ((key: string) => void) | null = null

  const press = (character: string | undefined, { name, ctrl = false }: Key) => {
    // In this mode, nothing else reacts to Ctrl+C.
    const key =
      ctrl && (name === "c" || name === "d") ? "q" : ((name?.length ?? 0) > 1 ? name : character)?.toLowerCase()

    if (key === undefined) {
      return
    }

    if (waiting) {
      waiting(key)
      waiting = null
    } else {
      pressed.push(key)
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
    close() {
      input.off("keypress", press)
      input.setRawMode(false)
      input.pause()
    }
  }
}
