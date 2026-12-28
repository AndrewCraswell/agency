import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useTeamPageStyles = makeStyles({
  tabs: { flex: "none", padding: "0 20px 20px", [PHONE]: { padding: "0 4px 16px" } },
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "36px",
    padding: "0 32px 48px",
    [PHONE]: { padding: "0 16px 32px" }
  },
  runs: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "12px" },
  teams: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "24px",
    padding: "0 32px 48px",
    [PHONE]: { gap: "16px", padding: "0 16px 32px" }
  },
  bar: { display: "flex", justifyContent: "space-between", gap: "12px" },
  search: { width: "320px", minWidth: "0" },
  newTeam: { flex: "none" }
})
