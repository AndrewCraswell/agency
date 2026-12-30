import type { Checks } from "../checks.ts"
import type { ListedRepository } from "../contracts/repositoryList.ts"
import type { OwnDecisions, RunRecord } from "../contracts/runRecord.ts"
import type { RepositoryFolder } from "./listFolders.ts"
import type {
  Approver,
  AccessibilityOverview,
  Branch,
  Change,
  CommentPlace,
  OrganizationChange,
  OrganizationDetails,
  OrganizationDomain,
  OrganizationPeople,
  OrganizationRole,
  OrganizationProjects,
  OrganizationTeamDetails,
  OrganizationTeams,
  ComponentDetails,
  ComponentSummary,
  Conversation,
  EmailSettings,
  FirstComponent,
  FirstRun,
  FoundStories,
  LastSteps,
  ListPart,
  FoundProject,
  FoundTeam,
  Mention,
  NewOrganizationOptions,
  NewProjectOptions,
  NotCapturedComponent,
  NoticePage,
  OpensTo,
  PeopleGroupDetails,
  PeopleSearch,
  Picture,
  Project,
  ProjectChange,
  ProjectChoice,
  ProjectDetails,
  ProjectChecks,
  ProjectSetup,
  SetupPullRequest,
  WorkflowChoice,
  ProjectStorybook,
  ProjectUsage,
  Reviewer,
  ReviewAccess,
  ReviewSettings,
  ReviewSubmission,
  RuleCondition,
  RunAgainResult,
  RunDetails,
  RunOutcome,
  RunOverview,
  RunSummary,
  SomeoneDetails,
  StartRunResult,
  StoryOutline,
  StorySearch,
  TeamApproval,
  TeamDetails,
  TeamMember
} from "./model.ts"

/** How many pictures a message can have. */
export const MOST_PICTURES = 6

export interface NewMessage {
  text: string
  mentions: readonly Mention[]
  /** Their addresses hold the pictures themselves, as `data:` URLs. */
  pictures: readonly Picture[]
}

export interface StartedConversation {
  conversationId: string
  /** The people it mentions get it by email. */
  isEmailed: boolean
}

export interface NewConversation {
  /** Null to talk about the whole run. */
  place: CommentPlace | null
  isBlocking: boolean
  message: NewMessage
}

/** What to change about a conversation. Everything else stays as it is. */
export interface ConversationChange {
  isResolved?: boolean
  isBlocking?: boolean
  isUnread?: boolean
  place?: CommentPlace
}

/** What to change about a message. Only its author can change the text or delete it. */
export interface MessageChange {
  /** Empty only if the message has a picture. */
  text?: string
  mentions?: readonly Mention[]
  isDeleted?: boolean
  /** Adds the person's own reaction, or takes it back. */
  reaction?: { emoji: string; isOn: boolean }
}

export interface ReviewerChoice {
  personIds: readonly string[]
  isOptional: boolean
}

/** What to change about reviews. The rules have their own functions, so that two people can edit them at once. */
export type ReviewSettingsChange = Partial<Omit<ReviewSettings, "rules">>

export interface NewReviewRule {
  reviewer: { kind: "group" | "person"; id: string }
  condition: RuleCondition
  isOptional: boolean
}

/** Everything that people can search. Only what the person who is looking can open is in it. */
export interface Searchable {
  /** What needs someone comes first. */
  projects: readonly FoundProject[]
  /** The person's own teams come first. */
  teams: readonly FoundTeam[]
  /** The newest first. */
  runs: readonly RunSummary[]
  components: readonly ComponentSummary[]
  stories: readonly StoryOutline[]
  /** Finds what one of the stories looks like. */
  findStoryPicture: (storyId: string) => Promise<Picture | null>
}

export interface NewProject {
  organizationId: string
  /** Such as `ada/shop`. */
  repository: string
  /** Empty for the top of the repository. */
  folder: string
  name: string
  /** The teams that it belongs to. */
  teamIds: readonly string[]
  /** Whether everyone in the organization can open it, or only its teams. */
  isOpenToEveryone: boolean
}

export interface NewTeam {
  name: string
  personIds: readonly string[]
  projectIds: readonly string[]
}

export interface NewInvitations {
  emails: readonly string[]
  role: OrganizationRole
  teamIds: readonly string[]
  /** The only project that these people can open. Null for people who join the organization. */
  projectId: string | null
}

export interface OrganizationPersonChange {
  role?: OrganizationRole
  /** Every team that they are in from now on. */
  teamIds?: readonly string[]
  /** Makes a guest a member. A member can't become a guest. */
  isGuest?: false
}

/** Which runs someone looks for. */
export interface RunSearch {
  /** How many to return. The ones that still take pictures come on top of that, on the first page. */
  limit: number
  /** Only runs that are older than the one with this ID. */
  before?: string | undefined
  branch?: string | undefined
  /** The number of a pull request. */
  pullRequest?: number | undefined
  /** A commit's ID, or how it starts. */
  commit?: string | undefined
  /** A part of the author's name, or their whole email address. */
  author?: string | undefined
  states?: readonly RunOutcome[] | undefined
}

