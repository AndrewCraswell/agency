import type { Meta, StoryObj } from "@storybook/react-vite"
import {
  BUILDING_STORYBOOK,
  PULL_REQUEST,
  takingPictures,
  WAITING_FOR_GITHUB
} from "../../../../../demo/demoFirstRun.ts"
import type { FirstRun, FirstRunProblem } from "../../../../review/model.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { FirstRunPage } from "./FirstRunPage.tsx"

const REPOSITORY = "https://github.com/contoso/air"

const meta = {
  title: "Pages/First run",
  component: FirstRunPage,
  parameters: { url: "/projects/setup/checkin/first-run" }
} satisfies Meta<typeof FirstRunPage>

export default meta

type Story = StoryObj<typeof meta>

const showing = (run: FirstRun): Story => ({ parameters: { source: () => ({ loadFirstRun: async () => run }) } })

const withProblem = (problem: FirstRunProblem, run: FirstRun = BUILDING_STORYBOOK) => showing({ ...run, problem })

export const WaitingForThePullRequest: Story = {}

export const WaitingForTheRun: Story = showing({ ...WAITING_FOR_GITHUB, pullRequest: PULL_REQUEST })

export const BuildingStorybook: Story = showing(BUILDING_STORYBOOK)

export const TakingPictures: Story = showing(takingPictures(214))

/** What the server can tell so far. */
export const TakingPicturesWithoutProgress: Story = showing({
  ...BUILDING_STORYBOOK,
  step: "pictures",
  pullRequest: null
})

export const StorybookDidNotBuild: Story = withProblem({
  kind: "storybookFailed",
  afterSeconds: 21,
  logUrl: `${REPOSITORY}/actions/runs/1`,
  fix: {
    packageName: "@contoso/tokens",
    line: "before-build: pnpm --filter @contoso/tokens build",
    editUrl: `${REPOSITORY}/edit/add-refracto/.github/workflows/refracto.yml`
  },
  log: [
    { text: "$ pnpm build-storybook", isError: false },
    { text: "info => Cleaning outputDir: storybook-static", isError: false },
    { text: "info => Building manager..", isError: false },
    { text: "info => Building preview..", isError: false },
    { text: "vite building for production...", isError: false },
    { text: "✓ 412 modules transformed.", isError: false },
    { text: "✗ Build failed in 6.21s", isError: true },
    { text: '[vite]: Rollup failed to resolve import "@contoso/tokens/dist/tokens.css"', isError: true },
    { text: '  from "apps/check-in/.storybook/preview.tsx".', isError: true },
    { text: "ELIFECYCLE  Command failed with exit code 1.", isError: false }
  ]
})

export const Stopped: Story = withProblem({ kind: "stopped" }, { ...takingPictures(214), progress: null })

/** What the server can tell so far about a run that stopped. */
export const StoppedWithoutPullRequest: Story = withProblem(
  { kind: "stopped" },
  { ...BUILDING_STORYBOOK, step: "pictures", pullRequest: null }
)

export const NothingRan: Story = withProblem({ kind: "actionsOff", settingsUrl: `${REPOSITORY}/settings/actions` })

export const WrongFolder: Story = withProblem({ kind: "wrongFolder", foundIn: "apps/kiosk" })

export const NoStories: Story = withProblem(
  { kind: "noStories", file: ".storybook/main.ts", fileUrl: `${REPOSITORY}/blob/main/.storybook/main.ts` },
  { ...takingPictures(0), step: "stories" }
)

export const NoAccessToTheRepository: Story = withProblem({
  kind: "noAccess",
  settingsUrl: "https://github.com/organizations/contoso/settings/installations"
})

export const TurnedAwayByOwnService: Story = withProblem({ kind: "serviceRefused", address: "capture.contoso.com" })

export const WaitingForAMachine: Story = withProblem({ kind: "queued", minutesLeft: 2 })

export const NoNews: Story = withProblem({ kind: "silent", minutes: 10, runUrl: `${REPOSITORY}/actions/runs/1` })

/** The page asks again on its own, and the second answer never comes. */
export const LostTouch: Story = {
  parameters: {
    source: () => {
      let isFirst = true

      return {
        async loadFirstRun() {
          if (!isFirst) {
            return failsToAnswer()
          }

          isFirst = false

          return takingPictures(214)
        }
      }
    }
  },
  play: async ({ canvas }) => {
    await canvas.findByText("214 of 318", { exact: false })
    globalThis.dispatchEvent(new Event("visibilitychange"))
    await canvas.findByRole("button", { name: "Try again" })
  }
}

export const Loading: Story = { parameters: { source: () => ({ loadFirstRun: neverAnswers }) } }

export const Failed: Story = { parameters: { source: () => ({ loadFirstRun: failsToAnswer }) } }
