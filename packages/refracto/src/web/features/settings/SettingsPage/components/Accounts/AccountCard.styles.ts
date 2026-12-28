import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../../shared/media.ts"
import { fade, tintOf } from "../../../../../shared/surfaces.ts"

export const useAccountCardStyles = makeStyles({
  card: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "28px",
    minHeight: "164px",
    padding: "24px 32px",
    boxSizing: "border-box",
    borderRadius: tokens.borderRadiusXLarge,
    background: tintOf("actions"),
    boxShadow: tokens.shadow4,
    overflow: "hidden",
    [PHONE]: {
      display: "grid",
      gridTemplateColumns: "auto minmax(0, 1fr) auto",
      gap: "20px",
      padding: "20px"
    }
  },
  expired: { background: tintOf("feedback") },
  watermark: {
    position: "absolute",
    top: "-20px",
    right: "64px",
    color: fade(tokens.colorNeutralForeground1, 6),
    pointerEvents: "none"
  },
  person: { position: "relative", display: "grid", flex: "none" },
  mark: {
    position: "absolute",
    right: "-6px",
    bottom: "-6px",
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    borderRadius: tokens.borderRadiusCircular,
    // GitHub's own black, in either theme.
    background: "#24292f",
    color: "#fff",
    boxShadow: `0 0 0 3px ${tokens.colorNeutralBackground1}`
  },
  words: { position: "relative", display: "grid", justifyItems: "start", gap: "6px", flex: "1", minWidth: "0" },
  line: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 12px", minWidth: "0" },
  name: { margin: "0", minWidth: "0", overflowWrap: "anywhere" },
  link: { display: "inline-flex", alignItems: "center", gap: "8px" },
  connect: { position: "relative", flex: "none", [PHONE]: { gridColumn: "1 / -1", gridRow: "2" } },
  menu: { position: "relative", flex: "none" }
})
