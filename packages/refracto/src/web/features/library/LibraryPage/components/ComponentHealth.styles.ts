import { makeStyles } from "@fluentui/react-components"

export const useComponentHealthStyles = makeStyles({
  root: { display: "flex", alignItems: "center", gap: "8px" },
  // Above a link that covers the row, so that people can point at it.
  icon: { position: "relative", zIndex: "1", display: "flex" }
})
