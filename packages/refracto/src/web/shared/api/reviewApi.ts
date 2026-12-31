import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type { Checks } from "../../../checks.ts"
import type {
  AccessibilitySummary,
  ComponentPage,
  ComponentRequest,
  IssuePage,
  SortChoice
} from "../../../review/componentPages.ts"
import type { RepositoryFolder } from "../../../review/listFolders.ts"
import type {
  AccessibilityOverview,
  Approver,
  Branch,
  OrganizationChange,
  OrganizationDetails,
  OrganizationDomain,
  OrganizationPeople,
  OrganizationProjects,
  OrganizationTeamDetails,
  OrganizationTeams,
  ComponentDetails,
  Conversation,
  EmailSettings,
  NewOrganizationOptions,
  NewProjectOptions,
  NoticePage,
  OpensTo,
  PeopleGroupDetails,
  PeopleSearch,
  Project,
  ProjectChange,
  ProjectChoice,
  ProjectDetails,
  ProjectChecks,
  FirstRun,
  LastSteps,
  ProjectSetup,
  SetupPullRequest,
  WorkflowChoice,
  ProjectStorybook,
  ProjectUsage,
  ReviewRule,
  ReviewAccess,
  ReviewSettings,
  ReviewSubmission,
  RunAgainResult,
  RunDetails,
  RunOverview,
  FoundStories,
  StorySearch,
  Change,
  FirstComponent,
  NotCapturedComponent,
  ListPart,
  RunSummary,
  SearchQuery,
  SearchResults,
  SomeoneDetails,
  StartRunResult,
  TeamApproval,
  TeamDetails,
  TeamMember,
  ListedRepository
} from "../../../review/model.ts"
import type {
  OrganizationPersonChange,
  ConversationChange,
  MessageChange,
  NewConversation,
  NewInvitations,
  NewMessage,
  NewProject,
  NewTeam,
  NewReviewRule,
  ReviewerChoice,
  ReviewSettingsChange,
  StartedConversation
} from "../../../review/source.ts"
import { projectAddress } from "../projectAddress.ts"
import { updateOrganizations, updateTeam } from "./updateProjects.ts"

const conversationUrl = (runId: string, conversationId: string) => `/runs/${runId}/conversations/${conversationId}`

/** Projects say which teams they have, and whom they are open to. */
const TEAM_CHANGES = ["OrganizationPeople", "NewProject", "ProjectDetails", "Runs", "Teams"] as const

const personPath = (id: string) => `/organization/people/${encodeURIComponent(id)}`
const teamPath = (id: string) => `/teams/${encodeURIComponent(id)}`
const teamProjectsPath = (id: string) => `/projects/teams/${encodeURIComponent(id)}`

/**
 * The lists of projects come in two steps: at once with the saved states, and then again after a look for new runs. The
 * first question leaves that look to the second.
 */
const SAVED = { check: "never" }
const CHECKED = { check: "before" }
const ONCE = { subscribe: false, forceRefetch: true }

