/** The parts of Cloudflare's own types that a farm uses. */
declare module "cloudflare:workers" {
  /** An image from the Worker's config. Only Cloudflare knows what is in it. */
  export interface ContainerImage {
    readonly __image: never
  }

  /** An entrypoint of the Worker, for one container. */
  export interface EntrypointStub {
    fetch(request: Request): Promise<Response>
  }

  export interface ContainerStart {
    image: ContainerImage
    instance: { vcpu: number; memoryMib: number; diskMb: number }
    enableInternet: boolean
    env: Readonly<Record<string, string>>
  }

  export interface Container {
    readonly running: boolean
    /** By the names in the Worker's config. */
    readonly images: Readonly<Record<string, ContainerImage>>
    start(options: ContainerStart): void
    /** Resolves when the container ends, and rejects when it ends with an error. */
    monitor(): Promise<void>
    destroy(): Promise<void>
    /** Sends the container's requests for this host to an entrypoint of the Worker. */
    interceptOutboundHttp(host: string, entrypoint: EntrypointStub): Promise<void>
  }

  export interface DurableObjectState {
    readonly container?: Container
    /** What the object keeps when Cloudflare forgets it, such as when a new version of the Worker is deployed. */
    readonly storage: {
      get<Value>(key: string): Promise<Value | undefined>
      put<Value>(key: string, value: Value): Promise<void>
      setAlarm(time: number): Promise<void>
      deleteAlarm(): Promise<void>
      deleteAll(): Promise<void>
    }
    waitUntil(work: Promise<unknown>): void
  }

  export abstract class DurableObject<Environment> {
    constructor(state: DurableObjectState, environment: Environment)
    protected readonly ctx: DurableObjectState
    protected readonly env: Environment
  }

  export abstract class WorkerEntrypoint<Environment, Props> {
    constructor(context: { readonly props: Props }, environment: Environment)
    protected readonly ctx: { readonly props: Props }
    protected readonly env: Environment
  }
}
