import { makeStyles, tokens } from "@fluentui/react-components"

export const useMentionOptionStyles = makeStyles({
  option: { padding: "6px 8px" },
  active: { background: tokens.colorNeutralBackground1Hover },
  row: { display: "flex", alignItems: "center", gap: "10px", width: "100%", minWidth: "0" },
  words: { display: "grid", minWidth: "0", overflowWrap: "anywhere" },
  hit: { fontWeight: tokens.fontWeightBold }
})
