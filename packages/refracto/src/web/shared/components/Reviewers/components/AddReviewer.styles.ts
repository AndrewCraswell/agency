import { makeStyles } from "@fluentui/react-components"

export const useAddReviewerStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 116px", gap: "8px" },
  name: { width: "100%", minWidth: "0" },
  input: { width: "100%", minWidth: "0" },
  listbox: { width: "294px" },
  kind: { minWidth: "0" }
})
