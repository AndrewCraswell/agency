import type { Box, Picture } from "../../../../review/model.ts"

interface SheetImageProps {
  picture: Picture
  /** The part of the picture that the sheet shows. It can be larger than the picture itself. */
  frame: Box
}

export function SheetImage({ picture, frame: [left, top, width, height] }: SheetImageProps) {
  return (
    <img
      src={picture.url}
      alt=""
      draggable={false}
      onError={({ currentTarget }) => {
        // The empty sheet says enough. The browser's own icon would look like part of the story.
        currentTarget.style.visibility = "hidden"
      }}
      onLoad={({ currentTarget }) => {
        currentTarget.style.visibility = ""
      }}
      style={{
        position: "absolute",
        left: `${(-100 * left) / width}%`,
        top: `${(-100 * top) / height}%`,
        maxWidth: "none",
        width: `${(100 * picture.width) / width}%`,
        height: `${(100 * picture.height) / height}%`
      }}
    />
  )
}
