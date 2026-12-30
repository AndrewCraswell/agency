import { makeStyles } from "@fluentui/react-components"

export const useNewConversationStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "10px", padding: "10px 16px 16px" },
  heading: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" },
  title: { margin: "0", overflowWrap: "anywhere" }
})
