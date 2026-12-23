import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../media.ts"

export const useDetailHeaderStyles = makeStyles({
  header: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px 24px 12px 12px",
    flex: "none",
    "@media (max-width: 860px)": { flexWrap: "wrap" },
    [PHONE]: { gap: "4px 8px", padding: "8px 16px 10px 8px" }
  },
  line: { borderBottom: `1px solid ${tokens.colorNeutralStroke3}` },
  divider: { flex: "none", height: "32px", "@media (max-width: 860px)": { display: "none" } },
  words: {
    display: "grid",
    flex: "1",
    minWidth: "0",
    "@media (max-width: 860px)": { flexBasis: "60%" },
    [PHONE]: { flexBasis: "68%" }
  }
})
