import { makeStyles } from "@fluentui/react-components"

export const useRunFactStyles = makeStyles({
  root: { display: "flex", gap: "4px", minWidth: "0", overflowWrap: "anywhere" },
  // As high as the first line of the words. An icon has no line height of its own.
  icon: { flex: "none", width: "16px", height: "1lh", lineHeight: "inherit" }
})
