import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useOneTeamPageStyles = makeStyles({
  name: { margin: "0", overflowWrap: "anywhere" },
  loadingWords: { display: "grid", gap: "8px" },
  content: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))",
    alignContent: "start",
    alignItems: "start",
    gap: "36px 40px",
    padding: "28px 32px 48px",
    overflowY: "auto",
    flex: "1",
    minHeight: "0",
    [PHONE]: { gap: "28px", padding: "20px 16px 32px" }
  }
})
