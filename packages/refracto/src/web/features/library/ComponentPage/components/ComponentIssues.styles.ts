import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useComponentIssuesStyles = makeStyles({
  content: {
    flex: "1",
    padding: "24px 32px 48px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`,
    [PHONE]: { padding: "16px 16px 32px" }
  }
})
