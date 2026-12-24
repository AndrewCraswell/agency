import { makeStyles, tokens } from "@fluentui/react-components"

export const useStageNoteStyles = makeStyles({
  note: {
    position: "absolute",
    // As much space as a picture has.
    left: "24px",
    right: "24px",
    maxWidth: "800px",
    margin: "0 auto",
    zIndex: 5,
    overflowY: "auto",
    scrollbarWidth: "thin",
    borderRadius: tokens.borderRadiusMedium,
    boxShadow: tokens.shadow4,
    // Nobody can select the pictures, but people copy an error.
    userSelect: "text"
  }
})
