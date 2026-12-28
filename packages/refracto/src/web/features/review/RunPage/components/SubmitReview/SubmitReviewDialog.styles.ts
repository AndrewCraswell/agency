import { makeStyles, tokens } from "@fluentui/react-components"

export const useSubmitReviewDialogStyles = makeStyles({
  surface: { maxWidth: "560px" },
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "20px",
    // Fluent's own room at the sides stays, because the line below the note needs it on a screen at 150%.
    paddingTop: "8px",
    paddingBottom: "8px"
  },
  button: { flex: "none", whiteSpace: "nowrap" },
  rows: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "14px" },
  note: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "6px" },
  missing: { color: tokens.colorPaletteRedForeground1 },
  nextStep: { display: "flex", alignItems: "center", gap: "12px" }
})
