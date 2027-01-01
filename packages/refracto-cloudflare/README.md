# Refracto on Cloudflare

Keeps [Refracto](../refracto/README.md)'s images, runs, and Storybooks in Cloudflare R2, and hosts its review app on
Cloudflare Workers. A team can then review a pull request in the browser, without running anything themselves. It can
also [capture on many machines at once](#capture-on-a-farm).

## Publish through the dashboard

Use the [two GitHub workflows](../refracto/action/README.md#a-dashboard-for-your-team) with the dashboard's HTTPS
address. The existing dashboard Worker handles publication at `/api/publish` or `/projects/<id>/api/publish`. It writes
through its R2 binding. The customer repository needs no storage keys. Approved baseline manifests stay in Git.

Deploy the dashboard before switching the publishing workflow. In single-project mode set `REPOSITORY_ID` to the numeric
GitHub repository ID to pin the repository across name reuse. Shared dashboards use the ID stored for each project. The
repository folder must match the project. For the repository root use `.` in the Worker settings.

For `capture-on: github`, deploy only the dashboard and storage. For the default (`refracto`), also set the dashboard's
`FARM_ADDRESS` to the HTTPS origin of the [farm](#capture-on-a-farm). A self-hosted farm can also be selected with its
HTTPS origin directly. Configure the project and repository on that farm. The dashboard's `/api/capture` route supplies
the project identifiers after checking GitHub identity. It cannot write runs.

See [PR storage and compression](retention.md) for the latest Storybook, review history and maintenance settings.

## Host the dashboard

`src/worker.ts` is the Worker. It needs these connections and settings:

| Name                                          | What it is                                                                                                                                                                                                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BUCKET`                                      | The R2 bucket                                                                                                                                                                                                                                                    |
| `ASSETS`                                      | The built review app, from `packages/refracto/dist/web`. Send every address to the Worker first, because one Worker answers for two sites. Answer unknown addresses with `index.html`                                                                            |
| `ADDRESS`                                     | The dashboard's own address, such as `https://refracto.example.com`                                                                                                                                                                                              |
| `STORYBOOK_ADDRESS`                           | Another address of the same Worker, which shows the Storybooks. Use the Worker's own `workers.dev` address here and your own domain for the dashboard, so that browsers treat them as separate sites. With a star, [each run gets its own](#storybooks-of-forks) |
| `ORGANIZATION` and `PROJECT_ID`               | The two IDs from the config above                                                                                                                                                                                                                                |
| `PROJECT`                                     | The project's name in its Refracto config, or in its `package.json`                                                                                                                                                                                              |
| `REPOSITORY`                                  | The owner and the name on GitHub, such as `ada/shop`                                                                                                                                                                                                             |
| `REPOSITORY_ID`                               | The numeric GitHub repository ID, available from `gh api repos/ada/shop --jq .id`                                                                                                                                                                                |
| `FOLDER`                                      | The project's folder in the repository                                                                                                                                                                                                                           |
| `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` | From the GitHub App below. The second one is a secret                                                                                                                                                                                                            |
| `SIGN_IN_SECRET`                              | A random text with at least 32 characters that encrypts the cookies. A secret                                                                                                                                                                                    |

Turn on the `nodejs_compat` setting. The Worker is about 650 KB compressed. If a setting is missing, the dashboard's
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

### Several organizations in one dashboard

This isn't finished. Inviting people is missing, and the page that follows a project's first run can't say yet why a run
failed. Keep the dashboard of one project until then.

With `SIGN_IN` set to `workos`, one dashboard serves many organizations. People sign in through
[WorkOS](https://workos.com) with GitHub, Google, or a code by email. The Worker finds each project in its own database,
so it doesn't need `ORGANIZATION`, `PROJECT`, `REPOSITORY`, `REPOSITORY_ID`, and `FOLDER`. It needs these instead:

| Name               | What it is                                                                                         |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `DATABASE`         | A D1 database, as in `DATABASE: bindings.d1({ name: "refracto" })`                                 |
| `WORKOS_CLIENT_ID` | The client ID of the WorkOS environment                                                            |
| `WORKOS_API_KEY`   | An API key of the same environment. It is a secret                                                 |
| `GITHUB_APP`       | The GitHub App's name in its address, such as `refracto` in `github.com/apps/refracto`             |
| `PROJECT_ID`       | Only for a dashboard that had one project before. Links without a project keep leading to this one |

Create the database near the Worker's `placement`. Then add its tables, and do it again before each new version of the
Worker:

```sh
cf d1 migrations apply <database-id> --dir packages/refracto-cloudflare/migrations
```

Looking at runs takes no GitHub account. To approve changes, people connect theirs, because an approval is a commit in
their name. The GitHub App for this needs read and write access to **Contents**. To open the pull request with a new
project's workflow, it also needs it to **Pull requests** and **Workflows**, and to start runs, to **Actions**. It needs
nothing else. Its callback address is `<ADDRESS>/auth/connections/github.com/callback`. Each organization installs it on
its own repositories. A connected account stays in the person's browser, encrypted with `SIGN_IN_SECRET`, so a new
secret disconnects everyone.

People can get notifications about mentions, answers, resolved comments, and reviews. [Novu](https://novu.co) keeps
them. Without it, the dashboard has no bell, and everything else works. To turn them on:

1. Create a Novu account, and choose whether its data stays in the United States or in the European Union.
2. Set `NOVU_SECRET_KEY` to the secret key of its Development environment in your terminal. For the European Union, also
   set `NOVU_SERVER` to `https://eu.api.novu.co`.
3. Run `node packages/refracto-cloudflare/src/setUpNovu.ts`. It adds the four workflows that are missing, and changes
   none that are there.
4. In Novu, publish the changes to Production.
5. Give the Worker the secret key of Production as the secret `NOVU_SECRET_KEY`, and the same `NOVU_SERVER`.

Novu gets the name of the person who did something, the title of the run, the name of the story, and IDs. It gets no
text of a comment, no picture, and no email address. The dashboard adds the text when someone opens the list, so a
deleted comment is gone there, too.

People can also sign in from a terminal with `refracto login`. The terminal gets a token that works for 90 days, and the
database only has a fingerprint of it. `refracto connect` connects a GitHub account to a terminal, which keeps the
connection itself, encrypted with `SIGN_IN_SECRET`. A new `SIGN_IN_SECRET` signs out every terminal.
[The plan of the command line](../refracto/docs/cli.md#signing-in) says how this works.

In WorkOS:

- Add `<ADDRESS>/auth/callback` as a redirect address.
- Turn on GitHub, Google, and Magic Auth, and require people to confirm their email address. An invitation to a project
  goes to an address, so nobody may sign in with one that isn't theirs.
- Let access tokens last 5 minutes. Someone who loses their access keeps their pages for as long as that.
- Add the roles `admin`, `reviewer`, and `viewer`, and keep `member` as the role for everyone without another one.
  WorkOS gives it to people whom it adds by itself. Refracto replaces it with the role that the organization chose for
  new people. Someone with any other role can only look.
- Set the address for invitations to `<ADDRESS>/invitation`. The emails lead there. Without it, people still get in, but
  not into the teams that an admin chose, and the list keeps calling them invited.

Every address of a project starts with `/projects/<id>/`. To save a project's runs from GitHub, set `REFRACTO_ADDRESS`
to `<ADDRESS>/projects/<id>`, so that the links in its pull requests lead there. A repository can have several projects.
Each one that has its ID in this address gets a comment and statuses of its own on a pull request, named after its
folder.

To change the tables, edit `src/database/schema.ts`, or `src/database/comments.ts` for comments, and run
`pnpm db:generate --name <what changed>`.

## Who can do what

In a dashboard of one project:

- Whoever can see the repository on GitHub can open the dashboard and the Storybooks.
- Whoever can push to the repository can review. An approval is a commit with the reviewer's own access, so GitHub
  checks it again, and the rules for protected branches apply.

In a dashboard of several organizations:

- Admins can open and review every project of their organization.
- Reviewers can review, and viewers can only look. They see the projects that are open to everyone in the organization,
  and those of their teams. A team decides which projects someone sees, and not what they may do there.
- Everyone with an address at a verified email domain of the organization joins when they sign in. Its admins choose
  whether new people can review or only look. When several organizations have the same domain, people choose one.
  Someone who is a guest or was invited only gets what an admin chose for them.
- A guest only has the projects that they were invited to, as a reviewer or a viewer.
- People without any of these roles can still get in through the repository, once they have connected their account.
  Whoever can push to it can review, and whoever can read a private repository can look. This only counts for projects
  that are open to everyone in the organization.
- Only people in the organization see email addresses. Guests, and people who come through the repository, see
  everyone's name, and only their own address. Searching for someone's address doesn't tell them anything either. Text
  that people write themselves, such as comments and commit messages, stays as it is.
- Whoever can review a project can choose who reviews its runs, and only people who can review it can be asked. While a
  run waits for a required reviewer, approvals stay in the bucket. The last one who approves commits all of them.
- When an admin removes someone from the organization, no run waits for them anymore. If nobody else is left to wait
  for, the approvals are committed immediately, as long as the admin can approve in that project. Otherwise, the run is
  done once anyone who can approves it.
- Nobody approves with their role alone. They also have to be able to push to the repository.
- Someone whom an admin removes can't review from that moment, and can't look after at most 5 minutes. They stay out,
  even with a new account for the same address, until an admin invites them again. Someone whom the organization
  switches off in WorkOS stays out in the same way. In both cases, being able to push doesn't let them back in.
- A terminal where someone is signed in can do what they can do in the browser, and no more. It loses each role at the
  same time as they do.
- A project that someone can't open looks as if it didn't exist.

In both:

- Nobody can approve changes on the main branch, or on a fork. For a fork, accept the changes on your computer.
- Nobody can open the Storybook of a pull request from a fork, unless
  [each run has an address of its own](#storybooks-of-forks). Its pictures and results are in the dashboard.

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

## Capture on a farm

`src/farm/farmWorker.ts` is a Worker that starts containers for each run and stops them when the last screenshot is
done. It needs Cloudflare's Workers Paid plan. It has these connections and settings:

| Name       | What it is                                                                                                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BUCKET`   | An R2 bucket for pictures and Storybooks. It can be the dashboard's                                                                                                                                       |
| `KEY`      | A long random text that lets your own computer in, for every project in the list. A secret. Leave it out if only GitHub uses the farm, or if several organizations share it                               |
| `PROJECTS` | The projects that may use the farm, each with the repository on GitHub whose workflows may do so, as in `acme/shop=ada/shop, acme/blog=ada/shop`. Leave out the repository if a project only uses the key |

Rebuild the farm image when you change browser versions or upgrade from a Chromium-only image. Each machine runs the
project's [selected browsers](../refracto/README.md#choose-browsers) and takes work from the same queue.

First, put the image for the machines in Cloudflare's registry. It draws exactly like the
[capture image](../refracto-container/README.md), because it is made from it:

```sh
docker build --file packages/refracto-cloudflare/farm-image/Dockerfile \
  --build-arg CAPTURE_IMAGE=<the capture image> --tag refracto-farm:1 packages/refracto/src/farm
cf containers push refracto-farm:1
```

These are the settings for Cloudflare's `cf` CLI. Put the address that the push printed into `reference`:

```ts
const farm = defineContainer({
  name: "refracto-farm",
  schedulingPolicy: "durable-object",
  images: { farm: { reference: "registry.cloudflare.com/<account>/refracto-farm@sha256:<digest>" } }
})

export default defineConfig({
  worker: {
    name: "refracto-farm",
    entrypoint: "packages/refracto-cloudflare/src/farm/farmWorker.ts",
    compatibilityDate: "2026-12-25",
    compatibilityFlags: ["nodejs_compat"],
    workersDev: true,
    env: {
      BUCKET: bindings.r2({ name: "refracto-farm" }),
      KEY: bindings.secret(),
      PROJECTS: bindings.text("acme/shop=ada/shop")
    },
    exports: {
      FarmMachine: exports.durableObject({ storage: "sqlite", container: farm }),
      FarmRun: exports.durableObject({ storage: "sqlite" })
    }
  },
  containers: [farm]
})
```

Then name the farm in the project's [Refracto config](../refracto/README.md#capture-on-a-farm). A new version of
Refracto works with the same image. Build a new one only when the capture image changes.

### Incremental farm runs

After pushing the farm image, generate a renderer manifest from the pinned reference on a Linux amd64 Docker host.

```sh
node packages/refracto/src/farm/measureImage.ts "$FARM_IMAGE" > renderer.json
```

Use the same immutable reference for the container and the Worker binding `FARM_IMAGE`. Bind the JSON text as
`RENDERER_MANIFEST`. The probe launches all four browsers and measures the pixels of the environment test page. Deploy
the manifest and image together. A mismatch stops the run. Without a manifest the farm measures the live browsers before
selecting work.

The following setup applies to custom farm integrations that publish directly to the farm. The GitHub publishing
workflow always uses the dashboard API, ignores custom `publishReview` hooks and needs no farm publishing key.

For indexed publishing, initialize a dedicated D1 database with [farm-index.sql](farm-index.sql) and bind it as
`IMAGES`. Give the Worker a separate `PUBLISH_KEY` secret. Keep this key out of PR jobs, farm clients and containers.
Configure the trusted publisher and retention job with `REFRACTO_PUBLISHER` (the Worker origin) and
`REFRACTO_PUBLISH_KEY`. In the publisher, spread `reviewPublisher({ address, key, organization, project })` from
`@better-apps/refracto/adapters/reviewPublisher` alongside `runsIn(objects)` in the records adapter. The farm, publisher
and maintenance job must share the same project and bucket.

Only the trusted joiner submits validated PR results. The Worker checks image references, saves pages with conditional
writes, then writes the run record and indexes. Main promotion and reviews above 12 MiB uncompressed stream through the
regular storage adapter. The first indexed publication verifies unknown hashes in R2. A missing index entry causes
recapture. Keep all image deletion under the retention job so it can retire index entries before deleting objects. Do
not use bucket lifecycle expiration for these images. If storage is replaced, clear the corresponding project index
before enabling reuse. Publications hold shared leases and retirement requires an exclusive lease.

### Measure startup

From the repository's `packages/refracto` folder, set `REFRACTO_FARM` and `REFRACTO_FARM_KEY` for a test farm. Run
`node benchmark/farm.ts --modes project --machines 1 --build-dir .refracto/storybook` with a finished Storybook. This
uses the browsers and modes in the current folder's Refracto config. It keeps benchmark approvals separate. The farm
receives the Storybook and incurs normal container charges.

Compare the time from requesting the farm to the first ready machine and to the first screenshot. The first interval
includes scheduling, image preparation, loading the capture program and Playwright, starting browsers and drawing test
pages. Cloudflare can place a fresh machine on a host that already has the image. Measure a new image's first run
separately from repeats. The farm image includes the font and GStreamer indexes, so each machine can skip scanning those
files. Its entrypoint loads Playwright while the run's program downloads.

### Stored files and cost

The farm keeps each Storybook that it gets in the project's folder, such as `acme/shop/files/`. Let the bucket delete
what is in there after 30 days with an
[object lifecycle rule](https://developers.cloudflare.com/r2/buckets/object-lifecycles/). A run brings along what it
needs, so it works without the older files. Leave `images/` alone, because the approved screenshots are in there.

You pay only while machines run, by Cloudflare's
[prices for containers](https://developers.cloudflare.com/containers/platform/pricing/). The farm uses as few machines
as it can to finish within 30 seconds, which you can [change](../refracto/README.md#capture-on-a-farm). These runs were
measured in December 2026, after each project's first one. The Workers Paid plan already includes some use every month,
so small projects pay less:

| Storybook                        | Screenshots | Machines | Time   | Cost   |
| -------------------------------- | ----------- | -------- | ------ | ------ |
| Refracto's review app            | 329         | 10       | 14.9 s | $0.012 |
| Refracto's review app in 7 sizes | 2,184       | 61       | 18.7 s | $0.082 |
| Simple stories without tests     | 2,000       | 29       | 11.0 s | $0.029 |

The first run of a project captures every picture twice, so it costs about twice as much.

## Storybooks of forks

All Storybooks share one address, and code in one could read the others. A fork's code can come from anyone, so its
Storybook is left out. To include it, give each run an address of its own:

1. Get a domain that is only for Storybooks, such as `storybooks.example`, and add it to Cloudflare. A name below the
   dashboard's own domain isn't safe, because a Storybook could set cookies for the dashboard.
2. Add a DNS record of the type `AAAA` with the name `*` and the address `100::`, and turn on its proxy. Cloudflare
   needs a record for every host that a Worker answers, and this one leads nowhere else.
3. In the Worker's settings, add the route, and turn off `workersDev`, which no longer shows Storybooks:

   ```ts
   triggers: [triggers.fetch({ pattern: "*.storybooks.example/*", zone: "storybooks.example" })],
   workersDev: false,
   ```

4. Set `STORYBOOK_ADDRESS` to `https://*.storybooks.example`, and deploy the Worker. Every run then moves to its own
   address. The links in pull requests still work, because they go through the dashboard.
5. Set the variable `REFRACTO_FORK_STORYBOOKS` to `true` in the repository on GitHub. In other projects, pass
   `{ takesForks: true }` to `storybooksIn`.

| What it costs (December 2026) |                                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| The domain                    | The yearly price of its ending, such as `.com` or `.dev`                                               |
| The certificate               | Nothing for `*.storybooks.example`. Cloudflare's free one covers a domain and one level below it       |
| A deeper address              | [$10 a month](https://www.cloudflare.com/plans/network-cdn.md), such as for `*.storybooks.example.com` |
| DNS and the route             | Nothing                                                                                                |
| Requests and storage          | The same as for the other Storybooks. Each file is one request to the Worker and one read from R2      |

## License

This package has [the same license as Refracto](../refracto/README.md#license).
