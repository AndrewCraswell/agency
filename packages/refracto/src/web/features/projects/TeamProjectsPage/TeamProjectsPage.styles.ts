import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useTeamProjectsPageStyles = makeStyles({
  heading: { display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2px 12px" },
  name: { margin: "0", overflowWrap: "anywhere" },
  count: { color: tokens.colorNeutralForeground2 },
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignContent: "start",
    gap: "24px",
    padding: "24px 32px 48px",
    overflowY: "auto",
    flex: "1",
    minHeight: "0",
    [PHONE]: { gap: "16px", padding: "16px 16px 32px" }
  },
  bar: { display: "flex", justifyContent: "space-between", gap: "12px" }
})
