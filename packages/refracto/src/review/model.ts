/*
 * What the review app shows. The review server builds these from saved runs, and the app never sees a run record. A field
 * that Refracto can't fill yet is null or empty, and docs/remaining-work.md says what it needs.
 */
import type { Checks } from "../checks.ts"
import type { PullRequestLink } from "../contracts/proposals.ts"
import type { ListedRepository, RepositoryAccount } from "../contracts/repositoryList.ts"
import type { Box } from "../contracts/runRecord.ts"
import type { FoundStorybook } from "./findStorybooks.ts"
import type { RefusalReason } from "./reviewRefused.ts"
import type { Block, ReviewGroupId } from "./storyGroups.ts"

export type { Box, ListedRepository }

export interface Picture {
  url: string
  /** A small copy, for lists. Only wide pictures have one. */
  previewUrl?: string
  /** Size in CSS pixels. */
  width: number
  height: number
  /** How many image pixels there are for each CSS pixel. */
  scale: number
  /** The page color the picture was taken on. */
  background: string
  /** The part to show, when the rest of the picture is an empty page. */
  content?: Box
  /** Where the elements were that the story ignores. The picture is without them. */
  ignored?: readonly Box[]
  /**
   * The size of the page, when an ignored element made it larger than the picture. The picture's last row and column go on
   * up to there.
   */
  page?: Readonly<Record<"height" | "width", number>>
}

export interface Person {
  id: string
  name: string
  email: string | null
}

/** Someone who can be mentioned or asked for a review, with what helps people see whether they are the right one. */
export interface Someone extends Person {
  job: string | null
  /** The part of the organization they work in. */
  group: string | null
  /** The names of the components they own, or null when nobody has said. */
  owns: readonly string[] | null
  /** False when they can't open this project yet, so a mention wouldn't reach them. */
  canOpenProject: boolean
}

export interface SomeoneDetails extends Someone {
  components: readonly ComponentReference[]
}

/** Several people who can be mentioned at once. */
export interface PeopleGroup {
  id: string
  name: string
  memberCount: number
}

export interface PeopleGroupDetails extends PeopleGroup {
  /** The first few. */
  members: readonly Person[]
}

export interface PeopleSearch {
  people: readonly Someone[]
  groups: readonly PeopleGroup[]
  /** How many people fit, with those that the list leaves out. */
  count: number
}

/** One of the ways that the project captures its stories, such as "Dark Mobile". */
export interface Mode {
  /** The mode, as named in the config. */
  id: string
  /** The same name, written for people. */
  name: string
  width: number
  height: number
  storyCount: number
}

export type ScreenSize = Pick<Mode, "height" | "width">

export interface ProjectMode extends Mode {
  /** A story in this mode. It is the same one for every mode that has it. */
  picture: Picture | null
}

/** What a project's runs let pass, and what they will once a pull request is merged. */
export interface ProjectChecks {
  /** What runs use now, from the main branch. */
  settings: Checks
  /** Null on your own computer. */
  repository: string | null
  /** The open pull request that changes them. */
  proposal: { settings: Checks; pullRequest: PullRequestLink } | null
  /** Why this person can't change them, or null when they can. */
  refusal: string | null
}

/** Where a run's Storybook opens, or why it can't. On your own computer, a newer run replaces the Storybook of older ones. */
export type RunStorybook = { state: "ready"; url: string } | { state: "missing" | "replaced" | "uploading" }

export interface Project {
  name: string
  /** The person who is reviewing. */
  me: Person
  storyCount: number
  screenshotCount: number
  componentCount: number
  modes: readonly ProjectMode[]
  /** The project's folder on the computer that runs the review server. */
  folder: string
  /** Where the modes are defined, relative to the folder. Null when the project uses the defaults. */
  configFile: string | null
  /** The run that the library and the accessibility page show, or null before the first one. */
  mainRunId: string | null
  /** The Storybook of that run. */
  storybook: RunStorybook
}

/** Where a project's reviews go, and whether the person who is looking can send one. */
export interface ReviewAccess {
  /** Null on your own computer. */
  repository: { name: string; url: string } | null
  /** The Storybook's folder in the repository. Null when it is at the top, and on your own computer. */
  folder: string | null
  /** Null for someone who can review, and while nobody can tell. */
  refusal: { reason: RefusalReason; message: string } | null
  /** The service that has the repository isn't answering, so nobody can tell. */
  isUnknown?: boolean
}

/** What people see of a project before they open it. */
export interface ProjectSummary {
  id: string
  name: string
  /** Such as `contoso/web-ui`. Null on your own computer. */
  repository: string | null
  /** The Storybook's folder in the repository. Null when it is at the top. */
  folder: string | null
  /** The clearest one first. Empty before the first run. */
  pictures: readonly Picture[]
  /** Null before the first run. */
  storyCount: number | null
  /** The newest run that has results. Null before the first one. */
  newestRun: Pick<RunSummary, "outcome" | "startedAt"> | null
  /** The runs that need a review, and when the newest of them started. Null when there are none. */
  waiting: { count: number; startedAt: string } | null
  /** Whether it is the one that the rest of the app shows. */
  isOpen: boolean
  /** Whether it waits for the workflow that starts its runs. Left out by a server that can't set up projects yet. */
  isSettingUp?: boolean
}

