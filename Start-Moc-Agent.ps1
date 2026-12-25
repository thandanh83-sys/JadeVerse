[CmdletBinding()]
param(
    [string]$Python = "python",
    [string]$Database = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

if ($Database) {
    $DbPath = [System.IO.Path]::GetFullPath($Database)
    $AgentArgs = @("--db", $DbPath)
} else {
    $DbPath = Join-Path $HOME ".moc\agent-memory.sqlite3"
    $AgentArgs = @()
}

if (-not (Test-Path $DbPath)) {
    Write-Host "== Nap tri thuc lan dau cho Moc =="
    & $Python -m moc.agent --ingest @AgentArgs
    if ($LASTEXITCODE -ne 0) {
        throw "Moc corpus ingestion failed with exit code $LASTEXITCODE"
    }
} else {
    Write-Host "Da co bo nho local; bo qua nap lai corpus."
    Write-Host "Neu muon cap nhat corpus: python -m moc.agent --ingest"
}

Write-Host ""
Write-Host "== Khoi dong Moc Local Agent =="
& $Python -m moc.agent @AgentArgs
exit $LASTEXITCODE
