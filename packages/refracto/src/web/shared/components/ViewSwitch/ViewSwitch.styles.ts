import { makeStyles, tokens } from "@fluentui/react-components"

export const useViewSwitchStyles = makeStyles({
  toolbar: { padding: "0", flex: "none" },
  group: {
    display: "flex",
    gap: "2px",
    padding: "3px",
    borderRadius: tokens.borderRadiusLarge,
    background: tokens.colorNeutralBackground3,
    flex: "none"
  },
  current: { background: tokens.colorNeutralBackground1, boxShadow: tokens.shadow4 },
  tip: { display: "grid", gap: "2px" }
})
