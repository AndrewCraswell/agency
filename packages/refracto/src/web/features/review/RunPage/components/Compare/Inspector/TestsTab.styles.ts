import { makeStyles, tokens } from "@fluentui/react-components"

export const useTestsTabStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "20px", padding: "20px" },
  steps: { listStyleType: "none", margin: "0", padding: "0" },
  step: {
    display: "grid",
    gridTemplateColumns: "20px 1fr auto",
    gap: "12px",
    paddingBottom: "18px",
    position: "relative",
    ":last-child > span:first-child": { display: "none" }
  },
  skipped: { color: tokens.colorNeutralForeground3 },
  line: {
    position: "absolute",
    left: "9px",
    top: "22px",
    bottom: "2px",
    width: "2px",
    background: tokens.colorNeutralStroke2
  },
  icon: { display: "flex" },
  message: { gap: "8px" },
  // An error can have many lines, and a path in it can be longer than the panel is wide.
  details: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" }
})
