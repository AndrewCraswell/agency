import { makeStyles } from "@fluentui/react-components"

/** Here the search has too little space beside everything else. */
const NARROW = "@media (max-width: 720px)"

export const useTopBarStyles = makeStyles({
  bar: {
    // What the search finds lies over the page.
    position: "relative",
    zIndex: 1,
    display: "grid",
    gridTemplateColumns: "minmax(180px, 1fr) minmax(200px, 480px) minmax(180px, 1fr)",
    alignItems: "center",
    gap: "16px",
    height: "56px",
    padding: "0 20px 0 28px",
    flex: "none",
    [NARROW]: { gridTemplateColumns: "auto minmax(0, 1fr) auto", padding: "0 12px" }
  },
  // What it finds needs more space than the box alone.
  searching: {
    gridTemplateColumns: "minmax(auto, 1fr) minmax(200px, 760px) minmax(auto, 1fr)",
    [NARROW]: { gridTemplateColumns: "minmax(0, 1fr)" }
  },
  aside: { [NARROW]: { display: "none" } },
  home: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    color: "inherit",
    textDecorationLine: "none",
    justifySelf: "start"
  },
  name: { [NARROW]: { display: "none" } },
  end: { display: "flex", alignItems: "center", gap: "4px", justifySelf: "end" }
})
