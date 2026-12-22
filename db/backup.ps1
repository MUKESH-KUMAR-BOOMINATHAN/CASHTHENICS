# Dump the Neon database to backups/ (git- and docker-ignored). Credentials come from db/neon.env.
# Usage (from the repo root):  .\db\backup.ps1
# Use a postgres image whose major version matches Neon's (Neon console -> project settings).
param([string]$PgImage = 'postgres:18')
# Docker writes progress to stderr; failures are detected from $LASTEXITCODE, not stderr.

$envFile = Join-Path $PSScriptRoot 'neon.env'
if (-not (Test-Path $envFile)) { throw "Missing $envFile. Copy db/neon.env.example to db/neon.env and fill it in." }
$out = Join-Path (Split-Path $PSScriptRoot -Parent) 'backups'
New-Item -ItemType Directory -Force $out | Out-Null
$name = "cashthenics-$(Get-Date -Format 'yyyyMMdd-HHmm').dump"

docker run --rm --dns 1.1.1.1 --env-file $envFile -v "${out}:/backups" $PgImage sh -c "pg_dump `"`$PG_URL`" -Fc -f /backups/$name"
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed (exit $LASTEXITCODE)" }

$file = Get-Item (Join-Path $out $name)
"Backup written: $($file.FullName) ($([Math]::Round($file.Length / 1KB, 1)) KB)"
docker run --rm -v "${out}:/backups" $PgImage pg_restore --list "/backups/$name" | Select-String 'TABLE DATA'
