import { makeStyles } from "@fluentui/react-components"

export const useTallyStripStyles = makeStyles({
  strip: { display: "flex", justifyContent: "space-between", gap: "8px", margin: "0" },
  label: { display: "flex", alignItems: "center", gap: "6px" },
  color: { width: "8px", height: "8px", flex: "none", borderRadius: "50%" },
  value: { margin: "0", fontVariantNumeric: "tabular-nums" }
})
