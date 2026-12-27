import { makeStyles } from "@fluentui/react-components"

export const useOwnCloudStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px", paddingTop: "8px" },
  guide: { justifySelf: "start" }
})
