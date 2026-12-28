import { makeStyles } from "@fluentui/react-components"

export const useStepListStyles = makeStyles({
  section: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "24px" },
  title: { margin: "0" },
  list: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "8px",
    margin: "0",
    padding: "0",
    listStyleType: "none"
  }
})
