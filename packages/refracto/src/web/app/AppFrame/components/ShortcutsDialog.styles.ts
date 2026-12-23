import { makeStyles, tokens } from "@fluentui/react-components"

export const useShortcutsDialogStyles = makeStyles({
  surface: { maxWidth: "680px" },
  content: {
    columnCount: 2,
    columnGap: "40px",
    paddingTop: "8px",
    "@media (max-width: 600px)": { columnCount: 1 }
  },
  group: { breakInside: "avoid", marginBottom: "24px" },
  heading: { margin: "0 0 8px", display: "block" },
  shortcut: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "5px 0" },
  keys: { display: "flex", alignItems: "center", gap: "4px" },
  key: {
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    borderBottomWidth: "2px",
    borderRadius: tokens.borderRadiusMedium,
    minWidth: "24px",
    padding: "1px 6px",
    boxSizing: "border-box",
    textAlign: "center"
  }
})
