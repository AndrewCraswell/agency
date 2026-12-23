import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type {
  AccessibilityOverview,
  ComponentDetails,
  ComponentSummary,
  Conversation,
  Notice,
  PeopleGroupDetails,
  PeopleSearch,
  Project,
  ProjectSettings,
  ReviewSubmission,
  RunDetails,
  RunSummary,
  SearchResults,
  SomeoneDetails,
  TeamMember
} from "../../../review/model.ts"
import type {
  AreaChoice,
  ConversationChange,
  MessageChange,
  NewConversation,
  NewMessage,
  ReviewerChoice,
  SignInProvider
} from "../../../review/source.ts"

const conversationUrl = (runId: string, conversationId: string) => `/runs/${runId}/conversations/${conversationId}`

/** Everything the app reads from the review server and sends to it. */
export const reviewApi = createApi({
  reducerPath: "review",
  baseQuery: fetchBaseQuery({ baseUrl: "/api" }),
  tagTypes: ["Accessibility", "Components", "Conversations", "Notices", "Project", "Runs", "Team"],
  refetchOnFocus: true,
  endpoints: (build) => ({
    getProject: build.query<Project, void>({ query: () => "/project", providesTags: ["Project"] }),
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
    getTeam: build.query<readonly TeamMember[], void>({ query: () => "/team", providesTags: ["Team"] }),
    getConversations: build.query<readonly Conversation[], string>({
      query: (runId) => `/runs/${encodeURIComponent(runId)}/conversations`,
      providesTags: ["Conversations"]
    }),
    getNotices: build.query<readonly Notice[], void>({ query: () => "/inbox", providesTags: ["Notices"] }),
    findPeople: build.query<PeopleSearch, string>({ query: (text) => ({ url: "/people", params: { text } }) }),
    getPerson: build.query<SomeoneDetails, string>({ query: (id) => `/people/${encodeURIComponent(id)}` }),
    getGroup: build.query<PeopleGroupDetails, string>({ query: (id) => `/groups/${encodeURIComponent(id)}` }),
    search: build.query<SearchResults, string>({ query: (text) => ({ url: "/search", params: { text } }) }),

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
    setFlaky: build.mutation<void, { changeIds: readonly string[]; isFlaky: boolean }>({
      query: (body) => ({ url: "/flaky-stories", method: "PUT", body }),
      invalidatesTags: ["Components", "Runs"]
    }),
    setAreaIgnored: build.mutation<void, { runId: string; choice: AreaChoice }>({
      query: ({ runId, choice }) => ({ url: `/runs/${runId}/ignored-areas`, method: "PUT", body: choice }),
      invalidatesTags: ["Runs"]
    }),
    invite: build.mutation<void, { email: string }>({
      query: (body) => ({ url: "/invitations", method: "POST", body }),
      invalidatesTags: ["Team"]
    }),
    saveSettings: build.mutation<void, ProjectSettings>({
      query: (body) => ({ url: "/settings", method: "PUT", body }),
      invalidatesTags: ["Project"]
    }),
    signIn: build.mutation<void, { provider: SignInProvider }>({
      query: (body) => ({ url: "/sign-in", method: "POST", body }),
      invalidatesTags: ["Project"]
    })
  })
})

export const {
  useAddMessageMutation,
  useFindPeopleQuery,
  useGetAccessibilityQuery,
  useGetComponentQuery,
  useGetComponentsQuery,
  useGetConversationsQuery,
  useGetGroupQuery,
  useGetNoticesQuery,
  useGetPersonQuery,
  useGetProjectQuery,
  useGetRunQuery,
  useGetRunsQuery,
  useGetTeamQuery,
  useInviteMutation,
  useRemindReviewerMutation,
  useRemoveReviewerMutation,
  useRunAgainMutation,
  useSaveSettingsMutation,
  useSearchQuery,
  useSetAreaIgnoredMutation,
  useSetFlakyMutation,
  useSetNoticesUnreadMutation,
  useSetReviewerMutation,
  useSignInMutation,
  useStartConversationMutation,
  useStartRunMutation,
  useSubmitReviewMutation,
  useUpdateConversationMutation,
  useUpdateMessageMutation,
  useWithdrawReviewMutation
} = reviewApi
