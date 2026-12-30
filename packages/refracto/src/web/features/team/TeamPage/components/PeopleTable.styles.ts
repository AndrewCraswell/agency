import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

const COLUMNS = "minmax(0, 5fr) minmax(0, 6fr) 236px"

export const usePeopleTableStyles = makeStyles({
  table: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "12px" },
  card: {
    display: "block",
    padding: "0",
    borderRadius: tokens.borderRadiusXLarge,
    [PHONE]: { padding: "0" }
  },
  header: { [PHONE]: { display: "none" } },
  headerRow: {
    display: "grid",
    gridTemplateColumns: COLUMNS,
    columnGap: "16px",
    alignItems: "center",
    minHeight: "44px",
    padding: "0 12px 0 20px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`
  },
  headerCell: { padding: "0", fontWeight: tokens.fontWeightSemibold },
  row: {
    display: "grid",
    gridTemplateColumns: COLUMNS,
    columnGap: "16px",
    alignItems: "center",
    minHeight: "68px",
    padding: "8px 12px 8px 20px",
    borderBottomStyle: "none",
    backgroundColor: "transparent",
    ":hover": { backgroundColor: "transparent" },
    ":active": { backgroundColor: "transparent" },
    "& + &": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` },
    [PHONE]: { gridTemplateColumns: "minmax(0, 1fr)", rowGap: "8px", padding: "12px 8px 12px 16px" }
  },
  person: { display: "flex", height: "auto", alignItems: "center", gap: "12px", minWidth: "0", padding: "0" },
  words: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  name: { overflowWrap: "anywhere" },
  teams: {
    height: "auto",
    minHeight: "0",
    minWidth: "0",
    padding: "0",
    overflowWrap: "anywhere",
    [PHONE]: { paddingLeft: "52px" }
  },
  role: {
    display: "flex",
    height: "auto",
    minHeight: "0",
    alignItems: "center",
    gap: "12px",
    padding: "0",
    [PHONE]: { paddingLeft: "52px" }
  },
  roleChoice: { flex: "1", minWidth: "0" },
  loadingPicture: { flex: "none", width: "40px", borderRadius: tokens.borderRadiusCircular },
  loadingWords: { display: "grid", flex: "1", gap: "8px" },
  loadingName: { width: "45%" },
  loadingAddress: { width: "65%" }
})
