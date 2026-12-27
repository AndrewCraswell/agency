/** A fork's branch has its owner's name in front, such as `ada:main`. Git allows no colon in a branch's own name. */
export function isForkBranch(branch: string): boolean {
  return branch.includes(":")
}
