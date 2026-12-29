import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"
import { BEAM } from "../../../../shared/surfaces.ts"

export const useFeaturedRunStyles = makeStyles({
  provider: { background: "transparent", minWidth: "0" },
  card: {
    display: "grid",
    height: "100%",
    boxSizing: "border-box",
    position: "relative",
    isolation: "isolate",
    minHeight: "268px",
    padding: "0",
    background: BEAM,
    borderRadius: tokens.borderRadius2XLarge,
    boxShadow: "0 12px 32px rgba(15, 60, 130, .28)",
    ":hover": { background: BEAM },
    ":active": { background: BEAM }
  },
  words: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    width: "56%",
    padding: "28px 0 28px 32px",
    boxSizing: "border-box",
    [PHONE]: { width: "100%", padding: "208px 20px 20px" }
  },
  author: { display: "flex", alignItems: "center", gap: "8px" },
  age: { opacity: 0.8, whiteSpace: "nowrap" },
  title: { margin: "0", textWrap: "pretty", overflowWrap: "anywhere" },
  facts: { display: "flex", flexWrap: "wrap", gap: "4px 20px", minWidth: "0" },
  space: { flex: "1" },
  progress: { display: "grid", gap: "8px", maxWidth: "220px" },
  track: { background: "rgba(255, 255, 255, .28)" },
  bar: { background: "#fff" },
  action: { marginTop: "6px" },
  // Below the words, which can't have a position, because the link in them covers the whole card.
  pictures: {
    position: "absolute",
    zIndex: "-1",
    inset: "0",
    width: "auto",
    height: "auto",
    overflow: "hidden",
    borderRadius: "inherit",
    // Above the words instead of beside them, smaller, with the clearest picture in the middle.
    [PHONE]: {
      right: "auto",
      bottom: "auto",
      left: "-150%",
      width: "385%",
      height: "300px",
      transform: "scale(.65)",
      transformOrigin: "0 0"
    }
  },
  sheet: { boxShadow: "0 14px 34px rgba(0, 12, 50, .38)" }
})
