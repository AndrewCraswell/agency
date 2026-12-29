import { makeStyles } from "@fluentui/react-components"

export const useNoticesSkeletonStyles = makeStyles({
  root: { display: "grid", gap: "24px", padding: "12px 16px 24px" },
  row: { display: "flex", gap: "12px" },
  words: { display: "grid", gap: "8px", flex: "1", paddingTop: "2px" }
})
