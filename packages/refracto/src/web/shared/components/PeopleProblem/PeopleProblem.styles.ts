import { makeStyles, tokens } from "@fluentui/react-components"

export const usePeopleProblemStyles = makeStyles({
  // Nothing here can be chosen yet, so it shouldn't look like the next choice.
  busy: { "::after": { display: "none" } },
  problem: { display: "grid" },
  title: { color: tokens.colorPaletteRedForeground1 }
})
