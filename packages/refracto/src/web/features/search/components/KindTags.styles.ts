import { makeStyles, tokens } from "@fluentui/react-components"

export const useKindTagsStyles = makeStyles({
  tags: { display: "flex", flexWrap: "wrap", gap: "8px", flex: "none", padding: "12px 14px 4px" },
  tag: { cursor: "pointer" },
  count: { marginLeft: "6px", color: tokens.colorNeutralForeground3 }
})
