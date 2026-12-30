import { makeStyles, tokens } from "@fluentui/react-components"

export const useFolderDialogStyles = makeStyles({
  surface: { width: "min(560px, calc(100vw - 32px))" },
  content: { display: "grid", gridTemplateRows: "auto minmax(0, 1fr)", gap: "12px", height: "min(400px, 60vh)" },
  list: { display: "grid", alignContent: "start", gap: "2px", overflowY: "auto", scrollbarWidth: "thin" },
  item: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "44px",
    padding: "6px 4px 6px 12px",
    boxSizing: "border-box",
    borderRadius: tokens.borderRadiusMedium,
    cursor: "pointer",
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  chosen: {
    background: tokens.colorNeutralBackground1Selected,
    fontWeight: tokens.fontWeightSemibold,
    ":hover": { background: tokens.colorNeutralBackground1Selected }
  },
  name: { flex: "1", minWidth: "0", fontWeight: "inherit", overflowWrap: "anywhere" },
  // Keeps the logos in one column.
  noFolders: { width: "32px" }
})
