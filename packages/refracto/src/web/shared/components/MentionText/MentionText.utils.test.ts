import { describe, expect, it } from "vite-plus/test"
import type { Someone } from "../../../../review/model.ts"
import { describeSomeone, followMentions, keepMentioned, splitMentions } from "./MentionText.utils.ts"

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

describe("keeping each name with its person while someone edits", () => {
  const both = { text: "@Kat Larsson, @Kat Larsson", mentions: [kat, otherKat] }

  const idsIn = (text: string, mentions: Parameters<typeof splitMentions>[1]) =>
    splitMentions(text, mentions).flatMap(({ mention }) => mention?.id ?? [])

  const cut = { text: "@Kat Larsson", caret: 0 }

  it("mentions the person who was picked last after the name before was taken out", () => {
    const empty = {
      text: "",
      mentions: followMentions({ text: "@Kat Larsson", mentions: [kat] }, { text: "", caret: 0 })
    }

    const mentions = followMentions(empty, { text: "@Kat Larsson ", caret: 13 }, { start: 0, mention: otherKat })

    expect(keepMentioned("@Kat Larsson ", mentions)).toEqual([otherKat])
  })

  it("puts a name that is picked before others in its place", () => {
    const second = { text: " and @Kat Larsson", mentions: [otherKat] }
    const text = "@Kat Larsson  and @Kat Larsson"

    expect(idsIn(text, followMentions(second, { text, caret: 13 }, { start: 0, mention: kat }))).toEqual([
      "kat",
      "kat2"
    ])
  })

  it("keeps the second person when the first of the same name goes, and brings the first back", () => {
    const mentions = followMentions(both, cut)
    expect(idsIn(cut.text, mentions)).toEqual(["kat2"])

    const undone = followMentions({ text: cut.text, mentions }, { text: both.text, caret: 14 })
    expect(idsIn(both.text, undone)).toEqual(["kat", "kat2"])

    const moved = followMentions({ text: cut.text, mentions }, { text: both.text, caret: both.text.length })
    expect(idsIn(both.text, moved)).toEqual(["kat2", "kat"])
  })

  it("keeps someone whose last letter was typed again", () => {
    const shorter = { text: "@Kat Larsson, @Kat Larsso", caret: 25 }
    const mentions = followMentions(both, shorter)
    const again = followMentions({ text: shorter.text, mentions }, { text: both.text, caret: 26 })

    expect(idsIn(both.text, again)).toEqual(["kat", "kat2"])
  })

  it("lists people who share a name for every place, and everyone else once", () => {
    const text = "@Kat Larsson @Kat Larsson @Kat Larsson @Design systems @Design systems"
    const mentions = [kat, kat, otherKat, systems, systems]

    expect(keepMentioned(text, mentions)).toEqual([kat, kat, otherKat, systems])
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
    const run = { author: null, changes: [{ title: "Dialog" }] }

    expect(describeSomeone(someone, run)).toBe("Owns Dialog")
    expect(describeSomeone(someone)).toBe("Owns Button and 1 more")
  })

  it("falls back to their job", () => {
    expect(describeSomeone({ ...someone, owns: [] })).toBe("Designer, Contoso Web")
    expect(describeSomeone({ ...someone, owns: [], job: null, group: null })).toBe("Owns no components")
    expect(describeSomeone({ ...someone, owns: null, job: null, group: null })).toBe("")
  })
})
