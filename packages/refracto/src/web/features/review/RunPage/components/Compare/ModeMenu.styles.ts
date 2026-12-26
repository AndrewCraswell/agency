import { makeStyles, tokens } from "@fluentui/react-components"
import { TIGHT } from "../../../../../shared/media.ts"

export const useModeMenuStyles = makeStyles({
  trigger: {
    flex: "none",
    whiteSpace: "nowrap",
    fontWeight: tokens.fontWeightRegular,
    [TIGHT]: { flex: "0 1 auto", whiteSpace: "normal", overflowWrap: "anywhere", textAlign: "start" }
  }
})
