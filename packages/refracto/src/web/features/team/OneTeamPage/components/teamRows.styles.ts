import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useTeamRowsStyles = makeStyles({
  card: {
    gap: "0",
    padding: "0 8px 0 20px",
    borderRadius: tokens.borderRadiusXLarge,
    [PHONE]: { paddingLeft: "16px" }
  },
  rows: {
    margin: "0",
    padding: "0",
    listStyle: "none",
    "& > * + *": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` }
  },
  row: { display: "flex", alignItems: "center", gap: "12px", minHeight: "68px", padding: "8px 12px 8px 0" },
  loadingPicture: { flex: "none", width: "40px", borderRadius: tokens.borderRadiusCircular },
  words: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  name: { overflowWrap: "anywhere" },
  role: { flex: "none", color: tokens.colorNeutralForeground2 },
  remove: { flex: "none" },
  picture: { width: "72px", padding: "0", borderRadius: tokens.borderRadiusMedium },
  approval: { flex: "none", minWidth: "0", width: "152px" },
  leave: { justifySelf: "start", marginTop: "16px" }
})
