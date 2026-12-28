import { makeStyles, tokens } from "@fluentui/react-components"

export const useStoppedIssuesStyles = makeStyles({
  // The link that covers the card lies above the rings.
  desk: { position: "relative", isolation: "isolate", overflow: "hidden" },
  empty: { display: "grid", placeItems: "center", color: tokens.colorStatusSuccessForeground1 },
  picture: { position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)" },
  action: { alignSelf: "end" }
})
