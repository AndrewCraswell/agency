import { mergeClasses } from "@fluentui/react-components"
import { useState } from "react"
import { PREVIEW_WIDTH } from "../../../../preview.ts"
import type { Box, Picture } from "../../../../review/model.ts"
import { useSheetImageStyles } from "./SheetImage.styles.ts"

interface SheetImageProps {
  picture: Picture
  /** The part of the picture that the sheet shows. It can be larger than the picture itself. */
  frame: Box
  /** How wide the whole picture is on the screen, in pixels. With it, the browser loads the small copy if that is enough. */
  shownWidth?: number
}

export function SheetImage({ picture, frame: [left, top, width, height], shownWidth }: SheetImageProps) {
  const classes = useSheetImageStyles()
  const [settled, setSettled] = useState<{ url: string; isBroken: boolean } | null>(null)
  const isSettled = settled?.url === picture.url
  const settle = (isBroken: boolean) => setSettled({ url: picture.url, isBroken })
  const hasChoice = picture.previewUrl !== undefined && shownWidth !== undefined

  return (
    <>
      <img
        ref={(image) => {
          // The browser had it already, so there is nothing to wait for.
          if (image?.complete && image.naturalWidth > 0 && !isSettled) {
            settle(false)
          }
        }}
        srcSet={hasChoice ? `${picture.previewUrl} ${PREVIEW_WIDTH}w, ${picture.url} ${picture.width}w` : undefined}
        sizes={hasChoice ? `${Math.ceil(shownWidth)}px` : undefined}
        loading="lazy"
        decoding="async"
        src={picture.url}
        alt=""
        draggable={false}
        onError={() => settle(true)}
        onLoad={() => settle(false)}
        style={{
          position: "absolute",
          left: `${(-100 * left) / width}%`,
          top: `${(-100 * top) / height}%`,
          maxWidth: "none",
          width: `${(100 * picture.width) / width}%`,
          height: `${(100 * picture.height) / height}%`,
          // The empty sheet says enough. The browser's own icon would look like part of the story.
          visibility: isSettled && settled.isBroken ? "hidden" : undefined
        }}
      />
      <span className={mergeClasses(classes.cover, isSettled && classes.gone)} />
    </>
  )
}
