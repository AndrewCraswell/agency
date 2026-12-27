import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"
import { fade } from "../../../shared/surfaces.ts"

export const useNavigationRailStyles = makeStyles({
  place: { width: "84px", flexShrink: 0, [PHONE]: { width: "100%" } },
  rail: {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "4px 6px 12px",
    boxSizing: "border-box",
    backgroundColor: "transparent",
    overflow: "visible",
    [PHONE]: { flexDirection: "row", padding: "4px 6px" }
  },
  item: {
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px",
    height: "60px",
    position: "relative",
    padding: "0",
    width: "100%",
    textAlign: "center",
    backgroundColor: "transparent",
    color: tokens.colorNeutralForeground2,
    ":hover": { backgroundColor: fade(tokens.colorNeutralBackground1, 55) },
    "::after": { left: "0", marginInlineStart: "0" },
    // The white card already marks the open page, and the line would be in the middle of the bar.
    // Equal shares, but never less than the name needs.
    [PHONE]: { flex: "1", minWidth: "max-content", height: "52px", "::after": { display: "none" } }
  },
  openItem: {
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow4,
    color: tokens.colorNeutralForeground1,
    ":hover": { backgroundColor: tokens.colorNeutralBackground1 }
  },
  label: { fontSize: "11px", lineHeight: "14px", fontWeight: tokens.fontWeightRegular },
  openLabel: { fontWeight: tokens.fontWeightSemibold },
  count: {
    position: "absolute",
    left: "calc(50% + 6px)",
    top: "6px",
    boxShadow: `0 0 0 2px ${tokens.colorNeutralBackground1}`
  },
  space: { flex: "1", [PHONE]: { display: "none" } }
})
