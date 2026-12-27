import { Field, Input, Link, Radio, RadioGroup } from "@fluentui/react-components"
import { useDebouncedValue } from "@mantine/hooks"
import { remainingFeatures } from "../../../../../review/notImplemented.ts"
import { useCheckCaptureServiceQuery } from "../../../../shared/api/reviewApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { EXAMPLE_ADDRESS, isWebAddress } from "../SetupPage.utils.ts"
import { CLOUDS, useSetupChoice } from "../useSetupChoice.ts"
import { useOwnCloudStyles } from "./OwnCloud.styles.ts"

const NAMES = { azure: "Azure", cloudflare: "Cloudflare", aws: "AWS" }
const MISSING = { azure: remainingFeatures.captureOnAzure, cloudflare: null, aws: remainingFeatures.captureOnAws }
const GUIDE = "https://github.com/AndrewCraswell/agency/tree/main/packages/refracto-cloudflare#readme"
const TYPING_MS = 400

/** Which cloud someone's machines are in, and where they answer. */
export function OwnCloud() {
  const classes = useOwnCloudStyles()
  const { cloud, address, chooseCloud, setAddress } = useSetupChoice()
  const missing = MISSING[cloud]
  const answer = useAnswer(address)

  return (
    <div className={classes.root}>
      <RadioGroup
        aria-label="Your cloud"
        value={cloud}
        onChange={(_, { value }) => void chooseCloud(CLOUDS.find((entry) => entry === value) ?? "cloudflare")}
      >
        {CLOUDS.map((entry) => (
          <Radio key={entry} value={entry} label={NAMES[entry]} />
        ))}
      </RadioGroup>
      {missing ? (
        <InlineMessage intent="info">{missing}</InlineMessage>
      ) : (
        <>
          <Field label="Address of your capture service" {...answer}>
            <Input
              type="url"
              value={address}
              placeholder={EXAMPLE_ADDRESS}
              onChange={(_, { value }) => void setAddress(value)}
            />
          </Field>
          <Link href={GUIDE} target="_blank" rel="noreferrer" className={classes.guide}>
            Set up a capture service on {NAMES[cloud]}
          </Link>
        </>
      )}
    </div>
  )
}

/** Tries the address as soon as someone stops typing. */
function useAnswer(address: string) {
  const [settled] = useDebouncedValue(address, TYPING_MS)
  const isValid = isWebAddress(settled)
  const { currentData, isFetching } = useCheckCaptureServiceQuery(settled, { skip: !isValid })

  if (!settled) {
    return {}
  }

  if (!isValid) {
    return { validationState: "error", validationMessage: "Start the address with https://" } as const
  }

  if (isFetching || !currentData) {
    return {}
  }

  return currentData.answers
    ? ({ validationState: "success", validationMessage: "Your capture service answered" } as const)
    : ({ validationState: "warning", validationMessage: "Nothing answered at this address" } as const)
}
