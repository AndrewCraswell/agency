import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"
import { BEAM } from "../../../../shared/surfaces.ts"

export const useFeaturedRunStyles = makeStyles({
  provider: { background: "transparent", minWidth: "0" },
  card: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr)",
    gridTemplateRows: "auto minmax(172px, 1fr)",
    gap: "0",
    height: "100%",
    boxSizing: "border-box",
    position: "relative",
    isolation: "isolate",
    padding: "0",
    background: BEAM,
    borderRadius: tokens.borderRadius2XLarge,
    boxShadow: "0 12px 32px rgba(15, 60, 130, .28)",
    ":hover": { background: BEAM },
    ":active": { background: BEAM },
    [PHONE]: { gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: "180px auto auto" }
  },
  // A title has the whole width, because most of them are long.
  heading: {
    gridColumn: "1 / -1",
    display: "grid",
    gap: "10px",
    padding: "28px 32px 0",
    [PHONE]: { padding: "12px 20px 0" }
  },
  author: { display: "flex", alignItems: "center", gap: "8px" },
  age: { opacity: 0.8, whiteSpace: "nowrap" },
  title: { margin: "0", textWrap: "pretty", overflowWrap: "anywhere" },
  details: {
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    alignItems: "start",
    gap: "20px",
    padding: "12px 0 28px 32px",
    [PHONE]: { padding: "10px 20px 20px" }
  },
  facts: { display: "grid", gap: "6px", minWidth: "0" },
  // Below the words, which can't have a position, because the link in them covers the whole card.
  pictures: {
    zIndex: "-1",
    height: "auto",
    // Cuts the pictures off at the edges of the card only.
    clipPath: `inset(-40px 0 0 -40px round 0 0 ${tokens.borderRadius2XLarge} 0)`,
    [PHONE]: {
      gridRow: "1",
      clipPath: `inset(0 0 -96px round ${tokens.borderRadius2XLarge} ${tokens.borderRadius2XLarge} 0 0)`
    }
  },
  sheet: { boxShadow: "0 14px 34px rgba(0, 12, 50, .38)" }
})
