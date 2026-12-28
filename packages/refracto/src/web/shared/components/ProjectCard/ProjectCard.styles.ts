import { makeStyles, tokens } from "@fluentui/react-components"

export const useProjectCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  footer: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "6px", padding: "14px 16px 16px" },
  line: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" },
  title: { color: tokens.colorNeutralForeground2, lineHeight: "24px" },
  fact: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    color: tokens.colorNeutralForeground2,
    whiteSpace: "nowrap"
  }
})
