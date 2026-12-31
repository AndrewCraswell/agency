#!/bin/sh
# Puts the files that the finished image needs into /rootfs.
set -eu

root=/rootfs
# Where Playwright looks for the browser.
browser_dir="$root/opt/browsers/chromium_headless_shell-$CHROMIUM_REVISION"

fetch() {
  if [ "$(dpkg --print-architecture)" != amd64 ]; then
    echo "Everyone uses the image for Intel and AMD processors. Build it with --platform linux/amd64." >&2
    exit 1
  fi

  mkdir -p "$root/app/node_modules" "$root/opt/browsers" "$root/usr/share/fonts" "$root/etc"
  echo "capture:x:1000:1000::/tmp:/none" > "$root/etc/passwd"
  echo "capture:x:1000:" > "$root/etc/group"

  cd /build
  curl -fsSL --retry 5 -o firefox.zip \
    "https://cdn.playwright.dev/dbazure/download/playwright/builds/firefox/$FIREFOX_REVISION/firefox-debian-13.zip" &
  firefox_pid=$!
  curl -fsSL --retry 5 -o webkit.zip \
    "https://cdn.playwright.dev/dbazure/download/playwright/builds/webkit/$WEBKIT_REVISION/webkit-debian-13.zip" &
  webkit_pid=$!
  curl -fsSL --retry 5 -o edge.deb \
    "https://packages.microsoft.com/repos/edge/pool/main/m/microsoft-edge-stable/microsoft-edge-stable_${EDGE_VERSION}_amd64.deb" &
  edge_pid=$!
  curl -fsSL --retry 5 -o chromium.zip \
    "https://cdn.playwright.dev/builds/cft/$CHROMIUM_VERSION/linux64/chrome-headless-shell-linux64.zip"
  curl -fsSL --retry 5 -o playwright-core.tgz \
    "https://registry.npmjs.org/playwright-core/-/playwright-core-$PLAYWRIGHT_VERSION.tgz"
  wait "$firefox_pid"
  wait "$webkit_pid"
  wait "$edge_pid"
  sha256sum -c downloads.sha256

  unzip -q firefox.zip -d "$root/opt/browsers/firefox-$FIREFOX_REVISION"
  # Playwright uses WPE for headless WebKit. The GTK browser is for headed runs only.
  unzip -q webkit.zip -x 'minibrowser-gtk/*' -d "$root/opt/browsers/webkit-$WEBKIT_REVISION"
  dpkg-deb -x edge.deb edge
  mv edge/opt/microsoft "$root/opt/"
  cp -a edge/usr/share/doc "$root/usr/share/"
  find "$root/opt/microsoft/msedge/locales" -type f ! -name 'en-US*' -delete

  unzip -q chromium.zip
  # Captures always run in English. The other languages are only for the browser's own messages.
  find chrome-headless-shell-linux64/locales -type f ! -name 'en-US*' -delete
  mkdir -p "$browser_dir"
  mv chrome-headless-shell-linux64 "$browser_dir/"
  touch "$browser_dir/INSTALLATION_COMPLETE"

  tar -xzf playwright-core.tgz
  mv package "$root/app/node_modules/playwright-core"
  # The trace viewer and the dashboard.
  rm -rf "$root/app/node_modules/playwright-core/lib/vite"

  cp -r /usr/share/fonts/. "$root/usr/share/fonts/"
}

libraries() {
  library_dir="$(dirname "$(find /usr/lib -name libnss3.so | head -n 1)")"
  mkdir -p "$root$library_dir" "$root/usr/lib64"
  # The top folder of the image. Copying one of these by name would lose the link, or the permission to write.
  mkdir -p /top/tmp
  chmod 1777 /top/tmp
  ln -s usr/bin /top/bin
  mkdir -p "$root/usr/bin"
  cp -a /usr/bin/bash /usr/bin/sh /usr/bin/dash /usr/bin/dirname /usr/bin/env /usr/bin/uname /usr/bin/readlink "$root/usr/bin/"
  ln -s usr/lib /top/lib
  ln -s usr/lib64 /top/lib64
  cp -a /top/. "$root/"

  # The browser engines load graphics, codec and network plugins at runtime.
  cp -a "$library_dir/." "$root$library_dir/"
  # Debian selects the math libraries for the video decoder with symlinks under /etc/alternatives.
  for library in blas lapack; do
    ln -sf "$library/lib$library.so.3" "$root$library_dir/lib$library.so.3"
  done
  # WPE needs the Mesa vendor file even when drawing without a GPU.
  cp -a /usr/share/glvnd /usr/share/glib-2.0 /usr/share/mime "$root/usr/share/"
  mkdir -p "$root/etc/ssl"
  cp -a /etc/ssl/certs "$root/etc/ssl/"
  cp -a /usr/share/ca-certificates "$root/usr/share/"

  cp -a /usr/lib64/. "$root/usr/lib64/"
}

