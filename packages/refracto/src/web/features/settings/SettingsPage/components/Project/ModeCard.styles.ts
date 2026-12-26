import { makeStyles, tokens } from "@fluentui/react-components"
import { LIGHT_TABLE } from "../../../../../shared/surfaces.ts"

export const useModeCardStyles = makeStyles({
  card: { height: "100%", padding: "0", gap: "0", borderRadius: tokens.borderRadiusXLarge },
  table: { display: "grid", placeItems: "center", height: "152px", background: LIGHT_TABLE },
  words: { display: "grid", padding: "10px 14px 12px" },
  name: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: "8px",
    overflowWrap: "anywhere"
  },
  size: { whiteSpace: "nowrap" }
})
