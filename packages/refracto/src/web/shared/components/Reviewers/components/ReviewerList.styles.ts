import { makeStyles, tokens } from "@fluentui/react-components"

export const useReviewerListStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px" },
  heading: { display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: "32px" },
  title: { margin: "0" },
  add: { marginRight: "-6px" },
  search: { width: "100%", maxWidth: "none" },
  groups: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "18px" },
  scrolling: {
    maxHeight: "420px",
    margin: "0 -8px",
    padding: "0 8px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  }
})
