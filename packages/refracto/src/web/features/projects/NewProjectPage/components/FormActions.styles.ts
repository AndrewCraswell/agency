import { makeStyles, tokens } from "@fluentui/react-components"
import { STEP_EDGE, STEPS_QUERY } from "./NewProjectSteps.styles.ts"

export const useFormActionsStyles = makeStyles({
  actions: {
    display: "flex",
    gap: "8px",
    marginTop: "16px",
    [`@media ${STEPS_QUERY}`]: {
      position: "sticky",
      bottom: "0",
      zIndex: 1,
      margin: `8px calc(-1 * ${STEP_EDGE}) 0`,
      padding: `12px ${STEP_EDGE}`,
      background: tokens.colorNeutralBackground1,
      borderTop: `1px solid ${tokens.colorNeutralStroke3}`
    }
  }
})
