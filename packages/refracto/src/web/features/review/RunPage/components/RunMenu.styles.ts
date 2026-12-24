import { makeStyles } from "@fluentui/react-components"

export const useRunMenuStyles = makeStyles({
  heading: { margin: "0", minWidth: "0", fontSize: "inherit" },
  trigger: { minWidth: "0", maxWidth: "100%", height: "32px", minHeight: "32px", padding: "0 8px" },
  popover: { width: "336px", maxWidth: "calc(100vw - 16px)", boxSizing: "border-box" },
  facts: { padding: "12px 12px 8px" }
})
