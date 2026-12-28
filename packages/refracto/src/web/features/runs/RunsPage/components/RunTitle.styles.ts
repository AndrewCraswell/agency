import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useRunTitleStyles = makeStyles({
  root: { display: "flex", alignItems: "center", gap: "16px", minWidth: "0", [PHONE]: { gap: "12px" } },
  icon: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "84px",
    height: "44px",
    borderRadius: tokens.borderRadiusMedium,
    background: tokens.colorNeutralBackground3
  },
  words: { display: "grid", minWidth: "0" },
  // The whole name matters more than the branch when there is little room.
  title: { [PHONE]: { whiteSpace: "normal" } },
  source: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minWidth: "0",
    color: tokens.colorNeutralForeground3,
    [PHONE]: { display: "none" }
  },
  // Above the link that covers the row.
  pullRequest: { position: "relative", zIndex: "1", flex: "none" },
  branch: { display: "flex", alignItems: "center", gap: "4px", minWidth: "0" },
  branchIcon: { flex: "none" }
})
