/** What the review app offers but Refracto can't do yet. docs/remaining-work.md says what each one needs. */
export const remainingFeatures = {
  azureDevOps: "Azure DevOps isn’t available yet",
  captureOnAws: "Taking pictures in your own AWS isn’t available yet",
  captureOnAzure: "Taking pictures in your own Azure isn’t available yet",
  changedReviews: "Changing a review isn’t available yet",
  organizationPeople: "The list of people isn’t available yet",
  organizationSettings: "Organization settings aren’t available yet",
  organizationTeams: "Teams aren’t available yet",
  comments: "Comments aren’t available yet",
  editorOnTheWeb: "VS Code for the web isn’t available yet",
  emails: "Emails aren’t available yet",
  fullLog: "The full log isn’t available yet",
  guestsWithAccount: "Inviting a guest who already has a Refracto account isn’t available yet",
  inbox: "The inbox isn’t available yet",
  invitations: "Inviting people isn’t available yet",
  joiningOrganizations: "Joining an organization isn’t available yet",
  newOrganizations: "Setting up an organization isn’t available yet",
  newProjects: "Creating projects isn’t available yet",
  nameAndFolder: "Changing the name and the folder isn’t available yet",
  people: "Finding people isn’t available yet",
  projectDetails: "Changing a project isn’t available yet",
  projectFolder: "Changing the folder isn’t available yet",
  projectSettings: "Changing project settings here isn’t available yet",
  reviewRules: "Review rules aren’t available yet",
  reviewers: "Choosing reviewers isn’t available yet",
  runAgain: "Running again from here isn’t available yet",
  signIn: "Signing in isn’t available yet",
  startRun: "Starting a run from here isn’t available yet",
  teamApprovals: "Requiring a team’s approval isn’t available yet",
  team: "The team page isn’t available yet"
} as const

export type RemainingFeature = keyof typeof remainingFeatures

export class NotImplementedError extends Error {
  readonly feature: RemainingFeature

  constructor(feature: RemainingFeature) {
    super(remainingFeatures[feature])
    this.name = "NotImplementedError"
    this.feature = feature
  }
}

/** Stands in for work that isn't built yet. The app tells the person, and nothing pretends to have worked. */
export function notImplemented(feature: RemainingFeature): never {
  throw new NotImplementedError(feature)
}
