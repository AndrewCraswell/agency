import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useSearchPanelStyles = makeStyles({
  footer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    flex: "none",
    padding: "8px 16px",
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
    color: tokens.colorNeutralForeground3
  },
  // Phones have no such key.
  onlyHint: { [PHONE]: { display: "none" } },
  more: { minWidth: "0" },
  hint: { display: "flex", alignItems: "center", gap: "6px", flex: "none", [PHONE]: { display: "none" } }
})
