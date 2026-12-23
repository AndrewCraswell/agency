import { makeStyles, tokens } from "@fluentui/react-components"
import { SMALL } from "../../inboxMedia.ts"

export const useNoticeDetailsStyles = makeStyles({
  root: {
    display: "flex",
    flex: "1",
    minWidth: "0",
    minHeight: "0",
    [SMALL]: { flexDirection: "column", overflowY: "auto" }
  },
  main: {
    display: "flex",
    flexDirection: "column",
    flex: "1",
    minWidth: "0",
    minHeight: "0",
    gap: "10px",
    padding: "14px 20px 20px",
    boxSizing: "border-box",
    // The words need the room more than the picture.
    [SMALL]: { flex: "none", height: "44%", minHeight: "240px", padding: "8px 12px 12px" }
  },
  // Here, the picture says more than the few names below it.
  tall: { [SMALL]: { height: "62%", minHeight: "360px" } },
  picture: { flex: "1", height: "100%", borderRadius: tokens.borderRadius2XLarge },
  loading: { display: "flex", flex: "1", minHeight: "0" },
  // Below the picture, a side panel fills its place instead of being a slim column.
  side: {
    display: "flex",
    flex: "none",
    minHeight: "0",
    position: "relative",
    [SMALL]: {
      flex: "1 0 260px",
      borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
      "& > aside": { position: "absolute", inset: "0", width: "auto", borderLeft: "none" }
    }
  },
  reviewers: { padding: "20px", overflowY: "auto" }
})
