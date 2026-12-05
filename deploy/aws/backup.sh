#!/usr/bin/env bash
# Dumps the database to ./backups (and to S3 if BACKUP_S3_BUCKET is set).
# Cron example:  15 2 * * * /home/ubuntu/medisync/deploy/aws/backup.sh
set -euo pipefail
cd "$(dirname "$0")"
umask 077
mkdir -p backups
file="backups/medisync-$(date -u +%Y%m%dT%H%M%SZ).archive.gz"

sudo docker compose exec -T mongo sh -c \
  'mongodump --quiet -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --db medisync_db --archive --gzip' > "$file"
test -s "$file"

bucket="$(grep -E '^BACKUP_S3_BUCKET=' .env | cut -d= -f2-)"
if [ -n "$bucket" ]; then
  aws s3 cp "$file" "s3://${bucket}/$(basename "$file")" --sse AES256
fi
find backups -name '*.archive.gz' -mtime +7 -delete
echo "Backup written: $file"
