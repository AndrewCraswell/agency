import { makeStyles, tokens } from "@fluentui/react-components"

export const useInboxPageStyles = makeStyles({
  body: { display: "flex", flex: "1", minHeight: "0", borderTop: `1px solid ${tokens.colorNeutralStroke3}` },
  /* On a small screen, a message takes the place of the page with the list. */
  alone: { display: "flex", flex: "1", minHeight: "0" }
})
