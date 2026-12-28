/**
 * A folder of a repository can only be one project, in one organization. The message doesn't say whose it is, because
 * it can be one that the person shouldn't know about, in their own organization too.
 */
export class ProjectTakenError extends Error {
  constructor() {
    super("This folder is already a project. It may be one that you can’t open.")
    this.name = "ProjectTakenError"
  }
}
