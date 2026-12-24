import { makeStyles, tokens } from "@fluentui/react-components"

const PADDING = "10px 12px 6px"
const plain = { display: "none" } as const

export const useBoxFieldStyles = makeStyles({
  root: {
    position: "relative",
    flex: "1",
    minWidth: "0",
    padding: PADDING,
    fontFamily: tokens.fontFamilyBase,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300
  },
  // The same words lie below the field, because a text area can't show names in color. They also set its height.
  mirror: { whiteSpace: "pre-wrap", overflowWrap: "break-word", pointerEvents: "none" },
  field: {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    border: "none",
    background: "transparent",
    "::before": plain,
    "::after": plain,
    ":hover": { border: "none" },
    ":active": { border: "none" },
    ":focus-within": { border: "none", outline: "none" }
  },
  text: {
    height: "100%",
    minHeight: "0",
    maxHeight: "none",
    padding: PADDING,
    overflow: "hidden",
    resize: "none",
    color: "transparent",
    caretColor: tokens.colorNeutralForeground1
  }
})
