import { makeStyles } from "@fluentui/react-components"

export const useAccessibilityTabStyles = makeStyles({
  // Lines up the arrow with everything above it.
  header: { margin: "0 -12px" },
  label: { display: "flex", gap: "8px" },
  content: { margin: "0" },
  list: { listStyleType: "none", margin: "0", padding: "0" }
})
