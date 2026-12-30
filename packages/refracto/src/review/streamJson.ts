import { isPlainObject } from "es-toolkit"

/** Something that a page lists. A long list comes one by one, so that it never has to be in memory as a whole. */
export type Listed<Item> = readonly Item[] | StreamedList<Item>

/** A list that comes one by one. It can be read more than once, because each reader starts it again. */
export class StreamedList<Item> implements AsyncIterable<Item> {
  readonly #start: () => AsyncIterable<Item>

  constructor(start: () => AsyncIterable<Item>) {
    this.#start = start
  }

  [Symbol.asyncIterator]() {
    return this.#start()[Symbol.asyncIterator]()
  }
}

export const relist = <Item>(start: () => AsyncIterable<Item>) => new StreamedList(start)

/** An object whose values come one by one. */
export class ListedByKey<Value> {
  readonly entries: StreamedList<readonly [key: string, value: Value]>

  constructor(entries: StreamedList<readonly [key: string, value: Value]>) {
    this.entries = entries
  }
}

/** Large enough to be worth sending. */
const CHUNK_CHARACTERS = 64 * 1024

/** Answers with JSON. Lists in it that come one by one are also sent that way. */
export async function streamJson<Value>(value: Value): Promise<Response> {
  if (!isStreamed(value)) {
    return Response.json(value)
  }

  const chunks = joinTexts(write(value))
  // Whatever goes wrong at the start still gets an answer that says so.
  const first = await chunks.next()
  const encoder = new TextEncoder()

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      if (!first.done) {
        controller.enqueue(encoder.encode(first.value))
      }
    },
    async pull(controller) {
      const next = await chunks.next()

      if (next.done) {
        controller.close()
      } else {
        controller.enqueue(encoder.encode(next.value))
      }
    },
    async cancel() {
      await chunks.return()
    }
  })

  return new Response(body, { headers: { "content-type": "application/json" } })
}

/** Items of a list are only looked at once they are there. */
function isStreamed<Value>(value: Value): boolean {
  return (
    value instanceof StreamedList ||
    value instanceof ListedByKey ||
    (isPlainObject(value) && Object.values(value).some(isStreamed))
  )
}

async function* write<Value>(value: Value): AsyncGenerator<string, void> {
  if (value instanceof StreamedList) {
    yield* writeItems(value)
  } else if (value instanceof ListedByKey) {
    yield* writeEntries(value.entries)
  } else if (isPlainObject(value) && isStreamed(value)) {
    yield* writeEntries(Object.entries(value))
  } else {
    yield JSON.stringify(value)
  }
}

async function* writeItems<Item>(items: AsyncIterable<Item>): AsyncGenerator<string, void> {
  let before = "["

  for await (const item of items) {
    yield before
    yield* write(item)
    before = ","
  }

  yield before === "[" ? "[]" : "]"
}

async function* writeEntries<Value>(
  entries: Iterable<readonly [string, Value]> | AsyncIterable<readonly [string, Value]>
): AsyncGenerator<string, void> {
  let before = "{"

  for await (const [key, value] of entries) {
    if (value !== undefined) {
      yield `${before}${JSON.stringify(key)}:`
      yield* write(value)
      before = ","
    }
  }

  yield before === "{" ? "{}" : "}"
}

/** Sending each small text by itself would take much longer. */
async function* joinTexts(texts: AsyncIterable<string>): AsyncGenerator<string, void> {
  let chunk = ""

  for await (const text of texts) {
    chunk += text

    if (chunk.length >= CHUNK_CHARACTERS) {
      yield chunk
      chunk = ""
    }
  }

  if (chunk !== "") {
    yield chunk
  }
}
