import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type { RepositoryFolder } from "../../../review/listFolders.ts"
import type {
  AccessibilityOverview,
  Approver,
  CompanyChange,
  CompanyDetails,
  CompanyDomain,
  CompanyPeople,
  CompanyProjects,
  CompanyTeamDetails,
  CompanyTeams,
  ComponentDetails,
  ComponentSummary,
  Conversation,
  EmailSettings,
  NewCompanyOptions,
  NewProjectOptions,
  Notice,
  OpensTo,
  PeopleGroupDetails,
  PeopleSearch,
  Project,
  ProjectChange,
  ProjectChoice,
  ProjectDetails,
  ProjectSettings,
  FirstRun,
  LastSteps,
  ProjectSetup,
  ProjectStorybook,
  ProjectUsage,
  ReviewRule,
  ReviewAccess,
  ReviewSettings,
  ReviewSubmission,
  RunDetails,
  RunSummary,
  SearchQuery,
  SearchResults,
  SomeoneDetails,
  TeamApproval,
  TeamDetails,
  TeamMember,
  ListedRepository
} from "../../../review/model.ts"
import type {
  CompanyPersonChange,
  ConversationChange,
  MessageChange,
  NewConversation,
  NewInvitations,
  NewMessage,
  NewProject,
  NewTeam,
  NewReviewRule,
  ReviewerChoice,
  ReviewSettingsChange
} from "../../../review/source.ts"
import { projectAddress } from "../projectAddress.ts"

const conversationUrl = (runId: string, conversationId: string) => `/runs/${runId}/conversations/${conversationId}`

/** Projects say which teams they have, and whom they are open to. */
const TEAM_CHANGES = ["CompanyPeople", "NewProject", "ProjectDetails", "Runs", "Teams"] as const

const personPath = (id: string) => `/company/people/${encodeURIComponent(id)}`
const teamPath = (id: string) => `/teams/${encodeURIComponent(id)}`

