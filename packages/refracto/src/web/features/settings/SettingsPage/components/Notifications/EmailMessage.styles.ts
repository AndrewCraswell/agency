import { makeStyles, tokens } from "@fluentui/react-components"

export const useEmailMessageStyles = makeStyles({
  content: { display: "grid", gap: "18px", padding: "20px" },
  subject: { display: "grid", gap: "2px" },
  message: { display: "grid", gridTemplateColumns: "32px minmax(0, 1fr)", gap: "12px" },
  words: { display: "grid", "& [data-mention]": { fontWeight: tokens.fontWeightSemibold } },
  action: { justifySelf: "start" }
})