/** A team and its projects. Only what the person who is looking can open is here, and counts. */
export interface TeamProjects {
  id: string
  /** Null for everything that is in no team. */
  name: string | null
  /** Its position among the organization's teams, which gives it its color. */
  position: number
  /** Whether the person who is looking is in it. */
  isMine: boolean
  /** The first few. */
  people: readonly Pick<Person, "id" | "name">[]
  repositoryCount: number
  /** While someone searches, only those that match. */
  projectCount: number
  /** The first few, unless it is about one team. What needs someone comes first. */
  projects: readonly ProjectSummary[]
}

/** One team with every project. */
export interface TeamDetails extends TeamProjects {
  /** Whether the person who is looking can add a project. */
  canCreate: boolean
}

export interface OrganizationProjects {
  id: string
  /** Null on your own computer. */
  name: string | null
  /** Whether the person who is looking can add a project. */
  canCreate: boolean
  /**
   * The teams of the person who is looking come first, and what is in no team comes last. A team that has every project
   * anyway isn't here. While someone searches, a team without a match has no projects.
   */
  teams: readonly TeamProjects[]
  /** Everything, in an organization without teams. Otherwise, the teams have all of it. */
  projects: readonly ProjectSummary[]
}

/** What someone needs to connect a project to its repository. */
export interface ProjectSetup {
  id: string
  name: string
  repository: string
  repositoryUrl: string
  /** Empty for the top of the repository. */
  folder: string
  mainBranch: string
  /** Where the workflow sends its runs. */
  dashboardUrl: string
  /** The workflow file on the main branch. Null when it isn't there yet. */
  workflowFile: string | null
  /** The open one that adds the workflow, if Refracto opened it. */
  pullRequest: PullRequestLink | null
  /** Whether the person may add a branch to the repository. */
  canPush: boolean
}

/** What Refracto writes into the workflow. */
export interface WorkflowChoice {
  /** Null omits the input and uses the dashboard's farm. An explicit choice is "github", "refracto" or an HTTPS farm URL. */
  captureOn: string | null
}

/** Whether the pull request is open, or who stands in the way. */
export type SetupPullRequest =
  | { kind: "opened"; pullRequest: PullRequestLink }
  /** Refracto needs a permission. An admin can give it at this address, which is null when nobody knows it. */
  | { kind: "notAllowed"; settingsUrl: string | null }
  /** The repository's rules are against a new branch. */
  | { kind: "branchRefused" }

/** A branch that a run can start for, with its newest commit. */
export interface Branch {
  name: string
  isMain: boolean
  title: string
  author: Person | null
  committedAt: string
}

/** Whether a run started again, or who stands in the way. */
export type RunAgainResult =
  | { kind: "started"; runId: string }
  /** The same as for a pull request. */
  | Extract<SetupPullRequest, { kind: "notAllowed" }>

export type StartRunResult =
  | RunAgainResult
  /** Nobody can start the workflow by hand yet. A pull request that changes this can be open already. */
  | { kind: "needsTrigger"; pullRequest: PullRequestLink | null }
  /** The main branch has a newer workflow, which people can start by hand. */
  | { kind: "outdatedBranch"; mainBranch: string }

/** What is left once a project has its first pictures. Null stands for what nobody knows, or what hasn't happened yet. */
export interface LastSteps {
  /** When the first pictures were approved, and by whom. */
  approval: { by: string | null; isMe: boolean; at: string | null } | null
  repository: string
  repositoryUrl: string
  /** Empty for the top of the repository. */
  folder: string
  mainBranch: string
  /** The branch with the first pictures. */
  branch: string
  pullRequest: { title: string; number: number; url: string } | null
  merge: { by: string; at: string } | null
  /** What the project's address ends with, such as `/projects/shop`. The workflow names it. */
  address: string
  /** The workflow file on the main branch. */
  workflowFile: string | null
  hasRunOnMain: boolean
  /** The names of the checks that a change needs to get into the main branch. */
  requiredChecks: readonly string[]
  /** Whether the person can require one. */
  canRequireChecks: boolean
  audience: ProjectAudience
}

/** Who can open a project. */
export interface ProjectAudience {
  organization: string
  isOpenToEveryone: boolean
  /** Everyone with an email address there can join the organization, such as `contoso.com`. */
  domain: string | null
}

/** What happens until a new project has its first pictures, in this order. */
export type FirstRunStep = "pullRequest" | "storybook" | "stories" | "pictures"

/** How far a new project is on the way to its first pictures. Null stands for what nobody knows, or not yet. */
export interface FirstRun {
  /** What happens now. Null once the pictures are there. */
  step: FirstRunStep | null
  /** The run that has the pictures. */
  runId: string | null
  /** The one that adds the workflow. */
  pullRequest: PullRequestLink | null
  buildSeconds: number | null
  componentCount: number | null
  progress: CaptureProgress | null
  storybookUrl: string | null
  /** Why it doesn't go on, or why it takes longer. */
  problem: FirstRunProblem | null
}

