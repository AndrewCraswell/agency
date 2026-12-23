import type { Box, Picture } from "../../../../../review/model.ts"

export interface StageImageProps {
  picture: Picture
  /** The part of the picture that the sheet shows. */
  frame: Box
  scale: number
  alt: string
  opacity?: number
  onError?: () => void
}

/** From here on, people look at single pixels, so the browser shouldn't smooth them. */
const PIXEL_SCALE = 3.5

export function StageImage({ picture, frame: [left, top], scale, alt, opacity, onError }: StageImageProps) {
  return (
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
        imageRendering: scale > PIXEL_SCALE ? "pixelated" : undefined,
        opacity
      }}
      onError={onError}
    />
  )
}
