import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useSignInPageStyles = makeStyles({
  page: { display: "flex", flex: "1", minHeight: "0" },
  main: {
    display: "flex",
    flexDirection: "column",
    width: "clamp(640px, 36vw, 960px)",
    flex: "none",
    padding: "40px clamp(88px, 6vw, 160px)",
    boxSizing: "border-box",
    "@media (max-width: 1000px)": { width: "100%" },
    [PHONE]: { padding: "24px" }
  },
  brand: { display: "flex", alignItems: "center", gap: "8px" },
  middle: { display: "grid", alignContent: "center", gap: "40px", flex: "1" },
  words: { display: "grid", gap: "12px" },
  title: {
    margin: "0",
    textWrap: "balance",
    "@media (min-width: 1800px)": {
      fontSize: tokens.fontSizeHero900,
      lineHeight: tokens.lineHeightHero900
    }
  },
  quiet: { color: tokens.colorNeutralForeground2 },
  buttons: { display: "grid", gap: "16px", width: "100%", maxWidth: "336px" },
  microsoft: { display: "flex", padding: "3px", background: "#fff", borderRadius: "2px" },
  link: { fontSize: "inherit" }
})
