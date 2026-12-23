import type { OpenIssue, Problem } from "../../../../review/model.ts"
import { useSize } from "../../hooks/useSize.ts"
import { tintOf } from "../../surfaces.ts"
import { IssueNote } from "../IssueNote/IssueNote.tsx"
import { PictureSheet } from "../PictureSheet/PictureSheet.tsx"
import { Rings } from "../Rings/Rings.tsx"
import { useIssueCardStyles } from "./IssueCard.styles.ts"
import { frameIssue } from "./IssueCloseup.utils.ts"

export interface IssueCloseupProps {
  problem: Problem
  issue: OpenIssue
  height: number
}

const NOTE_HEIGHT = 44
const ANY_SCALE = 9

/** A real picture, moved in close on the part that is wrong. */
export function IssueCloseup({ problem, issue, height }: IssueCloseupProps) {
  const classes = useIssueCardStyles()
  const [ref, { width }] = useSize<HTMLDivElement>()
  const { picture, rings, component } = issue
  const frame = frameIssue(picture, rings, { width, height }, problem.kind)

  return (
    <div ref={ref} aria-hidden className={classes.closeup} style={{ height, background: tintOf(component.kind) }}>
      {width > 0 && (
        <div
          className={classes.picture}
          style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
        >
          <PictureSheet
            picture={picture}
            frame={[0, 0, picture.width, picture.height]}
            width={frame.width}
            height={frame.height}
            maxScale={ANY_SCALE}
          />
          <Rings
            rings={rings}
            scale={frame.scale}
            tone="bad"
            isExact={problem.kind === "size"}
            note={<IssueNote problem={problem} issue={issue} />}
            maxTop={height - frame.top - NOTE_HEIGHT}
          />
        </div>
      )}
    </div>
  )
}
