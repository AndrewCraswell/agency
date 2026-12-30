import { makeStyles, tokens } from "@fluentui/react-components"

/** Here two columns are too narrow, so each one is a step of its own. */
export const STEPS_QUERY = "(max-width: 860px)"

const STEPS = `@media ${STEPS_QUERY}` as const

/** The space on both sides of a step. */
export const STEP_EDGE = "clamp(16px, 4vw, 32px)"

export const useNewProjectStepsStyles = makeStyles({
  root: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 5fr) minmax(0, 6fr)",
    gridTemplateRows: "minmax(0, 1fr)",
    flex: "1",
    minHeight: "0",
    maxWidth: "1400px",
    [STEPS]: { display: "block", overflowY: "auto", maxWidth: "none" }
  },
  repositories: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    minHeight: "0",
    padding: "32px 48px 32px 40px",
    [STEPS]: { padding: `24px ${STEP_EDGE} 0` }
  },
  storybooks: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    overflowY: "auto",
    margin: "32px 0",
    padding: "0 40px 0 48px",
    borderLeft: `1px solid ${tokens.colorNeutralStroke3}`,
    [STEPS]: { margin: "0", padding: `24px ${STEP_EDGE} 0`, border: "0", overflowY: "visible" }
  },
  title: { margin: "0" },
  chosen: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "8px 8px 8px 16px",
    background: tokens.colorNeutralBackground3,
    borderRadius: tokens.borderRadiusLarge
  },
  chosenName: { flex: "1", minWidth: "0", overflowWrap: "anywhere" }
})
