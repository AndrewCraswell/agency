import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../../shared/media.ts"

export const useOverviewStyles = makeStyles({
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignContent: "start",
    gap: "36px",
    flex: "1",
    padding: "24px 32px 96px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`,
    [PHONE]: { gap: "28px", padding: "16px 16px 96px" }
  },
  actions: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    whiteSpace: "nowrap"
  },
  search: { width: "280px", minWidth: "0" }
})
