import { makeStyles, tokens } from "@fluentui/react-components"

export const useOpenedTileStyles = makeStyles({
  option: { display: "block", minWidth: "0", padding: "6px", cursor: "pointer" },
  active: { background: tokens.colorNeutralBackground1Hover },
  tile: { display: "grid", gap: "8px", minWidth: "0" },
  words: { display: "grid", minWidth: "0" },
  name: { overflowWrap: "anywhere" },
  about: { color: tokens.colorNeutralForeground3, overflowWrap: "anywhere" }
})
