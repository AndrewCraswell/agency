import { useState, type MouseEvent } from "react"
import type { Spot, StageComments } from "../Stage.types.ts"
import type { Size } from "../Stage.utils.ts"
import { CommentPin } from "./CommentPin.tsx"
import { useCommentPinsStyles } from "./CommentPins.styles.ts"
import { NewComment } from "./NewComment.tsx"

export interface CommentPinsProps {
  comments: StageComments
  sheet: Size
  scale: number
  /** Whether the next click places a comment. */
  isPlacing: boolean
  onPlaced: () => void
}

/** Comments, each on the part of the picture that it is about. */
export function CommentPins({ comments, sheet, scale, isPlacing, onPlaced }: CommentPinsProps) {
  const classes = useCommentPinsStyles()
  const [spot, setSpot] = useState<Spot | null>(null)
  const [isWriting, setIsWriting] = useState(false)
  const place = ({ x, y }: Spot) => ({ left: x * sheet.width * scale, top: y * sheet.height * scale })

  function handleClick({ currentTarget, clientX, clientY }: MouseEvent<HTMLElement>) {
    const { left, top, width, height } = currentTarget.getBoundingClientRect()
    setSpot({ x: (clientX - left) / width, y: (clientY - top) / height })
    setIsWriting(true)
  }

  return (
    <>
      {isPlacing && <span role="presentation" className={classes.surface} onClick={handleClick} />}
      {comments.list.map((comment) => (
        <CommentPin
          key={comment.id}
          comment={comment}
          place={place(comment)}
          onResolve={() => comments.onResolve(comment.id)}
        />
      ))}
      {spot && (
        <NewComment
          place={place(spot)}
          isOpen={isWriting}
          onClose={() => setIsWriting(false)}
          onAdd={async (text) => {
            if (await comments.onAdd(spot, text)) {
              setIsWriting(false)
              onPlaced()
            }
          }}
        />
      )}
    </>
  )
}
