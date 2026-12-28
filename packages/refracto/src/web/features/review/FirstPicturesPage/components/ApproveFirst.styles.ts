import { makeStyles } from "@fluentui/react-components"

export const useApproveFirstStyles = makeStyles({
  // In line with the text above, because a checkbox has a margin of its own.
  choices: { display: "grid", justifyItems: "start", margin: "8px 0 0 -8px" }
})
