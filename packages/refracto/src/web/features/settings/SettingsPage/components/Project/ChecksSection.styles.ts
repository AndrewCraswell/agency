import { makeStyles, tokens } from "@fluentui/react-components"

export const useChecksSectionStyles = makeStyles({
  actions: { display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "8px" },
  button: { flex: "none", whiteSpace: "nowrap" },
  notice: { marginBottom: "14px" },
  /** As tall as the three rows. */
  rows: { height: "200px", borderRadius: tokens.borderRadiusXLarge }
})
