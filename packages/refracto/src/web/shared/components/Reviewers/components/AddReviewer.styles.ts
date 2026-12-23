import { makeStyles, tokens } from "@fluentui/react-components"

export const useAddReviewerStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 116px", gap: "8px" },
  name: { width: "100%", minWidth: "0" },
  input: { width: "100%", minWidth: "0" },
  listbox: { width: "294px" },
  kind: { minWidth: "0" },
  // Nothing here can be chosen yet, so it shouldn't look like the next choice.
  busy: { "::after": { display: "none" } },
  problem: { display: "grid" },
  problemText: { color: tokens.colorPaletteRedForeground1 }
})
