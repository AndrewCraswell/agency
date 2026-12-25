import { describe, expect, it, vi } from "vite-plus/test"
import type { Box, Picture } from "../../../../review/model.ts"
import { sampleConversation } from "../../../testing/samples.ts"
import { findFrame } from "../../frame.ts"
import { moveOntoFrame } from "./moveOntoFrame.ts"
import type { StageComments } from "./Stage.types.ts"

const page: Picture = { url: "/picture.png", width: 1000, height: 500, scale: 1, background: "#fff" }
const place = { x: 0.5, y: 0.5, area: [0.4, 0.4, 0.1, 0.1] satisfies Box, part: null }

const comments: StageComments = {
  list: [{ ...sampleConversation("t1"), place: { ...place, changeId: "", shotId: "" } }],
  parts: [{ name: "Close button", box: [450, 220, 20, 10] }],
  writer: "Ada",
  openId: null,
  isMoving: false,
  onOpen: vi.fn<StageComments["onOpen"]>(),
  onMove: vi.fn<StageComments["onMove"]>(),
  renderNew: vi.fn<StageComments["renderNew"]>()
}

describe("showing only the part of a picture that a story fills", () => {
  const cropped = { ...page, content: [400, 200, 200, 100] satisfies Box }
  const pictures = { after: cropped, before: cropped, areas: [[450, 220, 20, 10] satisfies Box] }
  const frame = findFrame([cropped, cropped])

  it("moves outlines and comments with the picture", () => {
    const moved = moveOntoFrame({ pictures, comments }, frame)

    expect(moved.pictures.areas).toEqual([[50, 20, 20, 10]])
    expect(moved.comments?.parts[0]?.box).toEqual([50, 20, 20, 10])
    expect(moved.comments?.list[0]?.place).toMatchObject({ x: 0.5, y: 0.5, area: [0, 0, 0.5, 0.5] })
  })

  it("saves new comments by their place on the whole picture", async () => {
    const moved = moveOntoFrame({ pictures, comments }, frame)
    const onClose = vi.fn<() => void>()

    await moved.comments?.renderNew({ x: 0, y: 1, area: [0, 0, 0.5, 0.5], part: "Title" }, onClose)

    expect(comments.renderNew).toHaveBeenCalledWith(
      { x: 0.4, y: 0.6, area: [0.4, 0.4, 0.1, 0.1], part: "Title" },
      onClose
    )
  })

  it("leaves everything in place when a story fills the page", () => {
    const whole = { after: page, before: page, areas: pictures.areas }

    expect(moveOntoFrame({ pictures: whole }, findFrame([page, page])).pictures.areas).toEqual(pictures.areas)
  })
})
