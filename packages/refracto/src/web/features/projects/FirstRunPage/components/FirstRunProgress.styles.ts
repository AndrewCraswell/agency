import { makeStyles, tokens } from "@fluentui/react-components"

export const useFirstRunProgressStyles = makeStyles({
  heading: { display: "grid", gap: "8px", color: tokens.colorNeutralForeground2 },
  title: { margin: "0", color: tokens.colorNeutralForeground1 },
  progress: { display: "grid", gap: "12px", marginTop: "-8px", color: tokens.colorNeutralForeground2 },
  actions: { display: "flex", flexWrap: "wrap", gap: "8px" }
})
