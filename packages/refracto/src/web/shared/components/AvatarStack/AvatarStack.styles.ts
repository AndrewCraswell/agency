import { makeStyles, tokens } from "@fluentui/react-components"

export const useAvatarStackStyles = makeStyles({
  stack: { flex: "none" },
  mark: { right: "-5px", bottom: "-4px", boxShadow: `0 0 0 1.5px ${tokens.colorNeutralBackground1}` },
  // The sign has a ring of its own, so the letters keep their round shape.
  marked: { maskImage: "none" }
})
