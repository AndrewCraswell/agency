import { makeStyles, tokens } from "@fluentui/react-components"
import { PLAIN_TINT } from "../../../../../shared/surfaces.ts"

export const useConversationPictureStyles = makeStyles({
  fan: {
    display: "block",
    flex: "none",
    borderRadius: tokens.borderRadiusMedium,
    background: PLAIN_TINT,
    overflow: "hidden"
  },
  sheet: { borderRadius: "2px", boxShadow: tokens.shadow2 }
})