/** Everything the app reads from the review server and sends to it. */
export const reviewApi = createApi({
  reducerPath: "review",
  baseQuery: fetchBaseQuery({ baseUrl: `${projectAddress}/api` }),
  tagTypes: [
    "Accessibility",
    "Organization",
    "OrganizationPeople",
    "Components",
    "Conversations",
    "EmailSettings",
    "NewProject",
    "Project",
    "ProjectDetails",
    "ReviewSettings",
    "Runs",
    "Team",
    "Teams"
  ],
  refetchOnFocus: true,
  endpoints: (build) => ({
    getProjects: build.query<readonly OrganizationProjects[], string>({
      query: (text) => ({ url: "/projects", params: { ...(text && { text }), ...SAVED } }),
      providesTags: ["Runs"],
      async onQueryStarted(text, answer) {
        // Every page with a search also has the list without a text, and its check updates both.
        if (text !== "") {
          return
        }

        try {
          await answer.queryFulfilled
          const checking = reviewApi.endpoints.getCheckedProjects.initiate(undefined, ONCE)
          const checked = await answer.dispatch(checking).unwrap()

          // A newer answer can be without a project that someone just deleted.
          if (answer.getCacheEntry().requestId !== answer.requestId) {
            return
          }

          // What a search found has the same projects.
          for (const cached of reviewApi.util.selectCachedArgsForQuery(answer.getState(), "getProjects")) {
            answer.dispatch(
              reviewApi.util.updateQueryData("getProjects", cached, (shown) => updateOrganizations(shown, checked))
            )
          }
        } catch {
          // The page keeps the saved states.
        }
      }
    }),
    /** Only for the list above. The server looks for new runs before it answers. */
    getCheckedProjects: build.query<readonly OrganizationProjects[], void>({
      query: () => ({ url: "/projects", params: CHECKED }),
      keepUnusedDataFor: 0
    }),
    getTeamProjects: build.query<TeamDetails, string>({
      query: (id) => ({ url: teamProjectsPath(id), params: SAVED }),
      providesTags: ["Runs"],
      async onQueryStarted(id, answer) {
        try {
          await answer.queryFulfilled
          const checking = reviewApi.endpoints.getCheckedTeamProjects.initiate(id, ONCE)
          const checked = await answer.dispatch(checking).unwrap()

          if (answer.getCacheEntry().requestId === answer.requestId) {
            answer.updateCachedData((shown) => updateTeam(shown, checked))
          }
        } catch {
          // The page keeps the saved states.
        }
      }
    }),
    /** Only for the team above. */
    getCheckedTeamProjects: build.query<TeamDetails, string>({
      query: (id) => ({ url: teamProjectsPath(id), params: CHECKED }),
      keepUnusedDataFor: 0
    }),
    getNewOrganizationOptions: build.query<NewOrganizationOptions, string | null>({
      query: (invitation) => ({ url: "/new-organization", params: invitation ? { invitation } : undefined }),
      // Someone who comes back can have another invitation by then.
      keepUnusedDataFor: 0
    }),
    createOrganization: build.mutation<{ organizationId: string }, string>({
      query: (name) => ({ url: "/organizations", method: "POST", body: { name } }),
      invalidatesTags: ["Runs", "NewProject", "Teams"]
    }),
    joinOrganization: build.mutation<void, string>({
      query: (id) => ({ url: `/organizations/${encodeURIComponent(id)}/join`, method: "POST", body: {} }),
      invalidatesTags: ["Runs", "NewProject", "Teams"]
    }),
    acceptInvitation: build.mutation<void, string>({
      query: (id) => ({ url: `/invitations/${encodeURIComponent(id)}/accept`, method: "POST", body: {} }),
      invalidatesTags: ["Runs", "NewProject", "Teams"]
    }),
    createProject: build.mutation<{ projectId: string }, NewProject>({
      query: (body) => ({ url: "/projects", method: "POST", body }),
      invalidatesTags: ["Runs", "NewProject", "Teams"]
    }),
    getProjectSetup: build.query<ProjectSetup, string>({
      query: (id) => `/projects/${encodeURIComponent(id)}/setup`,
      // The way back to this page can lead to a project that someone deleted, or whose workflow they added on GitHub.
      keepUnusedDataFor: 0
    }),
    getFirstRun: build.query<FirstRun, string>({
      query: (id) => `/projects/${encodeURIComponent(id)}/first-run`,
      keepUnusedDataFor: 0
    }),
    openSetupPullRequest: build.mutation<SetupPullRequest, WorkflowChoice & { id: string }>({
      query: ({ id, captureOn }) => ({
        url: `/projects/${encodeURIComponent(id)}/pull-request`,
        method: "POST",
        body: { captureOn }
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data: result } = await queryFulfilled

          if (result.kind === "opened") {
            const { pullRequest } = result
            // The next page starts with this setup.
            dispatch(reviewApi.util.updateQueryData("getProjectSetup", id, (setup) => ({ ...setup, pullRequest })))
          }
        } catch {
          // The page says what went wrong.
        }
      }
    }),
    getProjectUsage: build.query<ProjectUsage, string>({
      query: (id) => `/projects/${encodeURIComponent(id)}/usage`
    }),
    deleteProject: build.mutation<void, string>({
      query: (id) => ({ url: `/projects/${encodeURIComponent(id)}`, method: "DELETE", body: {} }),
      invalidatesTags: (_, error) => (error ? [] : ["Runs", "NewProject", "Teams"])
    }),
    checkCaptureService: build.query<{ answers: boolean }, string>({
      query: (address) => ({ url: "/capture-service", params: { address } })
    }),
    getNewProjectOptions: build.query<NewProjectOptions, void>({
      query: () => "/new-project",
      providesTags: ["NewProject"]
    }),
    getRepositories: build.query<readonly ListedRepository[], string>({
      query: (accountId) => `/accounts/${encodeURIComponent(accountId)}/repositories`
    }),
    findStorybooks: build.query<readonly ProjectStorybook[], string>({
      query: (repository) => `/repositories/${encodeURIComponent(repository)}/storybooks`,
      providesTags: ["NewProject"]
    }),
    getFolders: build.query<readonly RepositoryFolder[], { repository: string; parent: string }>({
      query: ({ repository, parent }) => ({
        url: `/repositories/${encodeURIComponent(repository)}/folders`,
        params: { parent }
      })
    }),
    getProject: build.query<Project, void>({ query: () => "/project", providesTags: ["Project"] }),
    getReviewAccess: build.query<ReviewAccess, void>({
      query: () => "/review-access",
      // Someone who comes back can have another role by then, or an account that is connected.
      keepUnusedDataFor: 0
    }),
    getAccessTo: build.query<ReviewAccess, string>({
      query: (projectId) => `/projects/${encodeURIComponent(projectId)}/review-access`,
      keepUnusedDataFor: 0
    }),
    getLastSteps: build.query<LastSteps | null, void>({ query: () => "/last-steps", providesTags: ["Runs"] }),
    getRuns: build.query<readonly RunSummary[], void>({ query: () => "/runs", providesTags: ["Runs"] }),
    getOverview: build.query<RunOverview, string>({
      query: (id) => `/runs/${encodeURIComponent(id)}/overview`,
      providesTags: ["Runs"]
    }),
    getStory: build.query<Change, { id: string; storyId: string }>({
      query: ({ id, storyId }) => `/runs/${encodeURIComponent(id)}/stories/${encodeURIComponent(storyId)}`,
      providesTags: ["Runs"],
      keepUnusedDataFor: 2
    }),
    getLines: build.query<FoundStories, { id: string; search: StorySearch }>({
      query: ({ id, search }) => ({ url: `/runs/${encodeURIComponent(id)}/stories`, method: "POST", body: search }),
      providesTags: ["Runs"],
      keepUnusedDataFor: 1
    }),
    getFirstComponents: build.query<
      { items: readonly FirstComponent[]; total: number },
      ListPart & { id: string; text: string }
    >({
      query: ({ id, ...params }) => ({ url: `/runs/${encodeURIComponent(id)}/first-grid`, params }),
      providesTags: ["Runs"],
      keepUnusedDataFor: 1
    }),
    getSkipped: build.query<readonly NotCapturedComponent[], ListPart & { id: string }>({
      query: ({ id, ...params }) => ({ url: `/runs/${encodeURIComponent(id)}/not-captured`, params }),
      providesTags: ["Runs"],
      keepUnusedDataFor: 1
    }),
    getRun: build.query<RunDetails, string>({
      query: (id) => `/runs/${encodeURIComponent(id)}`,
      providesTags: ["Runs"]
    }),
    getIssueSummary: build.query<AccessibilitySummary, ListPart>({
      query: (params) => ({ url: "/issue-summary", params }),
      providesTags: ["Accessibility"],
      keepUnusedDataFor: 1
    }),
    getIssueComponents: build.query<IssuePage, SortChoice & ListPart & { mine: boolean }>({
      query: (params) => ({ url: "/issue-components", params }),
      providesTags: ["Accessibility"],
      keepUnusedDataFor: 1
    }),
    getComponents: build.query<ComponentPage, ComponentRequest>({
      query: (params) => ({ url: "/component-page", params }),
      keepUnusedDataFor: 1,
      providesTags: ["Components"]
    }),
    getComponent: build.query<ComponentDetails, string>({
      query: (id) => `/components/${encodeURIComponent(id)}`,
      providesTags: ["Components"]
    }),
    getAccessibility: build.query<AccessibilityOverview, void>({
      query: () => "/accessibility",
      providesTags: ["Accessibility"]
    }),
    getApprovers: build.query<readonly Approver[], void>({ query: () => "/approvers" }),
    getTeam: build.query<readonly TeamMember[], void>({ query: () => "/team", providesTags: ["Team"] }),
    getConversations: build.query<readonly Conversation[], string>({
      query: (runId) => `/runs/${encodeURIComponent(runId)}/conversations`,
      providesTags: ["Conversations"]
    }),
    getNotices: build.infiniteQuery<NoticePage, void, string | null>({
      query: ({ pageParam }) => ({ url: "/notifications", params: pageParam ? { after: pageParam } : undefined }),
      infiniteQueryOptions: { initialPageParam: null, getNextPageParam: ({ next }) => next ?? undefined }
    }),
    getUnreadNoticeCount: build.query<number, void>({
      query: () => "/notifications/unread",
      transformResponse: ({ count }: { count: number }) => count
    }),
    getEmailSettings: build.query<EmailSettings, void>({
      query: () => "/settings/email",
      providesTags: ["EmailSettings"]
    }),
    getReviewSettings: build.query<ReviewSettings, void>({
      query: () => "/settings/reviews",
      providesTags: ["ReviewSettings"]
    }),
    findPeople: build.query<PeopleSearch, string>({
      query: (text) => ({ url: "/people", params: { text } }),
      providesTags: ["OrganizationPeople"]
    }),
    getPerson: build.query<SomeoneDetails, string>({ query: (id) => `/people/${encodeURIComponent(id)}` }),
    getGroup: build.query<PeopleGroupDetails, string>({ query: (id) => `/groups/${encodeURIComponent(id)}` }),
    search: build.query<SearchResults, SearchQuery>({
      query: ({ text, kind }) => ({ url: "/search", params: { text, ...(kind && { kind }) } }),
      providesTags: ["Components", "Runs"]
    }),

    submitReview: build.mutation<void, { runId: string; submission: ReviewSubmission }>({
      query: ({ runId, submission }) => ({ url: `/runs/${runId}/review`, method: "POST", body: submission }),
      invalidatesTags: ["Accessibility", "Components", "Conversations", "Runs"]
    }),
    withdrawReview: build.mutation<void, string>({
      query: (runId) => ({ url: `/runs/${runId}/review`, method: "DELETE", body: {} }),
      invalidatesTags: ["Accessibility", "Components", "Conversations", "Runs"]
    }),
    findBranches: build.query<readonly Branch[], string>({
      query: (text) => ({ url: "/branches", params: text ? { text } : undefined })
    }),
    startRun: build.mutation<StartRunResult, { branch: string }>({
      query: (body) => ({ url: "/runs", method: "POST", body }),
      invalidatesTags: ["Runs"]
    }),
    openStartPullRequest: build.mutation<SetupPullRequest, void>({
      query: () => ({ url: "/branches/pull-request", method: "POST", body: {} })
    }),
    runAgain: build.mutation<RunAgainResult, string>({
      query: (runId) => ({ url: `/runs/${runId}/again`, method: "POST", body: {} }),
      invalidatesTags: ["Runs"]
    }),
    setReviewers: build.mutation<void, { runId: string; choice: ReviewerChoice }>({
      query: ({ runId, choice }) => ({ url: `/runs/${runId}/reviewers`, method: "PUT", body: choice }),
      invalidatesTags: ["Runs"]
    }),
    removeReviewers: build.mutation<void, { runId: string; personIds: readonly string[] }>({
      query: ({ runId, personIds }) => ({ url: `/runs/${runId}/reviewers`, method: "DELETE", body: { personIds } }),
      invalidatesTags: ["Runs"]
    }),
    remindReviewer: build.mutation<void, { runId: string; personId: string }>({
      query: ({ runId, personId }) => ({
        url: `/runs/${runId}/reviewers/${personId}/reminder`,
        method: "POST",
        body: {}
      })
    }),
    startConversation: build.mutation<StartedConversation, { runId: string; conversation: NewConversation }>({
      query: ({ runId, conversation }) => ({
        url: `/runs/${runId}/conversations`,
        method: "POST",
        body: conversation
      }),
      invalidatesTags: ["Conversations"]
    }),
    updateConversation: build.mutation<void, { runId: string; conversationId: string; change: ConversationChange }>({
      query: ({ runId, conversationId, change }) => ({
        url: conversationUrl(runId, conversationId),
        method: "PATCH",
        body: change
      }),
      invalidatesTags: ["Conversations"]
    }),
    addMessage: build.mutation<void, { runId: string; conversationId: string; message: NewMessage }>({
      query: ({ runId, conversationId, message }) => ({
        url: `${conversationUrl(runId, conversationId)}/messages`,
        method: "POST",
        body: message
      }),
      invalidatesTags: ["Conversations"]
    }),
    updateMessage: build.mutation<
      void,
      { runId: string; conversationId: string; messageId: string; change: MessageChange }
    >({
      query: ({ runId, conversationId, messageId, change }) => ({
        url: `${conversationUrl(runId, conversationId)}/messages/${messageId}`,
        method: "PATCH",
        body: change
      }),
      invalidatesTags: ["Conversations"]
    }),
    markNoticesRead: build.mutation<void, { id: string | null }>({
      // The link to another project loads the app again, and this has to arrive anyway.
      query: (body) => ({ url: "/notifications/read", method: "POST", body, keepalive: true }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        const patches = [
          dispatch(
            reviewApi.util.updateQueryData("getNotices", undefined, ({ pages }) => {
              pages.forEach((page) => {
                page.notices = page.notices.map((notice) =>
                  id === null || notice.id === id ? { ...notice, isUnread: false } : notice
                )
              })
            })
          ),
          dispatch(
            reviewApi.util.updateQueryData("getUnreadNoticeCount", undefined, (count) =>
              id === null ? 0 : Math.max(0, count - 1)
            )
          )
        ]

        try {
          await queryFulfilled
        } catch {
          patches.forEach((patch) => patch.undo())
        }
      }
    }),
    setFlaky: build.mutation<void, { runId: string; storyIds: readonly string[]; isFlaky: boolean }>({
      query: ({ runId, ...body }) => ({ url: `/runs/${runId}/flaky-stories`, method: "PUT", body }),
      invalidatesTags: ["Components", "Runs"]
    }),
    invite: build.mutation<void, { email: string }>({
      query: (body) => ({ url: "/invitations", method: "POST", body }),
      invalidatesTags: ["Team"]
    }),
    getProjectDetails: build.query<ProjectDetails, void>({
      query: () => "/project/details",
      providesTags: ["ProjectDetails"]
    }),
    getOrganization: build.query<OrganizationDetails, void>({
      query: () => "/organization",
      providesTags: ["Organization"]
    }),
    updateOrganization: build.mutation<void, OrganizationChange>({
      query: (body) => ({ url: "/organization", method: "PATCH", body }),
      // Projects say which organization they are in.
      invalidatesTags: ["Organization", "OrganizationPeople", "NewProject", "ProjectDetails", "Runs", "Teams"],
      onQueryStarted(change, { dispatch, queryFulfilled }) {
        const update = dispatch(
          reviewApi.util.updateQueryData("getOrganization", undefined, (organization) => ({
            ...organization,
            ...change
          }))
        )

        queryFulfilled.catch(update.undo)
      }
    }),
    addDomain: build.mutation<OrganizationDomain, string>({
      query: (name) => ({ url: "/organization/domains", method: "POST", body: { name } }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data: added } = await queryFulfilled

          // The dialog goes on with the record of the new domain right away.
          dispatch(
            reviewApi.util.updateQueryData("getOrganization", undefined, (organization) => ({
              ...organization,
              domains: [...organization.domains, added]
            }))
          )
        } catch {
          // The dialog says what went wrong.
        }
      }
    }),
    checkDomain: build.mutation<OrganizationDomain, string>({
      query: (name) => ({ url: `/organization/domains/${encodeURIComponent(name)}/check`, method: "POST", body: {} }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data: checked } = await queryFulfilled

          // The dialog shows the new record right away.
          dispatch(
            reviewApi.util.updateQueryData("getOrganization", undefined, (organization) => ({
              ...organization,
              domains: organization.domains.map((domain) => (domain.name === checked.name ? checked : domain))
            }))
          )
        } catch {
          // The page says what went wrong.
        }
      }
    }),
    removeDomain: build.mutation<void, string>({
      query: (name) => ({ url: `/organization/domains/${encodeURIComponent(name)}`, method: "DELETE", body: {} }),
      invalidatesTags: ["Organization"]
    }),
    getOrganizationProjects: build.query<readonly ProjectChoice[], void>({
      query: () => "/organization/projects",
      providesTags: ["Runs"]
    }),
    getOrganizationTeams: build.query<OrganizationTeams, void>({ query: () => "/teams", providesTags: ["Teams"] }),
    getOrganizationTeam: build.query<OrganizationTeamDetails, string>({ query: teamPath, providesTags: ["Teams"] }),
    createTeam: build.mutation<{ teamId: string }, NewTeam>({
      query: (body) => ({ url: "/teams", method: "POST", body }),
      invalidatesTags: TEAM_CHANGES
    }),
    renameTeam: build.mutation<void, { id: string; name: string }>({
      query: ({ id, name }) => ({ url: teamPath(id), method: "PATCH", body: { name } }),
      invalidatesTags: TEAM_CHANGES
    }),
    deleteTeam: build.mutation<void, { id: string; opensTo: OpensTo }>({
      query: ({ id, opensTo }) => ({ url: teamPath(id), method: "DELETE", body: { opensTo } }),
      invalidatesTags: TEAM_CHANGES
    }),
    addTeamPeople: build.mutation<void, { id: string; personIds: readonly string[] }>({
      query: ({ id, personIds }) => ({ url: `${teamPath(id)}/people`, method: "POST", body: { personIds } }),
      invalidatesTags: TEAM_CHANGES
    }),
    removeTeamPerson: build.mutation<void, { id: string; personId: string }>({
      query: ({ id, personId }) => ({
        url: `${teamPath(id)}/people/${encodeURIComponent(personId)}`,
        method: "DELETE",
        body: {}
      }),
      invalidatesTags: TEAM_CHANGES
    }),
    addTeamProjects: build.mutation<void, { id: string; projectIds: readonly string[] }>({
      query: ({ id, projectIds }) => ({ url: `${teamPath(id)}/projects`, method: "POST", body: { projectIds } }),
      invalidatesTags: TEAM_CHANGES
    }),
    setTeamApproval: build.mutation<void, { id: string; projectId: string; approval: TeamApproval }>({
      query: ({ id, projectId, approval }) => ({
        url: `${teamPath(id)}/projects/${encodeURIComponent(projectId)}`,
        method: "PATCH",
        body: { approval }
      }),
      invalidatesTags: ["Teams"],
      onQueryStarted({ id, projectId, approval }, { dispatch, queryFulfilled }) {
        const update = dispatch(
          reviewApi.util.updateQueryData("getOrganizationTeam", id, (team) => ({
            ...team,
            projects: team.projects.map((project) => (project.id === projectId ? { ...project, approval } : project))
          }))
        )

        queryFulfilled.catch(update.undo)
      }
    }),
    removeTeamProject: build.mutation<void, { id: string; projectId: string }>({
      query: ({ id, projectId }) => ({
        url: `${teamPath(id)}/projects/${encodeURIComponent(projectId)}`,
        method: "DELETE",
        body: {}
      }),
      invalidatesTags: TEAM_CHANGES
    }),
    getOrganizationPeople: build.query<OrganizationPeople, void>({
      query: () => "/organization/people",
      providesTags: ["OrganizationPeople"]
    }),
    invitePeople: build.mutation<void, NewInvitations>({
      query: (body) => ({ url: "/organization/people", method: "POST", body }),
      invalidatesTags: ["OrganizationPeople"]
    }),
    sendInvitationAgain: build.mutation<void, string>({
      query: (id) => ({ url: `${personPath(id)}/invitation`, method: "POST", body: {} }),
      invalidatesTags: ["OrganizationPeople"]
    }),
    changeOrganizationPerson: build.mutation<void, OrganizationPersonChange & { id: string }>({
      query: ({ id, ...body }) => ({ url: personPath(id), method: "PATCH", body }),
      invalidatesTags: TEAM_CHANGES,
      onQueryStarted({ id, role }, { dispatch, queryFulfilled }) {
        if (!role) {
          return
        }

        const update = dispatch(
          reviewApi.util.updateQueryData("getOrganizationPeople", undefined, ({ people, ...organization }) => ({
            ...organization,
            people: people.map((person) => (person.id === id ? { ...person, role } : person))
          }))
        )

        queryFulfilled.catch(update.undo)
      }
    }),
    removeOrganizationPerson: build.mutation<void, string>({
      query: (id) => ({ url: personPath(id), method: "DELETE", body: {} }),
      invalidatesTags: TEAM_CHANGES
    }),
    // A choice changes on the page right away, and goes back when it can't be saved. So a second one builds on the first.
    updateProject: build.mutation<void, ProjectChange>({
      query: (body) => ({ url: "/project", method: "PATCH", body }),
      async onQueryStarted(change, { dispatch, queryFulfilled }) {
        const update = dispatch(
          reviewApi.util.updateQueryData("getProjectDetails", undefined, (details) => ({ ...details, ...change }))
        )

        await queryFulfilled.catch(() => update.undo())
      },
      invalidatesTags: ["NewProject", "Project", "ProjectDetails", "Runs", "Teams"]
    }),
    getChecks: build.query<ProjectChecks, void>({
      query: () => "/checks"
    }),
    openChecksPullRequest: build.mutation<SetupPullRequest, Checks>({
      query: (body) => ({ url: "/checks/pull-request", method: "POST", body }),
      // GitHub can take a moment to list a new pull request, so asking for it again could miss it.
      async onQueryStarted(settings, { dispatch, queryFulfilled }) {
        const { data: result } = await queryFulfilled.catch(() => ({ data: null }))

        if (result?.kind === "opened") {
          const { pullRequest } = result
          dispatch(
            reviewApi.util.updateQueryData("getChecks", undefined, (checks) => ({
              ...checks,
              proposal: { settings, pullRequest }
            }))
          )
        }
      }
    }),
    // A setting changes on the page right away, and goes back when it can't be saved. Without that, a second change could
    // be made to settings that don't have the first one yet.
    saveEmailSettings: build.mutation<void, EmailSettings>({
      query: (body) => ({ url: "/settings/email", method: "PUT", body }),
      invalidatesTags: ["EmailSettings"],
      onQueryStarted(settings, { dispatch, queryFulfilled }) {
        const change = dispatch(reviewApi.util.updateQueryData("getEmailSettings", undefined, () => settings))
        queryFulfilled.catch(change.undo)
      }
    }),
    updateReviewSettings: build.mutation<void, ReviewSettingsChange>({
      query: (body) => ({ url: "/settings/reviews", method: "PATCH", body }),
      invalidatesTags: ["ReviewSettings", "Runs"],
      onQueryStarted(next, { dispatch, queryFulfilled }) {
        const change = dispatch(
          reviewApi.util.updateQueryData("getReviewSettings", undefined, (settings) => ({ ...settings, ...next }))
        )

        queryFulfilled.catch(change.undo)
      }
    }),
    addReviewRule: build.mutation<void, NewReviewRule>({
      query: (body) => ({ url: "/settings/reviews/rules", method: "POST", body }),
      invalidatesTags: ["ReviewSettings"]
    }),
    updateReviewRule: build.mutation<void, { id: string; change: Partial<NewReviewRule> }>({
      query: ({ id, change }) => ({
        url: `/settings/reviews/rules/${encodeURIComponent(id)}`,
        method: "PATCH",
        body: change
      }),
      invalidatesTags: ["ReviewSettings"],
      onQueryStarted({ id, change: { isOptional, condition } }, { dispatch, queryFulfilled }) {
        const change = dispatch(
          reviewApi.util.updateQueryData("getReviewSettings", undefined, (settings) => ({
            ...settings,
            rules: settings.rules.map((rule): ReviewRule =>
              rule.id === id
                ? { ...rule, isOptional: isOptional ?? rule.isOptional, condition: condition ?? rule.condition }
                : rule
            )
          }))
        )

        queryFulfilled.catch(change.undo)
      }
    }),
    removeReviewRule: build.mutation<void, string>({
      query: (id) => ({ url: `/settings/reviews/rules/${encodeURIComponent(id)}`, method: "DELETE", body: {} }),
      invalidatesTags: ["ReviewSettings"],
      onQueryStarted(id, { dispatch, queryFulfilled }) {
        const change = dispatch(
          reviewApi.util.updateQueryData("getReviewSettings", undefined, (settings) => ({
            ...settings,
            rules: settings.rules.filter((rule) => rule.id !== id)
          }))
        )

        queryFulfilled.catch(change.undo)
      }
    })
  })
})

