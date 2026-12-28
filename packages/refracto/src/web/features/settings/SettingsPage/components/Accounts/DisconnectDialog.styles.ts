import { makeStyles, tokens } from "@fluentui/react-components"

export const useDisconnectDialogStyles = makeStyles({
  surface: { maxWidth: "600px" },
  picture: { marginBottom: tokens.spacingVerticalXXL },
  content: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "24px", paddingBottom: "20px" }
})