/** A line for the workflow that lets Storybook build. */
export interface BuildFix {
  /** The package that has to be built before. */
  packageName: string
  line: string
  /** Where someone edits the workflow in the pull request. */
  editUrl: string
}

export type FirstRunProblem =
  | { kind: "storybookFailed"; afterSeconds: number; log: RunFailure["log"]; logUrl: string; fix: BuildFix | null }
  | { kind: "stopped" }
  | { kind: "actionsOff"; settingsUrl: string }
  /** `foundIn` is the folder that has a Storybook in the pull request. */
  | { kind: "wrongFolder"; foundIn: string | null }
  | { kind: "noStories"; file: string; fileUrl: string }
  | { kind: "noAccess"; settingsUrl: string }
  | { kind: "serviceRefused"; address: string }
  | { kind: "queued"; minutesLeft: number | null }
  | { kind: "silent"; minutes: number; runUrl: string }

/** How much a project would capture. */
export interface ProjectUsage {
  /** Those to any branch in the last month, because not every service says which of them had a pull request. */
  pushes: number
  /** Null when only a build can count them. */
  storyFiles: number | null
  isPublic: boolean
}

/** An organization that someone can join by themselves, because their email address is one of its own. */
export interface OpenOrganization {
  id: string
  name: string
  peopleCount: number
}

/** What someone can do in an organization. Admins change its settings, and viewers can't approve. */
export type OrganizationRole = "admin" | "reviewer" | "viewer"

/** The record that shows who a domain belongs to. */
export interface DomainRecord {
  name: string
  value: string
}

export interface OrganizationDomain {
  /** Such as `contoso.com`. */
  name: string
  /** It is `notFound` once nobody looks for the record by themselves anymore. */
  state: "verified" | "waiting" | "notFound"
  /** When someone last looked for the record. */
  checkedAt: string | null
  /** Null once the domain is verified. */
  record: DomainRecord | null
  /** Whether another organization here has the same one, so that new people have to choose. */
  isShared: boolean
}

/** What holds for everyone in an organization. */
export interface OrganizationDetails {
  id: string
  name: string
  /** Everyone with an address at one that is verified can join by themselves. */
  domains: readonly OrganizationDomain[]
  /** What the people who join by themselves can do. Nobody becomes an admin that way. */
  newPeopleRole: Exclude<OrganizationRole, "admin">
  /** Whether the person who is looking can change any of it. */
  canChange: boolean
}

export type OrganizationChange = Partial<Pick<OrganizationDetails, "name" | "newPeopleRole">>

/** What a list of projects says about each. */
export interface ProjectChoice extends Pick<ProjectSummary, "folder" | "id" | "name" | "repository"> {
  /** The clearest one. Null before the first run. */
  picture: Picture | null
}

/** An organization's team, before someone opens it. */
export interface TeamSummary extends Pick<TeamProjects, "id" | "isMine" | "people" | "position"> {
  name: string
  peopleCount: number
  /** Null when it has every project, also those that come later. */
  projectCount: number | null
  /** From several of its projects, the clearest ones first. */
  pictures: readonly Picture[]
}

export interface OrganizationTeams {
  organization: string
  /** The teams of the person who is looking come first. */
  teams: readonly TeamSummary[]
  /** Whether the person who is looking can make teams. */
  canChange: boolean
}

/** Whether a project's runs wait for someone from the team. */
export type TeamApproval = "can" | "must"

export interface TeamProject extends ProjectChoice {
  approval: TeamApproval
  /** Without the team, only admins could open it. */
  isOnlyHere: boolean
}

/** One of an organization's teams: who is in it, and what they can open. */
export interface OrganizationTeamDetails extends Pick<TeamSummary, "id" | "isMine" | "name" | "position"> {
  organization: string
  people: readonly { person: Person; role: OrganizationRole }[]
  /** Also those that come later. */
  hasAllProjects: boolean
  projects: readonly TeamProject[]
  /** Whether the person who is looking can change any of it. Everyone can leave their own teams. */
  canChange: boolean
}

/** Something that is only named, such as a team or a project. */
export interface NamedPlace {
  id: string
  name: string
}

/** Someone in an organization, one of its guests, or someone who was invited and hasn't answered yet. */
export interface OrganizationPerson {
  id: string
  /** Null until they accept their invitation. */
  name: string | null
  email: string | null
  role: OrganizationRole
  teams: readonly NamedPlace[]
  /** The only project that a guest can open. Null for everyone else. */
  guestOf: NamedPlace | null
  /** When they accepted their invitation. Null before that, and where nobody knows it. */
  joinedAt: string | null
  /** When their invitation stops working. Null once they accepted it. */
  expiresAt: string | null
}

export interface OrganizationPeople {
  organization: string
  /** Those who haven't answered come first, and then the person who is looking. */
  people: readonly OrganizationPerson[]
  /** Whether the person who is looking can invite, change, and remove people. */
  canChange: boolean
}

