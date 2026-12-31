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

FROM browsers AS capture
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
