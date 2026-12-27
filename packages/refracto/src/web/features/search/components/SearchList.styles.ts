import { makeStyles, tokens } from "@fluentui/react-components"

export const useSearchListStyles = makeStyles({
  list: {
    width: "100%",
    minWidth: "0",
    minHeight: "0",
    boxSizing: "border-box",
    padding: "8px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`,
    ":empty": { display: "none" }
  },
  // Its label already tells it from the group above.
  group: { marginBottom: "8px", ":not(:last-child)::after": { display: "none" } },
  // Five beside each other where there is enough space.
  tiles: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))" }
})
