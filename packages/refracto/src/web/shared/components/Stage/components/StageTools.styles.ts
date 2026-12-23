import { makeStyles, tokens } from "@fluentui/react-components"

export const useStageToolsStyles = makeStyles({
  tools: { padding: "0", gap: "2px", flex: "none" },
  step: { minWidth: "24px", maxWidth: "24px", padding: "0" },
  lastStep: { marginRight: "6px" },
  scale: {
    minWidth: "44px",
    padding: "0",
    fontWeight: tokens.fontWeightRegular,
    fontVariantNumeric: "tabular-nums"
  }
})
