import { uniq } from "es-toolkit"
import { plural } from "../../../../../../plural.ts"
import type { ReviewSettings } from "../../../../../../review/model.ts"
import { useUpdateReviewSettingsMutation } from "../../../../../shared/api/reviewApi.ts"
import { AvatarStack } from "../../../../../shared/components/AvatarStack/AvatarStack.tsx"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { PictureChoices } from "../PictureChoices.tsx"
import { useApprovalSettingsStyles } from "./ApprovalSettings.styles.ts"

export interface ApprovalSettingsProps {
  settings: ReviewSettings
}

const COUNTS = [1, 2, 3]

const approvers = ["Kat Larsson", "Mona Kane", "Daisy Phillips"].map((name) => ({
  id: name,
  name,
  email: null,
  mark: "approved" as const
}))

export function ApprovalSettings({ settings: { neededApprovals } }: ApprovalSettingsProps) {
  const classes = useApprovalSettingsStyles()
  const save = useSave()
  const [updateSettings] = useUpdateReviewSettingsMutation()
  // The project can need more people than most do, and that has to stay one of the choices.
  const counts = uniq([...COUNTS, neededApprovals]).toSorted((a, b) => a - b)

  return (
    <Section title="Approvals before a merge">
      <PictureChoices
        label="Approvals before a merge"
        value={String(neededApprovals)}
        choices={counts.map((count) => ({
          value: String(count),
          label: plural(count, "person", "people"),
          picture: (
            <span className={classes.table}>
              <AvatarStack people={approvers.slice(0, count)} count={count} size={32} />
            </span>
          )
        }))}
        pictureHeight={92}
        className={classes.choices}
        onChange={(count) =>
          void save("The change wasn’t saved", () => updateSettings({ neededApprovals: Number(count) }).unwrap())
        }
      />
    </Section>
  )
}
