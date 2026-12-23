import { makeStyles } from "@fluentui/react-components"

export const useGroupCardStyles = makeStyles({
  root: { display: "grid", gap: "16px", padding: "20px" },
  heading: { display: "flex", alignItems: "center", gap: "12px" },
  words: { display: "grid" },
  members: { display: "grid", gap: "10px" }
})
