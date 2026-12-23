import { makeStyles, tokens } from "@fluentui/react-components"

export const useReviewerGroupStyles = makeStyles({
  title: { display: "block", margin: "0 0 8px", color: tokens.colorNeutralForeground2 },
  list: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "10px",
    margin: "0",
    padding: "0",
    listStyleType: "none"
  },
  fold: {
    justifyContent: "space-between",
    width: "calc(100% + 16px)",
    maxWidth: "none",
    height: "40px",
    margin: "10px -8px 0",
    padding: "0 8px"
  },
  foldText: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flex: "1",
    fontWeight: tokens.fontWeightRegular
  }
})
