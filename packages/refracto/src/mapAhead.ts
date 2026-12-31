/** A Worker has six connections, and more pages on their way would only take up memory. */
export const PAGES_AT_ONCE = 6

/** Works on a few items at the same time, and returns the results in the order of the items. */
export async function* mapAhead<Item, Result>(
  items: AsyncIterable<Item> | Iterable<Item>,
  map: (item: Item) => Promise<Result>,
  mostAtOnce = PAGES_AT_ONCE
): AsyncGenerator<Result, void> {
  const started: Promise<Result>[] = []

  for await (const item of items) {
    const result = map(item)
    // Whoever waits for the result gets the failure. Nobody does when an earlier one fails.
    result.catch(() => undefined)
    started.push(result)

    if (started.length === mostAtOnce) {
      yield await started.shift()!
    }
  }

  while (started.length > 0) {
    yield await started.shift()!
  }
}
