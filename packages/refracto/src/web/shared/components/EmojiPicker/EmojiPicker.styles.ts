import { makeStyles, tokens } from "@fluentui/react-components"

export const useEmojiPickerStyles = makeStyles({
  often: { display: "flex", gap: "2px", padding: "6px" },
  more: { width: "36px", minWidth: "36px", height: "36px" },
  all: { display: "grid", gridTemplateRows: "auto 1fr", width: "324px" },
  search: { padding: "12px 12px 8px" },
  searchBox: { width: "100%", maxWidth: "none" },
  list: {
    height: "268px",
    padding: "0 12px 12px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  group: { paddingTop: "8px" },
  heading: { display: "block", paddingBottom: "4px", color: tokens.colorNeutralForeground3 },
  grid: { display: "grid", gridTemplateColumns: "repeat(8, 36px)", marginLeft: "-2px" },
  nothing: { display: "grid", justifyItems: "center", gap: "2px", padding: "56px 12px", textAlign: "center" }
})
