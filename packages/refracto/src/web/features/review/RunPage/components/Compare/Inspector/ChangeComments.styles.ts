import { makeStyles } from "@fluentui/react-components"

export const useChangeCommentsStyles = makeStyles({
  root: { display: "grid", gap: "14px" },
  heading: { margin: "0" },
  comment: { display: "grid", gridTemplateColumns: "28px 1fr", gap: "0 10px" },
  words: { display: "grid", gap: "2px" },
  author: { display: "flex", alignItems: "center", gap: "8px" }
})
