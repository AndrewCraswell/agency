import { makeStyles } from "@fluentui/react-components"

export const useSimilarChangesStyles = makeStyles({
  root: { display: "grid", gap: "12px" },
  heading: { margin: "0" },
  pictures: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px" },
  picture: { minWidth: "0", height: "auto", padding: "0", border: "0" },
  more: { marginTop: "-4px" }
})
