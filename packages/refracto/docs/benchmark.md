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
accessibility check. The waits in between keep the pictures the same, so they stay. The next large step is to capture only
the stories that a change can affect.

The image is 174 MB compressed, and Playwright's own image with the same browser is about 1 GB. Building it takes 40 seconds
on GitHub and about two minutes on the computer above.

### The same pixels every time

| What was repeated | Captures | Identical |
|---|---|---|
| The whole check five times, on an unchanged branch | 760 | 760, and none needed a second try |
| The review app's 152 stories in 56 runs on ten machines with five kinds of processors, while comparing the changes above | 8,512 | 8,512, and 18 of them needed a second try |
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
