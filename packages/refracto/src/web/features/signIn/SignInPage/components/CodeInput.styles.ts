import { makeStyles, tokens } from "@fluentui/react-components"

export const useCodeInputStyles = makeStyles({
  boxes: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr)) 4px repeat(3, minmax(0, 1fr))",
    gap: "8px",
    margin: "0",
    padding: "0",
    border: "none"
  },
  box: { minWidth: "0", width: "100%", paddingInline: "0" },
  /** Splits the code in two, which is easier to read. */
  second: { gridColumnStart: 5 },
  digit: { minWidth: "0", padding: "0", textAlign: "center", fontWeight: tokens.fontWeightSemibold }
})
