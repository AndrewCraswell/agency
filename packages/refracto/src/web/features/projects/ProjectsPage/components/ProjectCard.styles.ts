import { makeStyles, tokens } from "@fluentui/react-components"

export const useProjectCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge, cursor: "pointer" },
  footer: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "4px", padding: "16px" },
  heading: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" },
  title: { justifyContent: "start", minWidth: "0", minHeight: "24px", padding: "0", border: "0" },
  status: { flex: "none" }
})
