import { describe, expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../demo/createDemoSource.ts"
import type { SearchKind, SearchResult } from "../model.ts"
import { search } from "./search.ts"

const find = (text: string, kind: SearchKind | null = null, isCrowded = false) =>
  search(createDemoSource({ isCrowded }), { text, kind })

function nameOf(result: SearchResult): string | null {
  switch (result.kind) {
    case "projects":
      return result.project.name
    case "teams":
      return result.team.name
    case "pullRequests":
      return result.run.title
    case "commits":
      return result.run.commit.title
    case "components":
      return result.component.name
    case "stories":
      return `${result.story.component.name} ${result.story.name}`
  }
}

const describeAll = (results: readonly SearchResult[]) => results.map((result) => `${result.kind}: ${nameOf(result)}`)

describe("searching for everything", () => {
  it("starts with what has exactly this name", async () => {
    expect(describeAll((await find("booking")).results)).toEqual(["teams: Booking", "projects: Contoso Air booking"])
    expect(describeAll((await find("Dialog")).results)[0]).toBe("components: Dialog")
  })

  it("shows the best of every kind before it shows more of one, and counts them all", async () => {
    const { results, counts } = await find("button")

    expect(new Set(results.map(({ kind }) => kind))).toEqual(
      new Set(["components", "pullRequests", "commits", "stories"])
    )
    expect(results).toHaveLength(6)
    expect(counts).toMatchObject({ projects: 0, teams: 0, components: 5 })
    expect(counts.stories).toBeGreaterThan(5)
  })

  it("finds words in any order, and a pull request by its number or branch", async () => {
    expect(describeAll((await find("elevated card")).results)).toEqual(["stories: Card elevated"])
    expect(describeAll((await find("#128983")).results)).toEqual(["pullRequests: Refresh dialog and buttons"])
    expect(describeAll((await find("lydia/dialog-buttons")).results)).toEqual([
      "pullRequests: Refresh dialog and buttons"
    ])
  })

  it("finds a commit by the beginning of its ID, but not by letters from its middle", async () => {
    expect(describeAll((await find("a41f9c")).results)).toEqual([
      "pullRequests: Refresh dialog and buttons",
      "commits: Round the corners of buttons"
    ])
    expect((await find("1f9c2e")).results).toEqual([])
  })

  it("gives a story its picture, and the run that asks about it", async () => {
    const { results } = await find("tabs vertical")

    expect(results).toMatchObject([
      {
        kind: "stories",
        story: { openChange: { runId: "1042", changeId: "tabs--vertical" } },
        picture: { url: expect.any(String) }
      }
    ])
  })
})

describe("searching for one kind", () => {
  it("shows only that kind", async () => {
    expect(describeAll((await find("air", "projects")).results)).toEqual([
      "projects: Contoso Air booking",
      "projects: Contoso Air check-in",
      "projects: Contoso Air seats"
    ])
  })

  it("lists all of them before someone types, up to a limit", async () => {
    expect((await find("", "teams")).results).toHaveLength(6)

    const { results, counts } = await find("", "projects", true)
    expect(results).toHaveLength(50)
    expect(counts.projects).toBeGreaterThan(50)
  })

  it("shows other kinds when nothing of that one matches", async () => {
    expect(await find("dropdown", "commits")).toMatchObject({
      counts: { commits: 0 },
      isElsewhere: true,
      correctedText: null,
      results: [{ kind: "components" }, { kind: "stories" }, { kind: "stories" }, { kind: "stories" }]
    })
  })
})

describe("searching for something that isn’t there", () => {
  it("shows what someone probably meant after a typing mistake", async () => {
    const { correctedText, counts, results } = await find("dropdwn")

    expect(correctedText).toBe("dropdown")
    expect(Object.values(counts)).toEqual([0, 0, 0, 0, 0, 0])
    expect(describeAll(results)[0]).toBe("components: Dropdown")
  })

  it("corrects each word by itself, and two letters that changed places", async () => {
    expect(await find("dailog confirm")).toMatchObject({ correctedText: "dialog confirm" })
  })

  it.each(["navigation bar", "zzzzzz", "xyz"])("finds nothing for “%s”, and guesses nothing", async (text) => {
    expect(await find(text)).toMatchObject({ results: [], correctedText: null, isElsewhere: false })
  })
})
