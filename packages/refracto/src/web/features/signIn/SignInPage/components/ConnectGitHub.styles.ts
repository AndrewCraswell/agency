import { makeStyles, tokens } from "@fluentui/react-components"

export const useConnectGitHubStyles = makeStyles({
  card: { width: "100%", maxWidth: "480px", boxSizing: "border-box", padding: "32px", boxShadow: tokens.shadow64 },
  picture: { background: "transparent" }
})
