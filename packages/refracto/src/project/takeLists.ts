/** A place in a JSON text, by the keys that lead to it, such as `["run", "results"]`. */
export type JsonPath = readonly string[]

export interface WantedList {
  path: JsonPath
  /** Gets the text of each item, in order. */
  onItem(this: void, text: string): void
}

interface Options {
  lists: readonly WantedList[]
  /** Values that nobody needs. */
  dropped?: readonly JsonPath[]
  /** Neither an item nor what is left can have more characters. Otherwise, a text could still fill the memory. */
  mostInItem: number
  mostLeft: number
}

/** The value that is being taken out. It ends at this depth. */
interface TakenValue {
  depth: number
  onItem: WantedList["onItem"] | null
  item: string
}

/**
 * Takes lists out of a JSON text while it is read, so that nobody has to keep all of it in memory. What is left has an empty
 * list in each of those places, and null for what is dropped. This only finds where values start and end. Whoever parses
 * them finds out whether they are valid.
 */
export function takeLists({ dropped = [], lists, mostInItem, mostLeft }: Options) {
  const deepest = Math.max(...[...lists.map(({ path }) => path), ...dropped].map(({ length }) => length))
  /** Where the text is, by the key in each open object. */
  const keys: string[] = []
  let left = ""
  let depth = 0
  let isInText = false
  let isEscaped = false
  /** The newest text that can be a key. */
  let lastText = ""
  let taken: TakenValue | null = null

  const isHere = (path: JsonPath) => path.length === depth && path.every((key, index) => key === keys[index])

  function keep(text: string): void {
    if (!taken) {
      left += text
      checkLength("This", left, mostLeft)
    } else if (taken.onItem) {
      taken.item += text
      checkLength("One item", taken.item, mostInItem)
    }
  }

  function endItem(): void {
    if (taken?.onItem && taken.item.trim() !== "") {
      taken.onItem(taken.item)
      taken.item = ""
    }
  }

  function add(chunk: string): void {
    /** Where the text starts that nobody has kept yet. */
    let from = 0
    let textFrom = 0

    const keepUntil = (index: number) => {
      keep(chunk.slice(from, index))
      from = index
    }

    /** Leaves the end of a text, and returns whether this character belongs to one. */
    function readText(character: string, index: number): boolean {
      if (!isInText) {
        return false
      }

      if (isEscaped) {
        isEscaped = false
      } else if (character === "\\") {
        isEscaped = true
      } else if (character === '"') {
        isInText = false
        lastText += !taken && depth <= deepest ? chunk.slice(textFrom, index) : ""
      }

      return true
    }

    function readKey(index: number): void {
      if (taken) {
        return
      }

      keys[depth - 1] = lastText

      if (dropped.some(isHere)) {
        keepUntil(index + 1)
        keep("null")
        taken = { depth, onItem: null, item: "" }
      }
    }

    function open(index: number, isList: boolean): void {
      const list = isList && !taken ? lists.find(({ path }) => isHere(path)) : undefined
      depth += 1
      keys[depth - 1] = ""

      if (list) {
        keepUntil(index + 1)
        taken = { depth, onItem: list.onItem, item: "" }
      }
    }

    function endTaken(index: number): void {
      if (taken?.depth === depth) {
        keepUntil(index)
        endItem()
        taken = null
      }
    }

    for (let index = 0; index < chunk.length; index += 1) {
      const character = chunk[index]!

      if (!readText(character, index)) {
        switch (character) {
          case '"':
            isInText = true
            lastText = ""
            textFrom = index + 1
            break
          case ":":
            readKey(index)
            break
          case "[":
          case "{":
            open(index, character === "[")
            break
          case "]":
          case "}":
            endTaken(index)
            depth -= 1
            break
          case ",":
            if (taken?.depth === depth && taken.onItem) {
              keepUntil(index)
              endItem()
              from = index + 1
            } else {
              endTaken(index)
            }

            break
        }
      }
    }

    if (isInText && !taken && depth <= deepest) {
      lastText += chunk.slice(textFrom)
    }

    keepUntil(chunk.length)
  }

  return {
    add: (chunk: string): void => add(chunk),
    /** Returns the text without the lists. */
    finish: (): string => left
  }
}

function checkLength(what: string, { length }: string, most: number): void {
  if (length > most) {
    throw new Error(`${what} has more than ${most.toLocaleString("en")} characters.`)
  }
}
