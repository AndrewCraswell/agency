import { makeStyles } from "@fluentui/react-components"

export const useResultLayoutStyles = makeStyles({
  row: { display: "flex", alignItems: "center", gap: "12px", width: "100%", minWidth: "0" },
  // As wide as a picture, so that all names start in one line.
  picture: { display: "grid", placeItems: "center", width: "60px", height: "46px", flex: "none" },
  words: { display: "grid", flex: "1", minWidth: "0" },
  name: { overflowWrap: "anywhere" },
  facts: { display: "flex", flexWrap: "wrap", gap: "0 12px", minWidth: "0" }
})
