import { expect, it } from "vite-plus/test"
import { takeLists } from "./takeLists.ts"

const LIMITS = { mostInItem: 1000, mostLeft: 1000 }

/** Takes the results out of a text that arrives in pieces of this size. */
function take(text: string, size: number, limits = LIMITS) {
  const items: string[] = []

  const lists = takeLists({
    lists: [{ path: ["run", "results"], onItem: (item) => items.push(item) }],
    dropped: [["captures"]],
    ...limits
  })

  for (let index = 0; index < text.length; index += size) {
    lists.add(text.slice(index, index + size))
  }

  return { items: items.map((item) => JSON.parse(item)), left: JSON.parse(lists.finish()) }
}

const results = [
  { key: "a", text: 'A quote ", a bracket ], and a comma', nested: { results: [1, [2, 3]] } },
  { key: "b", text: "Ends with a backslash \\", nested: { results: [] } },
  'only "text" }]',
  null
]

const content = {
  title: "run: { results: [",
  results: ["not in the run"],
  run: { id: "1", nested: { results: [1] }, results, after: { list: [1, 2] } },
  captures: { stories: { a: [1, 2, { b: "}" }] }, results: [1] },
  end: true
}

it.each([1, 2, 7, 10_000])("takes a list out of a text that comes %i characters at a time", (size) => {
  const expected = { items: results, left: { ...content, run: { ...content.run, results: [] }, captures: null } }

  expect(take(JSON.stringify(content), size)).toEqual(expected)
  expect(take(JSON.stringify(content, null, 2), size)).toEqual(expected)
})

it("leaves an empty list, and a value that is dropped at the end", () => {
  const text = `{ "run": { "results": [ ] }, "captures": "a, }" }`

  expect(take(text, 3)).toEqual({ items: [], left: { run: { results: [] }, captures: null } })
})

it("stops at an item, or at anything else, that would fill the memory", () => {
  const long = "x".repeat(2000)

  expect(() => take(JSON.stringify({ run: { results: [long] } }), 100)).toThrow(
    "One item has more than 1,000 characters."
  )
  expect(() => take(JSON.stringify({ run: { title: long } }), 100)).toThrow("This has more than 1,000 characters.")
  expect(take(JSON.stringify({ captures: long }), 100).left).toEqual({ captures: null })
})
