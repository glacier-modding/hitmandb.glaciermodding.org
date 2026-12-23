#!/bin/sh
set -eu

cd "$(dirname "$0")"
mkdir -p dist
cp main.css app.js favicon.ico social-preview.png dist/

# Hash the bytes that will be served. Publish the HTML last.
asset_version() {
  digest=$(sha256sum "$1")
  printf '%.10s' "$digest"
}

css=$(asset_version dist/main.css)
js=$(asset_version dist/app.js)
page=$(mktemp dist/index.html.XXXXXX)
trap 'rm -f "$page"' EXIT

sed -e "s|href=\"/main\.css\"|href=\"/main.css?v=$css\"|" \
    -e "s|src=\"/app\.js\"|src=\"/app.js?v=$js\"|" index.html > "$page"

if ! grep -Fq "/main.css?v=$css" "$page" || ! grep -Fq "/app.js?v=$js" "$page"; then
  echo "Expected unversioned main.css and app.js references in index.html" >&2
  exit 1
fi

chmod 644 "$page"
mv -f "$page" dist/index.html
