#!/bin/sh
# Run from the project directory, after checking DNS and backing up old data.
set -eu
cd "$(dirname "$0")"
docker compose version >/dev/null
if [ ! -f .env ]; then
  if [ -z "${1:-}" ]; then echo "Gunakan sh deploy.sh nama.domain" >&2; exit 1; fi
  docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/app" -w /app node:24-bookworm-slim node configure.mjs "$1"
fi
if [ -n "${1:-}" ] && ! grep -Fxq "DOMAIN=$1" .env; then
  echo "Nama domain berbeda dengan .env. Konfigurasi tidak diubah." >&2; exit 1
fi
chmod 600 .env
run_compose() { docker compose -f compose.yaml -f compose.https.yaml "$@"; }
run_compose config --quiet
run_compose run --rm --no-deps proxy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
run_compose build --pull
run_compose up -d --wait --wait-timeout 150
run_compose ps
echo 'Periksa sertifikat dan URL publik dengan perintah di PRODUKSI.md.'
