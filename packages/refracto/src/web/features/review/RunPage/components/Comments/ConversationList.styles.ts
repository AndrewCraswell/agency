import { makeStyles, tokens } from "@fluentui/react-components"

export const useConversationListStyles = makeStyles({
  empty: { display: "grid", placeItems: "center", flex: "1" },
  search: { padding: "0 16px 8px" },
  searchBox: { width: "100%", maxWidth: "none" },
  tabs: { flex: "none", padding: "0 12px" },
  list: {
    flex: "1",
    padding: "0 6px 16px 10px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  nothing: { display: "block", padding: "18px 10px" },
  group: { position: "relative", paddingTop: "12px" },
  heading: {
    display: "block",
    margin: "0",
    padding: "4px 10px 6px",
    color: tokens.colorNeutralForeground2
  },
  hiddenHeading: {
    position: "absolute",
    width: "1px",
    height: "1px",
    margin: "0",
    overflow: "hidden",
    clipPath: "inset(50%)"
  },
  rows: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "2px" }
})
