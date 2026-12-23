import { makeStyles, tokens } from "@fluentui/react-components"

export const useConversationNoticeStyles = makeStyles({
  rest: { fontWeight: tokens.fontWeightRegular, color: tokens.colorNeutralForeground2 },
  action: { flex: "none", whiteSpace: "nowrap" }
})
