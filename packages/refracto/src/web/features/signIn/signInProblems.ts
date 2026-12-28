/** Why someone came back without being signed in, and what to tell them. */
export const SIGN_IN_PROBLEMS = {
  interrupted: "You’re not signed in yet. Try again.",
  "no-account": "There’s no account for this email address. Ask your organization’s admin to invite you."
}

export type SignInProblem = keyof typeof SIGN_IN_PROBLEMS
