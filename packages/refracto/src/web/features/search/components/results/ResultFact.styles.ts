import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useResultFactStyles = makeStyles({
  fact: { display: "flex", alignItems: "center", gap: "4px", flex: "none", color: tokens.colorNeutralForeground3 },
  long: { flex: "0 1 auto", minWidth: "0", overflowWrap: "anywhere" },
  extra: { [PHONE]: { display: "none" } },
  icon: { display: "flex", fontSize: "14px", "& svg": { width: "14px", height: "14px" } }
})
