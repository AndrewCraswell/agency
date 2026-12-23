import { makeStyles } from "@fluentui/react-components"

export const useReviewSettingsStyles = makeStyles({
  lists: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "14px",
    "@container (max-width: 760px)": { gridTemplateColumns: "minmax(0, 1fr)" }
  }
})
