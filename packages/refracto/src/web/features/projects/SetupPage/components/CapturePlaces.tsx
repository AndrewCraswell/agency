import { RadioGroup, Subtitle1, Subtitle2 } from "@fluentui/react-components"
import { Cloud24Regular, Flash24Regular } from "@fluentui/react-icons"
import { useGetProjectUsageQuery } from "../../../../shared/api/reviewApi.ts"
import { ChoiceCard } from "../../../../shared/components/ChoiceCard/ChoiceCard.tsx"
import { ChoiceIcon } from "../../../../shared/components/ChoiceCard/ChoiceIcon.tsx"
import { GitHubLogo } from "../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { comparePrices, guessUsage } from "../prices/estimatePrices.ts"
import { formatDollarRange } from "../prices/formatPrices.ts"
import { useSetupPageStyles } from "../SetupPage.styles.ts"
import { CAPTURE_PLACES, useSetupChoice } from "../useSetupChoice.ts"
import { useCapturePlacesStyles } from "./CapturePlaces.styles.ts"
import { Estimate } from "./Estimate.tsx"
import { OwnCloud } from "./OwnCloud.tsx"

export interface CapturePlacesProps {
  projectId: string
}

/**
 * Where the pictures can be taken. Only Refracto's own machines have a price here, because it is the only one that can be
 * calculated from a price list. For the others, the card says who sends the bill.
 */
export function CapturePlaces({ projectId }: CapturePlacesProps) {
  const pageClasses = useSetupPageStyles()
  const classes = useCapturePlacesStyles()
  const { place, changedUsage, choosePlace } = useSetupChoice()
  const { currentData: known, isError, isLoading } = useGetProjectUsageQuery(projectId)
  const guess = known ? guessUsage(known) : { runs: null, stories: null, sizes: 1, changed: 5 }
  const runs = changedUsage.runs ?? guess.runs
  const stories = changedUsage.stories ?? guess.stories
  const sizes = changedUsage.sizes ?? guess.sizes
  const changed = changedUsage.changed ?? guess.changed
  const usage = runs && stories ? { runs, stories, sizes, changed } : null
  const comparison = usage && comparePrices(usage)

  return (
    <section aria-label="Take pictures on" className={pageClasses.column}>
      <Subtitle1 as="h2" className={pageClasses.columnTitle}>
        Take pictures on
      </Subtitle1>
      <RadioGroup
        aria-label="Take pictures on"
        className={classes.choices}
        value={place}
        onChange={(_, { value }) => void choosePlace(CAPTURE_PLACES.find((entry) => entry === value) ?? "refracto")}
      >
        <ChoiceCard
          value="refracto"
          isChosen={place === "refracto"}
          icon={
            <ChoiceIcon>
              <Flash24Regular />
            </ChoiceIcon>
          }
          title="Refracto’s machines"
          text="Takes about 30 seconds"
          end={
            comparison && (
              <span className={classes.price}>
                <Subtitle2 wrap={false}>
                  {formatDollarRange(comparison.usual.refracto.price, comparison.all.refracto.price)}
                </Subtitle2>
                <Quiet isSmall>a month</Quiet>
              </span>
            )
          }
        />
        <ChoiceCard
          value="github"
          isChosen={place === "github"}
          icon={
            <ChoiceIcon>
              <GitHubLogo size={24} />
            </ChoiceIcon>
          }
          title="GitHub’s machines"
          text={`Takes a few minutes, ${known?.isPublic ? "free for public code" : "on your GitHub bill"}`}
        />
        <ChoiceCard
          value="own"
          isChosen={place === "own"}
          icon={
            <ChoiceIcon>
              <Cloud24Regular />
            </ChoiceIcon>
          }
          title="Your own cloud"
          text="On your Azure, Cloudflare, or AWS bill"
        />
      </RadioGroup>
      {place === "own" && <OwnCloud />}
      <Estimate known={known ?? null} usage={usage} isLoading={isLoading} hasFailed={isError} />
    </section>
  )
}
