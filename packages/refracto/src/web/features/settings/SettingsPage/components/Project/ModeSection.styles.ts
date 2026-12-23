import { makeStyles } from "@fluentui/react-components"
import { TIGHT } from "../../../../../shared/media.ts"

export const useModeSectionStyles = makeStyles({
  list: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(208px, 1fr))",
    gap: "14px",
    margin: "0",
    padding: "0",
    listStyleType: "none",
    [TIGHT]: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }
  },
  more: { marginTop: "14px" }
})