# Everything in the image keeps its own license.
licenses() {
  dpkg-query -W -f='${Package}\n' > /build/packages.txt

  while read -r package; do
    mkdir -p "$root/usr/share/doc/$package"
    cp -L "/usr/share/doc/$package/copyright" "$root/usr/share/doc/$package/"
  done < /build/packages.txt

  # Debian's texts only name the common licenses, such as the GPL, and point to this folder.
  cp -a /usr/share/common-licenses "$root/usr/share/"

  about="$root/usr/share/doc/refracto-capture"
  mkdir -p "$about"
  xargs dpkg-query -W -f '${source:Package} ${source:Version}\n' < /build/packages.txt | sort -u |
    while read -r source version; do
      echo "https://snapshot.debian.org/package/$source/$version/"
    done > "$about/debian-sources.txt"

  node_version="$("$root/usr/local/bin/node" --version)"
  cat > "$about/NOTICE.txt" <<NOTICE
This image holds software from several owners. Each part keeps its own license.

Refracto
  Files:    /app/server.mjs, /etc/fonts/fonts.conf
  License:  FSL-1.1-MIT, https://github.com/AndrewCraswell/agency/blob/main/packages/refracto/LICENSE

System libraries and fonts from Debian
  Files:    /usr/lib, /usr/lib64, /usr/share/fonts
  Licenses: /usr/share/doc/<package>/copyright, /usr/share/common-licenses
  Source:   /usr/share/doc/refracto-capture/debian-sources.txt

Node.js ${node_version#v}
  Files:    /usr/local/bin/node
  License:  /usr/share/doc/node/LICENSE
  Source:   https://nodejs.org/dist/$node_version/node-$node_version.tar.gz

Playwright $PLAYWRIGHT_VERSION, without its trace viewer and dashboard
  Files:    /app/node_modules/playwright-core
  Licenses: LICENSE, NOTICE, ThirdPartyNotices.txt, and lib/*.LICENSE in the same folder
  Source:   https://github.com/microsoft/playwright/tree/v$PLAYWRIGHT_VERSION

Playwright Firefox revision $FIREFOX_REVISION and headless WebKit revision $WEBKIT_REVISION
  Files:    /opt/browsers/firefox-$FIREFOX_REVISION and /opt/browsers/webkit-$WEBKIT_REVISION
  Source:   https://github.com/microsoft/playwright/tree/v$PLAYWRIGHT_VERSION/browser_patches

Microsoft Edge $EDGE_VERSION
  Files:    /opt/microsoft/msedge
  Source:   https://packages.microsoft.com/repos/edge/

Chrome for Testing $CHROMIUM_VERSION (headless shell), without the languages other than English
  Files:    /opt/browsers
  Licenses: ABOUT and LICENSE.headless_shell in the browser's folder
  Source of Chromium: https://chromium.googlesource.com/chromium/src/+/refs/tags/$CHROMIUM_VERSION
NOTICE
}

# Starts both programs with nothing but the collected files, so that a missing one fails the build. Then compares every
# file with the image that the baselines were made in.
check() {
  chroot "$root" /usr/local/bin/node --version
  chroot "$root" "/opt/browsers/chromium_headless_shell-$CHROMIUM_REVISION/chrome-headless-shell-linux64/chrome-headless-shell" \
    --version

  cd "$root"
  {
    find . -printf '%M %p %l\n' | LC_ALL=C sort
    find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum
  } > /build/contents.txt
  contents="$(sha256sum /build/contents.txt | cut -d ' ' -f 1)"
  echo "contents: $contents"

  if [ "$contents" != "$(cat /build/contents.sha256)" ]; then
    echo "This image has other files than the one the baselines were made in." >&2
    echo "If that is on purpose, put this in contents.sha256: $contents" >&2
    exit 1
  fi
}

"$1"
