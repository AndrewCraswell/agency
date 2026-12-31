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

/** What teams call things outside of a demo. Some of them start with the same words. */
const LONG_NAMES = new Map([
  ["Contoso design system", "@contoso/web-platform-design-system-react-components-and-patterns"],
  ["Contoso forms", "@contoso/web-platform-design-system-forms-and-validation-messages"],
  ["Contoso charts", "@contoso/web-platform-design-system-charts-for-financial-reports"],
  ["Contoso Air booking", "Contoso Air booking, seat selection, and check-in for web and mobile"],
  ["Contoso checkout", "@contoso/checkout-and-payment-forms-for-storefronts-and-kiosk-apps"],
  ["Design systems", "Design systems, accessibility, and shared components for every product"],
  ["contoso/web-ui", "contoso/web-platform-design-system-react-components-and-patterns"],
  ["contoso/booking-api", "contoso/web-platform-design-system-forms-and-validation-messages"],
  ["Refresh dialog and buttons", "feat(components): refresh dialogs and buttons with the new spacing and focus rings"],
  ["Keep focus inside overlays", "fix(components): keep focus inside dialogs, menus, and popovers until they close"],
  ["Larger control text", "feat(tokens): use larger text in buttons, inputs, tabs, and every other control"],
  ["Darker body text", "fix(tokens): make body text darker, so that people can read it on tinted backgrounds"],
  ["Rounder buttons", "feat(button): round the corners of every button to match the new brand shapes"],
  ["user/lydia/dialog-buttons", "user/lydia/refresh-dialogs-and-buttons-with-the-new-spacing-and-focus-rings"],
  ["user/daisy/body-text", "user/daisy/darker-body-text-that-people-can-read-on-tinted-backgrounds"],
  ["Button", "Primary action button with an icon, a badge, and a loading state"],
  ["Card", "Destination card with a photo, a price, and a button to save it for later"],
  ["Dialog", "Confirmation dialog with a form, validation messages, and two steps"],
  ["Rating", "Star rating with half steps, a number of reviews, and a tooltip"],
  ["Table", "Data table with sorting, selection, inline editing, and row actions"],
  ["primary", "with a very long label that wraps onto a second line in a narrow window"],
  ["with a count", "with a count of more than a thousand reviews in right-to-left languages"],
  ["Text is too faint", "Text is too faint against its background in tables, drawers, and ratings"],
  ["Control has no name", "Sliders and dropdowns have no name that a screen reader can read out loud"]
])

/** Never the kind of a component or the color of something, which could be the same word. */
const NAMING_KEYS = new Set(["branch", "name", "path", "repository", "runTitle", "story", "subtitle", "title"])

function rename<Named>(value: Named): Named {
  return JSON.parse(JSON.stringify(value), (key, text) =>
    NAMING_KEYS.has(key) ? (LONG_NAMES.get(text) ?? text) : text
  )
}

/** Projects, teams, repositories, runs, components, and stories with names as long as real ones. Some stay short. */
export const withLongNames: SourceChange = (demo) => ({
  loadProject: async () => rename(await demo.loadProject()),
  loadProjectDetails: async () => rename(await demo.loadProjectDetails()),
  listProjects: async (text) => rename(await demo.listProjects(text)),
  loadTeamProjects: async (id) => rename(await demo.loadTeamProjects(id)),
  listOrganizationTeams: async () => rename(await demo.listOrganizationTeams()),
  listRepositories: async (accountId) => rename(await demo.listRepositories(accountId)),
  findStorybooks: async (repository) => {
    const [ownName = repository] = [...LONG_NAMES].find(([, name]) => name === repository) ?? []

    return demo.findStorybooks(ownName)
  },
  listRuns: async () => rename(await demo.listRuns()),
  loadRun: async (id) => rename(await demo.loadRun(id)),
  findRuns: async (search) => rename(await demo.findRuns(search)),
  findBranches: async (text) => rename(await demo.findBranches(text)),
  listComponents: async () => rename(await demo.listComponents()),
  loadComponent: async (id) => rename(await demo.loadComponent(id)),
  loadAccessibility: async () => rename(await demo.loadAccessibility()),
  async loadSearchable() {
    const { findStoryPicture, ...found } = await demo.loadSearchable()

    return { ...rename(found), findStoryPicture }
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

/** One large component still waiting, another approved, and a final component on its own page. */
export const withLongReview: SourceChange = (demo) => ({
  async loadRun(id) {
    const run = await demo.loadRun(id)
    const menu = run?.changes.find((change) => change.id === "menu--focus")

    if (!run || !menu) {
      return run
    }

    const issue = (await demo.loadRun("1042"))!.changes.find((change) => change.id === "button--form")!.issues[0]!

    const pending = Array.from({ length: 100 }, (_, index) => ({
      ...menu,
      id: `menu--${index + 1}`,
      subtitle: `Item ${index + 1}`
    }))

    const approved = pending.map((story) =>
      decide({ ...story, id: `saved-${story.id}`, title: "Saved menu" }, () => "approved")
    )

    const last = decide({ ...menu, id: "toolbar--focus", title: "Toolbar" }, () => "approved")

    const blocked = {
      ...menu,
      issues: [issue],
      shots: menu.shots.map((shot) => ({ ...shot, isChanged: false, toDecide: "issues" as const }))
    }

    return {
      ...run,
      changes: [blocked, ...pending, ...approved, last],
      counts: { changed: 202, open: 101, approved: 101, rejected: 0 }
    }
  }
})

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
