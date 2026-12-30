import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useBrokenStoriesStyles = makeStyles({
  top: { display: "flex", alignItems: "center", gap: "12px" },
  title: { margin: "0" },
  list: {
    listStyleType: "none",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "12px",
    margin: "0",
    padding: "0"
  },
  card: {
    gap: "16px",
    padding: "14px 16px",
    // The words need all the room there, so the button gets a row of its own.
    [PHONE]: { display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "12px 16px" }
  },
  picture: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "88px",
    height: "56px",
    borderRadius: tokens.borderRadiusMedium,
    backgroundImage: `linear-gradient(135deg, ${tokens.colorPalettePeachBackground2}, ${tokens.colorPaletteMagentaBackground2})`
  },
  words: { display: "grid", flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  open: { flex: "none", [PHONE]: { gridColumn: "1 / -1", justifySelf: "end" } }
})
