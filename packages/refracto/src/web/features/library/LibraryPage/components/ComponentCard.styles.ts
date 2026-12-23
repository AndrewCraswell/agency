import { makeStyles, tokens } from "@fluentui/react-components"

export const useComponentCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge, cursor: "pointer" },
  footer: { display: "flex", justifyContent: "space-between", padding: "12px 16px" },
  words: { display: "grid", minWidth: "0" },
  title: { justifyContent: "start", minWidth: "0", minHeight: "20px", padding: "0", border: "0" }
})
