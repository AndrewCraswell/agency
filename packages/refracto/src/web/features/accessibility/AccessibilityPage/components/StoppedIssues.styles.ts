import { makeStyles, tokens } from "@fluentui/react-components"

export const useStoppedIssuesStyles = makeStyles({
  link: { cursor: "pointer" },
  desk: { position: "relative", overflow: "hidden" },
  empty: { display: "grid", placeItems: "center", color: tokens.colorStatusSuccessForeground1 },
  picture: { position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)" },
  action: { alignSelf: "end" }
})
