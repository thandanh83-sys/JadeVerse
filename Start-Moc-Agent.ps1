[CmdletBinding()]
param(
    [string]$Python = "python",
    [string]$Database = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$AgentArgs = @()
if ($Database) {
    $AgentArgs += @("--db", $Database)
}

Write-Host "== Nap/cap nhat tri thuc local cho Moc =="
& $Python -m moc.agent --ingest @AgentArgs
if ($LASTEXITCODE -ne 0) {
    throw "Moc corpus ingestion failed with exit code $LASTEXITCODE"
}

Write-Host ""
Write-Host "== Khoi dong Moc Local Agent =="
& $Python -m moc.agent @AgentArgs
exit $LASTEXITCODE