/** Who can open the projects that only a deleted team had. */
export type OpensTo = "admins" | "everyone"

/** A link that someone from an organization sent. */
export type OrganizationInvitation =
  /** A guest only joins the project. It is null for everyone else. */
  | {
      state: "open"
      id: string
      organization: string
      project: string | null
      invitedBy: string
      role: OrganizationRole
    }
  /** It went to another address than the one that the person signed in with. */
  | { state: "forSomeoneElse"; organization: string; project: string | null }
  | { state: "expired" }

/** What someone without an organization can do next. */
export interface NewOrganizationOptions {
  /** Null for someone who came without one. */
  invitation: OrganizationInvitation | null
  organizations: readonly OpenOrganization[]
}

/** What someone can choose from for a new project. */
export interface NewProjectOptions {
  /** Every organization that the person is in. */
  organizations: readonly ProjectOrganization[]
  /** Whether Refracto may ask a service for this person's repositories. */
  isConnected: boolean
  /** Those that let Refracto in, and those that were asked to. */
  accounts: readonly CodeAccount[]
  /** Where someone lets Refracto into another account. */
  addAccountUrl: string
}

export interface OrganizationTeam {
  id: string
  name: string
  /** The person who is looking is in it. */
  isMine: boolean
}

export interface ProjectOrganization {
  id: string
  name: string
  canCreate: boolean
  teams: readonly OrganizationTeam[]
}

/** What a project is called, where it is, and who can open it. */
export interface ProjectDetails {
  id: string
  name: string
  repository: string
  isPrivate: boolean
  /** Empty for the top of the repository. */
  folder: string
  organization: Pick<ProjectOrganization, "name" | "teams">
  /** The teams that it belongs to. */
  teamIds: readonly string[]
  /** Whether everyone in the organization can open it, or only its teams. Admins always can. */
  isOpenToEveryone: boolean
  /** Whether the person who is looking can change any of it. */
  canChange: boolean
}

export type ProjectChange = Partial<Pick<ProjectDetails, "folder" | "isOpenToEveryone" | "name" | "teamIds">>

export interface CodeAccount extends RepositoryAccount {
  /** An owner of the account still has to let Refracto in. */
  isWaiting: boolean
}

export interface ProjectStorybook extends FoundStorybook {
  /** The project that already shows it, when it is one that the person can open. */
  project: ProjectSummary | null
}

export type Verdict = "approved" | "rejected"

/**
 * Nobody has to review a run anymore that is `replaced`, because a newer one of its branch has results, or `closed`, because its
 * pull request was merged or closed.
 */
export type RunOutcome =
  | "capturing"
  | "review"
  | "replaced"
  | "closed"
  | "unchanged"
  | "rejected"
  | "approved"
  | "failed"

export interface StyleChange {
  property: string
  from: string
  to: string
  /** The part of the component that changed, if it isn't the component itself. */
  part: string | null
}

/** A part of a story that has a name, such as "Close button", and where it is on the picture. */
export interface NamedPart {
  name: string
  box: Box
}

/** One comparison: a story in one mode, or one example of a change that many stories share. */
export interface Shot {
  id: string
  /** The story it shows, as Storybook names it. */
  storyId: string
  /** The story's file, relative to the project's folder. */
  file: string | null
  modeId: string
  modeName: string
  /** Null when the mode is gone from the settings. */
  modeSize: ScreenSize | null
  /** The component's name, when the shot is an example of a wider change. */
  example: string | null
  after: Picture | null
  before: Picture | null
  /** The pictures to compare, when they aren't the same: without the elements that the story ignores. */
  compared?: { after: Picture | null; before: Picture | null }
  /** Set when it has an approved picture that isn't on this computer, so that nobody takes it for a new story. */
  isBeforeMissing?: boolean
  /** It changed, and that approved picture is the one to compare it with. Nobody can approve what they can't compare. */
  isUncompared?: boolean
  /** It never had an approved picture, so the mark of a flaky story doesn't cover it. */
  isNew?: boolean
  /** The story no longer exists in this mode. */
  isRemoved?: boolean
  isChanged: boolean
  /**
   * What someone has to look at: its picture, or only the new accessibility issues in it. Null when it looks the same and
   * has no new issues, or when it fails the way it already does on the main branch.
   */
  toDecide: "picture" | "issues" | null
  verdict: Verdict | null
  /** Set when the run took over an earlier picture, because nothing that the story loads has changed since. */
  isFromEarlierRun?: boolean
  /** The story or its test failed in this mode, so a picture that was never compared isn't a finished one. */
  hasFailed: boolean
  /** How much of the picture changed, or null when there is nothing to compare with. */
  percent: number | null
  areas: readonly Box[]
  /** Null when Refracto didn't record any styles. */
  styles: readonly StyleChange[] | null
  /** Empty when Refracto didn't record where the story's parts are. */
  parts: readonly NamedPart[]
  /** The result of the story's interaction test, or null if it has none or never got to it. */
  test: TestResult | null
  /**
   * The accessibility rules that nothing in it breaks, with the number of elements each one looked at. The run says what
   * they are. Null when Refracto doesn't know, such as in an older run, and in a list of runs.
   */
  passedRules: Readonly<Record<string, number>> | null
  /** What turned its accessibility check off, as far as the run can tell. Null when it wasn't off. */
  checkOffBy: "story" | "unknown" | null
}

