import { makeStyles, tokens } from "@fluentui/react-components"
import { NARROW } from "../../inboxMedia.ts"

export const useInboxSkeletonStyles = makeStyles({
  message: { display: "flex", flex: "1", padding: "20px", [NARROW]: { display: "none" } },
  picture: { flex: "1", height: "100%", borderRadius: tokens.borderRadius2XLarge }
})
