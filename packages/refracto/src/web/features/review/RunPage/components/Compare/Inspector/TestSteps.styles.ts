import { makeStyles, tokens } from "@fluentui/react-components"

export const useTestStepsStyles = makeStyles({
  list: { listStyleType: "none", margin: "0", padding: "0" },
  step: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    alignItems: "baseline",
    gap: "10px",
    padding: "9px 8px",
    borderRadius: tokens.borderRadiusMedium
  },
  current: { background: tokens.colorBrandBackground2 },
  skipped: { color: tokens.colorNeutralForeground3 },
  icon: { display: "flex", alignSelf: "start" },
  label: { overflowWrap: "anywhere" },
  leftOut: { padding: "9px 8px 9px 38px" }
})
