import { makeStyles } from "@fluentui/react-components"

export const useOptionStyles = makeStyles({
  /** Lets a dropdown get narrower than it usually is. */
  dropdown: { minWidth: "0" },
  option: { display: "flex", alignItems: "center", gap: "10px" }
})
