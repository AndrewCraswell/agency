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

  mkdir -p "$root/app/node_modules" "$root/opt" "$root/usr/share/fonts" "$root/etc"
  echo "capture:x:1000:1000::/tmp:/none" > "$root/etc/passwd"
  echo "capture:x:1000:" > "$root/etc/group"

  cd /build
  curl -fsSL --retry 5 -o chromium.zip \
    "https://cdn.playwright.dev/builds/cft/$CHROMIUM_VERSION/linux64/chrome-headless-shell-linux64.zip"
  curl -fsSL --retry 5 -o playwright-core.tgz \
    "https://registry.npmjs.org/playwright-core/-/playwright-core-$PLAYWRIGHT_VERSION.tgz"
  sha256sum -c downloads.sha256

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
  ln -s usr/lib /top/lib
  ln -s usr/lib64 /top/lib64
  cp -a /top/. "$root/"

  # NSS opens these by name while it runs, so they don't show up as dependencies.
  for name in libsoftokn3 libfreebl3 libfreeblpriv3 libnssckbi; do
    for file in "$library_dir/$name".so "$library_dir/$name".chk "$library_dir/nss/$name".so "$library_dir/nss/$name".chk; do
      [ ! -e "$file" ] || install -D "$file" "$root$file"
    done
  done

  for binary in "$browser_dir"/*/chrome-headless-shell "$root/usr/local/bin/node" \
    "$library_dir/libsoftokn3.so" "$library_dir/nss/libsoftokn3.so"; do
    [ ! -e "$binary" ] || ldd "$binary" >> /build/libraries.txt
  done

  grep -oE '/[^ ]+' /build/libraries.txt | sort -u | while read -r file; do
    case "$file" in
      /lib64/*) cp -L "$file" "$root/usr/lib64/" ;;
      /lib/ld-*) cp -L "$file" "$root/usr/lib/" ;;
      *) cp -L "$file" "$root$library_dir/" ;;
    esac
  done
}

# Everything in the image keeps its own license. This adds the texts, and says where the source code is.
licenses() {
  # Stops the build if a file belongs to no package, because its license would be missing.
  (cd "$root" && find usr/lib usr/lib64 usr/share/fonts -type f) | sed 's|^|/|' > /build/packaged.txt
  xargs -d '\n' dpkg -S < /build/packaged.txt > /build/owners.txt
  cut -d : -f 1 /build/owners.txt | sort -u > /build/packages.txt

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
