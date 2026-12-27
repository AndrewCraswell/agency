import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

/** With less room than this, the team goes above its projects. */
const NARROW = "@container (max-width: 1180px)"

export const useTeamBlockStyles = makeStyles({
  // The size of the block decides, because it has less room beside an open side panel.
  container: { containerType: "inline-size" },
  block: {
    display: "grid",
    gridTemplateColumns: "286px minmax(0, 1fr)",
    borderRadius: tokens.borderRadiusXLarge,
    overflow: "hidden",
    [NARROW]: { gridTemplateColumns: "minmax(0, 1fr)" }
  },
  team: {
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    alignItems: "start",
    gap: "16px",
    padding: "20px",
    [NARROW]: { flexDirection: "row", alignItems: "center", padding: "16px 20px" },
    [PHONE]: { padding: "16px" }
  },
  rest: { background: tokens.colorNeutralBackground4 },
  about: {
    display: "grid",
    gap: "14px",
    minWidth: "0",
    [NARROW]: { gridAutoFlow: "column", justifyContent: "space-between", alignItems: "center", flex: "1" }
  },
  words: { display: "grid", gap: "4px" },
  name: { margin: "0", overflowWrap: "anywhere" },
  count: { color: tokens.colorNeutralForeground2 },
  projects: {
    padding: "20px",
    background: tokens.colorNeutralBackground3,
    [PHONE]: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px", padding: "16px" }
  }
})
