import { makeStyles, tokens, typographyStyles } from "@fluentui/react-components"

export const useKeysStyles = makeStyles({
  keys: { display: "inline-flex", alignItems: "center", gap: "4px", whiteSpace: "nowrap" },
  key: {
    ...typographyStyles.caption1,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    borderBottomWidth: "2px",
    borderRadius: tokens.borderRadiusMedium,
    minWidth: "24px",
    padding: "1px 6px",
    boxSizing: "border-box",
    textAlign: "center"
  }
})
