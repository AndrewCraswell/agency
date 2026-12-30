import type {
  AccessibilityOverview,
  Change,
  Conversation,
  NotCaptured,
  RunSummary,
  Shot,
  Verdict
} from "../../review/model.ts"
import type { ReviewSource } from "../../review/source.ts"

/** One that waits in the demo. */
export const CLOSED_RUN = "1042"

const COPIES = 5
const LONG_ERROR_LINES = 120

const NOT_CAPTURED: NotCaptured = {
  since: "7de85d5",
  components: [
    { id: "accordion", name: "Accordion", stories: ["Closed", "Open", "One at a time"] },
    { id: "calendar", name: "Calendar", stories: ["This month", "Week numbers"] },
    {
      id: "navigationbar",
      name: "Navigation bar",
      stories: ["Collapsed", "Expanded", "With a very long account name"]
    },
    { id: "toast", name: "Toast", stories: ["Success"] }
  ]
}

export type SourceChange = (demo: ReviewSource) => Partial<ReviewSource>

/** Never answers, so that a page stays in its loading state. */
export function neverAnswers(): Promise<never> {
  return new Promise(() => undefined)
}

export async function failsToAnswer(): Promise<never> {
  throw new Error("Refracto isn’t answering.")
}

/** Adds copies of the reviews that wait for this person, for someone who comes back from a long holiday. */
export const withManyWaiting: SourceChange = (demo) => ({
  async listRuns() {
    const [runs, { me }] = await Promise.all([demo.listRuns(), demo.loadProject()])

    const waiting = runs.filter(
      ({ outcome, reviewers }) =>
        outcome === "review" && reviewers.some(({ person, state }) => person.id === me.id && state === "waiting")
    )

    const copies = Array.from({ length: COPIES }, (_, index) =>
      waiting.map((run) => ({ ...run, id: `${run.id}-${index + 1}` }))
    )

    return [...runs, ...copies.flat()]
  }
})

const LONG_TITLES = [
  "fix(components): keep focus inside dialogs, menus, and popovers when someone closes the one on top",
  "feat(components): move every overlay to the new focus rules, and remove the old ones",
  "feat(tokens): use the brighter brand blue in buttons, links, and ratings"
]

const LONG_BRANCH = "user/mona/keep-focus-inside-dialogs-menus-and-popovers-when-the-top-one-closes"

/** Pull requests whose titles say everything, as many teams write them. The branch of one is as long. */
export const withLongTitles: SourceChange = (demo) => ({
  listRuns: async () =>
    (await demo.listRuns()).map((run, index) => ({
      ...run,
      title: LONG_TITLES[index % LONG_TITLES.length]!,
      branch: index % LONG_TITLES.length === 0 ? LONG_BRANCH : run.branch
    }))
})

const LONG_NAMES = new Map([
  ["Contoso design system", "@contoso/web-platform-design-system-react-components-and-patterns"],
  ["Contoso forms", "@contoso/web-platform-design-system-forms-and-validation-messages"],
  ["Contoso charts", "@contoso/web-platform-design-system-charts-for-financial-reports"],
  ["Contoso Air booking", "Contoso Air booking, seat selection, and check-in for web and mobile"],
  ["Contoso checkout", "@contoso/checkout-and-payment-forms-for-storefronts-and-kiosk-apps"],
  ["Design systems", "Design systems, accessibility, and shared components for every product"]
])

const withLongName = <Named extends { name: string | null }>(named: Named): Named => ({
  ...named,
  name: LONG_NAMES.get(named.name ?? "") ?? named.name
})

/** Projects and a team with names as long as those of real packages. Some start with the same words, and some stay short. */
export const withLongNames: SourceChange = (demo) => ({
  async loadProject() {
    return withLongName(await demo.loadProject())
  },
  async loadProjectDetails() {
    const { organization, ...details } = await demo.loadProjectDetails()

    return { ...withLongName(details), organization: { ...organization, teams: organization.teams.map(withLongName) } }
  },
  listProjects: async (text) =>
    (await demo.listProjects(text)).map((organization) => ({
      ...organization,
      teams: organization.teams.map((team) => ({ ...withLongName(team), projects: team.projects.map(withLongName) }))
    })),
  async loadTeamProjects(id) {
    const team = await demo.loadTeamProjects(id)

    return team && { ...withLongName(team), projects: team.projects.map(withLongName) }
  },
  async listOrganizationTeams() {
    const answer = await demo.listOrganizationTeams()

    return { ...answer, teams: answer.teams.map(withLongName) }
  },
  async loadSearchable() {
    const { projects, teams, ...others } = await demo.loadSearchable()

    return {
      ...others,
      projects: projects.map((found) => ({
        ...found,
        project: withLongName(found.project),
        teams: found.teams.map(withLongName)
      })),
      teams: teams.map(withLongName)
    }
  }
})

