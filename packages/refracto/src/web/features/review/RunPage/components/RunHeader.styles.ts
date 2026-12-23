import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useRunHeaderStyles = makeStyles({
  name: { display: "flex", alignItems: "center", gap: "4px", minWidth: "0" },
  facts: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: "0",
    height: "20px",
    marginTop: "2px",
    paddingLeft: "8px",
    color: tokens.colorNeutralForeground2
  },
  tabs: { flex: "none" },
  people: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flex: "none",
    marginLeft: "12px",
    [PHONE]: { flex: "1", justifyContent: "end", marginLeft: "0" }
  }
})
