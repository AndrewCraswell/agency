import { makeStyles, tokens } from "@fluentui/react-components"

export const useCodeInputStyles = makeStyles({
  boxes: { display: "grid", gap: "8px", margin: "0", padding: "0", border: "none" },
  box: { minWidth: "0", width: "100%", paddingInline: "0" },
  sign: { minWidth: "0", padding: "0", textAlign: "center", fontWeight: tokens.fontWeightSemibold }
})
