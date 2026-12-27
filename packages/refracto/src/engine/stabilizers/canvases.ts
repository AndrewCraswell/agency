import type { Stabilizer } from "../../contracts/stabilizer.ts"
import type { BrowserClock } from "../browserClock.ts"

declare global {
  /** When something was last drawn on a canvas, and how long Refracto has waited for drawings. */
  var __REFRACTO_CANVASES__: { drawnAt: number; waitedMs: number } | undefined
}

type DrawingContext =
  | CanvasRenderingContext2D
  | ImageBitmapRenderingContext
  | WebGL2RenderingContext
  | WebGLRenderingContext

/**
 * Waits until nothing is drawn on a canvas anymore, such as a chart that builds up. The page itself doesn't change
 * meanwhile, so nothing else would notice.
 */
export const canvases: Stabilizer = {
  beforePage() {
    const canvases = { drawnAt: -Infinity, waitedMs: 0 }
    globalThis.__REFRACTO_CANVASES__ = canvases

    const drawing = [
      "clear",
      "clearRect",
      "drawArrays",
      "drawArraysInstanced",
      "drawElements",
      "drawElementsInstanced",
      "drawImage",
      "fill",
      "fillRect",
      "fillText",
      "putImageData",
      "stroke",
      "strokeRect",
      "strokeText",
      "transferFromImageBitmap"
    ]

    const contexts = [
      CanvasRenderingContext2D,
      WebGLRenderingContext,
      WebGL2RenderingContext,
      ImageBitmapRenderingContext
    ]

    for (const { prototype } of contexts) {
      for (const name of drawing) {
        const { value: draw } = Object.getOwnPropertyDescriptor(prototype, name) ?? {}

        if (draw instanceof Function) {
          Reflect.set(prototype, name, function (this: DrawingContext, ...args: unknown[]) {
            canvases.drawnAt = globalThis.__REFRACTO_CLOCK__.now()

            return draw.apply(this, args)
          })
        }
      }
    }
  },
  async whenFinished() {
    const canvases = globalThis.__REFRACTO_CANVASES__
    const clock: BrowserClock = globalThis.__REFRACTO_CLOCK__

    if (!canvases) {
      return
    }

    // For all rounds together, because some drawings never end.
    const limitMs = 3000
    const quietMs = 100
    const startedAt = clock.now() - canvases.waitedMs

    while (clock.now() - canvases.drawnAt < quietMs && canvases.waitedMs < limitMs) {
      await clock.wait(20)
      canvases.waitedMs = clock.now() - startedAt
    }
  }
}