export type IssueLevel = "Critical" | "Serious" | "Moderate"

/** One accessibility problem in one story. */
/** Whether an issue is new in a mode, and if so, whether someone ignored it before this review, such as in the terminal. */
export type IssueState = "ignored" | "known" | "new"

export interface Issue {
  id: string
  number: number
  title: string
  rule: string
  level: IssueLevel
  /** The selectors of what breaks the rule. Null when the check itself failed. */
  element: string | null
  /** Null when the check itself failed. */
  standard: Standard | null
  /** A page about the rule. */
  helpUrl: string | null
  advice: string
  /** What it is in each of the story's shots that have it, by shot ID. It can be new in one and known in another. */
  states: Readonly<Record<string, IssueState>>
  /** Why someone ignored it, by the ID of each shot where the run has a reason. */
  reasons: Readonly<Record<string, string>>
  /** False when the story allows no issues, or the check itself failed. */
  canAccept: boolean
  /** Where it is on each of those shots, by shot ID. */
  boxes: Readonly<Record<string, readonly Box[]>>
}

/** The part of WCAG that an accessibility rule checks. */
export interface Standard {
  /** Such as "4.1.2". Null for a rule that is only good practice. */
  criterion: string | null
  /** "A", "AA", or "AAA". */
  level: string | null
}

/** What an accessibility rule makes sure of. */
export interface PassedRule extends Standard {
  title: string
}

export interface TestStep {
  label: string
  status: "passed" | "failed" | "skipped"
  durationMs: number | null
  /** How many steps it is inside of. */
  depth: number
}

/** A story's one interaction test, which is its play function. */
export interface TestResult {
  hasFailed: boolean
  message: { title: string; details: string } | null
  /** What Refracto wrote down while the test ran. Null when it only knows whether the test passed. */
  details: TestDetails | null
}

export interface TestDetails {
  /** The whole test, with the render before it. */
  durationMs: number
  /** How long the story took to render, or null when it's unknown. */
  renderMs: number | null
  /** In the order they ran. Two steps can have the same label. */
  steps: readonly TestStep[]
  /** How many steps passed before the first one here, when there were too many to keep. */
  leftOutCount: number
  /** What the failed check expected, and where it is. Null when the test passed or ran out of time. */
  failure: TestFailure | null
}

export interface TestFailure {
  /** The kind of error, such as "AssertionError". */
  error: string
  expected: string | null
  received: string | null
  /** Where the error comes from, the innermost place first. */
  stack: readonly string[]
  /** The story's file and the line in it. */
  file: string | null
  line: number | null
}

/** Why Refracto couldn't take a story's picture. A failed interaction test isn't one of these. */
export interface StoryFailure {
  /** A few words for a card, such as "Didn’t render". */
  label: string
  title: string
  details: string
}

/** A story in all its modes, each with a screenshot to decide on, or one change that many screenshots share. */
export interface Change {
  id: string
  /** The component's name, or what changed when many screenshots share it. */
  title: string
  /** The story's name, or the old and new value. */
  subtitle: string
  /** The component's group, which gives it its color. */
  kind: string
  status: "changed" | "new" | "removed"
  shots: readonly Shot[]
  /** How many screenshots share the change. Its shots are only examples of them. */
  size: number | null
  /** Set when many screenshots share the change, such as "14 components". */
  spread: string | null
  issues: readonly Issue[]
  /** False for a story that only fails the way it already does on the main branch, so that nobody has to look at it. */
  needsDecision: boolean
  /** The failure below is already on the main branch, so it doesn't hold back an approval. */
  failsOnMain: boolean
  /** Set when the story itself failed, before any test could. */
  failure: StoryFailure | null
  /** Set when the story is known to change on its own, so it doesn't hold up a review. */
  flaky: { evidence: string | null } | null
  /** Two pictures of it didn't match each other, in this run or in an earlier one with the same baseline. */
  isUnstable: boolean
  owner: Person | null
}

/** A person or a group whose name is in a message after an @. */
export interface Mention {
  id: string
  name: string
  /** Set for a group. */
  memberCount: number | null
}

export interface Reaction {
  emoji: string
  people: readonly Person[]
}

/** One thing someone said. */
export interface Message {
  id: string
  author: Person
  createdAt: string
  text: string
  mentions: readonly Mention[]
  pictures: readonly Picture[]
  reactions: readonly Reaction[]
  isEdited: boolean
  /** Its author deleted it after someone had answered, so its place stays and its text is empty. */
  isDeleted: boolean
  /** The person who is looking hasn't seen it yet. */
  isNew: boolean
  /** The people it mentions got it by email. Only its author sees that. */
  isEmailed: boolean
}

