import { makeStyles, tokens } from "@fluentui/react-components"

export const useDecidedComponentStyles = makeStyles({
  section: {
    padding: "4px 0",
    ":not(:first-child)": { borderTop: `1px solid ${tokens.colorNeutralStroke3}` }
  },
  heading: { display: "flex", alignItems: "center", gap: "8px", minHeight: "60px" },
  toggle: {
    justifyContent: "start",
    gap: "10px",
    flex: "1",
    minWidth: "0",
    maxWidth: "none",
    height: "52px",
    padding: "0 8px",
    fontWeight: tokens.fontWeightRegular,
    textAlign: "start"
  },
  words: { display: "flex", alignItems: "center", gap: "10px", flex: "1", minWidth: "0" },
  count: { flex: "1" },
  pictures: { display: "flex", alignItems: "center", gap: "6px" },
  stories: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "10px",
    padding: "4px 8px 16px"
  },
  more: { justifySelf: "start", marginLeft: "-8px" }
})
