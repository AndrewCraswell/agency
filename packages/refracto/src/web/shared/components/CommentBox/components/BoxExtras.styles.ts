import { makeStyles, tokens } from "@fluentui/react-components"
import { PLAIN_TINT } from "../../../surfaces.ts"

export const useBoxExtrasStyles = makeStyles({
  root: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", padding: "4px 12px 6px" },
  picture: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: "84px",
    height: "60px",
    borderRadius: tokens.borderRadiusMedium,
    background: PLAIN_TINT,
    overflow: "hidden"
  },
  image: { maxWidth: "72px", maxHeight: "48px", borderRadius: "2px", boxShadow: tokens.shadow2 },
  remove: {
    position: "absolute",
    top: "3px",
    right: "3px",
    width: "18px",
    minWidth: "18px",
    height: "18px",
    padding: "0",
    border: "none",
    boxShadow: tokens.shadow4
  },
  blocking: { background: tokens.colorStatusWarningBackground1, color: tokens.colorStatusWarningForeground1 }
})
