import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useProjectsPageStyles = makeStyles({
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "24px",
    padding: "0 32px 48px",
    [PHONE]: { gap: "16px", padding: "0 16px 32px" }
  }
})
