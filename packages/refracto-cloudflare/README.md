# Refracto on Cloudflare

Keeps [Refracto](../refracto/README.md)'s images, runs, and Storybooks in Cloudflare R2, and hosts its review app on
Cloudflare Workers. A team can then review a pull request in the browser, without running anything themselves.

## Keep images and runs in R2

```ts
import { defineConfig } from "@better-apps/refracto"
import { localFiles } from "@better-apps/refracto/adapters/localFiles"
import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { r2 } from "@repo/refracto-cloudflare/r2"
import { storybooksIn } from "@repo/refracto-cloudflare/storybooksIn"

const objects = r2({ accountId, bucket, accessKeyId, secretAccessKey })

export default defineConfig({
  blobs: imagesIn(objects),
  records: { ...localFiles(), ...runsIn(objects, "shop") },
  storybooks: storybooksIn(objects, "shop")
})
```

The approved baselines stay in git. The keys come from an R2 API token that can read and write objects in this one
bucket. Everything a team saves is in two folders: `images/`, which all projects share, and `projects/<project>/`.

## Host the dashboard

`src/worker.ts` is the Worker. It needs these connections and settings:

| Name                                          | What it is                                                                                                                                                                                           |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BUCKET`                                      | The R2 bucket                                                                                                                                                                                        |
| `ASSETS`                                      | The built review app, from `packages/refracto/dist/web`. Send every address to the Worker first, because one Worker answers for two sites. Answer unknown addresses with `index.html`                |
| `ADDRESS`                                     | The dashboard's own address, such as `https://refracto.example.com`                                                                                                                                  |
| `STORYBOOK_ADDRESS`                           | Another address of the same Worker, which shows the Storybooks. Use the Worker's own `workers.dev` address here and your own domain for the dashboard, so that browsers treat them as separate sites |
| `PROJECT`                                     | The project's name in its Refracto config, or in its `package.json`                                                                                                                                  |
| `REPOSITORY`                                  | The owner and the name on GitHub, such as `ada/shop`                                                                                                                                                 |
| `FOLDER`                                      | The project's folder in the repository                                                                                                                                                               |
| `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` | From the GitHub App below. The second one is a secret                                                                                                                                                |
| `SIGN_IN_SECRET`                              | A long random text that encrypts the cookies. A secret                                                                                                                                               |

Turn on the `nodejs_compat` setting. The Worker is about 480 KB compressed. If a setting is missing, the dashboard's
page names it.

These are the settings for Cloudflare's `cf` CLI, in a `cloudflare.config.ts`:

```ts
export default defineConfig({
  worker: {
    name: "refracto",
    entrypoint: "packages/refracto-cloudflare/src/worker.ts",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    domains: ["refracto.example.com"],
    workersDev: true, // shows the Storybooks
    placement: { region: "aws:us-east-1" }, // near GitHub
    assets: { notFoundHandling: "single-page-application", runWorkerFirst: true },
    env: {
      BUCKET: bindings.r2({ name: "refracto" }),
      ASSETS: bindings.assets(),
      ADDRESS: bindings.text("https://refracto.example.com"),
      SIGN_IN_SECRET: bindings.secret()
      // and the other settings above
    }
  }
})
```

Keep the `placement`. By default, a Worker runs near the person who opens the page, and some of those places can't
always reach GitHub: from Seattle, about a third of the requests got no answer, so people couldn't sign in. From
Virginia, all of them did.

The GitHub App needs read and write access to **Contents**, and read access to **Email addresses**. Its callback address
is `<ADDRESS>/auth/callback/github`. Install it on the repository.

## Who can do what

- Whoever can see the repository on GitHub can open the dashboard and the Storybooks.
- Whoever can push to the repository can review. An approval is a commit with the reviewer's own access, so GitHub
  checks it again, and the rules for protected branches apply.
- Nobody can approve changes on the main branch, or on a fork. For a fork, accept the changes on your computer.
- Nobody can open the Storybook of a pull request from a fork. All Storybooks share one address, so its code could read
  the others. Its pictures and results are in the dashboard.

## Save the runs of pull requests

`.github/workflows/refracto-publish.yml` saves each run with its Storybook, and links to both from the pull request. It
starts together with the run, so people can open the Storybook while pictures are still being taken. It keeps one
comment up to date, which has pictures when there is something to review. Those pictures open without a sign-in, because
GitHub can't show them otherwise. A picture's address contains its hash, which is also in the baselines, so in a public
repository anyone can see the approved pictures. For a pull request from a fork, it leaves out the Storybook. If a run
can't be saved, a status on the pull request says so and links to the log. It does nothing until these are set in the
repository on GitHub:

| Kind      | Name                                                                                   |
| --------- | -------------------------------------------------------------------------------------- |
| Variables | `REFRACTO_ADDRESS`, `REFRACTO_R2_BUCKET`                                               |
| Secrets   | `REFRACTO_R2_ACCOUNT_ID`, `REFRACTO_R2_ACCESS_KEY_ID`, `REFRACTO_R2_SECRET_ACCESS_KEY` |
