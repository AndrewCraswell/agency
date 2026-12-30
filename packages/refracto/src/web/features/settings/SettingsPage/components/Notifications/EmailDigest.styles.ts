import { makeStyles, tokens } from "@fluentui/react-components"

export const useEmailDigestStyles = makeStyles({
  content: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "18px", padding: "0 20px 20px" },
  row: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    minHeight: "72px",
    "& + &": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` }
  },
  words: { display: "grid", flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  action: { justifySelf: "start" }
})
