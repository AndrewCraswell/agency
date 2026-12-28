import { makeStyles, tokens } from "@fluentui/react-components"

export const useTeamPicturesStyles = makeStyles({
  row: {
    display: "flex",
    justifyContent: "center",
    gap: "12px",
    width: "100%"
  },
  print: {
    display: "grid",
    placeItems: "center",
    // Four of them fill the card, and fewer keep their size.
    flex: "0 1 calc(25% - 9px)",
    minWidth: "0",
    height: "72px",
    overflow: "hidden",
    boxSizing: "border-box",
    borderRadius: tokens.borderRadiusMedium,
    background: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow4
  },
  // The print is the paper here, so the picture has no edge of its own.
  picture: { maxWidth: "100%", boxShadow: "none" }
})