/** Where a conversation is pinned: a spot on one picture, which can be the corner of a whole area. */
export interface CommentPlace {
  changeId: string
  shotId: string
  /** Shares of the picture's width and height. */
  x: number
  y: number
  /** Left, top, width, and height, as shares too. */
  area: Box | null
  /** The part of the story it is about. */
  part: string | null
}

/** What people said about one spot on a picture, or about the whole run. */
export interface Conversation {
  id: string
  /** Null when it is about the whole run. */
  place: CommentPlace | null
  /** The oldest first. There is always at least one. */
  messages: readonly Message[]
  isUnread: boolean
  /** Nobody can approve what it is about until someone resolves it. */
  isBlocking: boolean
  /** The part it is about isn't in the newest picture anymore. */
  isPartMissing: boolean
  /** The picture that people were looking at, if the newest one no longer shows what they mean. */
  oldPicture: Picture | null
  resolved: { by: Person; resolvedAt: string } | null
  /** Set when it starts with the note that someone left with their review. */
  verdict: Verdict | null
}

/** Someone who was asked to review a run, and what they said. */
export interface Reviewer {
  person: Someone
  state: "waiting" | Verdict
  answeredAt: string | null
  /** They were asked for their opinion, and never hold up the pull request. */
  isOptional: boolean
  /** Why they were asked, such as "Asked by Lydia", when it isn't for what they own. */
  reason: string | null
}

export interface RunSummary {
  id: string
  title: string
  branch: string
  isOnMain: boolean
  pullRequest: { number: number; url: string | null } | null
  /** What it took pictures of. The ID is null outside a git repository. */
  commit: { id: string | null; title: string }
  author: Person | null
  reviewers: readonly Reviewer[]
  /** How many approvals the pull request needs. */
  neededApprovals: number
  outcome: RunOutcome
  startedAt: string
  /** Null while it is still running. */
  tookMs: number | null
  /** The browser that takes the pictures, such as "Chromium 151". Null until there are results. */
  browser: string | null
  /** The branch whose approved pictures it was compared with. */
  comparedWith: string | null
  /** Something to know before reviewing, or why there is nothing to review. */
  note: string | null
  /** Every count is a number of screenshots, because each one needs its own decision. */
  counts: {
    /** Those that someone has to look at. */
    changed: number
    approved: number
    rejected: number
    open: number
  }
  /** How many stories changed, each one counted once for all its modes. */
  storyCount: number
  /**
   * The few changes that show best what the run is about, those that need a decision first. A run without changes has a few of
   * its other stories.
   */
  preview: readonly Change[]
}

export interface CaptureProgress {
  done: number
  total: number
  secondsLeft: number | null
  pictures: readonly { id: string; kind: string; picture: Picture | null }[]
}

export interface RunFailure {
  title: string
  explanation: string
  log: readonly { text: string; isError: boolean }[]
}

/** The stories that a run left out, because nothing that they load has changed since an earlier run. */
export interface NotCaptured {
  /** The commit of the earlier run, or null when it has no ID. */
  since: string | null
  components: readonly { id: string; name: string; stories: readonly string[] }[]
}

export interface RunDetails extends RunSummary {
  /** Present in a browser window with just the open story. */
  overview?: RunOverview
  /** The newest run of the branch, for a run that it replaced. */
  replacedBy: string | null
  /** Every story to decide on, and those that already fail on the main branch, which the counts leave out. */
  changes: readonly Change[]
  /** What each accessibility rule in `passedRules` makes sure of. A story's own rules aren't in it. */
  rules: Readonly<Record<string, PassedRule>>
  /** Null when the run captured every story. */
  notCaptured: NotCaptured | null
  progress: CaptureProgress | null
  failure: RunFailure | null
  storybook: RunStorybook
  /**
   * The person who is looking can take their review back, because nothing was merged yet. After someone else's answer, that
   * only works for a rejection.
   */
  canChangeReview: boolean
  /** Nothing of the project was approved before, so everything in it is new. */
  isFirst: boolean
}

/** What a review of a run starts with. It stays small, because the stories come in parts. */
export interface RunOverview extends Omit<RunDetails, "overview" | "changes" | "isFirst" | "notCaptured" | "preview"> {
  /** How many stories each part of the list has. */
  groups: Readonly<Record<ReviewGroupId, number>>
  allFailedToLoad: boolean
  failedStoryCount: number
  failedCount: number
  waitingCount: number
  /** How many screenshots nothing holds up. */
  readyCount: number
  /** How many more could be approved by ignoring their new issues. */
  heldByIssuesCount: number
  /** Names what there is to see. Whoever approves everything that is ready sends it along. */
  seen: string
  /** Null when the run captured every story. */
  notCaptured: { since: string | null; componentCount: number } | null
  /** How many components a project's first pictures have. Null for any other run. */
  firstComponentCount: number | null
}

/** A story in the list of a review. */
export interface StoryRow extends Pick<Change, "id" | "kind" | "subtitle" | "title"> {
  group: ReviewGroupId
  /** The picture that stands for it. */
  picture: Picture | null
  verdict: Verdict | null
  /** What holds up the first of its screenshots that waits. */
  block: Block | null
  /** The screenshots that wait for a decision, by the ID of their mode. */
  waiting: readonly string[]
  /** Those of them that nothing holds up. */
  ready: readonly string[]
}