export interface FoundRuns {
  runs: readonly RunSummary[]
  /** The run to go on before, for more. There can be more even when this page found none. */
  next: string | null
}

/**
 * A run as it was saved, for a program that shows it in its own way. While it waits for several people, it only has the
 * decisions of the one who asks.
 */
export interface SavedRun {
  /** Null while there are no results, or when it ended without any. */
  run: RunRecord | null
  /**
   * What the one who asks decided themself, by the key of each result. The run can also show what others decided. Null where
   * a run only has one answer, which the run shows.
   */
  mine: Readonly<Record<string, OwnDecisions>> | null
  outcome: RunOutcome
  /** The newest run of the branch, for a run that it replaced. */
  replacedBy: string | null
  /** Who was asked to review it, and what they said. */
  reviewers: readonly Reviewer[]
}

/** Everything the review app reads and does. The app's server is the same for every source. */
export interface ReviewSource {
  /** The projects that the person can open, by organization and team. With a text, only those that match it. */
  listProjects(text: string): Promise<readonly OrganizationProjects[]>
  /** One team with every project that the person can open. */
  loadTeamProjects(id: string): Promise<TeamDetails | null>
  loadNewOrganizationOptions(invitationId: string | null): Promise<NewOrganizationOptions>
  /** Makes the person its first admin. */
  createOrganization(name: string): Promise<{ organizationId: string }>
  joinOrganization(id: string): Promise<void>
  /** The organization that has the open project. */
  loadOrganization(): Promise<OrganizationDetails>
  updateOrganization(change: OrganizationChange): Promise<void>
  /** Starts to look for the record of a domain, such as `contoso.com`. */
  addDomain(name: string): Promise<OrganizationDomain>
  /** Starts to look for the record again, which can be another one than before. */
  checkDomain(name: string): Promise<OrganizationDomain>
  removeDomain(name: string): Promise<void>
  /** Every project of the organization, for people who choose what a team can open. */
  listOrganizationProjects(): Promise<readonly ProjectChoice[]>
  listOrganizationTeams(): Promise<OrganizationTeams>
  /** Null when there is no such team. */
  loadOrganizationTeam(id: string): Promise<OrganizationTeamDetails | null>
  createTeam(team: NewTeam): Promise<{ teamId: string }>
  renameTeam(id: string, name: string): Promise<void>
  deleteTeam(id: string, opensTo: OpensTo): Promise<void>
  addTeamPeople(id: string, personIds: readonly string[]): Promise<void>
  /** People can also take themselves out of a team. The last one who can approve stays while a project needs the team. */
  removeTeamPerson(id: string, personId: string): Promise<void>
  addTeamProjects(id: string, projectIds: readonly string[]): Promise<void>
  setTeamApproval(id: string, projectId: string, approval: TeamApproval): Promise<void>
  removeTeamProject(id: string, projectId: string): Promise<void>
  listOrganizationPeople(): Promise<OrganizationPeople>
  invitePeople(invitations: NewInvitations): Promise<void>
  /** Sends the email once more, and gives the person the whole time to answer again. */
  sendInvitationAgain(id: string): Promise<void>
  /** Someone always stays admin. */
  changeOrganizationPerson(id: string, change: OrganizationPersonChange): Promise<void>
  /** Also takes back an invitation. What the person approved stays approved. */
  removeOrganizationPerson(id: string): Promise<void>
  acceptInvitation(id: string): Promise<void>
  loadNewProjectOptions(): Promise<NewProjectOptions>
  /** The repositories of an account that the person can see, with the newest changes first. */
  listRepositories(accountId: string): Promise<readonly ListedRepository[]>
  /** Finds the Storybooks in a repository, such as `ada/shop`. */
  findStorybooks(repository: string): Promise<readonly ProjectStorybook[]>
  /** The folders right inside another one. An empty parent is the top of the repository. */
  listFolders(repository: string, parent: string): Promise<readonly RepositoryFolder[]>
  /** Throws a `ProjectTakenError` when the folder already is a project, also one that the person can't open. */
  createProject(project: NewProject): Promise<{ projectId: string }>
  /** Null when there is no such project, or when the person can't open it. */
  loadProjectSetup(id: string): Promise<ProjectSetup | null>
  /** Null when there is no such project, or when the person can't open it. */
  loadFirstRun(id: string): Promise<FirstRun | null>
  /** Adds the workflow on a branch of its own, or brings the open pull request up to date. */
  openSetupPullRequest(id: string, choice: WorkflowChoice): Promise<SetupPullRequest>
  /** Asks the service that has the repository, which can fail on its own. */
  loadProjectUsage(id: string): Promise<ProjectUsage>
  deleteProject(id: string): Promise<void>
  /** Says whether someone's own machines answer at this address. */
  checkCaptureService(address: string): Promise<{ answers: boolean }>
  loadProject(): Promise<Project>
  loadProjectDetails(): Promise<ProjectDetails>
  updateProject(change: ProjectChange): Promise<void>
  /** Says where reviews go, and whether the person can send one. */
  loadReviewAccess(): Promise<ReviewAccess>
  /** The same for any project. Null when there is no such project, or when the person can't open it. */
  loadAccessTo(id: string): Promise<ReviewAccess | null>
  /** What is left to set up. Null where nothing is. */
  loadLastSteps(): Promise<LastSteps | null>
  /** Reads everything at once, because people search while they type. */
  loadSearchable(): Promise<Searchable>
  /** The newest first. */
  listRuns(): Promise<readonly RunSummary[]>
  loadRun(id: string): Promise<RunDetails | null>
  /** The same without its stories. The functions below read those in parts, so that this is quick for a run of any size. */
  loadRunOverview(id: string): Promise<RunOverview | null>
  /** Lists stories in the order that people review them. Null when there is no such run, or when it has no results yet. */
  listRunStories(id: string, search: StorySearch): Promise<FoundStories | null>
  loadRunStory(id: string, storyId: string): Promise<Change | null>
  /** Lists the components of a project's first pictures by name. */
  listFirstComponents(id: string, part: ListPart): Promise<readonly FirstComponent[] | null>
  /** Lists the components with stories that the run left out by name. */
  listNotCaptured(id: string, part: ListPart): Promise<readonly NotCapturedComponent[] | null>
  /** Finds older runs, too. */
  findRuns(search: RunSearch): Promise<FoundRuns>
  loadSavedRun(id: string): Promise<SavedRun | null>
  listComponents(): Promise<readonly ComponentSummary[]>
  loadComponent(id: string): Promise<ComponentDetails | null>
  loadAccessibility(): Promise<AccessibilityOverview>
  listTeam(): Promise<readonly TeamMember[]>
  /** The few people who are the best to ask, for someone who can only look. */
  listApprovers(): Promise<readonly Approver[]>
  readPicture(id: string): Promise<Uint8Array | null>
  /** Returns null when the picture has no small copy. */
  readPreview(id: string): Promise<Uint8Array | null>

