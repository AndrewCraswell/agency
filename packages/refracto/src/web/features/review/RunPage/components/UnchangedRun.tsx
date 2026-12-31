import { Button } from "@fluentui/react-components"
import type { RunDetails } from "../../../../../review/model.ts"
import { PictureFan } from "../../../../shared/components/PictureFan/PictureFan.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { StatusIcon } from "../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { NotCapturedStories } from "./NotCapturedStories.tsx"
import { SkippedList } from "./SkippedList.tsx"
import { useUnchangedRunStyles } from "./UnchangedRun.styles.ts"

export interface UnchangedRunProps {
  run: RunDetails
}

export function UnchangedRun({ run }: UnchangedRunProps) {
  const runsLink = usePageLink({ to: "/runs" })
  const libraryLink = usePageLink({ to: "/library" })
  const classes = useUnchangedRunStyles()

  return (
    <>
      <Placeholder
        picture={<PictureFan names={["tabs", "card", "dropdown"]} badge={<StatusIcon status="passed" />} />}
        title="Nothing changed"
        actions={
          <>
            <Button as="a" appearance="primary" {...runsLink}>
              Back to runs
            </Button>
            <Button as="a" {...libraryLink}>
              Open the library
            </Button>
          </>
        }
      >
        {run.note}
      </Placeholder>
      {run.overview?.notCaptured && (
        <div className={classes.notCaptured}>
          <SkippedList run={run.overview} />
        </div>
      )}
      {run.notCaptured && (
        <div className={classes.notCaptured}>
          <NotCapturedStories notCaptured={run.notCaptured} />
        </div>
      )}
    </>
  )
}
