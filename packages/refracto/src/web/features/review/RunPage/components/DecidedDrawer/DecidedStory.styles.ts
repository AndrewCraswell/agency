import { makeStyles, tokens } from "@fluentui/react-components"

export const useDecidedStoryStyles = makeStyles({
  tile: { position: "relative" },
  quiet: {
    "& .undo-story": { opacity: 0 },
    ":hover .undo-story": { opacity: 1 },
    ":focus-within .undo-story": { opacity: 1 },
    "@media (hover: none)": { "& .undo-story": { opacity: 1 } }
  },
  open: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "6px",
    width: "100%",
    minWidth: "0",
    maxWidth: "none",
    padding: "0",
    border: "0",
    fontWeight: tokens.fontWeightRegular,
    textAlign: "start",
    overflowWrap: "anywhere"
  },
  desk: { padding: "0 10px", borderRadius: tokens.borderRadiusLarge },
  sheet: { borderRadius: tokens.borderRadiusSmall, boxShadow: tokens.shadow4 },
  undo: { position: "absolute", top: "6px", right: "6px", boxShadow: tokens.shadow4 }
})
