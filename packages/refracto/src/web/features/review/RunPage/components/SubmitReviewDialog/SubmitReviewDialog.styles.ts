import { makeStyles } from "@fluentui/react-components"

export const useSubmitReviewDialogStyles = makeStyles({
  surface: { maxWidth: "560px" },
  content: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "20px", paddingTop: "8px" },
  trigger: { flex: "none", whiteSpace: "nowrap" },
  row: { display: "flex", alignItems: "center", gap: "12px" },
  count: { width: "92px" },
  pictures: { display: "flex", alignItems: "center", gap: "6px", flex: "1", overflow: "hidden" }
})
