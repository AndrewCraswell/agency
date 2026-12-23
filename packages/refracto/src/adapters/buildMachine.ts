/** Whether this is a CI machine. Azure Pipelines sets only its own variable. */
export function isBuildMachine(environment: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(environment.CI || environment.TF_BUILD)
}
