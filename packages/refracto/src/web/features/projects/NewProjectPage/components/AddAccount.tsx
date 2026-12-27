import { Button } from "@fluentui/react-components"
import {
  BranchRequest20Regular,
  Checkmark20Regular,
  FolderOpen20Regular,
  Open20Regular,
  ShieldLock48Regular
} from "@fluentui/react-icons"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { useAddAccountStyles } from "./AddAccount.styles.ts"

export interface AddAccountProps {
  url: string
}

const FACTS = [
  { icon: <FolderOpen20Regular />, text: "Reads the code, to find your Storybooks" },
  { icon: <BranchRequest20Regular />, text: "Reads pull requests and their runs" },
  { icon: <Checkmark20Regular />, text: "Saves approved pictures in the pull request" }
]

/** No account lets Refracto in yet, so GitHub asks which repositories it may see. */
export function AddAccount({ url }: AddAccountProps) {
  const classes = useAddAccountStyles()

  return (
    <Placeholder
      icon={<ShieldLock48Regular />}
      title="Choose repositories on GitHub"
      actions={
        <Button as="a" appearance="primary" icon={<Open20Regular />} href={url} target="_blank" rel="noreferrer">
          Continue on GitHub
        </Button>
      }
    >
      <ul className={classes.facts}>
        {FACTS.map(({ icon, text }) => (
          <li key={text} className={classes.fact}>
            {icon}
            {text}
          </li>
        ))}
      </ul>
    </Placeholder>
  )
}
