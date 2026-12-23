import { makeStyles, tokens } from "@fluentui/react-components"

export const usePinButtonStyles = makeStyles({
  button: {
    position: "absolute",
    zIndex: 3,
    minWidth: "36px",
    height: "36px",
    padding: "0",
    border: "none",
    overflow: "visible"
  },
  open: { zIndex: 5 },
  turned: { transform: "translateX(-100%)" },
  tooltip: { display: "grid", gap: "2px", maxWidth: "220px" },
  words: { fontSize: tokens.fontSizeBase300, lineHeight: tokens.lineHeightBase300 }
})
