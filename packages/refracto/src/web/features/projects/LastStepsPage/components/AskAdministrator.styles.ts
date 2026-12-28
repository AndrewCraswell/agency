import { makeStyles, tokens } from "@fluentui/react-components"

export const useAskAdministratorStyles = makeStyles({
  surface: { maxWidth: "520px" },
  content: { display: "grid", gap: "12px", paddingBottom: "8px" },
  text: {
    margin: "0",
    padding: "16px",
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    overflowWrap: "anywhere"
  }
})
