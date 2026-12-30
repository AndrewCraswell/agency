import { makeStyles, tokens } from "@fluentui/react-components"
import { STEPS_QUERY } from "./NewProjectSteps.styles.ts"

const STEPS = `@media ${STEPS_QUERY}` as const

export const useRepositoryPickerStyles = makeStyles({
  bar: { display: "flex", gap: "8px", flex: "none" },
  account: { minWidth: "0", width: "168px", flex: "0 1 auto" },
  search: { flex: "1", minWidth: "0", maxWidth: "none" },
  scroller: {
    minHeight: "0",
    overflowY: "auto",
    scrollbarWidth: "thin",
    [STEPS]: { overflowY: "visible" }
  },
  list: { display: "grid", gap: "4px" },
  item: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "44px",
    padding: "8px 12px",
    boxSizing: "border-box",
    borderRadius: tokens.borderRadiusMedium,
    cursor: "pointer",
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  chosen: {
    background: tokens.colorNeutralBackground1Selected,
    ":hover": { background: tokens.colorNeutralBackground1Selected }
  },
  name: { flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  chosenName: { fontWeight: tokens.fontWeightSemibold },
  check: { display: "grid", width: "20px", color: tokens.colorBrandForeground1 },
  more: { marginTop: "8px" },
  add: {
    display: "flex",
    flex: "none",
    paddingTop: "16px",
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`
  },
  addLink: { display: "inline-flex", alignItems: "center", gap: "8px" }
})
