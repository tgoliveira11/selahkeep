#!/bin/sh
# Run from a trusted checkout on macOS. No existing profile or database.
set -eu
cd "$(dirname "$0")/.."
for file in .env .env.local .env.production .env.production.local; do
  if test -e "$file"; then echo "Use a clean checkout without $file"; exit 1; fi
done
if lsof -nP -iTCP:3001 -sTCP:LISTEN >/dev/null; then echo "Port 3001 is busy"; exit 1; fi
brave="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
test -x "$brave"
pkg="$PWD/packages/selahkeep-capture-mcp"
tmp=$(mktemp -d)
umask 077
cleanup() {
  if test -n "${server:-}"; then kill "$server" 2>/dev/null || true; fi
  if test -n "${db:-}"; then docker stop "$db" >/dev/null || true; fi
  echo "Close the isolated Brave window and remove its temporary profile at $tmp"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
docker info >/dev/null
(cd "$pkg" && npm ci --ignore-scripts --no-audit --no-fund && sh build.sh local && npm test)
pw=$(openssl rand -hex 24)
db=$(docker run --rm -d -p 127.0.0.1::5432 --tmpfs /var/lib/postgresql/data -e POSTGRES_PASSWORD="$pw" -e POSTGRES_DB=capture_test postgres:16-alpine)
port=$(docker port "$db" 5432/tcp | cut -d: -f2)
for i in $(seq 1 60); do
  if docker exec "$db" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 1
done
secret=$(openssl rand -base64 32)
factor=$(openssl rand -base64 32)
isolated() {
  exec env -i HOME="$HOME" PATH="$PATH" NEXT_TELEMETRY_DISABLED=1 NEXTAUTH_URL=http://localhost:3001 APP_BASE_URL=http://localhost:3001 \
    TWO_FACTOR_SECRET_ENCRYPTION_KEY="$factor" NEXTAUTH_SECRET="$secret" DATABASE_URL="postgresql://postgres:$pw@127.0.0.1:$port/capture_test" \
    AUTH_API_KEYS_ENABLED=true SELAHKEEP_CAPTURE_ENABLED=true EMAIL_VERIFICATION_SEND_ON_REGISTER=false AUTH_RATE_LIMIT_STORE=postgres RATE_LIMIT_STORE=postgres "$@"
}
(isolated npm run db:migrate)
(isolated npm run build)
(isolated node_modules/.bin/next start -H 127.0.0.1 -p 3001) &
server=$!
for i in $(seq 1 60); do
  kill -0 "$server"
  if curl -fsS http://127.0.0.1:3001/robots.txt >/dev/null 2>&1; then break; fi
  sleep 1
done
kill -0 "$server"
curl -fsS http://127.0.0.1:3001/robots.txt >/dev/null
if test "${1:-}" = "--check"; then echo "Demo server ready"; exit 0; fi
mkdir -p "$tmp/profile/NativeMessagingHosts"
cp "$pkg/dist/com.selahkeep.capture.json" "$tmp/profile/NativeMessagingHosts/"
"$brave" --user-data-dir="$tmp/profile" --disable-extensions-except="$pkg/dist/extension" --load-extension="$pkg/dist/extension" --no-first-run --disable-sync --disable-background-networking http://localhost:3001/register >/dev/null 2>&1 &
echo "Crie uma conta fictícia e um cofre. Abra Account → Save a response → Pair this Mac."
echo "Em outro terminal execute node packages/selahkeep-capture-mcp/example.mjs"
wait "$server"
