import { makeStyles, tokens } from "@fluentui/react-components"

export const useIssueNoteStyles = makeStyles({
  speech: {
    maxWidth: "300px",
    boxShadow: tokens.shadow16,
    fontWeight: tokens.fontWeightRegular,
    textAlign: "start"
  },
  note: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    maxWidth: "300px",
    minHeight: "32px",
    padding: "5px 12px 5px 8px",
    boxSizing: "border-box",
    color: tokens.colorNeutralForeground1,
    background: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusMedium,
    boxShadow: `0 0 0 1px ${tokens.colorNeutralStroke1}, ${tokens.shadow8}`
  },
  icon: { display: "flex", flex: "none" },
  swatch: { width: "16px", height: "16px", borderRadius: "5px" },
  text: { fontVariantNumeric: "tabular-nums" }
})
