import { makeStyles, tokens } from "@fluentui/react-components"

export const useSearchSkeletonStyles = makeStyles({
  rows: { display: "grid", padding: "12px 8px" },
  row: { display: "flex", alignItems: "center", gap: "12px", height: "58px", padding: "0 6px" },
  picture: { width: "60px", height: "46px", flex: "none", borderRadius: tokens.borderRadiusMedium },
  words: { display: "grid", gap: "10px", flex: "1" }
})
