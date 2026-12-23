import { makeStyles, tokens } from "@fluentui/react-components"

export const useMemberCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  pictures: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    height: "108px",
    padding: "0 20px",
    overflow: "hidden"
  },
  picture: {
    minWidth: "0",
    height: "auto",
    padding: "0",
    border: "0",
    borderRadius: tokens.borderRadiusMedium,
    boxShadow: tokens.shadow4
  },
  person: { display: "flex", alignItems: "center", gap: "14px", padding: "16px 20px 20px" },
  words: { display: "grid", flex: "1" },
  name: { margin: "0" }
})
