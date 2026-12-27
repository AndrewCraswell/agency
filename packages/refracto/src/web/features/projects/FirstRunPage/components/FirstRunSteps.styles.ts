import { makeStyles, tokens } from "@fluentui/react-components"

export const useFirstRunStepsStyles = makeStyles({
  steps: { display: "grid", gap: "16px", margin: "0", padding: "0", listStyleType: "none" },
  step: { display: "grid", gridTemplateColumns: "20px minmax(0, 1fr)", alignItems: "start", gap: "12px" },
  words: { display: "grid", gap: "2px", overflowWrap: "anywhere" },
  quiet: { color: tokens.colorNeutralForeground3 }
})
