import { makeStyles, tokens } from "@fluentui/react-components"

const line = `1px solid ${tokens.colorNeutralStroke3}`

export const useInspectorStyles = makeStyles({
  tabs: {
    position: "sticky",
    top: "0",
    zIndex: 2,
    // Always gives it a layer of its own. Browsers otherwise do that only sometimes, and then draw the round ends of the
    // line under a tab a little differently.
    willChange: "transform",
    padding: "6px 10px 0",
    background: tokens.colorNeutralBackground1,
    borderBottom: line
  },
  visual: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "28px", padding: "16px 20px 24px" },
  panel: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "12px", padding: "16px 20px 20px" },
  heading: { display: "block", margin: "0" },
  // Moves to the next line as a whole, so that an ID only breaks when it is longer than a line.
  storyId: { display: "inline-block", maxWidth: "100%", overflowWrap: "anywhere" },
  accordion: { margin: "0 -12px" }
})
