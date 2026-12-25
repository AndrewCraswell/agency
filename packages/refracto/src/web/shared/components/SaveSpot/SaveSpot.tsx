import { Button, MessageBar, MessageBarActions, MessageBarBody, mergeClasses } from "@fluentui/react-components"
import { Dismiss16Regular } from "@fluentui/react-icons"
import { useState, type ReactNode } from "react"
import { roundedOutline, squareOutline } from "../../geometry.ts"
import { Hint } from "../Hint/Hint.tsx"
import { useSaveSpotStyles } from "./SaveSpot.styles.ts"
import { SaveSpotContext, type SaveProblem } from "./SaveSpotContext.ts"

export interface SaveSpotProps {
  /** For a list with space around it. Otherwise the message goes from edge to edge. */
  isInset?: boolean
  /** Gets the message, to put it where people look. */
  children: (message: ReactNode) => ReactNode
}

/** Says that something wasn't saved right where it happened. Without it, a notice in the corner says so. */
export function SaveSpot({ isInset = false, children }: SaveSpotProps) {
  const classes = useSaveSpotStyles()
  const [problem, setProblem] = useState<SaveProblem | null>(null)

  const message = problem && (
    <div role="alert" className={classes.spot}>
      <MessageBar
        intent="error"
        layout={isInset ? "multiline" : "singleline"}
        {...(isInset ? roundedOutline : squareOutline)}
        className={mergeClasses(!isInset && classes.edgeToEdge)}
      >
        <MessageBarBody>{problem.title}</MessageBarBody>
        <MessageBarActions
          containerAction={
            <Hint label="Dismiss">
              <Button
                size="small"
                appearance="transparent"
                icon={<Dismiss16Regular />}
                onClick={() => setProblem(null)}
              />
            </Hint>
          }
        >
          <Button
            size="small"
            onClick={() => {
              setProblem(null)
              problem.onRetry()
            }}
          >
            Try again
          </Button>
        </MessageBarActions>
      </MessageBar>
    </div>
  )

  return <SaveSpotContext value={setProblem}>{children(message)}</SaveSpotContext>
}
