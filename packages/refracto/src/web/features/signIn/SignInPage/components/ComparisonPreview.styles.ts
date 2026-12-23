import { makeStyles, tokens } from "@fluentui/react-components"

export const useComparisonPreviewStyles = makeStyles({
  frame: {
    flex: "1",
    minWidth: "0",
    margin: "28px 28px 28px 0",
    position: "relative",
    background: "#f5f5f5",
    borderRadius: "24px",
    boxShadow: tokens.shadow28,
    overflow: "hidden",
    "@media (max-width: 1000px)": { display: "none" }
  },
  lens: {
    position: "absolute",
    borderRadius: "50%",
    boxShadow: `0 0 0 4px #fff, ${tokens.shadow64}`,
    overflow: "hidden"
  },
  zoomed: { position: "absolute", transformOrigin: "0 0" },
  caption: { position: "absolute", boxShadow: tokens.shadow16 }
})
