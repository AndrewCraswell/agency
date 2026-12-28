import { BeamBanner } from "../BeamBanner/BeamBanner.tsx"
import { NewProjectButton } from "../NewProjectButton/NewProjectButton.tsx"
import { samples } from "../PictureFan/samples.ts"

const PICTURES = [samples.dialog, samples.card, samples.dropdown, samples.buttons, samples.tabs]

/** The one thing to do in an organization without any projects. */
export function FirstProject() {
  return (
    <BeamBanner title="Start with your Storybook" action={<NewProjectButton size="large" />} pictures={PICTURES}>
      Refracto takes a picture of every story. After that, each pull request shows you only what moved.
    </BeamBanner>
  )
}
