import { makeStyles, tokens } from "@fluentui/react-components"

export const useCodeLineStyles = makeStyles({
  root: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    padding: "6px 8px",
    borderRadius: tokens.borderRadiusMedium,
    background: tokens.colorNeutralBackground3
  },
  code: { minWidth: "0", overflowWrap: "anywhere" }
})
