import { describe, expect, it } from "vite-plus/test"
import { addGuest, EMPTY_COMMENT, findGuests, setInvited } from "./commentDraft.ts"

const isaac = { id: "isaac", name: "Isaac Fielder", email: "isaac.fielder@contoso.com" }
const nora = { id: "nora", name: "Nora Berg", email: "nora.berg@contoso.com" }
const mentions = [isaac, nora].map(({ id, name }) => ({ id, name, memberCount: null }))

describe("the guests of a comment", () => {
  it("are listed once, however often someone picks them", () => {
    const guests = setInvited(addGuest([], isaac), [{ ...isaac, isInvited: false }], true)

    expect(addGuest(guests, isaac)).toEqual([{ ...isaac, isInvited: true }])
  })

  it("count only while their names are in the text", () => {
    const guests = addGuest(addGuest([], isaac), nora)

    expect(findGuests({ ...EMPTY_COMMENT, text: "Look, @Nora Berg", mentions, guests })).toEqual([
      { ...nora, isInvited: false }
    ])
  })
})
