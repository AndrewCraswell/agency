import { makeStyles, tokens } from "@fluentui/react-components"

export const useGuestsStyles = makeStyles({
  card: { marginTop: "12px" },
  list: { margin: "0", padding: "0", listStyle: "none" },
  row: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "64px",
    padding: "8px 0",
    boxSizing: "border-box",
    "& + &": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` }
  },
  words: { display: "grid", flex: "1", minWidth: "0" },
  name: { overflowWrap: "anywhere" },
  more: { margin: "12px 0" },
  loadingPicture: { flex: "none", width: "40px", borderRadius: tokens.borderRadiusCircular },
  loadingWords: { display: "grid", flex: "1", gap: "8px" },
  loadingName: { width: "35%" },
  loadingNote: { width: "20%" }
})
