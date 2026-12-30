import { makeStyles, tokens } from "@fluentui/react-components"

export const useIssueWorkspaceStyles = makeStyles({
  name: { display: "flex", alignItems: "center", gap: "12px" },
  title: { margin: "0", overflowWrap: "anywhere" },
  level: { flex: "none" },
  facts: { color: tokens.colorNeutralForeground2 },
  copy: { whiteSpace: "nowrap" }
})
