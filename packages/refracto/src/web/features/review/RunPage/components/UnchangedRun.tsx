import { Button } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import type { RunDetails } from "../../../../../review/model.ts"
import { PictureFan } from "../../../../shared/components/PictureFan/PictureFan.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { StatusIcon } from "../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { NotCapturedStories } from "./NotCapturedStories.tsx"
import { RunHeader } from "./RunHeader.tsx"
import { useUnchangedRunStyles } from "./UnchangedRun.styles.ts"

export interface UnchangedRunProps {
  run: RunDetails
}

export function UnchangedRun({ run }: UnchangedRunProps) {
  const navigate = useNavigate()
  const classes = useUnchangedRunStyles()

  return (
    <>
      <RunHeader run={run} />
      <Placeholder
        picture={<PictureFan names={["tabs", "card", "dropdown"]} badge={<StatusIcon status="passed" />} />}
        title="Nothing changed"
        actions={
          <>
            <Button appearance="primary" onClick={() => navigate({ to: "/runs" })}>
              Back to runs
            </Button>
            <Button onClick={() => navigate({ to: "/library" })}>Open the library</Button>
          </>
        }
      >
        {run.note ?? "Every story looks the same as on main."}
      </Placeholder>
      {run.notCaptured && (
        <div className={classes.notCaptured}>
          <NotCapturedStories notCaptured={run.notCaptured} />
        </div>
      )}
    </>
  )
}
