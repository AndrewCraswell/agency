# The one image that every computer and CI job captures in. Everything that can change a pixel is pinned here: the
# browser, the font files, and the font settings. Change any of them only on purpose, because every baseline then needs
# approval again.
#
# The last stage starts empty and gets only the files that the browser and its server need, including the shell for
# Playwright's WebKit launcher.

ARG CHROMIUM_REVISION=1234
ARG FIREFOX_REVISION=1538
ARG WEBKIT_REVISION=2336

FROM docker.io/library/node:24.20.0-trixie-slim@sha256:50c3b2f6988dfc307b86e5301d69611af31f4789bdf232863b07d3b02fe55ae0 AS node

FROM docker.io/library/debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS files
ARG CHROMIUM_REVISION
ARG FIREFOX_REVISION
ARG WEBKIT_REVISION
ENV DEBIAN_FRONTEND=noninteractive DEBIAN_SNAPSHOT=20261215T000000Z \
  PLAYWRIGHT_VERSION=1.62.0 CHROMIUM_VERSION=151.0.7922.34 \
  EDGE_VERSION=151.0.4129.107-1

# Packages come from one day's copy of Debian, so a rebuild next year gets the same fonts.
RUN rm -f /etc/apt/sources.list.d/* \
  && echo "deb [check-valid-until=no] http://snapshot.debian.org/archive/debian/${DEBIAN_SNAPSHOT} trixie main" > /etc/apt/sources.list \
  && apt-get -o Acquire::Retries=5 update -qq \
  && apt-get -o Acquire::Retries=5 install -y -qq --no-install-recommends ca-certificates curl unzip \
    libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 libdbus-1-3 libexpat1 libgbm1 libglib2.0-0t64 \
    libnspr4 libnss3 libudev1 libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 libxkbcommon0 libxrandr2 \
    libgtk-3-0t64 libdbus-glib-1-2 libx11-xcb1 libxtst6 libavcodec61 libcups2t64 libvulkan1 \
    libsoup-3.0-0 libegl1 libgles2 libglx0 libharfbuzz-icu0 libhyphen0 libmanette-0.2-0 libnotify4 \
    libopengl0 libopenjp2-7 libsecret-1-0 libwebpdemux2 libwoff1 libxslt1.1 libevent-2.1-7t64 libavif16 \
    libenchant-2-2 libatomic1 gstreamer1.0-gl gstreamer1.0-libav gstreamer1.0-plugins-base \
    gstreamer1.0-plugins-good gstreamer1.0-plugins-bad \
    fonts-freefont-ttf fonts-liberation fonts-noto-color-emoji fonts-tlwg-loma-otf fonts-wqy-zenhei > /dev/null

COPY downloads.sha256 collect.sh /build/
RUN sh /build/collect.sh fetch
COPY --from=node /usr/local/bin/node /rootfs/usr/local/bin/node
RUN sh /build/collect.sh libraries
COPY --from=node /usr/local/LICENSE /rootfs/usr/share/doc/node/LICENSE
RUN sh /build/collect.sh licenses
# Only the build needs strip. Install it after collecting the runtime files and their licenses.
RUN apt-get -o Acquire::Retries=5 install -y -qq --no-install-recommends binutils > /dev/null \
  && strip --strip-unneeded /rootfs/usr/local/bin/node

# Keep the browser distributions intact. Debian's shared library directory also contains files for
# system services, package management, and GStreamer's optional neural network inference plugin.
RUN set -eu; cd /rootfs/usr/lib/x86_64-linux-gnu; \
  rm -r systemd perl-base perl5 security; \
  rm libapt-*.so* libhwy_contrib.so* gstreamer-1.0/libgstonnx.so \
    libdnnl.so* libonnx*.so* libXNNPACK.so* libprotobuf.so*; \
  ldconfig -X -r /rootfs; \
  for plugin in gstreamer-1.0/*.so; do \
    chroot /rootfs /lib64/ld-linux-x86-64.so.2 --list "/usr/lib/x86_64-linux-gnu/$plugin" > /dev/null; \
  done
COPY fonts.conf /rootfs/etc/fonts/fonts.conf
COPY server.mjs /rootfs/app/server.mjs
# Files from Windows arrive with other permissions than files from Linux. `COPY --chmod` would also close the new folder.
RUN chmod 644 /rootfs/etc/fonts/fonts.conf /rootfs/app/server.mjs
COPY contents.sha256 /build/
RUN sh /build/collect.sh check

FROM scratch
ARG CHROMIUM_REVISION
ARG FIREFOX_REVISION
ARG WEBKIT_REVISION
# One layer for each thing that changes on its own. They also download side by side.
COPY --from=files /top/ /
COPY --from=files /rootfs/etc /etc
COPY --from=files /rootfs/usr/bin /usr/bin
COPY --from=files /rootfs/usr/lib /usr/lib
COPY --from=files /rootfs/usr/lib64 /usr/lib64
COPY --from=files /rootfs/usr/share /usr/share
COPY --from=files /rootfs/opt/browsers/chromium_headless_shell-${CHROMIUM_REVISION} /opt/browsers/chromium_headless_shell-${CHROMIUM_REVISION}/
COPY --from=files /rootfs/opt/browsers/firefox-${FIREFOX_REVISION} /opt/browsers/firefox-${FIREFOX_REVISION}/
COPY --from=files /rootfs/opt/browsers/webkit-${WEBKIT_REVISION} /opt/browsers/webkit-${WEBKIT_REVISION}/
COPY --from=files /rootfs/opt/microsoft /opt/microsoft
COPY --from=files /rootfs/usr/local /usr/local
COPY --from=files /rootfs/app /app
# There is nothing in the image for Playwright to detect, so it is told which browser build this is.
ENV HOME=/tmp LANG=C.UTF-8 PLAYWRIGHT_BROWSERS_PATH=/opt/browsers PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=debian13-x64 \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1
USER 1000:1000
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/node", "/app/server.mjs"]
