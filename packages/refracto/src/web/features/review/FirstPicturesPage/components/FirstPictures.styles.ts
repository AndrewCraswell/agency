import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useFirstPicturesStyles = makeStyles({
  page: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    // Rows keep their full height, because the page scrolls instead.
    gridAutoRows: "max-content",
    alignContent: "start",
    gap: "20px",
    flex: "1",
    minHeight: "0",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`,
    padding: "28px 40px 48px",
    boxSizing: "border-box",
    [PHONE]: { padding: "20px 16px 32px" }
  },
  // Nothing in it can be used while it loads or saves, so there would be no way to scroll it with the keyboard.
  still: { overflowY: "hidden" },
  top: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px 32px",
    // As high as the title with its line, so that nothing moves while the pictures are saved.
    minHeight: "58px"
  },
  words: { display: "grid", gap: "2px" },
  title: { margin: "0" },
  scope: { color: tokens.colorNeutralForeground2 },
  actions: { display: "flex", alignItems: "center", gap: "8px", [PHONE]: { flex: "1 1 100%", minWidth: "0" } },
  search: { width: "260px", [PHONE]: { width: "auto", minWidth: "0", flex: "1 1 0" } },
  saving: { display: "grid", gap: "12px", flex: "1" },
  // The pictures stay in sight, but nobody can change anything about them now.
  resting: { opacity: 0.5 },
  loadingWords: { display: "grid", gap: "8px", width: "200px" },
  loadingButton: { width: "140px" }
})
