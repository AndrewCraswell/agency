import { makeStyles, tokens } from "@fluentui/react-components"

export const useReviewersStyles = makeStyles({
  stack: { flex: "none", minWidth: "0", height: "40px", padding: "0 8px" },
  text: { flex: "none", height: "40px", fontWeight: tokens.fontWeightRegular, whiteSpace: "nowrap" },
  surface: { width: "336px", maxWidth: "calc(100vw - 16px)", padding: "20px", boxSizing: "border-box" }
})
