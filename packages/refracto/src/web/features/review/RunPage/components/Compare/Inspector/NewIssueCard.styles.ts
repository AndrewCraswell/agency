import { makeStyles } from "@fluentui/react-components"

export const useNewIssueCardStyles = makeStyles({
  card: { gap: "10px", cursor: "pointer" },
  heading: { display: "flex", alignItems: "center", gap: "10px" },
  number: {
    display: "grid",
    placeItems: "center",
    width: "20px",
    height: "20px",
    flex: "none",
    borderRadius: "50%",
    color: "#fff"
  },
  actions: { display: "flex", alignItems: "center", gap: "8px" }
})
