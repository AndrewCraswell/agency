import { makeStyles, tokens } from "@fluentui/react-components"

export const usePictureListStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    flex: "1",
    minWidth: "0",
    minHeight: "0"
  },
  search: { padding: "16px 12px 8px 16px" },
  searchBox: { width: "100%" },
  list: {
    flex: "1",
    padding: "0 6px 16px 10px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  end: { paddingTop: "12px" },
  footer: { padding: "16px", borderTop: `1px solid ${tokens.colorNeutralStroke3}` },
  empty: { display: "block", padding: "10px" },
  group: { paddingTop: "12px" },
  heading: {
    display: "block",
    margin: "0",
    padding: "4px 10px 6px",
    color: tokens.colorNeutralForeground2
  }
})
