# Plan for the command line

Everything that people can do in the dashboard should also work in the terminal, for a person and for an agent. This page
says what is missing, how signing in works, what each command is called, how it looks, and in which order to build it. The
[last table](#order) says which steps are built.

## What exists today

The command line covers runs on your own computer: take pictures, see what changed, approve, reject, and ignore
accessibility issues. It can sign in, but it doesn't know the dashboard's runs yet, except for `status --run`, which gets the
pictures of a pull request through the `gh` command.

Many actions of the dashboard have no server behind them yet. A command can't do more than the server does, so those
commands come once their server part is there. The table marks them.

- **Works** means that the hosted dashboard does it today.
- **No server yet** means that the page shows the action, but the server answers that it isn't built.
- **No address yet** means that the server has the function, but no address leads to it.

## Everything the dashboard can do

### Account

| Action | Address | Server | Today | Planned command |
|---|---|---|---|---|
| Sign in | `/auth/github`, `/auth/google`, `/auth/email` | Works | `login` | `login` |
| Sign out | `POST /auth/sign-out` | Works | `logout` | `logout` |
| See who is signed in | `GET /auth/account` | Works | `whoami` | `whoami` |
| Connect or disconnect GitHub | `/auth/connections/github.com`, `POST /auth/terminal/connection` | Works | `connect`, `connect --off` | `connect`, `connect --off` |

### Organizations, projects, teams, and people

| Action | Address | Server | Today | Planned command |
|---|---|---|---|---|
| Create an organization | `POST organizations` | Works | `organizations create <name>` | The same |
| Join an organization or accept an invitation | `POST organizations/:id/join`, `POST invitations/:id/accept` | Works | `organizations join [name or link]` | The same |
| See and change an organization's settings | `GET` and `PATCH organization` | Works | `organizations show`, `organizations edit` | The same |
| See, add, check, and remove its email domains | `POST organization/domains`, `POST organization/domains/:name/check`, `DELETE organization/domains/:name` | Works | `domains`, `domains add`, `domains check`, `domains remove` | The same |
| List and find projects, by team or by repository | `GET projects`, `GET projects/teams/:id` | Works | `projects`, `--find`, `--team` | The same |
| Create a project | `POST projects`, `GET new-project` and the lists of repositories, Storybooks, and folders | Works | `projects create` | The same |
| See the setup and the first run | `GET projects/:id/setup`, `GET projects/:id/first-run` | Works | `projects show` | The same |
| Open the pull request with the workflow | `POST projects/:id/pull-request` | Works | `projects setup` | The same |
| See usage | `GET projects/:id/usage` | Works | `projects usage` | The same |
| Delete a project | `DELETE projects/:id` | Works | `projects delete <project>` | The same |
| Change its name, folder, or teams | `GET project/details`, `PATCH project` | Works, except for the folder | `projects edit` | The same |
| See, create, rename, and delete a team | `GET teams`, `POST teams`, `GET`, `PATCH`, and `DELETE teams/:id` | Works | `teams`, `teams show`, `teams create`, `teams rename`, `teams delete` | The same |
| Add people to a team, or take one out | `POST teams/:id/people`, `DELETE teams/:id/people/:person` | Works | `teams add`, `teams remove` | The same |
| Give a team a project, or take it away | `POST teams/:id/projects`, `DELETE teams/:id/projects/:project` | Works | `projects edit --teams` | The same |
| See people | `GET organization/people`, `GET people?text=` | Works | `people`, `--find` | The same |
| Invite someone, or send the email again | `POST organization/people`, `POST organization/people/:id/invitation` | Works | `people invite <emails>` | The same |
| Change someone's role and teams, or remove them | `PATCH` and `DELETE organization/people/:id` | Works | `people edit`, `people remove` | The same |

The addresses of teams and people start with the project, such as `/projects/<id>/api/teams`. So a command needs one
project of the organization to find them.

### Runs

| Action | Address | Server | Today | Planned command |
|---|---|---|---|---|
| See the runs | `GET runs` | Works, with filters and pages | `runs`, with `--branch`, `--author`, `--state`, `--before`, `--limit` | The same |
| See one run | `GET runs/:id/record` | Works | `status`, and `status --run 142` | The same |
| Search | `GET search` | Works in one project | `search <text>` | The same |
| Find a branch to start a run for | `GET branches?text=` | Works | `runs start` | The same |
| Start a run or run one again | `POST runs`, `POST runs/:id/again` | Works | `runs start [branch]`, `runs again <run>` | The same |
| Let people start the workflow by hand, in a pull request | `POST branches/pull-request` | Works | `runs start --set-up` | The same |
| See one changed story | `GET runs/:id` | Works | `show <story>`, and `show <story> --run 142` | The same |
| Get the pictures | `GET pictures/:hash` | Works | `show <story>`, `pictures [stories]` | The same |
| See the difference | `GET pictures/:hash` | Works | `show <story>`, `diff <before> <after>` | The same |
| Open the Storybook of a run | `/storybooks/<run>/` | Works | None | `open <story> --storybook` |
| Open the page | None needed | Works | `open`, on this computer | `open [story] --run 142` |

### Reviewing

| Action | Address | Server | Today | Planned command |
|---|---|---|---|---|
| Approve pictures | `POST runs/:id/review` | Works | `accept`, on this computer | `approve <stories>`, `--all` |
| Reject pictures | `POST runs/:id/review` | Works | `reject`, on this computer | `reject <stories>`, `--all` |
| Ignore an accessibility issue with a reason | `POST runs/:id/review` | Works | `ignore`, on this computer | `ignore <story> --rule --reason` |
| Take a review back | `DELETE runs/:id/review` | Works | `approve --undo`, `reject --undo` | The same |
| Mark as flaky, or not | `PUT runs/:id/flaky-stories` | Works, except on main | None | `flaky <stories>`, `--off` |
| Record what already fails on main | Not in the dashboard | Not needed | `accept --failures` | `failures record`, `failures` |
| Add, remove, or remind a reviewer | `runs/:id/reviewers` | Built, except for reminding | `reviewers`, `reviewers add`, `remove` | `reviewers remind` |

### Comments and notifications

| Action | Address | Server | Today | Planned command |
|---|---|---|---|---|
| Read comments, and mark them as read | `GET runs/:id/conversations`, `PATCH …/conversations/:id` | Works | `comments`, `comments read` | The same |
| Add a comment to a run, a story, or a place in a picture | `POST runs/:id/conversations` | Works | `comments add "…" --story --at 24,16` | The same |
| Reply | `POST …/messages` | Works | `comments reply 1 "…"` | The same |
| Resolve, reopen, or block the approval | `PATCH …/conversations/:id` | Works | `comments resolve 1`, `reopen`, `block` | The same |
| Edit, delete, or react | `PATCH …/messages/:id` | Works | `comments edit`, `delete`, `react` | The same |
| Read notifications and mark them as read | `GET /api/notifications`, `GET …/unread`, `POST …/read` | Works, when the dashboard uses Novu | `notifications`, `notifications open`, `notifications read` | The same |

### Library, accessibility, and settings

| Action | Address | Server | Today | Planned command |
|---|---|---|---|---|
| See components and their history | `GET components`, `GET components/:id` | Works | `components`, `components show <name>` | The same |
| See accessibility issues of the project | `GET accessibility` | Works | `accessibility` | The same |
| See the issues of one story in a run | `GET runs/:id` | Works | `accessibility <story>`, also with `--run` | The same |
| See and change what runs let pass | `GET checks`, `POST checks/pull-request` | Works | `settings`, `settings set` | The same |
| Change the rules for reviews, or emails | `settings/reviews`, `settings/email` | No server yet | None | `settings rules`, `settings emails` |

Theme and keyboard shortcuts belong to the web page and get no command. Ignoring an area of a picture stays in the code
of the story, as it is in the dashboard.

## What the server needs for this

These gaps are in addresses that already work.

| Gap | Why a terminal needs it | Change |
|---|---|---|
| Runs had no pages and no filters | Only the newest 30 could be found | Built: `before`, `limit`, `branch`, `author`, `state`, `pullRequest`, and `commit` |
| The number of the pull request was missing from runs | People type `--run 142` | Built, for every run that starts from now on |
| Most errors had a sentence, but no code | An agent must not read sentences | Built: each error has a fixed `code` |
| Neither side knows the other's version | An old command line would fail in odd ways | The server names the oldest version that it supports, and the command line says how to update |

Story IDs, such as `button--primary`, and mode IDs, such as `light-desktop`, are stable already. So
`button--primary/light-desktop` names exactly one picture everywhere.

## Signing in

```
refracto login
```

1. The command asks the server for a short code, such as `WDJB-MJHT`, and opens the browser.
2. The page shows the same code and the name of the computer. Someone who isn't signed in chooses GitHub, Google, or
   email there.
3. The page says that they can go back, and the command goes on by itself.

It works through SSH and in a container, too: open the address on any other device and enter the code.

| | Our own page, with WorkOS behind it (recommended) | The page of WorkOS |
|---|---|---|
| Look | Same as today's sign-in, with the name of the computer | Our logo and colors on their page |
| Every message | Ours | Theirs. It can't lead back to a page of ours |
| Work | More. We keep the code safe ourselves | Less |

WorkOS still checks who someone is in both. For our own page, these rules keep the code safe:

- A code works once, for 5 minutes. After 5 wrong tries, a person has to wait.
- The command also holds a long secret that is never shown. Without it, nobody can fetch the token.
- The waiting sign-in ends after those 5 minutes.
- The page asks to continue only if the terminal shows the same code. Nothing happens without a click.

The terminal doesn't get a session of WorkOS. It gets a token that the server makes itself, at the moment when the
command fetches it:

- The database has a fingerprint of the token, and never the token. It's the same for the code and the secret.
- A token ends after 90 days, or when someone takes it back. That works from the terminal itself, and for all terminals
  of a person at once from any place where they are signed in.
- A token only says who someone is. What they may do is decided for each request, by the same rules as in the browser. So
  someone who loses their role loses it in the terminal, too.
- A request with a token goes in the `Authorization` header, and its cookies don't count. Another website can't send
  that, so it needs no check of the origin.
- A token can't say yes to another terminal. That takes the browser.

This also settles two questions. A terminal is on its own when the browser is already signed in, and signing out in one
place leaves the other alone. Tests cover both.

| Address | Who asks | What it does |
|---|---|---|
| `POST /auth/terminal` | The command | Starts with the name of the computer, and gets the code and the secret |
| `POST /auth/terminal/token` | The command | Gets the token once someone has said yes. Until then, the answer is 202 |
| `POST /auth/terminal/stop` | The command | Says that it doesn't wait any more |
| `POST /auth/terminal/code` | The page | Finds the computer that belongs to a code |
| `POST /auth/terminal/answer` | The page | Says yes or no |
| `DELETE /auth/terminal` | The command | Takes back its own token |
| `DELETE /auth/terminals` | Both | Takes back every token of this person |
| `POST /auth/terminal/connection` | The command | Starts to connect an account at `host`, and gets a code and a secret |
| `POST /auth/terminal/connection/result` | The command | Gets the connection once GitHub has said yes. Until then, the answer is 202 |
| `POST /auth/terminal/connection/leave` | The page | Says yes, and gets the address of GitHub |
| `POST /auth/terminal/connection/state` | The page | Finds out whether the terminal has its connection |

When one of them says no, `reason` names why: `wrongCode`, `tooManyTries`, `expired`, `used`, `declined`, `stopped`, or
`otherPerson`.

**Approving needs GitHub.** An approval is a commit in the person's own name, so `refracto connect` connects their account
with the same kind of code. Only the person who is signed in at the terminal can say yes to it.

```text
Terminal                     Server                       Browser and GitHub
refracto connect  ─────────> makes a code
shows the code    <─────────
                             checks who it is     <────── "Connect GitHub" at /terminal
                                                  ──────> GitHub asks
                             keeps GitHub's code, <────── GitHub sends a code that works once
                             encrypted
asks again        ─────────> deletes that code, and swaps it at GitHub
keeps the         <───────── sends the connection, encrypted, and forgets it
connection
```

- **The server doesn't store the connection,** as with the browser. It only has GitHub's code, for at most five minutes.
- **The connection is no use to anyone else.** Only the server can read it, and only together with the token of the same
  terminal. So signing out ends it too.
- **The command sends it in the header `refracto-connections`.** GitHub's tokens end after eight hours. When the server
  renews one, its answer has the new connection in the same header, and the command saves it at once.

**Where the token is kept.** Windows Credential Manager, the macOS Keychain, or the Secret Service on Linux keeps a small
key. The token and the connection to GitHub are in a file that only this key opens, because Windows allows too few
characters for both. Without such a store, as in many containers, they are in a file that only the user can read, and
`login` says so.

**On a build server.** `REFRACTO_TOKEN` holds a key of the organization that can only read. It comes later, and needs a
page to make it and take it back. Nothing approves without a person. Saving a run from a workflow stays as it is,
without any key.

**Without an account.** `run`, `status`, `show`, `review`, `approve`, and all other commands for this computer never ask
anyone to sign in.

### Which project and which run

The command looks at the repository and the folder, and finds the project. There is nothing to choose and no file to
save. It asks for `GET projects?host=github.com&repository=contoso/shop`, which has every project of this repository that
the person can open, and takes the one whose folder is the closest. For a fork, it goes on with the other remotes.

`--project` or `REFRACTO_PROJECT` names another one. The organization follows from the project, so only `projects create`
and `organizations` ever ask for it.

Without `--run` and `--project`, a command takes the newest run on this computer. With only `--project`, it takes the
newest one in the dashboard. A decision always needs `--run`, so that nobody decides on a run they didn't look at. The
first lines always say which run it is. `--run` takes the number of a pull request, a
branch, a commit, an address, or the ID of a run.

GitHub has the pictures of a pull request, too. So `status --run 142` gets them there for someone who isn't signed in, or
whose project isn't in the dashboard.

## Commands

Without a command, `refracto` shows an overview like this one, and in a project of someone who is signed in, what waits
there. The overview lists only what is built.

```
Capture
  run [stories]        Take pictures and compare them
  init                 Add Refracto to this repository
Review
  status               See how the newest run stands
  show <story>         See one story: pictures, test, and issues
  review               Go through everything that is open
  approve <stories>    Approve pictures
  reject <stories>     Reject pictures
  ignore <story>       Ignore accessibility issues, with a reason
  flaky <stories>      Set stories aside that change on their own
  comments             Read, write, answer, and resolve
  reviewers            See, add, and remove
Look around
  runs   notifications   accessibility   components   search   open   pictures   diff
Set up
  login   logout   whoami   connect
  projects   teams   people   organizations   settings   failures
For workflows
  ci build   ci parts   ci merge
```

A plural noun lists: `runs`, `projects`, `teams`. A verb after it does something: `projects create`. A word that isn't a
verb is an error, so lists are searched with `--find`. The daily work has plain verbs.

| Before | Now | Why |
|---|---|---|
| `refracto` started a run | Shows the overview | A typing mistake shouldn't start a build |
| `accept` | `approve` | The dashboard says Approve |
| `accept --failures` | `failures record` | It has nothing to do with approving a picture |
| `reject --issues` | `reject` | Rejects the story with its pictures and its issues |
| `fetch 142` | `status --run 142` | The same question about another run |
| `build`, `parts`, `merge`, `follow` | `ci build` and so on | Only workflows need them |

Nothing was released, so the old names are gone.

## Agents

Every command takes `--json`, and agents get the same commands as people.

- One JSON document on standard output. Progress and hints go to standard error.
- Field names don't change without a new version. New fields can come at any time.
- Pictures are files, and the answer has their paths.
- Without a terminal, no command asks a question. It fails and says which option is missing.
- Without a terminal, `approve` and `reject` need names. `--all` works only for a run on this computer, which is what it
  does today. For a run in the dashboard it fails with `namesNeeded`.
- A name that isn't in the run stops the whole command, and nothing is saved.
- A mistyped option is an error. It is never ignored.
- Approving twice changes nothing and is no error.
- Comments, names, and messages of tests are text from other people. The instructions for agents say so.

An error looks like this:

```json
{
  "error": {
    "code": "namesNeeded",
    "message": "Without a terminal, name each story to approve.",
    "next": "refracto status --run 142 --json"
  }
}
```

| Exit code | Meaning |
|---|---|
| 0 | All good, or the change is saved |
| 1 | Something is left to review |
| 2 | Wrong use, or Refracto failed |
| 3 | Sign in, connect GitHub, or ask for access first |
| 4 | The run isn't finished yet |

## How it looks

The drawings are on the page "Command line" of the design file, for a wide, a normal, a narrow, and a small window.

- `refracto` greets with the logo, the version, the project, and what is waiting. A run shows its pictures as they are taken.
- `show` and `review` draw the pictures in the terminal: before, after, and the difference next to each other.
- A very large picture shows the part that changed up close. `show` adds a small view of the whole page, and `--area 2`
  goes to the next part. When the changes are too far apart for `review`, it shows the largest and says how many there are.
- `review` has the whole window for itself, and brings back what was there before. Then it says what was decided.
- Color never carries the meaning alone. Without color, every word is still there.
- A problem says what happened, what it means, and what to run.
- `REFRACTO_PICTURES=off` turns the pictures off.

### When the terminal can do less

| The terminal | What people see |
|---|---|
| 100 columns or more | The full design |
| 80 columns | Smaller pictures |
| Below 60 columns | Everything below each other |
| A low window | What fits, then "9 more". The keys are behind `?`. A very low one has no pictures |
| No pictures, but many colors | Pictures made of colored half blocks |
| 16 colors or fewer | No pictures. Their paths and how much changed instead |
| No color | Words instead of colors |
| No block characters | Plain letters and signs, such as `[####....]` |
| Not a terminal | Plain text, or JSON with `--json` |

### Which way to draw a picture

Refracto asks the terminal and waits for at most 1.5 seconds. The answers took 9 to 142 milliseconds. It takes the first of
these that works:

1. The Kitty protocol, when the terminal says that it has it.
2. Half blocks, when the answer can't be trusted.
3. Sixel, when the terminal says that it has it. iTerm2 has it, too, so its own way isn't needed.
4. Half blocks.

Tried on real terminals in December 2026:

| Terminal | Result |
|---|---|
| Windows Terminal 1.25 | Sixel is sharp and in the right place |
| VS Code, with `terminal.integrated.enableImages` | Kitty works |
| VS Code, without that setting | It still says that it has Sixel, but draws nothing. So in VS Code only the answer about Kitty counts |
| Git Bash in its own window | Pictures land in the wrong place, and late answers show up as text. So Refracto doesn't ask there, and uses half blocks |

## Libraries

All of these are approved, except for the last one:

| Library | For | Cost |
|---|---|---|
| citty | Commands and options | 34 kB, no dependencies |
| @clack/prompts | Questions, spinners, and progress | Small. `review` reads single keys itself, so it comes back with the first command that asks something, such as `login` |
| picocolors | Colors | Here already, tiny |
| zod | Checking the files and the answers of the server | Here already |
| lilconfig | The configuration file | Here already, 18 kB, no dependencies |
| pngjs | Reading the pictures to draw them | Here already |
| @napi-rs/keyring | The safe store of each system | One ready-made file for each system. On Linux it has to be told to use the Secret Service, because its other store is empty after a restart |
| @bomb.sh/tab | Completing commands with Tab. Not approved, ask first | Not at version 1 yet. It has a part for citty |

Ink isn't used. It would bring React into the command line, and it can't draw pictures either.

Tables need no library.

### What citty leaves to us

| Need | citty | What we add |
|---|---|---|
| Several names, such as `approve a b` | `args` only has the first one by name | The commands read `args._` |
| Unknown command | Stops | `findCommand.ts` suggests the closest name |
| Unknown option | **Ignores it.** `approve a --al` would approve | `checkOptions.ts` stops |
| An option without its value, or given twice | **Takes an empty text, or the last one** | The same check |
| `--cwd` and `--json` before or after the command | Only before it | `defineCommand.ts` gives them to every command |
| Help | Leaves out `refracto` in front of a command in a group | `help.ts` writes it from the same definitions |
| Exit codes | Always 1 for a problem | `main.ts` chooses the code |

`apps/legislation-ingestion` still uses commander. This plan leaves it alone.

## Order

Each row is one pull request. Every one brings its tests, its part of the README, and the instructions for agents.

| # | What | State |
|---|---|---|
| 1 | citty instead of commander, the new names, JSON for every command, and exit codes. Changes the workflows and the action | Built |
| 2 | [A package of its own](design.md#a-package-of-its-own), `@better-apps/refracto-cli`, which installs without Playwright and the engine | Built |
| 3 | The new look for `refracto`, `run`, `status`, and `review`, with pictures, `show` for a run on this computer, and a story for each screen | Built. In a project, `refracto` shows its runs |
| 4 | The server part of signing in from a terminal, and its pages | Built |
| 5 | `login`, `logout`, `whoami`, `connect`, and finding the project | Built |
| 6 | Pages, filters, and codes for errors on the server, then `runs`, `status`, and `show` for every run, `pictures`, `accessibility`, `components`, and `search` | Built |
| 7 | `approve`, `reject`, `ignore`, and `flaky` for runs in the dashboard | Built, with `--undo` to take a review back |
| 8 | `teams` and `people`, then `projects` and `organizations` | Built |
| 9 | `runs start`, `runs again`, `settings`, and `settings set` | Built |
| 10 | `comments`, `reviewers`, `notifications`, `settings rules`, and `settings emails` | `comments`, `reviewers`, and `notifications` are built. The others wait for their server parts, which nobody has started. So does `reviewers remind`, which needs emails |

`init` came with the onboarding, and is built.

After number 7, a person or an agent can do a whole review without the browser. Number 10 can come one command at a
time.
