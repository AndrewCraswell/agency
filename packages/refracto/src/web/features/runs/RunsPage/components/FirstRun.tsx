import { Button } from "@fluentui/react-components"
import { PictureFan } from "../../../../shared/components/PictureFan/PictureFan.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { StartRunDialog } from "./StartRunDialog.tsx"

const SETUP_GUIDE = "https://github.com/AndrewCraswell/agency/tree/main/packages/refracto#readme"

export function FirstRun() {
  return (
    <Placeholder
      picture={<PictureFan names={["dialog", "buttons", "card"]} />}
      title="Start your first run"
      actions={
        <>
          <StartRunDialog runs={[]} isPrimary />
          <Button as="a" href={SETUP_GUIDE} target="_blank" rel="noreferrer">
            Read the setup guide
          </Button>
        </>
      }
    >
      Refracto takes a picture of every story. After that, each pull request shows you only what moved.
    </Placeholder>
  )
}
