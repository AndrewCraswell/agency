# Windows capture benchmark

Measured on December 22, 2026 with 320 generated stories: tables, forms with play functions, animated cards, and charts. Each
screenshot is 1280 pixels wide and covers the whole page.

| Machine | |
|---|---|
| Processor | AMD Ryzen AI Max+ PRO 395, 16 cores and 32 threads |
| Memory | 127 GB |
| System | Windows 11 Pro, build 26300 |
| Software | Node 24.20.0, Playwright 1.62.0, Chromium 151.0.7922.34, Storybook 10.4.6 |

**The machine was in normal use.** Other programs took 16% to 58% of the processor just before most rounds, and 69% to 100%
before six of them. These figures are lower than an idle machine would reach, and they vary between rounds.

## Stories per second

Each figure is the median of all its rounds, with the range in parentheses. Timing starts once the first browser is open and ends
when every browser has closed. It doesn't include building the Storybook. On a busy machine, [closing the
browsers](design.md#closing-the-browsers) can take several seconds of that.

| Workers | No accessibility checks | Every story checked | Every check reused |
|---|---|---|---|
| 1 | 6.0 | 3.4 | 6.8 |
| 4 | 19.1 | 11.8 | 16.4 |
| 8 | 28.9 (23.3 to 31.2) | 17.6 (16.9 to 18.2) | 20.3 (11.2 to 29.4) |
| 16 | 40.2 (33.3 to 43.5) | 22.7 (19.7 to 25.6) | 38.9 (37.9 to 40.1) |
| 24 | 43.7 (41.3 to 44.2) | 20.9 (14.1 to 27.6) | 40.2 (34.4 to 40.4) |
| 32 | 36.5 (30.0 to 42.9) | Not measured | Not measured |

- One and four workers were measured once, with 40 stories.
- The lowest accessibility figures at 8 and 24 workers come from one run, while other programs used 69% to 100% of the
  processor. The same settings at 30% to 43% reached 18.2 and 27.6 with every story checked, and 29.4 and 40.2 with every
  check reused.
- Refracto uses half of the machine's threads by default, which is 16 workers here. More workers gained little.
- At 16 workers and more, the limit is Refracto's own process, which was busy 70% to 85% of the time passing messages to the
  browsers. Splitting it into several processes is the next thing to try if this isn't fast enough.

When every image changed, the speed was 10.4 stories per second with 16 workers. Each story is then captured twice and compared
pixel by pixel. This is close to the worst case, because every story was compared with a different story's image.

## Repeat-run stability

Every later run was compared with the images from the first one of its size.

- **9,520 repeat captures, and none changed.** The runs used 1 to 32 workers, while other programs used 16% to 100% of the
  processor.
- The last 2,560 of those were also checked for second tries, and none needed one.
- Reused accessibility results matched fresh ones in every comparison.

## Run it again

```sh
pnpm --filter @better-apps/refracto benchmark --workers 8,16,24 --cases off,fresh,reused --rounds 1
```

The first run generates and builds the stories in `benchmark/.generated/`, which git ignores. Close other programs first, and
keep each run to about a minute by choosing fewer worker counts or rounds.

| Option | Values |
|---|---|
| `--cases` | `off`, `fresh`, `reused`, and `changed`, separated by commas |
| `--workers` | Worker counts, separated by commas |
| `--rounds` | How many times to repeat each setting. Rounds take turns, so a busy moment doesn't affect only one setting |
| `--stories` | 320 or fewer |

## The pull request check

Measured on December 23, 2026 on GitHub's standard machines, with the review app's own 152 stories. They are captured in the
shared Linux image, with accessibility checks on. This repository is public, so its machines have 4 processors and 16 GB of
memory. A private repository gets 2 processors and 8 GB, and will be slower.

**With nothing changed, the whole check took 2 minutes and 28 seconds.** Before, one machine built the Storybook, two
captured it, and a fourth compared the results, which took between 4:44 and 5:32.

| Step | Time |
|---|---|
| Find what changed. Only this repository needs it | 19 s |
| Start the machine and get the code | 9 s |
| Install the packages and keep them for later runs. Later runs skip this, and unpack them in about 6 s | 28 s |
| Build the Storybook, while the image for screenshots loads | 16 s |
| Capture and compare every story | 39 s |

The rest is waiting for GitHub to start machines. That run was before two of the changes below: sharing the network, and
starting the image early.

Later that day the review app had 281 stories. The old way and the new way checked the same ones, both without a difference:

| | Old | New |
|---|---|---|
| The whole check | 5:16 | 3:37 |
| Machines that captured, and how long they took | 3, for 42, 40, and 46 s | 1, for 91 s |
| Time of all machines together | 7:57 | 2:58 |

### What makes a capture faster

Each change was timed against the way it was before, on the same machine and in turns, because one of GitHub's machines can
be 40% slower than the next. A change was only kept if all 152 pictures stayed identical.

| Change | Capturing takes | Kept |
|---|---|---|
| Use an earlier accessibility result when the picture, the page, and the rules are the same | 26% less | Yes, in pull requests |
| Use every processor thread instead of half | 10% to 22% less | Yes, on build machines. More workers than threads gained nothing |
| Let the container share the machine's network, so that pages don't pass through Playwright | 4% to 5% less | Yes, on Linux build machines |
| Start the image once while the Storybook builds | 1 to 3 s less. A first start took 1 to 4 s, and later ones 0.1 to 0.3 | Yes |
| Start the browser without a server program in the container | 6% to 8% less, with the network's share included | No. It would be a second way to connect, for about 1 second |
| Use the image's files without any container | 8% to 11% less, with the network's share included | No, for the same reason. It also needs administrator rights |
| Podman instead of Docker | 1% less, but loading the image took 10 to 20 s instead of 3 to 6 s | Docker comes first |
| Browser settings: no frame limit, simpler JavaScript compiling, graphics in one process | Between 2% more and 4% less | No |
| Take the picture through the browser's own interface | 16 of 152 pictures changed | No |

**The container costs little.** After its first start, Docker starts one in 0.1 to 0.3 seconds, Podman in 0.1, and the
image's files alone in 0.02. The whole capture used about 2 GB of memory, and the program in the container that passes
messages on used 0.35 GB of it. Nearly all the time goes to the stories. On a fast machine with four at once, each one takes
about 0.2 seconds to render, 0.16 to stop changing, 0.1 to finish drawing, 0.1 for the picture, and 0.2 for a new
accessibility check. The waits in between keep the pictures the same, so they stay. What's left is to
[capture fewer stories](#capturing-only-what-can-have-changed).

The published image is a download of 187 MB, and Playwright's own image with the same browser is about 1 GB. Building it takes
40 seconds on GitHub and about two minutes on the computer above.

### Capturing only what can have changed

A pull request captures only the stories whose finished files are different from those of the main branch, and
[takes over the results of the others](design.md#capturing-only-what-can-have-changed). This was measured on December 23,
2026, on real changes to this repository, each compared with the one before it.

**How much it saves depends on the project.** Nearly every change to the review app in these days was to parts that all of
its stories load, or to Refracto itself.

| | `apps/legislation-web`, 183 stories | The review app, 120 to 308 stories |
|---|---|---|
| Changes | 5 merges | 30 commits and merges |
| Nothing to capture | 4 | 10 |
| Some stories to capture | 1, with 46 | 4, with 14 to 172 |
| Every story to capture | 0 | 16 |
| Captures in total | 46 instead of 915 | 4,481 instead of 6,959 |
| In this repository, where a change to Refracto's engine captures everything | 412 | 5,789 |

Other repositories use a released version of Refracto, so for them that last row only counts when they update it. Unstable
stories are captured each time as well, which adds 2 to 5 for `apps/legislation-web`.

**Left-out stories would have looked the same.** To prove it, 13 of these changes were captured twice: once with
`--only-changed`, and once in full. Then each result that was taken over was compared with the real one, for the exact
pixels of the picture and the accessibility problems.

| | Changes | Left out | Different |
|---|---|---|---|
| `apps/legislation-web` | 3 | 493 of 549 | 0 |
| The review app | 10 | 1,746 of 2,247 | 0 |

One of the 10 changed what every story loads, so all 120 were captured. In one story, the accessibility problems were the
same, but React had given the elements other generated IDs. That can happen between any two captures.

**On GitHub**, in the container, with the review app's 311 stories. A run that captured them all on one machine needed 1:42
for that step.

| Change | Captured | Machines | Capturing took | Result |
|---|---|---|---|---|
| A taller row in the settings | 20 | 1 | 10 s | 2 changed |
| Rounder comment boxes | 122 | 3 | 39 s, or 53 s for all 311 | 61 changed. Capturing all 311 found the same 61 |

### Comparing pictures, and reading a Storybook

Refracto now reads Chromium's screenshots itself, and writes the picture of a difference with one byte for each pixel. It also
goes through the finished files of a Storybook in fewer steps. Both were measured on December 27, 2026, against the version
before, on the same computer while other programs used it. A change was only kept if every result stayed the same.

| Median, for one changed picture | Before | After |
|---|---|---|
| An Angular project, with a small change | 197 ms | 57 ms |
| A library of React components, with a small change | 142 ms | 43 ms |
| The same library, with every line moved down | 164 ms | 52 ms |

| Reading the finished files | Before | After |
|---|---|---|
| Six large projects with webpack or Rspack | 0.5 to 4.9 s | 0.3 to 2.5 s |

The 143 comparisons found the same pixels and boxes, and drew the same pictures. Each project's files led to the same result.
Unchanged pictures aren't part of this, because Refracto recognizes them by their hash.

### Every kind of Storybook

Refracto [reads the finished files](design.md#capturing-only-what-can-have-changed) of Vite, webpack, and Rspack. This was
measured on December 25 and 26, 2026, with Storybook 11.1.

**Three small projects with the same 13 stories.** Each was built once for each of 19 changes, and all its stories were
captured before and after. The changes: nothing at all, a comment, a CSS module, an imported style sheet, an image in a style
sheet, an image in a script, a component that loads later, a JSON file, an npm package, a shared component, a static file, a
Sass partial, a Tailwind theme, a new Tailwind class, a value from the environment, a compiler setting, a new story file, a
deleted story file, and the preview.

| | Rsbuild 2.3 | Next.js 16.5 with webpack | Vite 7.3 |
|---|---|---|---|
| Stories that changed, in all 19 together | 33 of 247 | 32 of 247 | 33 of 247 |
| Captured with the finished files | 67 | 76 | 101 |
| Changed stories that this missed | 0 | 0 | 0 |
| Captured with Storybook's own list, from `--stats-json` | 57 | 57 | 92 |
| Changed stories that this missed | 5 | 5 | 2 |

Storybook's list missed the imported style sheet, the Sass partial, the Tailwind theme, the image in a style sheet, and the
value from the environment, though not each of them in every project.

**Unusual builds.** Rsbuild and Next.js were also built in 13 other ways, each before and after a change to a shared
component. Nothing was missed. In seven of them, Refracto still leaves stories out: minified or not, with modules joined or
not, with named or own file names, and with another global name. In the other six, it captures every story: everything in one
file, modules with numbers or hashes for names, a development build, and module scripts.

**Two large projects**, with a small edit to one component. Of each project, 40 to 48 stories were captured before and
after, most of them among those that Refracto would leave out. None of those had changed.

| | An Angular project with webpack | A React project with Rsbuild |
|---|---|---|
| Stories | 1,104 | 380 |
| To capture after the edit | 360 and 442, but all of them with Compodoc's `documentation.json` in the preview | 49 in two edits, and 53 in one to another package |
| Reading the finished files | 3 s, with 0.6 GB of memory | 1 s, with 0.2 GB |
| Building the Storybook | 3:32 | 29 s |

Many of the Angular project's components import each other through one file, so an edit to a small one reaches many stories.
A run that captured all 380 stories of the React project kept 360 of them for later runs. Of the other 20, 14 looked
different in two captures of the same run, and five put the address of an icon together themselves.
After an edit to its badge that shows, a run left out 303 stories. None of them looked different in a full capture, and all 7
changed stories were captured.

**This repository** uses Vite. The reader that only knew Vite was compared with the new one on 24 changes: 16 commits, and an
edit each to a style, an npm package, a font, a compiler setting, a shared component, and an image, plus a new and a deleted
story file. Both select the same stories in all of them. Reading takes 0.15 s instead of 0.14 s.

Nine of the 24 change something that every story loads. The image is a static file, so that edit captures every story, too.
The other 14 were captured with `--only-changed` and in full:

| | Changes | Left out | Different | Changed, and captured |
|---|---|---|---|---|
| `apps/legislation-web` | 5 | 828 of 909 | 0 | 2 |
| The review app | 9 | 2,242 of 2,841 | 0 | 76 |

### Doing more at once

One machine is busy with one story for each processor thread. So doing more at once on it gains nothing, and only more
machines help.

| What could be divided | Today | What dividing it further gains |
|---|---|---|
| Stories on one machine | One for each thread, four in each browser | Nothing. Six instead of four took as long. A browser for each story saved about 1% |
| Containers on one machine | One | Nothing. With the same number of workers, two containers took 3% longer and four 6% to 8%, with up to 1 GB more memory |
| Comparisons | They have threads of their own | Nothing. Refracto recognizes an unchanged picture by its hash, so comparing all 281 took less than a second |
| Accessibility checks | On the open page, right after the picture | Little. Pull requests reuse most results, which saves more than dividing them |
| Machines | One for up to 400 pictures, then one for every 150, up to 16 | The most, for a large Storybook |

Starting more machines on GitHub took 29 to 47 seconds in three runs, and that is the same for two as for ten. One machine
captures about 3 pictures a second. From those two numbers:

| Pictures | One machine | The rule above | Machines |
|---|---|---|---|
| 281 | 1:30 | 1:30 | 1 |
| 429 | 2:17 | 1:33 | 3 |
| 1,000 | 5:20 | 1:33 | 7 |
| 2,400 | 12:48 | 1:35 | 16 |

GitHub's free plan runs 20 jobs at once, for all repositories of an account together.

### The same pixels every time

| What was repeated | Captures | Identical |
|---|---|---|
| The whole check five times, on an unchanged branch | 760 | 760, and none needed a second try |
| The review app's 152 stories in 56 runs on ten machines with five kinds of processors, while comparing the changes above | 8,512 | 8,512, and 18 of them needed a second try |
| Its 281 stories in 39 runs, after it had grown, with 1, 2, and 4 containers on a machine | 10,959 | 10,954. At least four of the others were menus that opened too early and stayed 10 pixels too high, which [can't happen anymore](design.md#repeatable-rendering). The fifth story's name wasn't recorded |
| The 11 stories of the reviewers in 270 runs on six machines, after that was fixed | 2,970 | 2,970, and none needed a second try. In 144 runs without the fix, on the same machines, 27 of 1,584 first captures were wrong, and 3 runs failed |
| All 308 stories in 80 runs on ten machines, with the same fix | 24,640 | 24,640, and no menu needed a second try. In 40 runs without the fix, on the same machines, 2 failed |
| Two stories that load large pictures, each time in a new page | 500 | 500 |
| The 183 stories of `apps/legislation-web`, twice in each of two runs | 732 | 732 |
| The review app's stories in three runs on GitHub, each on other machines | 456 | 453, and 8 of them needed a second try. The other 3 showed a message that an earlier version of Refracto had closed too early |

Before Refracto waited for the browser to be idle, 18 to 25 of every 240 captures of those two stories missed a picture.

### What a run costs

GitHub's standard machines are free for public repositories. Cloudflare's prices are from December 2026.

| Item | One run of the review app | Free each month | After that |
|---|---|---|---|
| Storage in R2 | 13 MB for the Storybook, 0.2 MB for the run, and about 80 KB for each changed picture | 10 GB, or about 750 runs kept | $0.015 for each GB, and $0.0185 from January 2027 |
| Writes to R2 | About 440 | 1 million, or about 2,200 runs | $4.50 for each million, or $0.002 a run |
| Reads from R2 | About 150 to save a run, and a few hundred to review it | 10 million | $0.36 for each million |
| The dashboard's Worker | A request for each file | 100,000 requests a day | $5 a month. The free plan allows 10 ms of processor time for each request, which may be too little |

Downloads from R2 are free, so looking at pictures costs only the reads. Storage is the only part that keeps growing, and
almost all of it is old Storybooks.
