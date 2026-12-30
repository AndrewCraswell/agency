import { makeStyles, tokens } from "@fluentui/react-components"

const line = `1px solid ${tokens.colorNeutralStroke3}`

export const useConversationPanelStyles = makeStyles({
  heading: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    minHeight: "32px",
    padding: "14px 12px 12px 20px"
  },
  headingWithBack: { padding: "12px 12px 12px 10px" },
  title: { minWidth: "0", margin: "0", overflowWrap: "anywhere" },
  messages: {
    flex: "1",
    padding: "16px 20px 20px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  line: { borderTop: line },
  reply: { padding: "12px 16px 16px" }
})