/** Someone merged or closed the pull request of a run before anyone answered it. */
export const withClosedPullRequest: SourceChange = (demo) => {
  const close = <Run extends RunSummary>(run: Run): Run => (run.id === CLOSED_RUN ? { ...run, outcome: "closed" } : run)

  return {
    listRuns: async () => (await demo.listRuns()).map(close),
    async loadRun(id) {
      const run = await demo.loadRun(id)

      return run && close(run)
    }
  }
}

/** Leaves out the stories that a change can't affect. */
export const withStoriesNotCaptured: SourceChange = (demo) => ({
  async loadRun(id) {
    const run = await demo.loadRun(id)

    return run && { ...run, notCaptured: NOT_CAPTURED }
  }
})

/** The run has its results, and its Storybook is still on the way. */
export const withUploadingStorybook: SourceChange = (demo) => ({
  async loadRun(id) {
    const run = await demo.loadRun(id)

    return run && { ...run, storybook: { state: "uploading" } }
  }
})

/** Takes away the approved picture of the primary button, and lets the vertical tabs crash. */
export const withBlockedStories: SourceChange = (demo) => ({
  async loadRun(id) {
    const run = await demo.loadRun(id)

    return run && { ...run, changes: run.changes.map(blockStory) }
  }
})

function blockStory(change: Change): Change {
  switch (change.id) {
    case "button--primary":
      return {
        ...change,
        shots: change.shots.map((shot) => ({
          ...shot,
          isUncompared: true,
          before: null,
          isBeforeMissing: true,
          percent: null,
          areas: [],
          styles: null
        }))
      }
    case "tabs--vertical":
      return {
        ...change,
        failure: {
          label: "Didn’t render",
          title: "The story didn’t render",
          details:
            "TypeError: Cannot read properties of undefined (reading 'tabs')\n    at Tabs (src/components/Tabs.tsx:18:24)"
        },
        shots: change.shots.map((shot) => ({
          ...shot,
          after: null,
          percent: null,
          areas: [],
          styles: null,
          hasFailed: true,
          test: null,
          passedRules: null
        }))
      }
    default:
      return change
  }
}

/** Adds a dialog to every run whose test already fails on the main branch. */
export const withKnownFailure: SourceChange = (demo) => ({
  async loadRun(id) {
    const [run, other] = await Promise.all([demo.loadRun(id), demo.loadRun("1042")])
    const failed = other?.changes.filter((change) => change.id === "dialog--default") ?? []

    const known = failed.map((change) => ({
      ...change,
      issues: [],
      failsOnMain: true,
      needsDecision: false,
      shots: change.shots.map((shot) => ({ ...shot, toDecide: null, verdict: null }))
    }))

    return run && { ...run, changes: [...run.changes, ...known] }
  }
})

/** Submits a review for every run that waits for one. */
export const withNothingWaiting: SourceChange = (demo) => ({
  listRuns: async () =>
    (await demo.listRuns()).map((run) => (run.outcome === "review" ? { ...run, outcome: "approved" as const } : run))
})

/** Replaces one change in every run. */
export function withChange(id: string, edit: (change: Change) => Partial<Change>): SourceChange {
  return (demo) => ({
    async loadRun(runId) {
      const run = await demo.loadRun(runId)

      return (
        run && {
          ...run,
          changes: run.changes.map((change) => (change.id === id ? { ...change, ...edit(change) } : change))
        }
      )
    }
  })
}

/** Gives a failed test an error that is longer than any window, such as one that lists the whole page. */
export function withLongTestError(demo: ReviewSource): Partial<ReviewSource> {
  const page = Array.from({ length: LONG_ERROR_LINES }, (_, index) => `    <li>Row ${index + 1}</li>`).join("\n")

  return withChange("dialog--default", ({ shots }) => ({
    shots: shots.map((shot) => ({
      ...shot,
      test: shot.test?.message
        ? {
            ...shot.test,
            message: { ...shot.test.message, details: `Unable to find “Success”\n\n<ul>\n${page}\n</ul>` }
          }
        : shot.test
    }))
  }))(demo)
}

