import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../media.ts"

export const useSectionStyles = makeStyles({
  section: { minWidth: "0" },
  heading: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    minHeight: "32px",
    marginBottom: "14px",
    [PHONE]: { flexWrap: "wrap", gap: "8px" }
  },
  title: { margin: "0" }
})
