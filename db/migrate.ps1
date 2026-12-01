# Apply Flyway migrations to Neon. Credentials come from db/neon.env (git-ignored), never the command line.
# Usage (from the repo root):  .\db\migrate.ps1          -> migrate, then info
#                              .\db\migrate.ps1 info     -> show status only
param([ValidateSet('migrate', 'info', 'validate')][string]$Command = 'migrate')
# Docker writes progress to stderr; failures are detected from $LASTEXITCODE, not stderr.

$envFile = Join-Path $PSScriptRoot 'neon.env'
if (-not (Test-Path $envFile)) { throw "Missing $envFile. Copy db/neon.env.example to db/neon.env and fill it in." }
$sql = Join-Path $PSScriptRoot 'migration'

function Invoke-Flyway([string]$cmd) {
    docker run --rm --env-file $envFile -v "${sql}:/flyway/sql:ro" flyway/flyway:10 "-locations=filesystem:/flyway/sql" $cmd
    if ($LASTEXITCODE -ne 0) { throw "flyway $cmd failed (exit $LASTEXITCODE)" }
}

Invoke-Flyway $Command
if ($Command -eq 'migrate') { Invoke-Flyway 'info' }