/** Replaces part of what the accessibility page shows. */
export function withAccessibility(
  edit: (overview: AccessibilityOverview) => Partial<AccessibilityOverview>
): SourceChange {
  return (demo) => ({
    async loadAccessibility() {
      const overview = await demo.loadAccessibility()

      return { ...overview, ...edit(overview) }
    }
  })
}

/** Has checked the main branch in one week so far. */
export const withOneWeek = withAccessibility(({ openByWeek }) => ({ openByWeek: openByWeek.slice(-1) }))

/** Changes one conversation of every run that has it. */
export function withConversation(
  id: string,
  change: (conversation: Conversation) => Partial<Conversation>
): SourceChange {
  return (demo) => ({
    listConversations: async (runId) =>
      (await demo.listConversations(runId)).map((conversation) =>
        conversation.id === id ? { ...conversation, ...change(conversation) } : conversation
      )
  })
}

/** Everything that people write or choose fails to arrive. */
export const withNothingSaved: SourceChange = () => ({
  startConversation: failsToAnswer,
  updateConversation: failsToAnswer,
  addMessage: failsToAnswer,
  updateMessage: failsToAnswer,
  setReviewers: failsToAnswer,
  removeReviewers: failsToAnswer
})

/** Decides about every screenshot of a story that needs it. */
export function decide(change: Change, verdictOf: (shot: Shot) => Verdict): Change {
  return {
    ...change,
    shots: change.shots.map((shot) => (shot.toDecide === null ? shot : { ...shot, verdict: verdictOf(shot) }))
  }
}

/** This person approved the run already, and others didn't. */
export const withApproval: SourceChange = (demo) => ({
  async loadRun(id) {
    const [run, { me }] = await Promise.all([demo.loadRun(id), demo.loadProject()])

    return (
      run && {
        ...run,
        canChangeReview: true,
        changes: run.changes.map((change) => decide(change, () => "approved")),
        reviewers: run.reviewers.map((reviewer) =>
          reviewer.person.id === me.id
            ? { ...reviewer, state: "approved" as const, answeredAt: run.startedAt }
            : reviewer
        )
      }
    )
  }
})

/** This person read every notification. */
export const withNothingUnread: SourceChange = (demo) => ({
  async listNotices(after) {
    const { notices, next } = await demo.listNotices(after)

    return { notices: notices.map((notice) => ({ ...notice, isUnread: false })), next }
  },
  countUnreadNotices: async () => 0
})

/** The newest comment is gone, and people still heard about it. */
export const withDeletedComment: SourceChange = (demo) => ({
  async listNotices(after) {
    const { notices, next } = await demo.listNotices(after)

    return { notices: notices.map((notice, index) => (index === 0 ? { ...notice, text: null } : notice)), next }
  }
})

const LONG_COMMENTS = [
  "The buttons fit next to each other on my phone now, but the longer German labels still wrap to a second line. Can we put the main button on top there, @Ada Kowalski? It would also match what the booking team does in its own dialogs.",
  "Every size gets the same corners now, and the small one keeps its padding. I also checked it next to the inputs."
]

const LONG_TITLES_OF_RUNS = [
  "Keep focus inside dialogs and menus when someone closes the one on top",
  "Use the brighter brand blue in all buttons, links, and star ratings"
]

/** Titles and comments as long as many teams write them. */
export const withLongNotices: SourceChange = (demo) => ({
  async listNotices(after) {
    const { notices, next } = await demo.listNotices(after)

    return {
      notices: notices.map((notice, index) => {
        const texts = notice.kind === "review" ? LONG_TITLES_OF_RUNS : LONG_COMMENTS

        return { ...notice, text: texts[index % texts.length]! }
      }),
      next
    }
  }
})

/** Captures its stories in more modes than most projects do. */
export const withManyModes: SourceChange = (demo) => ({
  async loadProject() {
    const project = await demo.loadProject()

    const copies = [1, 2].flatMap((step) =>
      project.modes.map((mode) => ({
        ...mode,
        id: `${mode.id}-${step}`,
        name: `${mode.name} ${step + 1}`,
        width: mode.width + step * 40
      }))
    )

    return { ...project, modes: [...project.modes, ...copies] }
  }
})

/** The first notifications load, and the older ones do something else. */
export const withoutOlderNotices =
  (loadOlder: () => Promise<never>): SourceChange =>
  (demo) => ({ listNotices: (after) => (after === null ? demo.listNotices(null) : loadOlder()) })
