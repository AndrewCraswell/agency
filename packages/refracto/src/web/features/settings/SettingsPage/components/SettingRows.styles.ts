import { makeStyles, tokens } from "@fluentui/react-components"

export const useSettingRowsStyles = makeStyles({
  card: { gap: "0", padding: "4px 20px", borderRadius: tokens.borderRadiusXLarge },
  rows: { "& > * + *": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` } }
})
