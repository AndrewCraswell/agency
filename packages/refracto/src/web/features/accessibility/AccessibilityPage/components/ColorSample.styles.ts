import { makeStyles } from "@fluentui/react-components"

export const useColorSampleStyles = makeStyles({
  root: { display: "flex", alignItems: "center", gap: "12px", padding: "10px 18px 10px 16px" },
  words: { display: "grid" },
  label: { fontVariantNumeric: "tabular-nums" }
})