export type RowDecision = Pick<StoryRow, "group" | "verdict" | "ready" | "waiting" | "block">

export interface StorySearch {
  /** Unsaved decisions affect the order and the set of matches, never the saved run. */
  edits?: Readonly<Record<string, RowDecision>> | undefined
  approveAll?: boolean | undefined
  verdict?: Verdict | undefined
  brokenOnly?: boolean | undefined
  locate?: string | undefined
  /** Only this part of the list. Without it, the parts come one after the other. */
  group?: ReviewGroupId | undefined
  /** A part of the name of the component or of the story. */
  text: string
  /** How many stories to leave out. This needs a group. */
  from: number
  count: number
}

export interface FoundStories {
  pages?: Partial<Record<ReviewGroupId, readonly number[]>> | undefined
  position?: { group: ReviewGroupId; index: number } | undefined
  /** How many stories match in each part of the list, whatever the group is. */
  groups: Readonly<Record<ReviewGroupId, number>>
  stories: readonly StoryRow[]
}

/** A part of a list, by the place of its first item. */
export interface ListPart {
  from: number
  count: number
}

/** A component of a project's first pictures. */
export interface FirstComponent {
  name: string
  kind: string
  storyCount: number
  /** The story to open, and its picture. */
  storyId: string
  picture: Picture | null
}

/** A component with stories that a run left out. */
export interface NotCapturedComponent {
  id: string
  name: string
  storyCount: number
}

export interface ComponentReference {
  id: string
  name: string
  kind: string
  picture: Picture | null
  owner: Person | null
}

export interface ComponentSummary extends ComponentReference {
  storyCount: number
  issueCount: number
  hasFlakyStory: boolean
  isInReview: boolean
  /** When a change to it was last approved. */
  changedAt: string | null
}

export interface ComponentStory {
  id: string
  name: string
  isFlaky: boolean
  file: string | null
  /** Its approved pictures by mode ID. */
  pictures: Readonly<Record<string, Picture>>
}

export interface ComponentVersion {
  id: string
  title: string
  author: Person | null
  approvedAt: string
  shot: Shot
}

export interface ComponentDetails extends ComponentSummary {
  modes: readonly Mode[]
  stories: readonly ComponentStory[]
  versions: readonly ComponentVersion[]
  openChange: { runId: string; changeId: string } | null
}

/** What kind of problem it is, which decides how the app draws it. */
export type ProblemKind = "contrast" | "speech" | "size" | "keys" | "link" | "order" | "heading" | "other"

/** Where a problem is on a picture, with a short label when the order or level matters. */
export interface Ring {
  box: Box
  label: string | null
}

export interface IssueFix {
  file: string
  remove: string
  add: string
  /** What people get once it's fixed, such as "7.23:1" or what a screen reader says. */
  result: string
  picture: Picture
  rings: readonly Ring[]
  /** Whether the fix changes how the story looks. */
  isVisible: boolean
}

/** One problem in one story that is open on the main branch. */
export interface OpenIssue {
  id: string
  storyId: string
  story: string
  file: string | null
  component: ComponentReference
  rule: string
  html: string
  picture: Picture
  rings: readonly Ring[]
  /** What people get today, such as "3.79:1" or what a screen reader says. */
  result: string | null
  fix: IssueFix | null
}

export interface Problem {
  id: string
  title: string
  level: IssueLevel
  kind: ProblemKind
  affects: string
  standard: string
  need: string
  url: string
  /** One edit fixes every place. */
  isShared: boolean
  /** The text color today and once it's fixed. */
  colors: { now: { color: string; label: string }; fixed: { color: string; label: string } } | null
  issues: readonly OpenIssue[]
}

export interface AccessibilityOverview {
  /** The worst first. */
  problems: readonly Problem[]
  /** The issues whose pictures introduce the first problem. */
  featuredIssueIds: readonly string[]
  /** How many issues were open at the end of each week, the oldest first. */
  openByWeek: readonly { week: string; count: number }[]
  /** New issues that a review is holding back. */
  stopped: {
    count: number
    runId: string
    runTitle: string
    changeId: string
    kind: string
    picture: Picture
    boxes: readonly Box[]
  } | null
}

export interface TeamMember {
  person: Person
  components: readonly ComponentReference[]
  minutesPerReview: number | null
}

/** Someone whose review the repository takes. */
export interface Approver {
  person: Person
  /** When they last approved something in this project. */
  approvedAt: string | null
}

/** Something that reached the person who is looking. */
export interface Notice {
  id: string
  kind: "mention" | "reply" | "resolved" | "review"
  by: Person
  createdAt: string
  isUnread: boolean
  /** They come from all projects, and not just from the open one. */
  project: { id: string; name: string; isOpen: boolean }
  run: { id: string; title: string }
  /** Null for a request to review, and for a conversation that is gone. */
  conversation: Pick<Conversation, "id" | "place"> | null
  /** The story it is about, "Whole run", or how much the run changed. */
  about: string
  /** What they said, or the run's title. Null when they deleted what they said. */
  text: string | null
}

