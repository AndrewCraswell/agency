import { makeStyles, tokens } from "@fluentui/react-components"

export const useCommandFieldStyles = makeStyles({
  field: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "3px 4px 3px 16px",
    background: tokens.colorNeutralBackground1
  },
  command: { minWidth: "0", overflowWrap: "anywhere", fontFamily: tokens.fontFamilyMonospace }
})
