import { makeStyles } from "@fluentui/react-components"

export const usePictureNameStyles = makeStyles({
  // Keeps a name of several lines away from the lines of the table. The picture is higher than a short one.
  name: { paddingTop: "8px", paddingBottom: "8px" },
  root: { display: "flex", alignItems: "center", gap: "16px", minWidth: "0", overflowWrap: "anywhere" }
})
