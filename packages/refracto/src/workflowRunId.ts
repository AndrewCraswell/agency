/** Finds the workflow number in the ID of a run. Returns null for a run from somewhere else, such as someone's computer. */
export function findWorkflowRun(runId: string): number | null {
  const [, workflowRun] = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-(\d+)-\d+Z$/.exec(runId) ?? []

  return workflowRun === undefined ? null : Number(workflowRun)
}
