import { makeStyles } from "@fluentui/react-components"

export const useAudienceChoiceStyles = makeStyles({
  // Leaves room for the names of two teams.
  dropdown: { width: "280px", maxWidth: "100%", minWidth: "0" },
  divider: { flex: "none", margin: "4px 0" }
})
