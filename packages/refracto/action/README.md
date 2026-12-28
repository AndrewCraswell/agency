# Refracto for CI

[Refracto](https://github.com/AndrewCraswell/agency/tree/main/packages/refracto) takes a screenshot of every story in
your Storybook and compares it with an approved picture. This repository runs it in your pull requests. The check fails
until someone approves what changed.

It runs on your own build machines and needs no account, no secret, and no cloud storage. Everyone captures in the same
Linux image, so your computer and the build machine draw the same pixels.

Your Storybook can use any builder, such as Vite, webpack, or Rsbuild. The workflow builds it with your own script, such
as `build-storybook`. You need Node 24 or later.

## Set up your project

1. Install Refracto. Playwright has to be this version, because it talks to the browser in the image:

   ```sh
   pnpm add --save-dev @better-apps/refracto @better-apps/refracto-cli @better-apps/refracto-container playwright@~1.62.0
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

With npm, use `npm install --save-dev` and `npx`.

## GitHub Actions

Add `.github/workflows/refracto.yml`:

```yaml
name: Refracto

on:
  pull_request:
  push:
    branches: [main]
  # Lets people start a run from a dashboard, or on GitHub.
  workflow_dispatch:

jobs:
  refracto:
    uses: betterapps-hq/refracto-action/.github/workflows/review.yml@v0
```

The runs on `main` capture every story and keep the results. A pull request then captures only the stories that load
something different, and can show the approved pictures next to the new ones. When Refracto can't be sure what a change
affects, it captures every story and says why.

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

Yarn 2 and later need `corepack enable` in both `install` and `before-build`, because later runs skip `install`.

## A dashboard for your team

Nothing above needs a server. If you host Refracto's dashboard, a second workflow saves every run for it and comments on
the pull request. People can open the Storybook from there as soon as it is built, while pictures are still being taken.
The same comment then links to the review.

Add `.github/workflows/refracto-dashboard.yml`. It needs the name of the first workflow under `workflows:`:

```yaml
name: Refracto dashboard

on:
  workflow_run:
    workflows: [Refracto]
    types: [in_progress, completed]

jobs:
  dashboard:
    permissions:
      actions: read
      contents: read
      pull-requests: write
      statuses: write
    uses: betterapps-hq/refracto-action/.github/workflows/dashboard.yml@v0
    with:
      address: https://refracto.example.com
      variables: |
        BUCKET=refracto
    secrets:
      variables: |
        BUCKET_KEY=${{ secrets.BUCKET_KEY }}
```

The variables have one `NAME=value` in each line. Your `refracto.config.ts` reads them to open the stores for `blobs`,
`records`, and `storybooks`, which the dashboard reads too. Without `storybooks`, only the runs are saved.

`folder`, `install`, and `node-version` work as above. Use the same `folder` as in the first workflow.

- **Keep the two workflows apart.** The first one runs the code of a pull request, so never give it a secret. GitHub
  takes the second one from your main branch, and it runs nothing from the pull request.
- **The Storybook of a fork isn't saved**, because its code could read the others at the same address. Its pictures are.
  If your dashboard gives each run an address of its own, turn on `takesForks` in the store for `storybooks`.
- **It uses a second machine while the first one works.** That is free in public repositories.

## Approve a change

Check out the branch and run `pnpm exec refracto run`, then `pnpm exec refracto open`. Commit the changed files in
`.refracto/baselines`, and the check runs again.

## Versions

`@v0` always gets the newest version that works with the rest of version 0. A full version, such as `@v0.1.0`, never
changes. Everything here is copied from
[the main repository](https://github.com/AndrewCraswell/agency/tree/main/packages/refracto/action) with each release, so
report problems and suggest changes there.
