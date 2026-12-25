import type { Box, Picture } from "../../../../../review/model.ts"
import { IgnoredAreas } from "./IgnoredAreas.tsx"
import { PageRest } from "./PageRest.tsx"

export interface StageImageProps {
  picture: Picture
  /** The part of the picture that the sheet shows. */
  frame: Box
  scale: number
  alt: string
  onError?: () => void
}

/** From here on, people look at single pixels, so the browser shouldn't smooth them. */
const PIXEL_SCALE = 3.5

export function StageImage({ picture, frame, scale, alt, onError }: StageImageProps) {
  const [left, top] = frame

  return (
    <>
      <PageRest picture={picture} frame={frame} scale={scale} />
      <img
        src={picture.url}
        alt={alt}
        draggable={false}
        style={{
          position: "absolute",
          left: -left * scale,
          top: -top * scale,
          maxWidth: "none",
          width: picture.width * scale,
          height: picture.height * scale,
          // Lists have shown the small copy already, so it is here at once. The picture covers it when it arrives.
          background: picture.previewUrl && `0 0 / 100% 100% url(${picture.previewUrl})`,
          imageRendering: scale > PIXEL_SCALE ? "pixelated" : undefined
        }}
        onError={onError}
      />
      {picture.ignored && <IgnoredAreas areas={picture.ignored} frame={frame} scale={scale} />}
    </>
  )
}
