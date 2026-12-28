import { makeStyles } from "@fluentui/react-components"

export const useRunReviewersStyles = makeStyles({
  // Lines the faces up with the heading of the column. The button around them is wider than they are.
  // Above the link that covers the row.
  root: { position: "relative", zIndex: "1", display: "flex", marginLeft: "-8px" }
})
