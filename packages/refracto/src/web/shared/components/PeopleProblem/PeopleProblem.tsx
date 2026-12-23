import { Body1, Option, Spinner } from "@fluentui/react-components"
import { Quiet } from "../Quiet/Quiet.tsx"
import { usePeopleProblemStyles } from "./PeopleProblem.styles.ts"

export interface PeopleProblemProps {
  isError: boolean
  isFetching: boolean
}

export const TRY_AGAIN = "try-again"

/** What a list of names offers while it has none, because they are on their way or didn't load. */
export function PeopleProblem({ isError, isFetching }: PeopleProblemProps) {
  const classes = usePeopleProblemStyles()

  return isError ? (
    <Option value={TRY_AGAIN} text="Try again" checkIcon={null} disabled={isFetching}>
      <span className={classes.problem}>
        <Body1 className={classes.title}>People didn’t load</Body1>
        <Quiet isSmall>{isFetching ? "Trying again" : "Try again"}</Quiet>
      </span>
    </Option>
  ) : (
    <Option disabled value="" text="Looking for people" checkIcon={null} className={classes.busy}>
      <Spinner size="tiny" label="Looking for people" />
    </Option>
  )
}
