import { makeStyles, tokens } from "@fluentui/react-components"

const line = `1px solid ${tokens.colorNeutralStroke3}`

export const useMessageListStyles = makeStyles({
  list: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "18px",
    margin: "0",
    padding: "0",
    listStyleType: "none"
  },
  folded: {
    width: "100%",
    maxWidth: "none",
    height: "44px",
    justifyContent: "space-between",
    padding: "0 8px 0 4px",
    borderTop: line,
    borderBottom: line,
    borderRadius: "0"
  },
  foldedText: { display: "flex", alignItems: "center", gap: "10px", flex: "1" }
})
