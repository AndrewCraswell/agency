/** A folder of a repository can only be one project, in one company. */
export class ProjectTakenError extends Error {
  constructor() {
    super("Another company already has this project.")
    this.name = "ProjectTakenError"
  }
}
