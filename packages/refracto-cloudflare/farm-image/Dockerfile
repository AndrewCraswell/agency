# The image for the machines of a farm on Cloudflare. It draws exactly like the capture image that GitHub's machines use,
# because it is that image. Cloudflare can't prepare the original, whose files are in several layers, so this has only one.
ARG CAPTURE_IMAGE
FROM ${CAPTURE_IMAGE} AS browsers
WORKDIR /app

# Scan the fixed set of fonts and media plugins once during the build. Keep only the two indexes, never
# browser profiles, shader caches, or other machine-specific state.
FROM browsers AS indexes
RUN /usr/local/bin/node --input-type=module <<'JS'
import { webkit } from "playwright-core"

const browser = await webkit.launch()
const page = await browser.newPage()
await page.setContent("<p>Refracto</p>")
await page.screenshot()
await browser.close()
JS

# Link to the same system libwebp the browsers already ship. Only the Node-API binding goes into the image.
FROM docker.io/library/node:24.20.0-trixie-slim@sha256:50c3b2f6988dfc307b86e5301d69611af31f4789bdf232863b07d3b02fe55ae0 AS decoder
RUN apt-get -o Acquire::Retries=5 update -qq \
  && apt-get install -y -qq --no-install-recommends gcc libc6-dev libwebp-dev
COPY webp.c /webp.c
RUN gcc -std=c17 -Wall -Werror -O3 -shared -fPIC -I/usr/local/include/node /webp.c -lwebp -o /webp.node

FROM browsers AS capture
COPY --from=decoder /webp.node /app/webp.node
COPY --from=indexes --chown=1000:1000 /tmp/fontconfig /tmp/fontconfig
COPY --from=indexes --chown=1000:1000 /tmp/.cache/gstreamer-1.0 /tmp/.cache/gstreamer-1.0
COPY --chmod=644 start.mjs /app/start.mjs

FROM scratch
COPY --from=capture / /
ARG CAPTURE_IMAGE
ENV HOME=/tmp \
    LANG=C.UTF-8 \
    PLAYWRIGHT_BROWSERS_PATH=/opt/browsers \
    PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=debian13-x64 \
    PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 \
    REFRACTO_RENDERER=${CAPTURE_IMAGE}
WORKDIR /app
USER 1000:1000
ENTRYPOINT ["/usr/local/bin/node", "/app/start.mjs"]
