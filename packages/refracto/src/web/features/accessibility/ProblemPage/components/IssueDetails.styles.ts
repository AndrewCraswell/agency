import { makeStyles } from "@fluentui/react-components"

export const useIssueDetailsStyles = makeStyles({
  root: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "28px",
    padding: "20px 20px 24px"
  },
  section: { display: "grid", gap: "6px", justifyItems: "start" },
  heading: { margin: "0" },
  fix: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "10px" },
  fixHeading: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    overflowWrap: "anywhere"
  },
  others: { display: "grid", gap: "12px" },
  pictures: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px" },
  picture: { minWidth: "0", height: "auto", padding: "0", border: "0" },
  openIcon: { verticalAlign: "-3px" },
  accordion: { margin: "0 -12px" }
})
