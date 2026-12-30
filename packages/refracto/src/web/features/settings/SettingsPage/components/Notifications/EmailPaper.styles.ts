import { makeStyles, tokens } from "@fluentui/react-components"

export const useEmailPaperStyles = makeStyles({
  paper: {
    width: "400px",
    gap: "0",
    padding: "0",
    boxSizing: "border-box",
    borderRadius: tokens.borderRadius2XLarge,
    boxShadow: tokens.shadow16,
    overflow: "hidden",
    transitionProperty: "opacity",
    transitionDuration: tokens.durationNormal
  },
  off: { opacity: "0.45", filter: "grayscale(1)" },
  header: { display: "flex", alignItems: "center", gap: "12px", padding: "16px 20px" },
  words: { display: "grid", flex: "1", minWidth: "0", overflowWrap: "anywhere" }
})
