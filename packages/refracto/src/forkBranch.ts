/** Names a fork's branch after its owner too, such as `ada:main`, because it isn't the project's own branch of that name. */
export function nameForkBranch(owner: string, branch: string): string {
  return `${owner}:${branch}`
}

/** Git allows no colon in a branch's own name. */
export function isForkBranch(branch: string): boolean {
  return branch.includes(":")
}
