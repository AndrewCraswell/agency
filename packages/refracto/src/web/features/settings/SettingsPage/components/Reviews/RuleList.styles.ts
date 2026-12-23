import { makeStyles, tokens } from "@fluentui/react-components"

export const useRuleListStyles = makeStyles({
  card: {
    justifyContent: "start",
    gap: "4px",
    padding: "16px 12px 8px 20px",
    borderRadius: tokens.borderRadiusXLarge
  },
  title: { margin: "0", fontSize: tokens.fontSizeBase300, color: tokens.colorNeutralForeground2 },
  list: { margin: "0", padding: "0", listStyleType: "none" },
  empty: { padding: "20px 0 24px" },
  more: {
    alignSelf: "start",
    justifySelf: "start",
    margin: "0 0 6px -8px",
    fontWeight: tokens.fontWeightRegular
  }
})
