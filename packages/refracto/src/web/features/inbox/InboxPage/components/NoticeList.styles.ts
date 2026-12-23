import { makeStyles, tokens } from "@fluentui/react-components"
import { NARROW } from "../../inboxMedia.ts"

export const useNoticeListStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    flex: "none",
    width: "372px",
    minHeight: "0",
    boxSizing: "border-box",
    borderRight: `1px solid ${tokens.colorNeutralStroke3}`,
    [NARROW]: { width: "100%", borderRight: "none" }
  },
  // Nothing is open beside it either.
  empty: { width: "100%", borderRight: "none" },
  tabs: { padding: "8px 10px 0" },
  groups: {
    display: "flex",
    flexDirection: "column",
    flex: "1",
    padding: "0 6px 16px 10px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  }
})
