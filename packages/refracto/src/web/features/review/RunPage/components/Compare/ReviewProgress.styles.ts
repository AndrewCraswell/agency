import { makeStyles, tokens } from "@fluentui/react-components"

export const useReviewProgressStyles = makeStyles({
  root: { display: "flex", alignItems: "center", gap: "12px" },
  left: { color: tokens.colorNeutralForeground2, whiteSpace: "nowrap" }
})
