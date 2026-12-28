import { useSignOutMutation } from "../../../shared/api/signInApi.ts"

/** Signs someone out, and leads them back to this page after they signed in as someone else. */
export function useOtherAccount() {
  const [signOut, { error, isLoading }] = useSignOutMutation()

  async function switchAccount() {
    const { pathname, search } = location
    const signedOut = await signOut()

    if (!signedOut.error) {
      // Loads the app again, so that nothing of this person stays in its memory.
      location.assign(`/sign-in?${new URLSearchParams({ page: `${pathname}${search}` }).toString()}`)
    }
  }

  return { switchAccount, isSwitching: isLoading, error }
}
