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

`refracto init` finds the Storybook, shows what it would add, and adds it after a yes:

- The packages, with the package manager of the project.
- `refracto.config.ts` next to the project's `package.json`.
- `.github/workflows/refracto.yml`, or one more job in it when another project has it already.

It never changes a file that is there, except to add that job. With several Storybooks in the repository, it asks which
one you mean. Without a terminal, `--yes` agrees to everything and `--cwd` names the folder.

## Which Refracto it uses

It uses the `@better-apps/refracto` that the project has installed, so everyone on the team gets the same pictures. If
the two don't fit together, it says which one to update.

## Its screens

`src/screens` holds the functions that draw what people see. The command prints the text of such a function, and a story
shows the same text in a real terminal in the browser. Refracto takes pictures of these stories, as it does for any
other Storybook, so a changed screen needs an approval. `pnpm storybook` shows them.
