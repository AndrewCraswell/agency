import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type { TerminalConnectionState, WaitingTerminal } from "../../../review/terminalSignIn.ts"
import { reviewApi } from "./reviewApi.ts"

/** The ways to sign in that lead to another website and back. */
export type SignInProvider = "github" | "google"

export type SignInWay = SignInProvider | "email"

export interface Account {
  id: string
  name: string
  email: string
  /** Their accounts where repositories are, such as at `github.com`. */
  connections: readonly { host: string; account: string; state: "connected" | "expired" }[]
}

/** Everything the app asks the server about signing in. It isn't about one project, so it has addresses of its own. */
export const signInApi = createApi({
  reducerPath: "signIn",
  baseQuery: fetchBaseQuery({ baseUrl: "/auth" }),
  tagTypes: ["Account"],
  endpoints: (build) => ({
    /** The ways that this dashboard offers, in their order. */
    getSignInWays: build.query<SignInWay[], void>({ query: () => "/ways" }),
    getAccount: build.query<Account, void>({ query: () => "/account", providesTags: ["Account"] }),
    disconnect: build.mutation<void, string>({
      query: (host) => ({ url: `/connections/${host}`, method: "DELETE", body: {} }),
      invalidatesTags: (_, error) => (error ? [] : ["Account"]),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled
          // The page for a new project lists what the account can reach.
          dispatch(reviewApi.util.invalidateTags(["NewProject"]))
        } catch {
          // The account is still connected, and the dialog says why.
        }
      }
    }),
    /** The page can belong to an invitation, which lets someone without an account in. */
    sendCode: build.mutation<void, { email: string; page: string }>({
      query: (body) => ({ url: "/code", method: "POST", body })
    }),
    signInWithCode: build.mutation<void, { email: string; code: string }>({
      query: (body) => ({ url: "/session", method: "POST", body })
    }),
    /** The address of someone who comes from GitHub or Google and still has to confirm it. */
    getUnconfirmedEmail: build.query<{ email: string }, void>({ query: () => "/email", keepUnusedDataFor: 0 }),
    confirmEmail: build.mutation<void, { code: string }>({
      query: (body) => ({ url: "/email", method: "POST", body })
    }),
    sendConfirmation: build.mutation<void, void>({
      query: () => ({ url: "/email/code", method: "POST", body: {} })
    }),
    /** The computer whose terminal shows this code. */
    findTerminal: build.query<WaitingTerminal, string>({
      query: (code) => ({ url: "/terminal/code", method: "POST", body: { code } }),
      transformErrorResponse: (error, meta) => ({ ...error, waitSeconds: readWait(meta?.response) })
    }),
    answerTerminal: build.mutation<void, { code: string; isApproved: boolean }>({
      query: (body) => ({ url: "/terminal/answer", method: "POST", body })
    }),
    /** Says yes to the terminal that wants to connect an account. Returns the service's own page, which comes next. */
    leaveToConnect: build.mutation<{ address: string }, string>({
      query: (code) => ({ url: "/terminal/connection/leave", method: "POST", body: { code } })
    }),
    /** Whether the terminal has its connection. */
    getTerminalConnection: build.query<TerminalConnectionState, string>({
      query: (code) => ({ url: "/terminal/connection/state", method: "POST", body: { code } })
    }),
    signOut: build.mutation<void, void>({ query: () => ({ url: "/sign-out", method: "POST", body: {} }) })
  })
})

export const {
  useAnswerTerminalMutation,
  useConfirmEmailMutation,
  useDisconnectMutation,
  useGetAccountQuery,
  useGetSignInWaysQuery,
  useGetTerminalConnectionQuery,
  useGetUnconfirmedEmailQuery,
  useFindTerminalQuery,
  useLazyFindTerminalQuery,
  useLazyGetAccountQuery,
  useLeaveToConnectMutation,
  useSendCodeMutation,
  useSendConfirmationMutation,
  useSignInWithCodeMutation,
  useSignOutMutation
} = signInApi

/** How long the server wants someone to wait after too many tries. */
const readWait = (response?: Response) => Number(response?.headers.get("retry-after") ?? 0)

/** Leads to the provider, and back to a page of the app. */
export function signInUrl(provider: SignInProvider, page: string): string {
  return `/auth/${provider}?${new URLSearchParams({ page }).toString()}`
}

export const GITHUB = "github.com"

export interface ConnectOptions {
  /** Whether GitHub asks which account to use. Without it, GitHub takes the one that is signed in there. */
  choosesAccount?: boolean
}

/** Where someone who signed in with GitHub goes first. The server only stops them there if an account is missing. */
export const connectOfferUrl = (page: string) =>
  `/auth/connections/${GITHUB}/offer?${new URLSearchParams({ page }).toString()}`

/** Leads to GitHub to connect someone's account, and back to a page of the app. */
export function connectUrl(page: string, { choosesAccount = false }: ConnectOptions = {}): string {
  const params = new URLSearchParams({ page, ...(choosesAccount && { choose: "account" }) })

  return `/auth/connections/${GITHUB}?${params.toString()}`
}
