import { makeStyles } from "@fluentui/react-components"

export const useUnsentReviewStyles = makeStyles({
  card: { display: "flex", flexDirection: "row", alignItems: "center", gap: "16px" },
  words: { display: "grid", flex: "1", minWidth: "0" },
  badge: { flex: "none" }
})
