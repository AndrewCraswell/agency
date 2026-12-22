# Refracto

Visual regression testing for Storybook that runs on your own machine. Refracto takes a screenshot of every story,
compares it with an approved baseline, checks accessibility, and tells CI whether the change can merge. "Refracto" is a
working name.

It currently supports Storybooks built with Vite, projects that use pnpm, and local Chromium on Windows, macOS, and
Linux. It has only been tested on Windows. The [design](docs/design.md) covers how it works and what comes next, and the
[benchmark](docs/benchmark.md) shows how fast it is.

## Get started

Refracto isn't on npm yet, so it only works inside this repository. Add `"@repo/refracto": "workspace:*"` to the
project's `devDependencies` and run `pnpm install`. Then run these commands from the folder that has the `.storybook`
folder:

```sh
pnpm exec playwright install chromium
pnpm exec refracto run
pnpm exec refracto review
```

The first run reports every story as new. After you accept the images, commit the `.refracto/baselines` folder. Refracto
keeps everything else in `.refracto` out of git.

To try it on a project without adding the dependency, run it from the root of the repository:

```sh
node packages/refracto/src/cli/main.ts run --cwd apps/blog-writer
```

## Commands

| Command                     | What it does                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------- |
| `refracto run`              | Builds the Storybook, captures every story, and compares it with its baseline       |
| `refracto review`           | Goes through the latest run and asks you to accept or reject each result            |
| `refracto accept <stories>` | Accepts images without asking. Use story IDs, such as `button--primary`, or `--all` |
| `refracto reject <stories>` | Rejects images without asking                                                       |

- `run --build-dir <folder>` uses a Storybook that is already built.
- `run --workers <count>` sets how many stories to capture at once.
- `run --no-accessibility` skips accessibility checks.
- `accept --violations` and `reject --violations` decide on accessibility violations instead of images.
- `--cwd <folder>` chooses the project, for every command.

After a browser upgrade, every image needs approval again. `accept --all` then leaves out stories that look different
from their last approved image, until you review them or accept them by name.

## Use it in CI

`refracto run` ends with one of these exit codes:

| Code | Meaning                                                                                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Nothing to review                                                                                                                                              |
| 1    | Something needs review or failed: a changed, new, or removed story, a new accessibility violation, or a story that didn't render or whose play function failed |
| 2    | Refracto couldn't finish the run                                                                                                                               |

Each run also writes `report.json` and `junit.xml` to `.refracto/runs/<run>/`. The JUnit file has separate visual and
accessibility tests for each story.

Baselines belong to one rendering environment: the system, the browser version, and how the machine draws a test page. A
developer's PC and a CI machine usually have separate baselines, so choose one of them to gate on.

## Configure it

Refracto needs no config file. To change something, add the dependency, then add `refracto.config.ts` beside
`package.json`:

```ts
import { defineConfig } from "@repo/refracto"

export default defineConfig({
  modes: {
    desktop: { viewport: { width: 1280, height: 800 } },
    "dark-mobile": { viewport: { width: 375, height: 667 }, colorScheme: "dark", globals: { theme: "dark" } }
  }
})
```

| Setting                                                                | Default                                                   | What it controls                                                                                |
| ---------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `modes`                                                                | One mode, 1280 by 800 pixels                              | Viewport, color scheme, and Storybook globals. Every story is captured in every mode            |
| `accessibility`                                                        | `true`                                                    | Accessibility checks. A mode can also turn them off for itself                                  |
| `workers`                                                              | Half of the machine's threads                             | How many stories to capture at once                                                             |
| `storyTimeoutMs`                                                       | 30,000                                                    | How long one story can take                                                                     |
| `project`                                                              | The name in `package.json`                                | The project name in reports                                                                     |
| `builder`, `packageManager`, `runner`, `blobs`, `records`, `reporters` | Vite, pnpm, local Chromium, local folders, JSON and JUnit | The [adapters](docs/design.md#contracts) to use, imported from `@repo/refracto/adapters/<name>` |

## Accessibility

Each story is checked with axe-core after its screenshot. A run fails when a story breaks a rule it didn't break before,
or when more elements break it. You can accept the violations a project already has, and fix them over time.

Refracto follows Storybook's own `parameters.a11y`. Set `test: "error"` to fail on every violation in a story, or
`test: "off"` to skip it.

## Keep captures repeatable

An unchanged story should give exactly the same image every time, so any difference counts. Refracto fixes the date,
language, time zone, and randomness, turns on reduced motion, and finishes animations. Two things can still cause
differences:

- **Files from other hosts.** The report lists these hosts. Serve fonts and images from the Storybook where you can.
- **Values that change on every load**, such as `crypto.randomUUID()` shown as text. Refracto reports these stories as
  unstable.

To leave a story out, tag it with `!test`.

## Work on Refracto

| Command                                     | What it runs                                        |
| ------------------------------------------- | --------------------------------------------------- |
| `pnpm --filter @repo/refracto test`         | Fast tests, without a browser                       |
| `pnpm --filter @repo/refracto test:browser` | Tests that capture pages with Chromium              |
| `pnpm --filter @repo/refracto check:types`  | Type checks                                         |
| `pnpm --filter @repo/refracto lint`         | Lint, including which folders may import each other |

Each adapter must pass the shared tests for its contract in `src/contract-tests/`.
