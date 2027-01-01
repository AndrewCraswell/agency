# Refracto's command line

The `refracto` command, for people, scripts, and agents. It captures and reviews the stories of a project with
[Refracto](../refracto/README.md).

## Install it

It isn't on npm yet. In a project, install it next to Refracto:

```sh
pnpm add --save-dev @better-apps/refracto @better-apps/refracto-cli playwright
```

Then run `pnpm exec refracto` to see every command. The README of Refracto explains
[each of them](../refracto/README.md#commands), and
[how to use them from a script](../refracto/README.md#use-it-from-a-script).

You can also install only this package, for example on a devbox. It then takes much less space, because it comes without
Playwright and without the part that captures. These commands work there:

| Command                                                       | What it does                                                                                 |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `refracto diff <before> <after>`                              | Compares any two PNG files, and saves a picture with the changes in red                      |
| `refracto init`                                               | [Adds Refracto to a repository](#add-refracto-to-a-repository)                               |
| `refracto login`                                              | [Signs in to the dashboard](../refracto/README.md#sign-in-from-a-terminal) with your browser |
| `refracto logout`                                             | Signs out on this computer                                                                   |
| `refracto whoami`                                             | Says who is signed in                                                                        |
| `refracto connect`                                            | [Connects your GitHub account](../refracto/README.md#connect-github), so you can approve     |
| `refracto runs`                                               | [Lists the runs in the dashboard](../refracto/README.md#see-the-runs-in-the-dashboard)       |
| `refracto runs start`, `refracto runs again`                  | [Starts a run](../refracto/README.md#start-a-run) on GitHub                                  |
| `refracto settings`                                           | [Shows or changes what runs let pass](../refracto/README.md#choose-what-runs-let-pass)       |
| `refracto status --run <run>`                                 | [Says how one of them stands](../refracto/README.md#see-one-run-of-the-dashboard)            |
| `refracto approve`, `reject`, `ignore`, `flaky`, with `--run` | [Decide on one of them](../refracto/README.md#decide-on-a-run-of-the-dashboard)              |
| `refracto comments`                                           | [Read and answer comments on a run](../refracto/README.md#comment-on-a-run)                  |
| `refracto reviewers`                                          | [See who reviews a run, and ask people](../refracto/README.md#ask-people-to-review-a-run)    |
| `refracto notifications`                                      | [Lists what reached you](../refracto/README.md#read-your-notifications)                      |

The others need a project with Refracto, and say so. More commands for the dashboard's runs are
[planned](../refracto/docs/cli.md).

## Add Refracto to a repository

Run `refracto init` and choose where to take and compare screenshots. Use the arrow keys to move, Enter to choose and
Esc to cancel. If the repository has several Storybooks, choose one first.

- **Refracto’s worker farm** is selected by default. Sign in if prompted. Refracto looks up the dashboard project for
  the repository and Storybook folder. If it can’t find a match, enter the project URL.
- **GitHub Actions runners** run the same image on GitHub. You can use this option without an account or dashboard.
- **Your own worker farm** prompts for the HTTPS address of your farm. Remote farms use the dashboard project to
  identify the organization and Storybook.

Before installing anything, Refracto shows the destination, packages, settings and workflow. Confirm to install the
packages, create `refracto.config.ts` and add a job to `.github/workflows/refracto.yml`. Existing jobs are left alone.
To publish runs, add the [dashboard publishing workflow](../refracto/action/README.md#a-dashboard-for-your-team)
separately. The processing choice does not change storage.

### Unattended setup

Use `--yes` to skip prompts and `--cwd` to select a Storybook folder. For a farm, pass `--dashboard` or use a signed-in
account with a matching project. Unattended setup never opens a browser. These examples show the default farm,
standalone GitHub processing and a self-hosted farm.

```sh
refracto init --yes --dashboard https://app.refracto.dev/projects/shop
refracto init --yes --capture-on github
refracto init --yes --capture-on https://farm.example.com --dashboard https://review.example.com/projects/shop
```

You can also combine `--capture-on github` with `--dashboard`. Without `--yes`, `--capture-on` skips the choice of
machines and keeps the final confirmation.

## Which Refracto it uses

It uses the `@better-apps/refracto` that the project has installed, so everyone on the team gets the same pictures. If
the two don't fit together, it says which one to update.

## Its screens

`src/screens` holds the functions that draw what people see. The command prints the text of such a function, and a story
shows the same text in a real terminal in the browser. Refracto takes pictures of these stories, as it does for any
other Storybook, so a changed screen needs an approval. `pnpm storybook` shows them.