export const {
  useAddTeamPeopleMutation,
  useAddTeamProjectsMutation,
  useCreateTeamMutation,
  useDeleteTeamMutation,
  useGetOrganizationPeopleQuery,
  useGetOrganizationProjectsQuery,
  useChangeOrganizationPersonMutation,
  useInvitePeopleMutation,
  useRemoveOrganizationPersonMutation,
  useSendInvitationAgainMutation,
  useGetOrganizationTeamQuery,
  useGetOrganizationTeamsQuery,
  useRemoveTeamPersonMutation,
  useRemoveTeamProjectMutation,
  useRenameTeamMutation,
  useSetTeamApprovalMutation,
  useAddDomainMutation,
  useCheckDomainMutation,
  useGetOrganizationQuery,
  useRemoveDomainMutation,
  useUpdateOrganizationMutation,
  useAcceptInvitationMutation,
  useAddMessageMutation,
  useAddReviewRuleMutation,
  useCheckCaptureServiceQuery,
  useCreateOrganizationMutation,
  useCreateProjectMutation,
  useDeleteProjectMutation,
  useFindPeopleQuery,
  useFindStorybooksQuery,
  useGetAccessibilityQuery,
  useLazyGetAccessibilityQuery,
  useGetIssueSummaryQuery,
  useGetIssueComponentsQuery,
  useGetAccessToQuery,
  useGetApproversQuery,
  useGetComponentQuery,
  useGetComponentsQuery,
  useGetConversationsQuery,
  useGetEmailSettingsQuery,
  useGetFoldersQuery,
  useGetGroupQuery,
  useGetLastStepsQuery,
  useGetNewOrganizationOptionsQuery,
  useGetNewProjectOptionsQuery,
  useGetNoticesInfiniteQuery,
  useGetPersonQuery,
  useGetProjectDetailsQuery,
  useGetProjectQuery,
  useGetFirstRunQuery,
  useGetProjectSetupQuery,
  useOpenSetupPullRequestMutation,
  useGetChecksQuery,
  useOpenChecksPullRequestMutation,
  useFindBranchesQuery,
  useOpenStartPullRequestMutation,
  useGetProjectsQuery,
  useGetProjectUsageQuery,
  useGetRepositoriesQuery,
  useGetTeamProjectsQuery,
  useGetUnreadNoticeCountQuery,
  useMarkNoticesReadMutation,
  useGetReviewAccessQuery,
  useGetReviewSettingsQuery,
  useGetRunQuery,
  useGetOverviewQuery,
  useGetStoryQuery,
  useLazyGetStoryQuery,
  useGetLinesQuery,
  useLazyGetLinesQuery,
  useGetFirstComponentsQuery,
  useGetSkippedQuery,
  useGetRunsQuery,
  useGetTeamQuery,
  useInviteMutation,
  useJoinOrganizationMutation,
  useLazySearchQuery,
  useRemindReviewerMutation,
  useRemoveReviewersMutation,
  useRemoveReviewRuleMutation,
  useRunAgainMutation,
  useSaveEmailSettingsMutation,
  useUpdateProjectMutation,
  useSearchQuery,
  useSetFlakyMutation,
  useSetReviewersMutation,
  useStartConversationMutation,
  useStartRunMutation,
  useSubmitReviewMutation,
  useUpdateConversationMutation,
  useUpdateMessageMutation,
  useUpdateReviewRuleMutation,
  useUpdateReviewSettingsMutation,
  useWithdrawReviewMutation
} = reviewApi
