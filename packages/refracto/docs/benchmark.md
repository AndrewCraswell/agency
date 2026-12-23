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
shared Linux image, by two machines with 2 workers each, and with accessibility checks on.

**With nothing changed, the whole check took 5 minutes and 32 seconds.** These steps wait for each other:

| Step | Time | Of that, the work itself |
|---|---|---|
| Find what changed, and get the image for screenshots from the cache | 24 s | 1 s. Building the image takes 40 s, but only after it changes |
| Build the Storybook | 86 s | 19 s |
| Capture half of the stories, on each of two machines at the same time | 97 and 106 s | 34 and 31 s. When every story was new, 72 s |
| Join the parts and compare | 64 s | 1 s |

The rest is starting machines, installing packages, and moving files. The image is 174 MB compressed, and Playwright's own image
with the same browser is about 1 GB. Building it on the computer above took about two minutes.

### The same pixels every time

| What was repeated | Captures | Identical |
|---|---|---|
| The whole check five times, on an unchanged branch | 760 | 760, and none needed a second try |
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
