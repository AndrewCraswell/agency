import type { JsonFields } from "@repo/legislation-core/input"

/** Task tests provide only the result fields that the orchestration step consumes. */
export type TaskStub<
  Operation extends (...args: never[]) => Promise<object>,
  Fields extends keyof Awaited<ReturnType<Operation>>
> = (...args: Parameters<Operation>) => Promise<Pick<Awaited<ReturnType<Operation>>, Fields>>

export type TriggerTask = (taskId: string, payload: JsonFields, options?: JsonFields) => Promise<{ id: string }>
