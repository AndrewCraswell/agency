import { describe, expect, it } from "vitest"
import type { Someone } from "../../../../review/model.ts"
import { describeSomeone, keepMentioned, splitMentions } from "./MentionText.utils.ts"

const kat = { id: "kat", name: "Kat Larsson", memberCount: null }
const otherKat = { id: "kat2", name: "Kat Larsson", memberCount: null }
const systems = { id: "systems", name: "Design systems", memberCount: 6 }

describe("finding the names in a message", () => {
  it("separates each name from the words around it", () => {
    expect(splitMentions("Ask @Kat Larsson, or @Design systems.", [kat, systems])).toEqual([
      { text: "Ask ", mention: null },
      { text: "@Kat Larsson", mention: kat },
      { text: ", or ", mention: null },
      { text: "@Design systems", mention: systems },
      { text: ".", mention: null }
    ])
  })

  it("leaves an @ alone that mentions nobody", () => {
    expect(splitMentions("Use @media (hover)", [])).toEqual([{ text: "Use @media (hover)", mention: null }])
  })

  it("tells two people with the same name apart", () => {
    const parts = splitMentions("@Kat Larsson and @Kat Larsson", [kat, otherKat])

    expect(parts.flatMap(({ mention }) => mention?.id ?? [])).toEqual(["kat", "kat2"])
  })

  it("forgets someone whose name was taken out again", () => {
    expect(keepMentioned("Hi @Design systems", [kat, systems])).toEqual([systems])
  })
})

describe("saying why someone is a good person to ask", () => {
  const someone: Someone = {
    ...kat,
    email: null,
    job: "Designer",
    group: "Contoso Web",
    owns: ["Button", "Dialog"],
    canOpenProject: true
  }

  it("names what they own in this run before anything else", () => {
    const run = { author: null, changes: [{ title: "Dialog" }] } as never

    expect(describeSomeone(someone, run)).toBe("Owns Dialog")
    expect(describeSomeone(someone)).toBe("Owns Button and 1 more")
  })

  it("falls back to their job", () => {
    expect(describeSomeone({ ...someone, owns: [] })).toBe("Designer, Contoso Web")
    expect(describeSomeone({ ...someone, owns: [], job: null, group: null })).toBe("Owns no components")
  })
})
