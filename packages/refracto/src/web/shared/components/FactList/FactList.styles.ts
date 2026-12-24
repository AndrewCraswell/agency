import { makeStyles } from "@fluentui/react-components"

export const useFactListStyles = makeStyles({
  list: { display: "grid", gap: "8px", margin: "0" },
  fact: { display: "grid", gridTemplateColumns: "100px minmax(0, 1fr)", gap: "12px" },
  value: { margin: "0", overflowWrap: "anywhere" }
})
