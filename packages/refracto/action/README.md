# Refracto for CI

[Refracto](https://github.com/AndrewCraswell/agency/tree/main/packages/refracto) takes a screenshot of every story in
your Storybook and compares it with an approved picture. This repository runs it in your pull requests. The check fails
until someone approves what changed.

It runs on your own build machines and needs no account, no secret, and no cloud storage. Everyone captures in the same
Linux image, so your computer and the build machine draw the same pixels.

Your Storybook has to be built with Vite, and you need Node 24 or later.

## Set up your project

1. Install Refracto. Playwright has to be this version, because it talks to the browser in the image:

   ```sh
   pnpm add --save-dev @better-apps/refracto @better-apps/refracto-container playwright@~1.62.0
   ```

2. Add `refracto.config.ts` next to the project's `package.json`:

   ```ts
   import { defineConfig } from "@better-apps/refracto"
   import { containerRunner } from "@better-apps/refracto-container"

   export default defineConfig({
     runner: containerRunner()
   })
   ```

3. Take the first pictures on your computer, which needs Docker, Podman, WSL 3, or Apple's container tool. Look at them,
   then approve them:

   ```sh
   pnpm exec refracto run
   pnpm exec refracto open
   ```

4. Commit `refracto.config.ts` and the `.refracto` folder. Git leaves the pictures out by itself.

With npm, use `npm install --save-dev` and `npx`. Refracto can't build your Storybook with npm yet, so build it first
and pass it on: `npx storybook build -o .refracto/storybook`, then `npx refracto run --build-dir .refracto/storybook`.

## GitHub Actions

Add `.github/workflows/refracto.yml`:

```yaml
name: Refracto

on:
  pull_request:
  push:
    branches: [main]

jobs:
  refracto:
    uses: betterapps-hq/refracto-action/.github/workflows/review.yml@v0
```

The runs on `main` keep the approved pictures, so that pull requests can show them next to the new ones.

To block merges, make `refracto / Result` a required check. When one machine did everything and nothing needs a review,
GitHub shows it as skipped, which counts as passed.

These settings go under `with:`. All of them are optional.

| Setting        | Default                    | What it does                                                                          |
| -------------- | -------------------------- | ------------------------------------------------------------------------------------- |
| `folder`       | `.`                        | The project's folder, which has `.storybook` and `refracto.config.ts` in it           |
| `install`      | `pnpm install` or `npm ci` | How to install the dependencies. Yarn and Bun need this. Later runs may skip it       |
| `before-build` | Nothing                    | What to run before the Storybook is built, such as `pnpm --filter "my-app^..." build` |
| `node-version` | `24`                       | The version of Node                                                                   |

To check several projects, add a job for each one with its own `folder`.

## Azure Pipelines

Nobody has run this template on Azure yet. Its syntax was checked, and it runs the same commands as the workflow for
GitHub.

Connect Azure to GitHub with a
[service connection](https://learn.microsoft.com/azure/devops/pipelines/library/service-endpoints), here named `github`.
Then add `azure-pipelines.yml`:

```yaml
trigger:
  - main

resources:
  repositories:
    - repository: refracto
      type: github
      name: betterapps-hq/refracto-action
      ref: refs/tags/v0
      endpoint: github

jobs:
  - template: azure/review.yml@refracto
```

To run it in pull requests and block merges, add it as a build validation policy for your main branch. The settings are
the same as above, but two have other names: `beforeBuild` and `nodeVersion`. When a pipeline checks several projects,
give each one its own `name`, such as `name: shop`.

## Approve a change

Check out the branch and run `pnpm exec refracto run`, then `pnpm exec refracto open`. Commit the changed files in
`.refracto/baselines`, and the check runs again.

## Versions

`@v0` always gets the newest version that works with the rest of version 0. A full version, such as `@v0.1.0`, never
changes. Everything here is copied from
[the main repository](https://github.com/AndrewCraswell/agency/tree/main/packages/refracto/action) with each release, so
report problems and suggest changes there.
