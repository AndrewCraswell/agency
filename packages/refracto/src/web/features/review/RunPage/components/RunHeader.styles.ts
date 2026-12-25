import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useRunHeaderStyles = makeStyles({
  // The name is a button, whose words line up with those below it.
  name: { display: "flex", alignItems: "center", gap: "8px", minWidth: "0", marginLeft: "-8px" },
  facts: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: "0",
    height: "20px",
    marginTop: "2px",
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300
  },
  author: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  age: { flex: "none", marginRight: "12px", whiteSpace: "nowrap" },
  people: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flex: "none",
    [PHONE]: { flex: "1", justifyContent: "end" }
  },
  // As high as the lines that they stand for, so that nothing moves when those arrive.
  loadingName: { display: "flex", alignItems: "center", height: "32px" },
  nameLine: { width: "240px" },
  loadingFacts: { display: "flex", alignItems: "center", height: "20px", marginTop: "2px" },
  factsLine: { width: "180px" }
})
