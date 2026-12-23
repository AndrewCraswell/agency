import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useTeamPageStyles = makeStyles({
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "36px",
    padding: "0 32px 48px",
    [PHONE]: { padding: "0 16px 32px" }
  },
  runs: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "12px" }
})
