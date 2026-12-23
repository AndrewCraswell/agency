import { describe, expect, it, vi } from "vitest"
import type { Box, Comment, Picture } from "../../../../review/model.ts"
import { findFrame } from "../../frame.ts"
import { moveOntoFrame } from "./moveOntoFrame.ts"
import type { StageComments } from "./Stage.types.ts"

const page: Picture = { url: "/picture.png", width: 1000, height: 500, scale: 1, background: "#fff" }
const onAdd = vi.fn<StageComments["onAdd"]>()
const onResolve = vi.fn<StageComments["onResolve"]>()
const comment = { id: "1", x: 0.5, y: 0.5 } as Comment

describe("showing only the part of a picture that a story fills", () => {
  const cropped = { ...page, content: [400, 200, 200, 100] as Box }
  const pictures = { after: cropped, before: cropped, areas: [[450, 220, 20, 10] as Box] }
  const frame = findFrame([cropped, cropped])

  it("moves outlines and comments with the picture", () => {
    const { pictures: moved, comments } = moveOntoFrame(
      { pictures, comments: { list: [comment], onAdd, onResolve } },
      frame
    )

    expect(moved.areas).toEqual([[50, 20, 20, 10]])
    expect(comments?.list[0]).toMatchObject({ x: 0.5, y: 0.5 })
  })

  it("saves new comments and ignored areas by their place on the whole picture", () => {
    const onIgnoreArea = vi.fn<(area: Box) => void>()
    const moved = moveOntoFrame({ pictures, onIgnoreArea, comments: { list: [], onAdd, onResolve } }, frame)

    void moved.comments?.onAdd({ x: 0, y: 1 }, "Too far left")
    moved.onIgnoreArea?.([50, 20, 20, 10])

    expect(onAdd).toHaveBeenCalledWith({ x: 0.4, y: 0.6 }, "Too far left")
    expect(onIgnoreArea).toHaveBeenCalledWith([450, 220, 20, 10])
  })

  it("leaves everything in place when a story fills the page", () => {
    const whole = { after: page, before: page, areas: pictures.areas }

    expect(moveOntoFrame({ pictures: whole }, findFrame([page, page])).pictures.areas).toEqual(pictures.areas)
  })
})
