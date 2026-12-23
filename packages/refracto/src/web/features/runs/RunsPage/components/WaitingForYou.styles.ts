import { makeStyles, tokens } from "@fluentui/react-components"

export const useWaitingForYouStyles = makeStyles({
  done: {
    flexDirection: "row",
    alignItems: "center",
    gap: "16px",
    padding: "24px",
    borderRadius: tokens.borderRadius2XLarge
  },
  words: { display: "grid" },
  rest: { marginTop: "16px" }
})
