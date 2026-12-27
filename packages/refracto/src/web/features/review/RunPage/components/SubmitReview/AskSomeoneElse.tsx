import {
  AvatarGroup,
  AvatarGroupItem,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Persona
} from "@fluentui/react-components"
import { Link20Regular, PeopleLock24Regular } from "@fluentui/react-icons"
import { useGetApproversQuery } from "../../../../../shared/api/reviewApi.ts"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { inSentence } from "../../../../../shared/format.ts"
import { useAge } from "../../../../../shared/hooks/useAge.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { useAskSomeoneElseStyles } from "./AskSomeoneElse.styles.ts"

export interface AskSomeoneElseProps {
  /** Why this person can't approve. */
  message: string
  onClose: () => void
}

/** For someone who can look at a project but not review it. Nothing that they do here would change that. */
export function AskSomeoneElse({ message, onClose }: AskSomeoneElseProps) {
  const classes = useAskSomeoneElseStyles()
  const notify = useNotify()
  const save = useSave()
  const ageOf = useAge()
  const { data: approvers = [] } = useGetApproversQuery()

  async function handleCopy() {
    if (await save("The link wasn’t copied", () => navigator.clipboard.writeText(location.href))) {
      notify({ title: "Link copied" })
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <div aria-hidden className={classes.picture}>
          {approvers.length > 0 ? (
            <AvatarGroup layout="stack" size={72}>
              {approvers.map(({ person }) => (
                <AvatarGroupItem key={person.id} name={person.name} color="colorful" />
              ))}
            </AvatarGroup>
          ) : (
            <PeopleLock24Regular style={{ width: 56, height: 56 }} />
          )}
        </div>
        <DialogBody>
          <DialogTitle>Ask someone who can approve</DialogTitle>
          <DialogContent className={classes.content}>
            {message}
            {approvers.length > 0 && (
              <ul className={classes.people}>
                {approvers.map(({ person, approvedAt }) => (
                  <li key={person.id} className={classes.person}>
                    <Persona
                      name={person.name}
                      secondaryText={person.email}
                      size="large"
                      avatar={{ color: "colorful", "aria-hidden": true }}
                    />
                    {approvedAt && <Quiet isSmall>Approved here {inSentence(ageOf(approvedAt))}</Quiet>}
                  </li>
                ))}
              </ul>
            )}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button className={classes.button}>Close</Button>
            </DialogTrigger>
            <Button appearance="primary" icon={<Link20Regular />} className={classes.button} onClick={handleCopy}>
              Copy link to this change
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
