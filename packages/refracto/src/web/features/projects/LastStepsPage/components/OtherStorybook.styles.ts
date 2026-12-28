import { makeStyles, tokens } from "@fluentui/react-components"

export const useOtherStorybookStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  footer: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px", padding: "20px" },
  words: { display: "grid", gap: "4px", overflowWrap: "anywhere" },
  name: { margin: "0" },
  text: { color: tokens.colorNeutralForeground2 }
})
