import type { Box, Picture } from "../../../../../review/model.ts"

export interface PageRestProps {
  picture: Picture
  /** The part of the page that the sheet shows. */
  frame: Box
  scale: number
}

/** The page around a picture that ends before an ignored element does. It repeats the picture's last row and column. */
export function PageRest({ picture, frame: [left, top], scale }: PageRestProps) {
  const { url, page } = picture

  if (!page) {
    return null
  }

  const pixel = 1 / picture.scale
  const right = (page.width - picture.width + pixel) * scale
  const bottom = (page.height - picture.height + pixel) * scale

  return (
    <span
      style={{
        position: "absolute",
        left: -left * scale,
        top: -top * scale,
        width: page.width * scale,
        height: page.height * scale,
        boxSizing: "border-box",
        // Without a border, an element doesn't get a border image either.
        border: "1px solid transparent",
        borderImage: `url("${url}") 0 1 1 0 fill / 0 ${right}px ${bottom}px 0 stretch`
      }}
    />
  )
}
