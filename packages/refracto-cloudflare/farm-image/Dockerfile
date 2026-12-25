# The image for the machines of a farm on Cloudflare. It draws exactly like the capture image that GitHub's machines use,
# because it is that image. Cloudflare can't prepare the original, whose files are in several layers, so this has only one.
ARG CAPTURE_IMAGE
FROM ${CAPTURE_IMAGE} AS capture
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
