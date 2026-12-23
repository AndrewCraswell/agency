import { makeStyles } from "@fluentui/react-components"

export const useNotCapturedStoriesStyles = makeStyles({
  root: { width: "100%" },
  panel: { display: "grid", gap: "16px", paddingBottom: "12px" },
  components: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(min(240px, 100%), 1fr))",
    gap: "16px 24px",
    margin: "0",
    padding: "0",
    listStyleType: "none"
  },
  component: { display: "grid", alignContent: "start", gap: "2px", overflowWrap: "anywhere" }
})
