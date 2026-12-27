import { PNG } from "pngjs"
import { describe, expect, it } from "vite-plus/test"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { Box } from "../contracts/runRecord.ts"
import { writeBlob } from "./blobs.ts"
import type { ComparisonPool } from "./comparisonPool.ts"
import { compareImages } from "./imageComparison.ts"
import {
  compareLooks,
  createLook,
  findShownIgnored,
  isRepeated,
  isSameLook,
  passesWithoutReview,
  type Look
} from "./looks.ts"

type Drawing = readonly (readonly [area: Box, shade: number])[]

/** Draws gray boxes on a white image of 100 by 100 pixels. */
function draw(drawing: Drawing): Uint8Array {
  const image = new PNG({ width: 100, height: 100 })
  image.data.fill(255)

  for (const [[left, top, width, height], shade] of drawing) {
    for (let y = top; y < top + height; y += 1) {
      image.data.fill(shade, (y * 100 + left) * 4, (y * 100 + left + width) * 4)
    }
  }

  return PNG.sync.write(image)
}

/** Draws a story with a button, and with a clock that is marked. */
function drawStory({ clock, button = [50, 50, 20, 20] }: { clock: readonly [Box, number]; button?: Box }): Look {
  const rest: Drawing = [[button, 100]]

  return createLook(draw([...rest, clock]), { areas: [clock[0]], image: draw(rest) })
}

function createStore() {
  const files = new Map<string, Uint8Array>()

  const blobs: BlobStore = {
    name: "memory",
    read: async (hash) => files.get(hash) ?? null,
    write: async (hash, bytes) => void files.set(hash, bytes)
  }

  const comparisons: ComparisonPool = {
    compare: async (...images) => compareImages(...images),
    close: async () => undefined
  }

  return {
    blobs,
    comparisons,
    /** Approves a look, as if an earlier run had saved its images. */
    async approve({ image, ignored, stored }: Look) {
      await writeBlob(blobs, image)

      if (ignored) {
        await writeBlob(blobs, ignored.image)
      }

      return stored
    }
  }
}

describe("comparing looks", () => {
  const early = drawStory({ clock: [[10, 10, 20, 10], 0] })

  it("doesn't need the approved images when only an ignored element changed, moved, or grew", async () => {
    const late = drawStory({ clock: [[5, 30, 40, 15], 200] })

    expect(late.stored.image).not.toBe(early.stored.image)
    expect(isSameLook(early.stored, late.stored)).toBe(true)
    expect(await compareLooks(createStore(), early.stored, late)).toEqual({ status: "same" })
  })

  it("finds what an ignored element pushed away, and nothing else", async () => {
    const store = createStore()
    const approved = await store.approve(early)
    const pushed = drawStory({ clock: [[10, 10, 35, 10], 200], button: [60, 50, 20, 20] })

    expect(await compareLooks(store, approved, pushed)).toMatchObject({
      status: "different",
      differentPixels: 400,
      totalPixels: 10_000,
      areas: [[50, 50, 30, 20]]
    })
  })

  it("leaves out where the elements are now when the approved look has none", async () => {
    const store = createStore()
    const approved = await store.approve(createLook(early.image, null))
    const change = async (look: Look) => compareLooks(store, approved, look)

    expect(await change(drawStory({ clock: [[10, 10, 20, 10], 200] }))).toEqual({ status: "same" })
    expect(await change(drawStory({ clock: [[20, 10, 20, 10], 200] }))).toMatchObject({ differentPixels: 100 })
  })

  it("counts an element again once nothing marks it", async () => {
    const store = createStore()
    const approved = await store.approve(early)
    const { image } = drawStory({ clock: [[10, 10, 20, 10], 200] })

    expect(await compareLooks(store, approved, createLook(image, null))).toMatchObject({
      status: "different",
      areas: [[10, 10, 20, 10]]
    })
  })

  it("accepts a story whose ignored element isn't there this time", async () => {
    expect(await compareLooks(createStore(), early.stored, createLook(draw([[[50, 50, 20, 20], 100]]), null))).toEqual({
      status: "same"
    })
  })

  it("says so when the approved image is missing", async () => {
    const changed = drawStory({ clock: [[10, 10, 20, 10], 0], button: [0, 50, 20, 20] })

    expect(await compareLooks(createStore(), early.stored, changed)).toEqual({ status: "unavailable" })
  })
})

describe("deciding whether a story passes", () => {
  const clock: Box = [10, 10, 20, 10]
  const early = drawStory({ clock: [clock, 0] })

  /** The clock's own background, which shows once the clock is hidden. */
  const withBackground = (shade: number, areas: Box[] = [clock]) =>
    createLook(draw([[clock, shade + 100]]), { areas, image: draw([[clock, shade]]) })

  async function passes(...looks: Parameters<typeof compareLooks>): Promise<boolean> {
    return passesWithoutReview(await compareLooks(...looks))
  }

  it("takes a second capture for granted only when the first shows the approved look", async () => {
    const store = createStore()
    const approved = await store.approve(createLook(early.image, null))

    expect(await passes(store, approved, drawStory({ clock: [clock, 200] }))).toBe(true)
    expect(await passes(store, approved, drawStory({ clock: [clock, 200], button: [0, 50, 20, 20] }))).toBe(false)
    expect(await passes(store, approved, createLook(draw([[clock, 200]]), null))).toBe(false)
  })

  it("agrees with a second capture whatever is in an ignored area, or behind it", async () => {
    const store = createStore()

    expect(await isRepeated(store, early, drawStory({ clock: [[5, 30, 40, 15], 200] }))).toBe(true)
    expect(await isRepeated(store, withBackground(50), withBackground(60))).toBe(true)
    expect(await isRepeated(store, withBackground(50), withBackground(60, [[10, 10, 20, 9]]))).toBe(false)
    expect(await isRepeated(store, early, createLook(draw([]), null))).toBe(false)
  })

  it("takes a difference that is too small to see for the same look", async () => {
    const store = createStore()
    const drawBox = (shade: number) => createLook(draw([[[50, 50, 20, 20], shade]]), null)
    const approved = await store.approve(drawBox(100))

    expect(await passes(store, approved, drawBox(101))).toBe(true)
    expect(await isRepeated(store, drawBox(100), drawBox(101))).toBe(true)

    expect(await passes(store, approved, drawBox(110))).toBe(false)
    expect(await isRepeated(store, drawBox(100), drawBox(110))).toBe(false)
  })

  it("asks for no review when a story marks more than before, even all of it", async () => {
    const store = createStore()
    const approved = await store.approve(early)
    const all: Box = [0, 0, 100, 100]
    const allMarked = createLook(draw([[all, 60]]), { areas: [all], image: draw([]) })
    const comparison = await compareLooks(store, approved, allMarked)

    expect(passesWithoutReview(comparison)).toBe(true)
    expect(passesWithoutReview({ status: "unavailable" })).toBe(false)
    // The dashboard then shows what is ignored now.
    expect(findShownIgnored(approved, allMarked)?.areas).toEqual([all])
  })

  it("shows the areas that belong to the approved image", () => {
    const moved = drawStory({ clock: [[5, 30, 40, 15], 200] })

    expect(findShownIgnored(early.stored, moved)).toEqual(early.stored.ignored)
    expect(findShownIgnored(early.stored, createLook(draw([[[50, 50, 20, 20], 100]]), null))).toEqual(
      early.stored.ignored
    )
    expect(findShownIgnored(early.stored, createLook(early.image, null))).toBeUndefined()
    expect(findShownIgnored(createLook(early.image, null).stored, moved)).toEqual(moved.stored.ignored)
  })
})
