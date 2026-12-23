import { makeStyles, tokens } from "@fluentui/react-components"

export const useDecidedLinesStyles = makeStyles({
  line: {
    justifyContent: "space-between",
    width: "100%",
    maxWidth: "none",
    height: "40px",
    padding: "0 10px",
    fontWeight: tokens.fontWeightRegular
  },
  words: { display: "flex", alignItems: "center", gap: "12px", flex: "1" }
})
