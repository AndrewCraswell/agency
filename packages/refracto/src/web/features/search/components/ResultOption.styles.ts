import { makeStyles, tokens } from "@fluentui/react-components"

export const useResultOptionStyles = makeStyles({
  option: { padding: "6px", cursor: "pointer", columnGap: "0" },
  active: { background: tokens.colorNeutralBackground1Hover }
})
