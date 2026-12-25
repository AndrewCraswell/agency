import { describe, expect, it } from "vite-plus/test"
import { reviewRun, sampleChange, sampleConversation, sampleSearch } from "../../../testing/samples.ts"
import { completeMention, findMentionQuery, groupCandidates, insertText, splitName } from "./CommentBox.utils.ts"

const kat = { id: "kat", name: "Kat Larsson", memberCount: null }

describe("finding the name that someone is typing", () => {
  it("starts right after the @", () => {
    expect(findMentionQuery("Hi @", 4, [])).toEqual({ start: 3, text: "" })
    expect(findMentionQuery("Hi @kat la and more", 10, [])).toEqual({ start: 3, text: "kat la" })
  })

  it("ends when the name is complete", () => {
    expect(findMentionQuery("Hi @Kat Larsson ", 16, [kat])).toBeNull()
  })

  it("leaves email addresses alone", () => {
    expect(findMentionQuery("kat@contoso", 11, [])).toBeNull()
  })
})

describe("changing the text", () => {
  it("puts in the whole name and a space", () => {
    expect(completeMention("Hi @kat, look", { start: 3, text: "kat" }, "Kat Larsson")).toEqual({
      text: "Hi @Kat Larsson , look",
      caret: 16
    })
  })

  it("adds a space only where it needs one", () => {
    expect(insertText("Nice", 4, "🎉")).toEqual({ text: "Nice 🎉", caret: 7 })
    expect(insertText("", 0, "@")).toEqual({ text: "@", caret: 1 })
  })
})

describe("who to suggest", () => {
  it("starts with the people who are closest to the picture", async () => {
    const context = {
      meId: "mona",
      run: reviewRun,
      conversation: sampleConversation("t1"),
      change: sampleChange("button--primary")
    }

    const labels = groupCandidates(await sampleSearch(""), "", context).map(({ label }) => label)

    expect(labels[0]).toBe("In this conversation")
    expect(labels.at(-1)).toBe("Teams")
  })

  it("keeps people apart who can’t open the project", async () => {
    const found = await sampleSearch("d")
    const groups = groupCandidates(found, "d", { meId: undefined, run: reviewRun })
    const namesIn = (label: string) => groups.find((group) => group.label === label)?.candidates.map(({ name }) => name)

    expect(namesIn("People")).toContain("Daisy Phillips")
    expect(namesIn("Can’t open this project yet")).toEqual(["Daniel Rivera"])
  })

  it("marks the letters that someone typed", () => {
    expect(splitName("Kat Larsson", "la")).toEqual(["Kat ", "La", "rsson"])
    expect(splitName("Kat Larsson", "x")).toEqual(["Kat Larsson", "", ""])
  })
})