/** Everything the app reads from the review server and sends to it. */
export const reviewApi = createApi({
  reducerPath: "review",
  baseQuery: fetchBaseQuery({ baseUrl: `${projectAddress}/api` }),
  tagTypes: [
    "Accessibility",
    "Company",
    "CompanyPeople",
    "Components",
    "Conversations",
    "EmailSettings",
    "NewProject",
    "Notices",
    "Project",
    "ProjectDetails",
    "ReviewSettings",
    "Runs",
    "Team",
    "Teams"
  ],
  refetchOnFocus: true,
  endpoints: (build) => ({
    getProjects: build.query<readonly CompanyProjects[], string>({
      query: (text) => ({ url: "/projects", params: text ? { text } : undefined }),
      providesTags: ["Runs"]
    }),
    getTeamProjects: build.query<TeamDetails, string>({
      query: (id) => `/projects/teams/${encodeURIComponent(id)}`,
      providesTags: ["Runs"]
    }),
    getNewCompanyOptions: build.query<NewCompanyOptions, string | null>({
      query: (invitation) => ({ url: "/new-company", params: invitation ? { invitation } : undefined }),
      // Someone who comes back can have another invitation by then.
      keepUnusedDataFor: 0
    }),
    createCompany: build.mutation<{ companyId: string }, string>({
      query: (name) => ({ url: "/companies", method: "POST", body: { name } }),
      invalidatesTags: ["Runs", "NewProject", "Teams"]
    }),
    joinCompany: build.mutation<void, string>({
      query: (id) => ({ url: `/companies/${encodeURIComponent(id)}/join`, method: "POST", body: {} }),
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
    getRun: build.query<RunDetails, string>({
      query: (id) => `/runs/${encodeURIComponent(id)}`,
      providesTags: ["Runs"]
    }),
    getComponents: build.query<readonly ComponentSummary[], void>({
      query: () => "/components",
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
    getNotices: build.query<readonly Notice[], void>({ query: () => "/inbox", providesTags: ["Notices"] }),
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
      providesTags: ["CompanyPeople"]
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
      invalidatesTags: ["Runs"]
    }),
    startRun: build.mutation<{ runId: string }, { branch: string }>({
      query: (body) => ({ url: "/runs", method: "POST", body }),
      invalidatesTags: ["Runs"]
    }),
    runAgain: build.mutation<{ runId: string }, string>({
      query: (runId) => ({ url: `/runs/${runId}/again`, method: "POST", body: {} }),
      invalidatesTags: ["Runs"]
    }),
    setReviewer: build.mutation<void, { runId: string; choice: ReviewerChoice }>({
      query: ({ runId, choice: { personId, isOptional } }) => ({
        url: `/runs/${runId}/reviewers/${personId}`,
        method: "PUT",
        body: { isOptional }
      }),
      invalidatesTags: ["Runs"]
    }),
    removeReviewer: build.mutation<void, { runId: string; personId: string }>({
      query: ({ runId, personId }) => ({ url: `/runs/${runId}/reviewers/${personId}`, method: "DELETE", body: {} }),
      invalidatesTags: ["Runs"]
    }),
    remindReviewer: build.mutation<void, { runId: string; personId: string }>({
      query: ({ runId, personId }) => ({
        url: `/runs/${runId}/reviewers/${personId}/reminder`,
        method: "POST",
        body: {}
      })
    }),
    startConversation: build.mutation<{ conversationId: string }, { runId: string; conversation: NewConversation }>({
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
    setNoticesUnread: build.mutation<void, { ids: readonly string[]; isUnread: boolean }>({
      query: (body) => ({ url: "/inbox", method: "PUT", body }),
      invalidatesTags: ["Notices"]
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
    getCompany: build.query<CompanyDetails, void>({ query: () => "/company", providesTags: ["Company"] }),
    updateCompany: build.mutation<void, CompanyChange>({
      query: (body) => ({ url: "/company", method: "PATCH", body }),
      // Projects say which company they are in.
      invalidatesTags: ["Company", "CompanyPeople", "NewProject", "ProjectDetails", "Runs", "Teams"],
      onQueryStarted(change, { dispatch, queryFulfilled }) {
        const update = dispatch(
          reviewApi.util.updateQueryData("getCompany", undefined, (company) => ({ ...company, ...change }))
        )

        queryFulfilled.catch(update.undo)
      }
    }),
    addDomain: build.mutation<CompanyDomain, string>({
      query: (name) => ({ url: "/company/domains", method: "POST", body: { name } }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data: added } = await queryFulfilled

          // The dialog goes on with the record of the new domain right away.
          dispatch(
            reviewApi.util.updateQueryData("getCompany", undefined, (company) => ({
              ...company,
              domains: [...company.domains, added]
            }))
          )
        } catch {
          // The dialog says what went wrong.
        }
      }
    }),
    checkDomain: build.mutation<void, string>({
      query: (name) => ({ url: `/company/domains/${encodeURIComponent(name)}/check`, method: "POST", body: {} }),
      invalidatesTags: ["Company"]
    }),
    removeDomain: build.mutation<void, string>({
      query: (name) => ({ url: `/company/domains/${encodeURIComponent(name)}`, method: "DELETE", body: {} }),
      invalidatesTags: ["Company"]
    }),
    getCompanyProjects: build.query<readonly ProjectChoice[], void>({
      query: () => "/company/projects",
      providesTags: ["Runs"]
    }),
    getCompanyTeams: build.query<CompanyTeams, void>({ query: () => "/teams", providesTags: ["Teams"] }),
    getCompanyTeam: build.query<CompanyTeamDetails, string>({ query: teamPath, providesTags: ["Teams"] }),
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
          reviewApi.util.updateQueryData("getCompanyTeam", id, (team) => ({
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
    getCompanyPeople: build.query<CompanyPeople, void>({
      query: () => "/company/people",
      providesTags: ["CompanyPeople"]
    }),
    invitePeople: build.mutation<void, NewInvitations>({
      query: (body) => ({ url: "/company/people", method: "POST", body }),
      invalidatesTags: ["CompanyPeople"]
    }),
    sendInvitationAgain: build.mutation<void, string>({
      query: (id) => ({ url: `${personPath(id)}/invitation`, method: "POST", body: {} }),
      invalidatesTags: ["CompanyPeople"]
    }),
    changeCompanyPerson: build.mutation<void, CompanyPersonChange & { id: string }>({
      query: ({ id, ...body }) => ({ url: personPath(id), method: "PATCH", body }),
      invalidatesTags: TEAM_CHANGES,
      onQueryStarted({ id, role }, { dispatch, queryFulfilled }) {
        if (!role) {
          return
        }

        const update = dispatch(
          reviewApi.util.updateQueryData("getCompanyPeople", undefined, ({ people, ...company }) => ({
            ...company,
            people: people.map((person) => (person.id === id ? { ...person, role } : person))
          }))
        )

        queryFulfilled.catch(update.undo)
      }
    }),
    removeCompanyPerson: build.mutation<void, string>({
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
    saveSettings: build.mutation<void, ProjectSettings>({
      query: (body) => ({ url: "/settings", method: "PUT", body }),
      invalidatesTags: ["Project"]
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
  useGetCompanyPeopleQuery,
  useGetCompanyProjectsQuery,
  useChangeCompanyPersonMutation,
  useInvitePeopleMutation,
  useRemoveCompanyPersonMutation,
  useSendInvitationAgainMutation,
  useGetCompanyTeamQuery,
  useGetCompanyTeamsQuery,
  useRemoveTeamPersonMutation,
  useRemoveTeamProjectMutation,
  useRenameTeamMutation,
  useSetTeamApprovalMutation,
  useAddDomainMutation,
  useCheckDomainMutation,
  useGetCompanyQuery,
  useRemoveDomainMutation,
  useUpdateCompanyMutation,
  useAcceptInvitationMutation,
  useAddMessageMutation,
  useAddReviewRuleMutation,
  useCheckCaptureServiceQuery,
  useCreateCompanyMutation,
  useCreateProjectMutation,
  useDeleteProjectMutation,
  useFindPeopleQuery,
  useFindStorybooksQuery,
  useGetAccessibilityQuery,
  useGetAccessToQuery,
  useGetApproversQuery,
  useGetComponentQuery,
  useGetComponentsQuery,
  useGetConversationsQuery,
  useGetEmailSettingsQuery,
  useGetFoldersQuery,
  useGetGroupQuery,
  useGetLastStepsQuery,
  useGetNewCompanyOptionsQuery,
  useGetNewProjectOptionsQuery,
  useGetNoticesQuery,
  useGetPersonQuery,
  useGetProjectDetailsQuery,
  useGetProjectQuery,
  useGetFirstRunQuery,
  useGetProjectSetupQuery,
  useGetProjectsQuery,
  useGetProjectUsageQuery,
  useGetRepositoriesQuery,
  useGetTeamProjectsQuery,
  useGetReviewAccessQuery,
  useGetReviewSettingsQuery,
  useGetRunQuery,
  useGetRunsQuery,
  useGetTeamQuery,
  useInviteMutation,
  useJoinCompanyMutation,
  useLazySearchQuery,
  useRemindReviewerMutation,
  useRemoveReviewerMutation,
  useRemoveReviewRuleMutation,
  useRunAgainMutation,
  useSaveEmailSettingsMutation,
  useSaveSettingsMutation,
  useUpdateProjectMutation,
  useSearchQuery,
  useSetFlakyMutation,
  useSetNoticesUnreadMutation,
  useSetReviewerMutation,
  useStartConversationMutation,
  useStartRunMutation,
  useSubmitReviewMutation,
  useUpdateConversationMutation,
  useUpdateMessageMutation,
  useUpdateReviewRuleMutation,
  useUpdateReviewSettingsMutation,
  useWithdrawReviewMutation
} = reviewApi
