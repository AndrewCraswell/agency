import { makeStyles } from "@fluentui/react-components"

export const useQuietStyles = makeStyles({
  truncated: { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }
})
