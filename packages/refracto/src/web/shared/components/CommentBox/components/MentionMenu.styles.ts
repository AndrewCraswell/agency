import { makeStyles, tokens } from "@fluentui/react-components"

export const useMentionMenuStyles = makeStyles({
  loading: { display: "grid", gap: "14px", padding: "8px" },
  loadingPerson: { display: "flex", alignItems: "center", gap: "10px" },
  loadingWords: { display: "grid", gap: "8px", flex: "1" },
  note: { display: "flex", alignItems: "center", gap: "10px", padding: "10px" },
  noteWords: { display: "grid", gap: "2px", flex: "1" },
  failedIcon: { flex: "none", color: tokens.colorStatusDangerForeground1 },
  nobodyIcon: { flex: "none", alignSelf: "start", color: tokens.colorNeutralForeground3 },
  list: {
    width: "100%",
    minWidth: "0",
    maxHeight: "340px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  more: {
    display: "block",
    marginTop: "4px",
    padding: "8px 12px 6px",
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
    color: tokens.colorNeutralForeground3
  }
})
