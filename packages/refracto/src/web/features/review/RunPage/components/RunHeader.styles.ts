import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useRunHeaderStyles = makeStyles({
  name: { display: "flex", alignItems: "center", gap: "4px", minWidth: "0" },
  facts: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    minWidth: "0",
    paddingLeft: "8px",
    color: tokens.colorNeutralForeground2,
    overflow: "hidden",
    [PHONE]: { flexWrap: "wrap", gap: "2px 12px" }
  },
  fact: { flex: "none" },
  tabs: { flex: "none", [PHONE]: { flex: "1 0 auto", "& .fui-Tab__icon": { display: "none" } } },
  author: { display: "flex", alignItems: "center", gap: "6px", flex: "none", whiteSpace: "nowrap" },
  branch: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    minWidth: "0",
    "@media (max-width: 1240px)": { display: "none" }
  },
  branchName: { display: "block" }
})
