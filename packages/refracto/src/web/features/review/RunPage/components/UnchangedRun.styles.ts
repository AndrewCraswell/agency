import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useUnchangedRunStyles = makeStyles({
  notCaptured: {
    flex: "none",
    boxSizing: "border-box",
    width: "100%",
    maxWidth: "960px",
    marginInline: "auto",
    padding: "0 32px 24px",
    [PHONE]: { padding: "0 16px 16px" }
  }
})
