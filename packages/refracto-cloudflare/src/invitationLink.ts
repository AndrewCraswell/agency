import { NotFoundException, type Invitation, type WorkOS } from "@workos-inc/node"

/** Where the emails lead. WorkOS has this address in its settings, and adds the invitation. */
export const INVITATION_LINK = "/invitation"

/** The app's page for someone who answers an invitation. */
const ANSWER_PAGE = "/organizations/new"

/** Returns the secret from the email, for a page that belongs to an invitation. */
export function readInvitationToken({ pathname, searchParams }: URL): string | null {
  if (pathname === INVITATION_LINK) {
    return searchParams.get("invitation_token")
  }

  return pathname === ANSWER_PAGE ? searchParams.get("invitation") : null
}

export const answerPage = (token: string) => `${ANSWER_PAGE}?${new URLSearchParams({ invitation: token }).toString()}`

/** Returns null when WorkOS doesn't know it. */
export async function findInvitation(
  { userManagement: users }: Pick<WorkOS, "userManagement">,
  token: string
): Promise<Invitation | null> {
  try {
    return await users.findInvitationByToken(token)
  } catch (error) {
    if (error instanceof NotFoundException) {
      return null
    }

    throw error
  }
}

/**
 * Lets the invited address sign in, also while nobody else can make an account. It doesn't put anyone into the
 * organization in Refracto, because the person still decides that. WorkOS could take the secret together with the
 * sign-in, but it uses up the invitation when someone signs in with another address first.
 */
export async function letInvitedSignIn(workos: Pick<WorkOS, "userManagement">, token: string): Promise<void> {
  const invitation = await findInvitation(workos, token)

  if (invitation?.state === "pending") {
    await workos.userManagement.acceptInvitation(invitation.id)
  }
}
