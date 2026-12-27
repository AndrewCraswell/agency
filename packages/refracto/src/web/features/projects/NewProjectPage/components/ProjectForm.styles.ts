import { makeStyles } from "@fluentui/react-components"

export const useProjectFormStyles = makeStyles({
  form: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px" },
  folder: { justifySelf: "start" }
})
