import { makeStyles, tokens } from "@fluentui/react-components"

export const useNewOrganizationPageStyles = makeStyles({
  form: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "24px" },
  choices: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "8px" },
  buttons: { display: "flex", flexWrap: "wrap", gap: "12px" },
  account: { color: tokens.colorNeutralForeground2, overflowWrap: "anywhere" },
  accountLink: { fontSize: "inherit" }
})
