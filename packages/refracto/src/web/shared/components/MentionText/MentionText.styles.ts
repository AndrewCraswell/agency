import { makeStyles, tokens } from "@fluentui/react-components"

export const useMentionTextStyles = makeStyles({
  name: { color: tokens.colorBrandForeground1, whiteSpace: "nowrap", textDecorationLine: "none" },
  unreached: { color: tokens.colorStatusWarningForeground1 },
  strong: { fontWeight: tokens.fontWeightSemibold },
  // The person who is reading stands out from everyone else.
  me: {
    margin: "0 -1px 0 -2px",
    padding: "0 2px",
    borderRadius: tokens.borderRadiusSmall,
    background: tokens.colorBrandBackground2,
    boxShadow: `inset 0 0 0 1px ${tokens.colorBrandStroke2}`
  }
})
