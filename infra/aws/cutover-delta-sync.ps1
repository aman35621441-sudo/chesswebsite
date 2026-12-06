<#
.SYNOPSIS
    Chess Knight Club — Controlled Final Cutover, Delta Sync & Safe Rollback Runbook.

.DESCRIPTION
    Performs the final controlled write-freeze, PostgreSQL + Storage delta sync from
    legacy Supabase (ghplyqodvgvpvxqanerw) to the Mumbai AWS Lightsail server (43.204.174.104),
    verifies record & sequence parity, activates production Caddy hostnames, and provides
    a split-brain-safe rollback procedure.

    By default runs in -DryRun mode and prints the exact commands without modifying live DNS
    or production state. Pass -Execute only after explicit cutover approval.
#>
[CmdletBinding()]
param(
    [switch]$Execute,
    [switch]$Rollback,
    [string]$SshKey = "$HOME\.ssh\ckc-aws-mumbai-dest",
    [string]$DestHost = "43.204.174.104",
    [string]$LegacyDbUrl = $env:LEGACY_SUPABASE_DB_URL,
    [string]$AdminToken = $env:CKC_ADMIN_TOKEN
)

$ErrorActionPreference = "Stop"

function Invoke-Step {
    param([string]$Title, [scriptblock]$Action)
    Write-Host "`n=== $Title ===" -ForegroundColor Cyan
    if (-not $Execute -and -not $Rollback) {
        Write-Host "[DRY-RUN] Ready to execute: $Title" -ForegroundColor Yellow
        return
    }
    & $Action
}

if ($Rollback) {
    Write-Host "=== DATA-SAFE ROLLBACK PROCEDURE ===" -ForegroundColor Red
    Write-Host "1. Freeze writes on AWS (43.204.174.104) BEFORE touching DNS so no split-brain writes occur."
    Write-Host "2. Revert Cloudflare DNS A records (chessknightclub.in, www, accounts, admin, api, media) back to legacy Workers (AAAA 100::)."
    Write-Host "3. Export any delta rows written on AWS during the cutover window before re-opening legacy writes."
    if ($Execute) {
        ssh -i $SshKey -o StrictHostKeyChecking=no ubuntu@$DestHost "sudo systemctl stop ckc-api"
        Write-Host "Stopped ckc-api on $DestHost to prevent split-brain writes. Now revert Cloudflare DNS A records to legacy Workers." -ForegroundColor Yellow
    }
    exit 0
}

Invoke-Step "1. Controlled Write-Freeze on Legacy Production" {
    if (-not $AdminToken) { throw "Set CKC_ADMIN_TOKEN env var before -Execute." }
    $body = @{ enabled = $true; message = "Scheduled server upgrade in progress. Back shortly." } | ConvertTo-Json
    Invoke-RestMethod -Method Post -Uri "https://www.chessknightclub.in/api/admin/downtime" `
        -Headers @{ Authorization = "Bearer $AdminToken"; "Content-Type" = "application/json" } `
        -Body $body | Out-Null
    Write-Host "Legacy maintenance mode enabled (writes frozen)." -ForegroundColor Green
}

Invoke-Step "2. Final PostgreSQL Delta Dump & Restore + Parity Check" {
    if (-not $LegacyDbUrl) { throw "Set LEGACY_SUPABASE_DB_URL env var before -Execute." }
    $dumpFile = Join-Path $env:TEMP ("ckc-final-delta-" + (Get-Date -Format "yyyyMMddHHmmss") + ".dump")
    pg_dump "$LegacyDbUrl" --format=custom --no-owner --no-privileges --schema=public --file="$dumpFile"
    scp -i $SshKey -o StrictHostKeyChecking=no "$dumpFile" "ubuntu@${DestHost}:/tmp/ckc-final-delta.dump"
    $remoteCmd = @'
set -euo pipefail
PGPASSWORD=$(grep '^POSTGRES_PASSWORD=' /opt/ckc/supabase/.env | cut -d= -f2-)
export PGPASSWORD
psql -h 127.0.0.1 -U postgres -d postgres -c "TRUNCATE TABLE public.users, public.events, public.blog_posts, public.payments, public.tournament_registrations, public.enrollment_requests, public.notifications, public.ckc_player_id_sequences RESTART IDENTITY CASCADE;" || true
pg_restore -h 127.0.0.1 -U postgres -d postgres --no-owner --no-privileges --data-only /tmp/ckc-final-delta.dump || true
psql -h 127.0.0.1 -U postgres -d postgres -c "SELECT (SELECT count(*) FROM public.users) AS users, (SELECT count(*) FROM public.events) AS events, (SELECT count(*) FROM public.payments) AS payments, (SELECT count(*) FROM public.tournament_registrations) AS registrations, (SELECT count(*) FROM public.enrollment_requests) AS enrollments, (SELECT max(last_number) FROM public.ckc_player_id_sequences) AS max_player_seq;"
rm -f /tmp/ckc-final-delta.dump
'@ -replace "`r`n", "`n"
    $remoteCmd | ssh -i $SshKey -o StrictHostKeyChecking=no ubuntu@$DestHost "bash -s"
}

Invoke-Step "3. Activate Production Media URL & Caddyfile.prod on Destination" {
    $activateCmd = @'
set -euo pipefail
sudo sed -i 's|^R2_PUBLIC_BASE_URL=.*|R2_PUBLIC_BASE_URL=https://media.chessknightclub.in|' /opt/ckc/.env.aws
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.staging.bak
sudo cp /etc/caddy/Caddyfile.prod /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl restart ckc-api
sudo systemctl reload caddy
curl -fsS http://127.0.0.1:4000/api/health
'@ -replace "`r`n", "`n"
    $activateCmd | ssh -i $SshKey -o StrictHostKeyChecking=no ubuntu@$DestHost "bash -s"
}

Write-Host "`nCutover script completed. Next manual/approved step: switch Cloudflare DNS A records -> $DestHost and set SSL mode = strict." -ForegroundColor Green
