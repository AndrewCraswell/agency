import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useInvitationStyles = makeStyles({
  page: {
    display: "flex",
    flexDirection: "column",
    flex: "1",
    minHeight: "0",
    boxSizing: "border-box",
    padding: "40px clamp(24px, 6vw, 160px)",
    overflowY: "auto",
    [PHONE]: { padding: "24px" }
  },
  problem: { display: "grid", justifyItems: "center", flexBasis: "100%", textAlign: "start" }
})
