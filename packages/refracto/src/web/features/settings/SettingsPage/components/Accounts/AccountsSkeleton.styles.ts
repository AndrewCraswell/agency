import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../../shared/media.ts"

export const useAccountsSkeletonStyles = makeStyles({
  account: {
    justifyContent: "center",
    minHeight: "164px",
    padding: "24px 32px",
    borderRadius: tokens.borderRadiusXLarge
  },
  row: { display: "flex", alignItems: "center", gap: "28px", [PHONE]: { gap: "16px" } },
  avatar: { flex: "none" },
  words: { display: "grid", gap: "12px", flex: "1", minWidth: "0" },
  section: { display: "grid", gap: "16px" },
  project: { height: "206px", borderRadius: tokens.borderRadiusXLarge }
})
