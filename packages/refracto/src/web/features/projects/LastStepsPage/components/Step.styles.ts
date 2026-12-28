import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"
import { PLAIN_TINT } from "../../../../shared/surfaces.ts"

export const useStepStyles = makeStyles({
  card: {
    gap: "16px",
    minHeight: "78px",
    boxSizing: "border-box",
    padding: "16px 20px",
    // The words need all the room there, so the button gets a row of its own.
    [PHONE]: { display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "12px 16px", padding: "16px" }
  },
  tile: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "40px",
    height: "40px",
    borderRadius: tokens.borderRadiusLarge,
    background: PLAIN_TINT,
    color: tokens.colorBrandForeground1
  },
  doneTile: { background: tokens.colorStatusSuccessBackground1, color: tokens.colorStatusSuccessForeground1 },
  words: { display: "grid", flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  loadingWords: { gap: "8px" },
  action: { flex: "none", [PHONE]: { gridColumn: "1 / -1", justifySelf: "end" } }
})
