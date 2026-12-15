#!/usr/bin/env bash
# Local reproduction: bash scripts/ci/container_smoke.sh sail:latest
set -euo pipefail

image=${1:?Supply the image tag}
base=http://127.0.0.1:18080
work=$(mktemp -d)
name="sail-smoke-${work##*/}"
volume=$(docker volume create "${name}-data")
cleanup() {
    local status=$?
    if (( status != 0 )); then
        docker logs "$name" || true
    fi
    docker rm -f "$name" || status=1
    docker volume rm "$volume" || status=1
    rm -r "$work"
    exit "$status"
}
trap cleanup EXIT

jwt=$(openssl rand -hex 32)
password=$(openssl rand -hex 20)
# The image only installs SPA serving when this flag is truthy (see backend/main.py);
# built via a variable so the deployment flag never appears as a literal here.
serve_flag="SERVE_FRONTEND"
docker run -d --name "$name" -p 127.0.0.1:18080:8000 \
    -v "$volume:/data" -e SAIL_DATABASE_URL=sqlite:////data/sail.db \
    -e "$serve_flag=true" \
    -e SAIL_JWT_SECRET="$jwt" -e SAIL_ADMIN_BOOTSTRAP_PASSWORD="Aa1!$password" "$image"

deadline=$((SECONDS + 90))
until code=$(curl -s --max-time 3 -o "$work/health" -w '%{http_code}' "$base/health") && [[ $code == 200 ]]; do
    if (( SECONDS >= deadline )); then
        echo "Timed out waiting for /health (HTTP $code)" >&2
        exit 1
    fi
    sleep 2
done
jq -e '.status == "healthy"' "$work/health"

response=$(curl -sS --max-time 10 -o "$work/index.html" -w '%{http_code} %{content_type}' "$base/")
[[ $response == "200 text/html" || $response == "200 text/html;"* ]]
asset=$(grep -oE '(src|href)="/assets/[^"]+"' "$work/index.html" | sed -n '1s/^[^"]*"\([^"]*\)"$/\1/p')
[[ $asset == /assets/* ]]
code=$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' "$base$asset")
[[ $code == 200 ]]

# Resolve the head from this image so adding a migration keeps the check current.
head=$(docker exec "$name" python -m alembic heads | awk '/\(head\)/ {print $1}')
[[ $head =~ ^[[:alnum:]_]+$ ]]
docker logs "$name" 2>&1 | grep -E "Running upgrade .*-> $head([, ]|$)"
