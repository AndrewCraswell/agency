# The one image that every computer and CI job captures in. Everything that can change a pixel is pinned here: the
# browser, the font files, and the font settings. Change any of them only on purpose, because every baseline then needs
# approval again.
#
# The last stage starts empty and gets only the files that the browser and its server need, so it has no shell and no
# package manager.

FROM docker.io/library/node:24.20.0-trixie-slim@sha256:50c3b2f6988dfc307b86e5301d69611af31f4789bdf232863b07d3b02fe55ae0 AS node

FROM docker.io/library/debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS files
ENV DEBIAN_FRONTEND=noninteractive DEBIAN_SNAPSHOT=20261215T000000Z \
  PLAYWRIGHT_VERSION=1.62.0 CHROMIUM_VERSION=151.0.7922.34 CHROMIUM_REVISION=1234

# Packages come from one day's copy of Debian, so a rebuild next year gets the same fonts.
RUN rm -f /etc/apt/sources.list.d/* \
  && echo "deb [check-valid-until=no] http://snapshot.debian.org/archive/debian/${DEBIAN_SNAPSHOT} trixie main" > /etc/apt/sources.list \
  && apt-get -o Acquire::Retries=5 update -qq \
  && apt-get -o Acquire::Retries=5 install -y -qq --no-install-recommends ca-certificates curl unzip \
    libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 libdbus-1-3 libexpat1 libgbm1 libglib2.0-0t64 \
    libnspr4 libnss3 libudev1 libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 libxkbcommon0 libxrandr2 \
    fonts-freefont-ttf fonts-liberation fonts-noto-color-emoji fonts-tlwg-loma-otf fonts-wqy-zenhei > /dev/null

COPY downloads.sha256 collect.sh /build/
RUN sh /build/collect.sh fetch
COPY --from=node /usr/local/bin/node /rootfs/usr/local/bin/node
RUN sh /build/collect.sh libraries
COPY --from=node /usr/local/LICENSE /rootfs/usr/share/doc/node/LICENSE
RUN sh /build/collect.sh licenses
COPY fonts.conf /rootfs/etc/fonts/fonts.conf
COPY server.mjs /rootfs/app/server.mjs
# Files from Windows arrive with other permissions than files from Linux. `COPY --chmod` would also close the new folder.
RUN chmod 644 /rootfs/etc/fonts/fonts.conf /rootfs/app/server.mjs
COPY contents.sha256 /build/
RUN sh /build/collect.sh check

FROM scratch
# One layer for each thing that changes on its own. They also download side by side.
COPY --from=files /top/ /
COPY --from=files /rootfs/etc /etc
COPY --from=files /rootfs/usr/lib /usr/lib
COPY --from=files /rootfs/usr/lib64 /usr/lib64
COPY --from=files /rootfs/usr/share /usr/share
COPY --from=files /rootfs/opt /opt
COPY --from=files /rootfs/usr/local /usr/local
COPY --from=files /rootfs/app /app
# There is nothing in the image for Playwright to detect, so it is told which browser build this is.
ENV HOME=/tmp LANG=C.UTF-8 PLAYWRIGHT_BROWSERS_PATH=/opt/browsers PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=debian13-x64 \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1
USER 1000:1000
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/node", "/app/server.mjs"]
