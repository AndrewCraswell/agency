import { makeStyles, tokens } from "@fluentui/react-components"

export const useChooseDialogStyles = makeStyles({
  surface: { width: "min(520px, calc(100vw - 32px))" },
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gridTemplateRows: "auto minmax(0, 1fr)",
    gap: "12px",
    height: "min(400px, 60vh)"
  },
  search: { width: "100%", maxWidth: "none" },
  list: {
    display: "grid",
    alignContent: "start",
    gridAutoRows: "max-content",
    alignSelf: "start",
    maxHeight: "100%",
    padding: "0 12px",
    boxSizing: "border-box",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    overflowY: "auto",
    scrollbarWidth: "thin",
    "& > * + *": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` }
  },
  item: {
    alignItems: "center",
    columnGap: "8px",
    minHeight: "60px",
    padding: "4px 8px 4px 0",
    boxSizing: "border-box"
  },
  choice: { display: "flex", alignItems: "center", gap: "12px", flex: "1", minWidth: "0" },
  words: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", flex: "1", minWidth: "0" },
  name: { overflowWrap: "anywhere" },
  action: { whiteSpace: "nowrap" }
})
