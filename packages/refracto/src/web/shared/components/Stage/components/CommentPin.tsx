import { Avatar, Body1, Body1Strong, Button, Popover, PopoverSurface, PopoverTrigger } from "@fluentui/react-components"
import { useState } from "react"
import type { Comment } from "../../../../../review/model.ts"
import { useAge } from "../../../hooks/useAge.ts"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { useCommentPinsStyles } from "./CommentPins.styles.ts"

export interface CommentPinProps {
  comment: Comment
  place: { left: number; top: number }
  onResolve: () => void
}

const HALF = 16

export function CommentPin({ comment: { author, createdAt, text }, place, onResolve }: CommentPinProps) {
  const classes = useCommentPinsStyles()
  const ageOf = useAge()
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Popover open={isOpen} withArrow trapFocus positioning="above" onOpenChange={(_, { open }) => setIsOpen(open)}>
      <PopoverTrigger disableButtonEnhancement>
        <Button
          appearance="transparent"
          aria-label={`Comment from ${author.name}`}
          icon={<Avatar aria-hidden name={author.name} size={28} color="colorful" className={classes.avatar} />}
          className={classes.pin}
          style={{ left: place.left - HALF, top: place.top - HALF }}
          onPointerDown={(event) => event.stopPropagation()}
        />
      </PopoverTrigger>
      <PopoverSurface aria-label="Comment" className={classes.comment}>
        <span className={classes.heading}>
          <Body1Strong>{author.name}</Body1Strong>
          <Quiet isSmall>{ageOf(createdAt)}</Quiet>
        </span>
        <Body1>{text}</Body1>
        <Button
          size="small"
          className={classes.resolve}
          onClick={() => {
            setIsOpen(false)
            onResolve()
          }}
        >
          Resolve
        </Button>
      </PopoverSurface>
    </Popover>
  )
}
