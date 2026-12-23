import { makeStyles, tokens } from "@fluentui/react-components"

export const usePageStyles = makeStyles({
  page: {
    flex: "1",
    minHeight: "0",
    display: "flex",
    flexDirection: "column",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  }
})
