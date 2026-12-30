/** Waits for all items, for a place that has room for them. */
export async function collect<Item>(items: Iterable<Item> | AsyncIterable<Item>): Promise<Item[]> {
  const found: Item[] = []

  for await (const item of items) {
    found.push(item)
  }

  return found
}
