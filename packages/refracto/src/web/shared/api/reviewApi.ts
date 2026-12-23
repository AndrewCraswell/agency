import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type {
  AccessibilityOverview,
  ComponentDetails,
  ComponentSummary,
  Project,
  ProjectSettings,
  ReviewSubmission,
  RunDetails,
  RunSummary,
  SearchResults,
  TeamMember
} from "../../../review/model.ts"
import type { AreaChoice, NewComment, SignInProvider } from "../../../review/source.ts"

/** Everything the app reads from the review server and sends to it. */
export const reviewApi = createApi({
  reducerPath: "review",
  baseQuery: fetchBaseQuery({ baseUrl: "/api" }),
  tagTypes: ["Accessibility", "Components", "Project", "Runs", "Team"],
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
    search: build.query<SearchResults, string>({ query: (text) => ({ url: "/search", params: { text } }) }),

    submitReview: build.mutation<void, { runId: string; submission: ReviewSubmission }>({
      query: ({ runId, submission }) => ({ url: `/runs/${runId}/review`, method: "POST", body: submission }),
      invalidatesTags: ["Accessibility", "Components", "Runs"]
    }),
    startRun: build.mutation<{ runId: string }, { branch: string }>({
      query: (body) => ({ url: "/runs", method: "POST", body }),
      invalidatesTags: ["Runs"]
    }),
    runAgain: build.mutation<{ runId: string }, string>({
      query: (runId) => ({ url: `/runs/${runId}/again`, method: "POST", body: {} }),
      invalidatesTags: ["Runs"]
    }),
    assignReviewer: build.mutation<void, { runId: string; personId: string }>({
      query: ({ runId, personId }) => ({ url: `/runs/${runId}/reviewer`, method: "PUT", body: { personId } }),
      invalidatesTags: ["Runs"]
    }),
    addComment: build.mutation<void, { runId: string; comment: NewComment }>({
      query: ({ runId, comment }) => ({ url: `/runs/${runId}/comments`, method: "POST", body: comment }),
      invalidatesTags: ["Runs"]
    }),
    resolveComment: build.mutation<void, { runId: string; commentId: string }>({
      query: ({ runId, commentId }) => ({ url: `/runs/${runId}/comments/${commentId}`, method: "DELETE", body: {} }),
      invalidatesTags: ["Runs"]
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
  useAddCommentMutation,
  useAssignReviewerMutation,
  useGetAccessibilityQuery,
  useGetComponentQuery,
  useGetComponentsQuery,
  useGetProjectQuery,
  useGetRunQuery,
  useGetRunsQuery,
  useGetTeamQuery,
  useInviteMutation,
  useResolveCommentMutation,
  useRunAgainMutation,
  useSaveSettingsMutation,
  useSearchQuery,
  useSetAreaIgnoredMutation,
  useSetFlakyMutation,
  useSignInMutation,
  useStartRunMutation,
  useSubmitReviewMutation
} = reviewApi
