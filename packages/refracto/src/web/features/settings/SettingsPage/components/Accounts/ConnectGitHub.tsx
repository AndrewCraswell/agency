import { Button } from "@fluentui/react-components"
import { connectUrl } from "../../../../../shared/api/signInApi.ts"
import { BeamBanner } from "../../../../../shared/components/BeamBanner/BeamBanner.tsx"
import { GitHubLogo } from "../../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { samples } from "../../../../../shared/components/PictureFan/samples.ts"
import { ACCOUNTS_PAGE } from "./connectPage.ts"

const PICTURES = [samples.card, samples.menu, samples.list, samples.carousel, samples.calendar]

/** For someone who can only look until they connect an account. */
export function ConnectGitHub() {
  return (
    <BeamBanner
      title="Approve with your GitHub account"
      action={
        <Button as="a" size="large" icon={<GitHubLogo />} href={connectUrl(ACCOUNTS_PAGE)}>
          Connect GitHub
        </Button>
      }
      pictures={PICTURES}
    >
      Every approval is saved in the pull request, under your&nbsp;name.
    </BeamBanner>
  )
}
