import { makeStyles, tokens } from "@fluentui/react-components"

export const usePictureCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  footer: { display: "flex", justifyContent: "space-between", padding: "12px 16px" },
  words: { display: "grid", minWidth: "0", overflowWrap: "anywhere" },
  title: { color: tokens.colorNeutralForeground2 }
})
