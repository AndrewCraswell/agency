import { makeStyles, tokens } from "@fluentui/react-components"

/** The name needs the whole width here, so the number of files goes below it. */
const NARROWEST = "@media (max-width: 380px)"

const card = {
  boxSizing: "border-box",
  width: "100%",
  minHeight: "70px",
  border: `1px solid ${tokens.colorNeutralStroke1}`,
  borderRadius: tokens.borderRadiusLarge
} as const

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
  choice: {
    ...card,
    alignItems: "center",
    paddingLeft: "8px",
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  chosen: {
    border: `1px solid ${tokens.colorCompoundBrandStroke}`,
    boxShadow: `0 0 0 1px ${tokens.colorCompoundBrandStroke}`
  },
  taken: {
    ...card,
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "0 8px 0 16px",
    background: tokens.colorNeutralBackground2
  },
  label: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    alignItems: "center",
    columnGap: "12px",
    flex: "1",
    minWidth: "0",
    padding: "8px 8px 8px 0",
    color: tokens.colorNeutralForeground1
  },
  labelSlot: { flex: "1", minWidth: "0", alignSelf: "stretch", display: "flex", alignItems: "center" },
  words: { display: "grid", minWidth: "0" },
  storyFiles: { [NARROWEST]: { gridColumn: "2" } },
  open: { flex: "none" }
})
