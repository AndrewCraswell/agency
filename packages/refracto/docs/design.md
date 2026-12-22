# Refracto design

Status: proposal, waiting for agreement. "Refracto" is a working name.

Refracto takes a screenshot of every story in a Storybook, compares each one with an approved baseline, lets a person
accept or reject the differences, and tells CI whether the change can merge. It runs on the user's own machines, so cost
follows compute time and not the number of snapshots.

## How a run works

1. **Build** the Storybook once, or take a build that already exists.
2. **Plan** the captures: every story in `index.json`, multiplied by the configured modes and browsers.
3. **Capture** each planned screenshot in parallel workers.
4. **Compare** each image with its baseline. Matching hashes finish here, without decoding either image.
5. **Report** to the terminal, JSON, and JUnit, and exit with a code that CI can gate on.
6. **Review** the changes in the terminal. Accepting a change updates the baseline.

A mode is a named combination of viewport, color scheme, and Storybook globals, such as `dark-mobile`.

The plan is a sorted list with no machine-specific data. That is what later lets many machines each capture a slice of
the same build and merge their results.

## Baseline identity

A baseline is found by five values: **story ID, mode, browser, capture environment, and project**. Refracto never
compares or overwrites images across two different keys.

The capture environment is measured, not declared. At the start of a run, Refracto renders a small built-in test page
(text in each generic font family, a gradient, a shadow, and a rotated edge) and hashes the pixels. The environment ID
combines the OS, CPU architecture, browser version, and that hash, for example `windows-x64-chromium-151.0.7922.34-8ce6794d`.

Two machines share baselines only when they render the test page identically. A different font set, OS text renderer, or
browser flag gives a different ID.

**The cost of this choice:** a browser upgrade, or an OS update that changes text rendering, starts a new environment
whose images all need approval. Refracto says so and names the previous environment, so nobody has to review hundreds of
"new" stories one by one. A developer's PC and a CI runner will usually be two environments. The team gates on one, usually CI.

## Where baselines live

| Data | Location | In git? |
|---|---|---|
| Images, named by SHA-256 of the PNG file | An image store: a local folder, S3-compatible storage, or Azure Blob | Optional |
| Baseline manifest: one sorted line per story and mode, pointing at an image hash | `.refracto/baselines/<environment>.json` | Yes |
| Run records and review decisions | `.refracto/runs/` | No |

Keeping the small manifest in git gives each branch its own baselines, and merging a branch merges its approvals. Two
branches conflict only when they change neighboring lines or the same story. The images stay out of git.

## Repeatable rendering

Every capture uses one fixed rendering profile. Changing the profile changes the test page hash, so it also starts a new
environment.

- **Drawing:** software rendering, grayscale text smoothing, sRGB color, fixed device scale, hidden scrollbars and caret.
- **Time and randomness:** a fixed date and a seeded `Math.random`. Timers still run, because play functions need them.
- **Motion:** reduced motion is on, and CSS animations are finished before the screenshot.
- **Readiness:** wait for Storybook's `storyFinished` event, then for fonts and images to load.
- **Isolation:** every story gets its own page load and clean browser storage.
- **Network:** requests to other hosts are allowed and listed in the report, since they can make captures unrepeatable.

When a capture differs from its baseline, Refracto captures it a second time. If the two captures disagree with each
other, the story is reported as unstable, not just changed.

## Packages

| Package | Contents |
|---|---|
| `@repo/refracto` | CLI, engine, contracts, contract test suites, and adapters that need no extra SDK |
| `@repo/refracto-s3` | S3-compatible image store, using the AWS SDK |

Playwright is a peer dependency, so projects keep their own version. An adapter gets its own package only when it brings
an SDK. Both packages stay `private` until the public name is chosen.

## Adapter contracts

Adapters are plain objects returned by a factory and passed in `refracto.config.ts`. A contract enters the code together
with its first implementation, so none is designed on guesswork.

```ts
interface ImageStore {
  name: string
  has(hash: string): Promise<boolean>
  read(hash: string): Promise<Uint8Array | null>
  write(hash: string, image: Uint8Array): Promise<void> // writing the same hash twice is safe
}

interface PackageManager {
  name: string
  lockfiles: readonly string[] // used to detect which manager a project uses
  execCommand(binary: string, args: readonly string[]): { command: string; args: string[] }
}

interface StorybookBuilder {
  name: string
  supports(builderPackage: string): boolean
  buildArgs(outputDir: string): string[]
}

interface CaptureRunner {
  name: string
  open(browser: BrowserName): Promise<{ browser: Browser; os: string; arch: string; close(): Promise<void> }>
}

interface RecordStore {
  saveRun(run: RunRecord): Promise<void>
  loadRun(id?: string): Promise<RunRecord | null> // no ID means the latest run
  loadBaselines(environment: string): Promise<BaselineManifest>
  saveBaselines(manifest: BaselineManifest): Promise<void>
}

interface Reporter {
  name: string
  write(run: RunRecord, outputDir: string): Promise<string> // returns the file it wrote
}
```

A capture runner only supplies a Playwright `Browser`. The engine owns everything that happens in the page, so local,
self-hosted, and Azure browsers all capture the same way.

`@repo/refracto/contract-tests` exports a Vitest suite for each contract. Third-party adapters run the same suites as the built-in ones.

## What ships when

| Area | This milestone | Later |
|---|---|---|
| Storybook builders | Vite | webpack, Rspack/Rsbuild |
| Package managers | pnpm, npm | Yarn classic and Berry, Bun, Deno |
| Browsers | Chromium | Firefox, WebKit |
| Capture runners | Local Playwright | Remote Playwright endpoint, Azure Playwright Workspaces |
| Image storage | Local folder, S3-compatible | Azure Blob |
| Run and review records | Local files | Hosted store |
| CI | Exit codes and report files | GitHub Actions, Azure DevOps, generic fallback |
| Reports | JSON, JUnit | SARIF |
| Checks | Screenshots, play-function failures | Accessibility with axe-core |
| Story selection | Every story | Only affected stories, using `preview-stats.json` |
| Scale-out | One machine, many workers | Many machines sharing one build |

Affected-story selection will capture everything whenever the answer is uncertain: no stats file, no usable ancestor, a
change to Storybook config or a lockfile it can't read, or a changed file missing from the module graph.

## Commands and exit codes

| Command | Purpose |
|---|---|
| `refracto run` | Build, capture, compare, and report |
| `refracto review` | Step through changes and accept or reject each one |
| `refracto accept` and `refracto reject` | Decide without prompts, for all changes or named stories |

| Exit code | Meaning |
|---|---|
| 0 | Nothing to review |
| 1 | Unreviewed or rejected changes, new or removed stories, or a story that failed to render |
| 2 | Refracto could not finish the run |

New stories count as needing review, so a story can't merge without an approved baseline.

## Libraries

Already approved or in the stack guide: `commander`, `lilconfig`, `zod`, `@clack/prompts`, `picocolors`, and Playwright.

These need approval:

| Library | License | Used for |
|---|---|---|
| `pixelmatch` | ISC | Counting and drawing pixel differences |
| `pngjs`, with `@types/pngjs` | MIT | Decoding and encoding PNG files |
| `@aws-sdk/client-s3` | Apache-2.0 | The S3 package only; supports AWS sign-in, R2, and MinIO |

`odiff` reports faster comparisons but ships a native binary. Pixel comparison only runs on images whose hashes differ,
so its speed matters less here. The benchmark will show whether that holds.
