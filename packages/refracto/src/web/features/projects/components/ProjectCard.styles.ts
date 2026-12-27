import { makeStyles, tokens } from "@fluentui/react-components"

export const useProjectCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge, cursor: "pointer" },
  footer: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "6px", padding: "14px 16px 16px" },
  line: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" },
  title: { justifyContent: "start", minWidth: "0", minHeight: "24px", padding: "0", border: "0" },
  fact: { display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" }
})
