import { makeStyles } from "@fluentui/react-components"

export const useOpenPullRequestStyles = makeStyles({
  /** A message has the button below that helps. */
  column: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", justifyItems: "start", gap: "16px" },
  message: { justifySelf: "stretch" },
  actions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px" }
})
