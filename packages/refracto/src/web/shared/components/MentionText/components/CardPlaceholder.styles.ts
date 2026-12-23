import { makeStyles } from "@fluentui/react-components"

export const useCardPlaceholderStyles = makeStyles({
  loading: { display: "grid", gap: "12px", padding: "20px" },
  failed: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "20px" }
})
