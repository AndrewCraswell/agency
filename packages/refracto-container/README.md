# Refracto container

Takes [Refracto](../refracto/README.md)'s screenshots in one pinned Linux image. Everyone on a team gets the same pixels
on Windows, macOS, and Linux, and so does CI. You don't need a cloud account.

Browsers draw text differently on each system. Without this package, Refracto keeps separate baselines for each one, and
the images one person approves are no use to a teammate on another system.

## Set it up

You need something that runs Linux containers:

| System  | What Refracto uses, in this order                                            |
| ------- | ---------------------------------------------------------------------------- |
| Windows | WSL 3 or later (`wsl --update`), Docker, Podman                              |
| macOS   | [Apple's container tool](https://github.com/apple/container), Docker, Podman |
| Linux   | Docker, Podman                                                               |

It makes no difference which one each person has. The browser, the fonts, and the settings are all in the image.

Add three development dependencies. `playwright` has to be the version that drives the browser in the image:

```sh
pnpm add --save-dev @better-apps/refracto @better-apps/refracto-cli @better-apps/refracto-container playwright@~1.62.0
```

Neither package is on npm yet. Until they are, only this repository can use them, with `"workspace:*"` as the version.

Then add a `refracto.config.ts` next to the project's `package.json`:

```ts
import { defineConfig } from "@better-apps/refracto"
import { containerRunner } from "@better-apps/refracto-container"

export default defineConfig({
  runner: containerRunner()
})
```

The image includes Playwright's Chromium, Firefox and WebKit, and Microsoft Edge Stable 151.0.4129.107.
[Choose browsers](../refracto/README.md#choose-browsers) globally or per mode. The container reads the Storybook from
your computer. One server starts the selected browsers in parallel and shares them across captures.

The local and cloud images share the same browser files and runtime libraries. The build removes Node's debugging
symbols, Debian administration tools and GStreamer's inference plugin. It indexes the remaining shared libraries and
checks that each media plugin can load its dependencies.

The first run on a computer gets the image. It downloads the one that was published with this version. When there is
none, or the download fails, it builds the image, which takes longer. Both ways give the same files. Later runs reuse
the cached image and remove the container when they finish.

## How the pixels stay the same

- **Every file in the image is pinned.** The [Dockerfile](image/Dockerfile) names exact versions and checksums, and
  takes its packages from one day's copy of Debian. After building, it compares a hash of every file with
  [`contents.sha256`](image/contents.sha256) and fails if anything differs.
- **There is one image, also for Macs.** A Mac with Apple silicon runs the same image for Intel processors as everyone
  else, and translates it. An image for ARM would hold another build of the browser.
- **Refracto never falls back to your own browser.** If your computer can't run containers, the run stops and says what
  to install.
- **Each run draws a test page first.** The browser picks some of its drawing code to suit the processor. Refracto turns
  that off, and stops the run if the test page still comes out differently.

## Limits

- **It has only run with Docker and Podman on GitHub, and with WSL on Windows, so far.** Nobody has tried Apple's tool
  yet. On a Mac with Apple silicon, expect captures to be slower.
- **Windows computers with an ARM processor can't use WSL for this**, because it doesn't translate. Use Docker there.
- **WSL 3.0.5 can freeze.** It shuts down its virtual machine after 30 seconds without a container, and sometimes hangs
  while it does ([microsoft/WSL#42463](https://github.com/microsoft/WSL/issues/42463)). Every command then waits
  forever, until you restart the computer. Version 3.1.0, a preview for now, has fixes for it. Until it is out, you can
  keep the virtual machine running for a day with this in `%LOCALAPPDATA%\wslc\settings.yaml`:

  ```yaml
  session:
    idleTimeout: 86400
  ```

## Change the browser or the fonts

A browser upgrade needs new approvals for that browser. Font changes can affect every browser.

1. Change the versions in the [Dockerfile](image/Dockerfile) and the checksums in
   [`downloads.sha256`](image/downloads.sha256). Match the Chromium, Firefox and WebKit revisions to the `playwright`
   version in this repository. Pin the Edge package separately.
2. Run `pnpm build:image`. It fails and prints the new hash for [`contents.sha256`](image/contents.sha256).
3. Add that hash and build again.
4. Run `pnpm test:browser`. If the drawing check fails, put the hash it found in
   [`checkDrawing.ts`](src/checkDrawing.ts).

## Use it in CI

[Refracto for CI](../refracto/action/README.md) does all of this for you. In a pipeline of your own, these commands
help:

| Command                        | What it does                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `refracto-container fetch`     | Gets the image and starts it once. Run it while the Storybook builds, so that the capture doesn't wait for it |
| `refracto-container build`     | Builds the image, even if it could be downloaded                                                              |
| `refracto-container name`      | Prints the name of a built image, which changes with the files it is made from. Use it as the key of a cache  |
| `refracto-container published` | Prints where this version's image can be downloaded, or fails if it can't                                     |

On a Linux build machine, the container uses the machine's own network, so pages load faster. Only that machine can
connect to it. Refracto recognizes a build machine by the variable `CI` or `TF_BUILD`.

## License

This package has [the same license as Refracto](../refracto/README.md#license). It covers only Refracto's own files in
the image. The browser, Node.js, the fonts, and all other software in the image keep their own licenses.

The image holds these texts:

| File or folder                                       | What it says                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| `/usr/share/doc/refracto-capture/NOTICE.txt`         | What is in the image, under which license, and where its source is |
| `/usr/share/doc/refracto-capture/debian-sources.txt` | The source code of every package from Debian                       |
| `/usr/share/doc`                                     | The license of Node.js and of each package from Debian             |
| `/usr/share/common-licenses`                         | The full text of common licenses, such as the GPL                  |

The build adds them on its own, also after a change of versions. It stops if a library or font comes without a license.
