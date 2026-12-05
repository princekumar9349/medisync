#!/usr/bin/env bash
# Restore (or import from Atlas) an archive:  ./restore.sh path/to/file.archive.gz
# Existing documents with the same _id are kept; nothing is dropped.
set -euo pipefail
file="$(realpath "$1")"
cd "$(dirname "$0")"
sudo docker compose exec -T mongo sh -c \
  'mongorestore -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --nsInclude "medisync_db.*" --archive --gzip' < "$file"
