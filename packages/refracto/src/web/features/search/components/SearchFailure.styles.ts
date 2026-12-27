import { makeStyles, tokens } from "@fluentui/react-components"

export const useSearchFailureStyles = makeStyles({
  failure: { display: "flex", alignItems: "center", gap: "12px", flex: "none", padding: "16px 20px" },
  icon: { flex: "none", color: tokens.colorStatusDangerForeground1 },
  words: { flex: "1" }
})
