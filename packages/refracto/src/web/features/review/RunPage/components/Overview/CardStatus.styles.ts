import { makeStyles } from "@fluentui/react-components"

export const useCardStatusStyles = makeStyles({
  icon: { display: "flex" },
  flag: { display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" },
  count: { alignSelf: "start" }
})
