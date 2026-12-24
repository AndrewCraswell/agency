import { describe, expect, it, vi } from "vitest"
import type { Box, Picture } from "../../../../review/model.ts"
import { sampleConversation } from "../../../testing/samples.ts"
import { findFrame } from "../../frame.ts"
import { moveOntoFrame } from "./moveOntoFrame.ts"
import type { StageComments } from "./Stage.types.ts"

const page: Picture = { url: "/picture.png", width: 1000, height: 500, scale: 1, background: "#fff" }
const place = { x: 0.5, y: 0.5, area: [0.4, 0.4, 0.1, 0.1] as Box, part: null }
const comments: StageComments = {
  list: [{ ...sampleConversation("t1"), place: { ...place, changeId: "", shotId: "" } }],
  parts: [{ name: "Close button", box: [450, 220, 20, 10] }],
  writer: "Ada",
  openId: null,
  isBeside: false,
  isMoving: false,
  onOpen: vi.fn<StageComments["onOpen"]>(),
  onMove: vi.fn<StageComments["onMove"]>(),
  renderConversation: () => null,
  renderNew: vi.fn<StageComments["renderNew"]>()
}

describe("showing only the part of a picture that a story fills", () => {
  const cropped = { ...page, content: [400, 200, 200, 100] as Box }
  const pictures = { after: cropped, before: cropped, areas: [[450, 220, 20, 10] as Box] }
  const frame = findFrame([cropped, cropped])

  it("moves outlines and comments with the picture", () => {
    const moved = moveOntoFrame({ pictures, comments }, frame)

    expect(moved.pictures.areas).toEqual([[50, 20, 20, 10]])
    expect(moved.comments?.parts[0]?.box).toEqual([50, 20, 20, 10])
    expect(moved.comments?.list[0]?.place).toMatchObject({ x: 0.5, y: 0.5, area: [0, 0, 0.5, 0.5] })
  })

  it("saves new comments and ignored areas by their place on the whole picture", () => {
    const onIgnoreArea = vi.fn<(area: Box) => void>()
    const moved = moveOntoFrame({ pictures, onIgnoreArea, comments }, frame)
    const onClose = vi.fn<() => void>()

    moved.comments?.renderNew({ x: 0, y: 1, area: [0, 0, 0.5, 0.5], part: "Title" }, onClose)
    moved.onIgnoreArea?.([50, 20, 20, 10])

    expect(comments.renderNew).toHaveBeenCalledWith(
      { x: 0.4, y: 0.6, area: [0.4, 0.4, 0.1, 0.1], part: "Title" },
      onClose
    )
    expect(onIgnoreArea).toHaveBeenCalledWith([450, 220, 20, 10])
  })

  it("leaves everything in place when a story fills the page", () => {
    const whole = { after: page, before: page, areas: pictures.areas }

    expect(moveOntoFrame({ pictures: whole }, findFrame([page, page])).pictures.areas).toEqual(pictures.areas)
  })
})
