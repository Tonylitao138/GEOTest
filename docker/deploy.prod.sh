#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
COMPOSE_FILE="$SCRIPT_DIR/docker-compose.prod.yml"
ENV_FILE="$SCRIPT_DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "[deploy] Missing env file: $ENV_FILE" >&2
  exit 1
fi

IMAGE_TAG="${1:-${IMAGE_TAG:-}}"
if [ -z "$IMAGE_TAG" ]; then
  echo "[deploy] Usage: ./docker/deploy.prod.sh <image-tag>" >&2
  exit 1
fi
IMAGE_NAMESPACE_VALUE="${IMAGE_NAMESPACE:-}"

tmp_env=$(mktemp)
trap 'rm -f "$tmp_env"' EXIT INT TERM

awk -v new_tag="$IMAGE_TAG" -v new_namespace="$IMAGE_NAMESPACE_VALUE" '
BEGIN { updated_tag = 0; updated_namespace = 0 }
/^IMAGE_TAG=/ {
  print "IMAGE_TAG=" new_tag
  updated_tag = 1
  next
}
/^IMAGE_NAMESPACE=/ {
  if (length(new_namespace) > 0) {
    print "IMAGE_NAMESPACE=" new_namespace
  } else {
    print $0
  }
  updated_namespace = 1
  next
}
{ print }
END {
  if (!updated_tag) {
    print "IMAGE_TAG=" new_tag
  }
  if (length(new_namespace) > 0 && !updated_namespace) {
    print "IMAGE_NAMESPACE=" new_namespace
  }
}
' "$ENV_FILE" > "$tmp_env"
mv "$tmp_env" "$ENV_FILE"
trap - EXIT INT TERM

chmod +x "$SCRIPT_DIR/deploy.prod.sh"

echo "[deploy] Pulling images for tag: $IMAGE_TAG"
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" pull api web

echo "[deploy] Recreating services"
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d postgres redis qdrant api web nginx

echo "[deploy] Waiting for API health"
attempt=0
max_attempts=20
until [ "$attempt" -ge "$max_attempts" ]
do
  if docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T api node -e "fetch('http://127.0.0.1:3001/api/v1/health').then((res) => res.text().then((body) => { if (!res.ok) { console.error(body); process.exit(1); } console.log(body); })).catch((err) => { console.error(err); process.exit(1); })"; then
    echo "[deploy] Deployment succeeded"
    exit 0
  fi
  attempt=$((attempt + 1))
  sleep 5
done

echo "[deploy] Health check failed, recent logs:" >&2
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" logs api --tail=80 >&2 || true
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" logs web --tail=40 >&2 || true
exit 1
