import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"
import { NARROW } from "../layout.ts"

export const useSignInLayoutStyles = makeStyles({
  page: { display: "flex", flex: "1", minHeight: "0", [NARROW]: { flexDirection: "column", overflowY: "auto" } },
  main: {
    display: "flex",
    flexDirection: "column",
    width: "clamp(640px, 36vw, 960px)",
    flex: "none",
    padding: "40px clamp(88px, 6vw, 160px)",
    boxSizing: "border-box",
    overflowY: "auto",
    [NARROW]: { width: "100%", padding: "40px clamp(24px, 12vw, 120px)", overflowY: "visible" },
    [PHONE]: { padding: "24px" }
  },
  brand: { display: "flex", alignItems: "center", gap: "8px" },
  middle: {
    display: "grid",
    alignContent: "center",
    gap: "32px",
    flex: "1",
    paddingBlock: "24px",
    [NARROW]: { padding: "64px 0 0" },
    [PHONE]: { padding: "48px 0 0" }
  },
  words: { display: "grid", gap: "12px" },
  title: {
    margin: "0",
    textWrap: "balance",
    "@media (min-width: 1800px)": {
      fontSize: tokens.fontSizeHero900,
      lineHeight: tokens.lineHeightHero900
    }
  },
  intro: { color: tokens.colorNeutralForeground2, overflowWrap: "anywhere" },
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "24px",
    width: "100%",
    maxWidth: "336px",
    [PHONE]: { maxWidth: "none" }
  },
  footer: { color: tokens.colorNeutralForeground2, [NARROW]: { order: "1", paddingTop: "24px" } }
})
