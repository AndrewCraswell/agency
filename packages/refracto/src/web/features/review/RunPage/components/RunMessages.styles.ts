import { makeStyles } from "@fluentui/react-components"

export const useRunMessagesStyles = makeStyles({
  root: { display: "grid", flex: "none", gap: "8px", padding: "12px 20px 0", ":empty": { display: "none" } }
})
