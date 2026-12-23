import { makeStyles, tokens } from "@fluentui/react-components"
import { BEAM } from "../../../../shared/surfaces.ts"
import { SMALL } from "../../inboxMedia.ts"

export const useReviewInvitationStyles = makeStyles({
  provider: { display: "flex", flex: "1", minHeight: "0", background: "transparent" },
  root: {
    flex: "1",
    minWidth: "0",
    position: "relative",
    borderRadius: tokens.borderRadius2XLarge,
    background: BEAM,
    overflow: "hidden"
  },
  pictures: {
    position: "absolute",
    inset: "0",
    width: "auto",
    height: "auto",
    [SMALL]: { transform: "scale(.6)", inset: "-34% -34% 0" }
  },
  sheet: { boxShadow: "0 14px 34px rgba(0, 12, 50, .38)" },
  words: {
    position: "absolute",
    right: "0",
    bottom: "0",
    left: "0",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    justifyItems: "start",
    gap: "6px",
    padding: "96px 40px 40px",
    background: "linear-gradient(transparent, rgba(8, 28, 74, .82) 46%)",
    [SMALL]: { padding: "64px 20px 20px" }
  },
  title: { margin: "0", textWrap: "balance" },
  source: { display: "flex", alignItems: "center", gap: "16px", maxWidth: "100%" },
  branch: { display: "flex", alignItems: "center", gap: "4px", minWidth: "0" },
  action: { marginTop: "16px", background: "transparent" }
})
