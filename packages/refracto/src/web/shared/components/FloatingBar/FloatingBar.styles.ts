import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../media.ts"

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
    [PHONE]: { flexWrap: "wrap", justifyContent: "center" }
  },
  divider: {
    flex: "none",
    height: "24px",
    margin: "0 8px",
    [PHONE]: { flexBasis: "100%", height: "0", minHeight: "0", margin: "0", visibility: "hidden" }
  }
})
