import { describe, expect, it } from "vite-plus/test"
import type { Box, Picture } from "../../review/model.ts"
import { findCardFrame, findFrame, moveInto } from "./frame.ts"

function createPicture(width: number, height: number, content?: Box): Picture {
  return { url: "/picture.png", width, height, scale: 1, background: "#fff", content }
}

describe("choosing what to show of pictures that lie on each other", () => {
  it("makes room for the larger picture in each direction", () => {
    expect(findFrame([createPicture(100, 80), createPicture(140, 40)])).toEqual([0, 0, 140, 80])
  })

  it("shows the part that the stories fill, unless the whole page is wanted", () => {
    const pictures = [createPicture(1280, 800, [100, 100, 200, 100]), createPicture(1280, 800, [90, 120, 200, 100])]

    expect(findFrame(pictures)).toEqual([90, 100, 210, 120])
    expect(findFrame(pictures, true)).toEqual([0, 0, 1280, 800])
  })

  it("shows the whole page when it goes on past the picture", () => {
    const picture = { ...createPicture(400, 300), page: { width: 400, height: 540 } }

    expect(findFrame([picture, createPicture(400, 300)])).toEqual([0, 0, 400, 540])
  })

  it("shows everything when one picture has no such part", () => {
    expect(findFrame([createPicture(1280, 800, [100, 100, 200, 100]), createPicture(1280, 800)])).toEqual([
      0, 0, 1280, 800
    ])
  })
})

describe("choosing what a card shows", () => {
  const long = createPicture(1000, 9000)

  it("shows all of a picture that isn't long", () => {
    expect(findCardFrame([createPicture(1280, 800, [90, 100, 210, 120])])).toEqual([90, 100, 210, 120])
  })

  it("shows the top of a long page, or the part with the first change", () => {
    expect(findCardFrame([long])).toEqual([0, 0, 1000, 1400])
    expect(findCardFrame([long], [[200, 5000, 100, 200]])).toEqual([0, 4400, 1000, 1400])
    expect(findCardFrame([long], [[200, 8900, 100, 100]])).toEqual([0, 7600, 1000, 1400])
  })
})

it("moves a place into the frame", () => {
  const frame: Box = [90, 100, 210, 120]
  const area: Box = [100, 150, 20, 10]

  expect(moveInto(frame, area)).toEqual([10, 50, 20, 10])
})
