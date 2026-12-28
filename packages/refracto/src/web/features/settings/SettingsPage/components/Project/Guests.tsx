import { Button, Skeleton, SkeletonItem } from "@fluentui/react-components"
import { useDisclosure } from "@mantine/hooks"
import { useState } from "react"
import type { ProjectDetails } from "../../../../../../review/model.ts"
import { describeError } from "../../../../../shared/api/describeError.ts"
import { useGetOrganizationPeopleQuery } from "../../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../../shared/components/LoadError/LoadError.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { GuestRow } from "./GuestRow.tsx"
import { useGuestsStyles } from "./Guests.styles.ts"
import { InviteGuestDialog } from "./InviteGuestDialog.tsx"

export interface GuestsProps {
  project: ProjectDetails
}

const MOST_SHOWN = 5

/** The people from outside the organization who can open only this project. */
export function Guests({ project }: GuestsProps) {
  const classes = useGuestsStyles()
  const [showsAll, setShowsAll] = useState(false)
  const [isInviting, inviting] = useDisclosure()
  const { data: organization, error, isFetching, refetch } = useGetOrganizationPeopleQuery()

  if (!organization) {
    const problem = error ? describeError(error) : null

    return (
      <div className={classes.card}>
        <SettingRows>
          <SettingRow title="Guests" note={problem?.isNotImplemented ? problem.message : "They see only this project"}>
            {null}
          </SettingRow>
          {!problem && (
            <Skeleton aria-label="Loading guests" className={classes.row}>
              <SkeletonItem size={40} className={classes.loadingPicture} />
              <div className={classes.loadingWords}>
                <SkeletonItem size={16} className={classes.loadingName} />
                <SkeletonItem size={12} className={classes.loadingNote} />
              </div>
            </Skeleton>
          )}
          {problem && !problem.isNotImplemented && (
            <LoadError isSmall subject="The guests" error={error} isRetrying={isFetching} onRetry={refetch} />
          )}
        </SettingRows>
      </div>
    )
  }

  const { canChange } = organization
  const guests = organization.people.filter(({ guestOf }) => guestOf?.id === project.id)
  const shown = showsAll ? guests : guests.slice(0, MOST_SHOWN)
  const hiddenCount = guests.length - shown.length

  if (guests.length === 0 && !canChange) {
    return null
  }

  return (
    <div className={classes.card}>
      <SettingRows>
        <SettingRow title="Guests" note="They see only this project">
          {canChange && <Button onClick={inviting.open}>Invite guest</Button>}
        </SettingRow>
        {guests.length > 0 && (
          <ul aria-label="Guests" className={classes.list}>
            {shown.map((guest) => (
              <GuestRow key={guest.id} organization={organization.organization} guest={guest} canChange={canChange} />
            ))}
          </ul>
        )}
        {hiddenCount > 0 && (
          <div>
            <Button className={classes.more} onClick={() => setShowsAll(true)}>
              Show {hiddenCount} more
            </Button>
          </div>
        )}
      </SettingRows>
      {isInviting && <InviteGuestDialog project={project} organization={organization} onClose={inviting.close} />}
    </div>
  )
}
