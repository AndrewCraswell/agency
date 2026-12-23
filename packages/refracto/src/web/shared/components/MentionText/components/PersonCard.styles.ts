import { makeStyles, tokens } from "@fluentui/react-components"
import { PLAIN_TINT } from "../../../surfaces.ts"

export const usePersonCardStyles = makeStyles({
  cover: { height: "52px", background: PLAIN_TINT },
  body: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "16px",
    marginTop: "-28px",
    padding: "0 20px 20px"
  },
  who: { display: "grid", gap: "10px" },
  picture: {
    display: "flex",
    width: "max-content",
    borderRadius: "50%",
    boxShadow: `0 0 0 4px ${tokens.colorNeutralBackground1}`
  },
  words: { display: "grid" },
  name: { margin: "0" },
  answer: { display: "flex", alignItems: "center", gap: "8px" },
  owned: { display: "grid", gap: "8px" },
  pictures: { display: "flex", gap: "6px" },
  ask: { justifySelf: "start", whiteSpace: "nowrap" }
})