/** Some of them, the newest first. */
export interface NoticePage {
  notices: readonly Notice[]
  /** Asks for the older ones. Null at the end. */
  next: string | null
}

/** What someone can get an email about. An outcome is the end of the review of their own run. */
export type EmailTopic = "mention" | "outcome" | "reply" | "resolved" | "review"

/** Every email at once, or one with everything since the last one. */
export type EmailPace = "daily" | "hourly" | "now"

export interface EmailSettings {
  topics: readonly EmailTopic[]
  pace: EmailPace
}

/** Which runs a rule is for. A look is any change to text or colors, and many is more than 50 stories. */
export type RuleCondition = "always" | "issues" | "look" | "many" | "new"

/** Whom a rule asks. Owners have a component that changed, and people can be added to a run by hand. */
export type RuleReviewer =
  | { kind: "added" }
  | { kind: "group"; group: PeopleGroupDetails }
  | { kind: "owners"; people: readonly Person[] }
  | { kind: "person"; person: Person }

/** Who has to look at a run. Every team has a rule for owners and one for people who are added by hand. */
export interface ReviewRule {
  id: string
  reviewer: RuleReviewer
  condition: RuleCondition
  /** The run doesn't wait for their approval. */
  isOptional: boolean
}

/** Who can choose the reviewers of a run. */
export type ReviewerEditors = "author" | "nobody" | "team"

/** Who has to approve again when a run gets new pictures. Changed is only those whose pictures did. */
export type ApprovalRenewal = "always" | "changed" | "never"

export interface ReviewSettings {
  /** How many people have to approve a run. */
  neededApprovals: number
  reviewerEditors: ReviewerEditors
  renewal: ApprovalRenewal
  rules: readonly ReviewRule[]
}

/** A story without its pictures, because there can be thousands of them. */
export interface StoryOutline {
  id: string
  name: string
  component: Pick<ComponentReference, "id" | "kind" | "name">
  /** Where it waits for a review. */
  openChange: { runId: string; changeId: string } | null
}

export interface FoundProject {
  project: ProjectSummary
  /** Without those that have every project anyway. */
  teams: readonly Pick<TeamProjects, "id" | "name" | "position">[]
  /** Null for someone with only one. */
  organization: string | null
}

export type FoundTeam = Omit<TeamProjects, "projects"> & Pick<FoundProject, "organization">

/** What a search shows of a run. */
export type FoundRun = Pick<
  RunSummary,
  "author" | "branch" | "commit" | "id" | "outcome" | "pullRequest" | "startedAt" | "title"
>

export type SearchResult =
  | ({ kind: "projects" } & FoundProject)
  | { kind: "teams"; team: FoundTeam }
  | { kind: "pullRequests"; run: FoundRun }
  | { kind: "commits"; run: FoundRun }
  | { kind: "components"; component: Pick<ComponentSummary, "id" | "kind" | "name" | "picture" | "storyCount"> }
  | { kind: "stories"; story: StoryOutline; picture: Picture | null }

export type SearchKind = SearchResult["kind"]

export interface SearchQuery {
  text: string
  /** The only kind to look for, or null for all of them. */
  kind: SearchKind | null
}

export interface SearchResults {
  /** What someone looked for. */
  query: SearchQuery
  /** How many there are of each kind. */
  counts: Readonly<Record<SearchKind, number>>
  /** The best ones first. */
  results: readonly SearchResult[]
  /** What the results are for, when nothing matches the text that someone typed. */
  correctedText: string | null
  /** The results are of other kinds, because nothing of the one that someone chose matches. */
  isElsewhere: boolean
}

/**
 * Approves everything that nothing held up in the run that someone opened. What is ready since then stays open. That
 * includes a screenshot whose last issue the same review ignores, so it needs a verdict of its own.
 */
export interface ReadyApproval {
  /** The `seen` of the run that they opened. */
  seen: string
  /** Screenshots to leave open all the same, as the IDs of their modes by story. */
  leavesOpen?: Readonly<Record<string, readonly string[]>> | undefined
  /** Also approves screenshots that only new issues hold up, and ignores those issues for this reason. */
  ignoresIssuesWith?: string | undefined
}

/** Everything a reviewer sends when they finish a run. */
export interface ReviewSubmission {
  /** What was decided about each screenshot, by change ID and then shot ID. */
  verdicts: Readonly<Record<string, Readonly<Record<string, Verdict>>>>
  /** Why each new issue is ignored, by change ID and then issue ID. */
  acceptedIssues: Readonly<Record<string, Readonly<Record<string, string>>>>
  /** Records the stories that fail, so that they block nobody. Only the first pictures of a project can have that. */
  acceptsFailures?: boolean
  /** Approves all other screenshots that were ready. The decisions above come first. */
  approvesReady?: ReadyApproval | undefined
  note: string
  /** Everyone the note mentions. */
  mentions?: readonly Mention[]
}