  /** What people said about a run, the newest conversation first. */
  listConversations(runId: string): Promise<readonly Conversation[]>
  startConversation(runId: string, conversation: NewConversation): Promise<StartedConversation>
  updateConversation(runId: string, conversationId: string, change: ConversationChange): Promise<void>
  /** Adds a message, and opens the conversation again if someone had resolved it. */
  addMessage(runId: string, conversationId: string, message: NewMessage): Promise<void>
  updateMessage(runId: string, conversationId: string, messageId: string, change: MessageChange): Promise<void>

  /** Finds people and groups by name, and people by their address if it may be seen. Without a text, it finds those who are closest to the project. */
  findPeople(text: string): Promise<PeopleSearch>
  loadPerson(id: string): Promise<SomeoneDetails | null>
  loadGroup(id: string): Promise<PeopleGroupDetails | null>

  /** What reached the person who is looking, in all projects. `after` is the `next` of the page before. */
  listNotices(after: string | null): Promise<NoticePage>
  countUnreadNotices(): Promise<number>
  /** Marks one as read, or all of them. */
  markNoticesRead(id: string | null): Promise<void>

  submitReview(runId: string, submission: ReviewSubmission): Promise<void>
  /** Takes the person's review back, so that they can send another one. */
  withdrawReview(runId: string): Promise<void>
  /** Finds branches by a part of their name. The main branch comes first, then the ones that changed last. */
  findBranches(text: string): Promise<readonly Branch[]>
  startRun(branch: string): Promise<StartRunResult>
  /** Opens a pull request, after which people can start runs by hand. */
  openStartPullRequest(): Promise<SetupPullRequest>
  runAgain(runId: string): Promise<RunAgainResult>
  /**
   * Asks people for a review, or changes whether the run waits for theirs. A change can end the wait of the run, so it is
   * one change for all of them, or for none.
   */
  setReviewers(runId: string, choice: ReviewerChoice): Promise<void>
  removeReviewers(runId: string, personIds: readonly string[]): Promise<void>
  remindReviewer(runId: string, personId: string): Promise<void>
  /** Says whether stories change or fail on their own. The mark goes to the branch that the run is from. */
  setFlaky(runId: string, storyIds: readonly string[], isFlaky: boolean): Promise<void>
  invite(email: string): Promise<void>
  loadChecks(): Promise<ProjectChecks>
  /** Opens a pull request that changes them, or brings the open one up to date. */
  openChecksPullRequest(settings: Checks): Promise<SetupPullRequest>

  /** Which emails the person who is looking gets. */
  loadEmailSettings(): Promise<EmailSettings>
  saveEmailSettings(settings: EmailSettings): Promise<void>
  /** What the whole team agreed on. */
  loadReviewSettings(): Promise<ReviewSettings>
  updateReviewSettings(change: ReviewSettingsChange): Promise<void>
  addReviewRule(rule: NewReviewRule): Promise<void>
  updateReviewRule(id: string, change: Partial<NewReviewRule>): Promise<void>
  removeReviewRule(id: string): Promise<void>
}
