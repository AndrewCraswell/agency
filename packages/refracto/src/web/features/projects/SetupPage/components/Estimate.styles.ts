import { makeStyles } from "@fluentui/react-components"

export const useEstimateStyles = makeStyles({
  line: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    paddingLeft: "4px",
    // Never leaves one word alone on the second line.
    textWrap: "balance"
  }
})
