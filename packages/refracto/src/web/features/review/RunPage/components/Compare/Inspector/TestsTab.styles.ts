import { makeStyles } from "@fluentui/react-components"

export const useTestsTabStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px", padding: "16px 20px 20px" },
  failure: { gap: "8px" },
  // An error can have many lines, and a path in it can be longer than the panel is wide.
  details: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" }
})
