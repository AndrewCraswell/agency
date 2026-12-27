import { makeStyles, tokens } from "@fluentui/react-components"

export const useStorybookChoicesStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "8px" },
  search: { maxWidth: "none" },
  // Leaves room for the line around the chosen card.
  scroller: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gridAutoRows: "max-content",
    gap: "8px",
    maxHeight: "420px",
    margin: "-2px",
    padding: "2px",
    overflowY: "auto",
    scrollbarWidth: "thin"
  },
  choices: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "8px" },
  taken: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    boxSizing: "border-box",
    minHeight: "70px",
    padding: "0 8px 0 16px",
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusLarge,
    background: tokens.colorNeutralBackground2
  },
  open: { flex: "none" }
})
