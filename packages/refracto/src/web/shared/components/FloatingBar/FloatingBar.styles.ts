import { makeStyles, tokens } from "@fluentui/react-components"
import { COVERING, TIGHT } from "../../media.ts"

/** Two rows: how to look at the picture, and what to do with it. */
const twoRows = { flexWrap: "wrap", justifyContent: "center" } as const
const rowBreak = { flexBasis: "100%", height: "0", minHeight: "0", margin: "0", visibility: "hidden" } as const

export const useFloatingBarStyles = makeStyles({
  bar: {
    position: "absolute",
    left: "50%",
    transform: "translateX(-50%)",
    flexDirection: "row",
    alignItems: "center",
    gap: "4px",
    padding: "8px",
    width: "max-content",
    maxWidth: "calc(100% - 16px)",
    boxSizing: "border-box",
    borderRadius: tokens.borderRadius2XLarge,
    boxShadow: tokens.shadow28,
    zIndex: 10,
    [COVERING]: twoRows,
    [TIGHT]: twoRows
  },
  divider: {
    flex: "none",
    height: "24px",
    margin: "0 8px",
    [COVERING]: rowBreak,
    [TIGHT]: rowBreak
  }
})
