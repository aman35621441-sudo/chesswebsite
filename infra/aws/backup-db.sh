#!/usr/bin/env bash
set -euo pipefail

# Chess Knight Club — Daily Encrypted PostgreSQL Backup -> Private AWS S3
# Cron example (02:15 IST = 20:45 UTC):
# 45 20 * * * /opt/ckc/backup-db.sh >> /var/log/ckc-backup.log 2>&1

if [ -f /opt/ckc/.env.aws ]; then
  set -a
  . /opt/ckc/.env.aws
  set +a
fi

BACKUP_DIR="/opt/ckc/backups"
DATE_STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP_FILE="${BACKUP_DIR}/ckc-db-${DATE_STAMP}.dump"
ENC_FILE="${DUMP_FILE}.enc"
S3_BUCKET="${CKC_BACKUP_S3_BUCKET:-ckc-private-docs-473942644973}"
PASSPHRASE_FILE="/opt/ckc/.backup-passphrase"

mkdir -p "$BACKUP_DIR"

# 1. Dump consistent binary custom archive (supports selective & full pg_restore)
docker exec supabase-db pg_dump -U postgres -Fc -Z 6 postgres > "$DUMP_FILE"
docker exec -i supabase-db pg_restore -l < "$DUMP_FILE" > /dev/null

# 2. Encrypt with AES-256-CBC PBKDF2 before leaving the instance
openssl enc -aes-256-cbc -pbkdf2 -salt -in "$DUMP_FILE" -out "$ENC_FILE" -pass "file:${PASSPHRASE_FILE}"
rm -f "$DUMP_FILE"

# 3. Upload encrypted backup to private S3 bucket (SSE-S3 encrypted at rest)
aws s3 cp "$ENC_FILE" "s3://${S3_BUCKET}/backups/postgres/ckc-db-${DATE_STAMP}.dump.enc" \
  --region "${AWS_REGION:-ap-south-1}" \
  --sse AES256

# 4. Keep 7 days locally, retain S3 backups via S3 Lifecycle policy
find "$BACKUP_DIR" -name "*.enc" -mtime +7 -delete
echo "Backup verified & uploaded: ckc-db-${DATE_STAMP}.dump.enc"
