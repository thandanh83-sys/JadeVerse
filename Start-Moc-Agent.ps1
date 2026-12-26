[CmdletBinding()]
param(
    [string]$Python = "python",
    [string]$Database = "",
    [switch]$Serve,
    [int]$Port = 8765,
    [string[]]$AllowedOrigin = @()
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

if ($Database) {
    $DbPath = [System.IO.Path]::GetFullPath($Database)
    $AgentArgs = @("--db", $DbPath)
} else {
    $AgentArgs = @()
}

$StatsOutput = & $Python -m moc.agent --stats @AgentArgs
if ($LASTEXITCODE -ne 0) {
    throw "Cannot inspect Moc local memory (exit code $LASTEXITCODE)"
}
$Stats = ($StatsOutput | Out-String | ConvertFrom-Json)

if ([int]$Stats.knowledge_records -eq 0) {
    Write-Host "== Nap tri thuc lan dau cho Moc =="
    & $Python -m moc.agent --ingest @AgentArgs
    if ($LASTEXITCODE -ne 0) {
        throw "Moc corpus ingestion failed with exit code $LASTEXITCODE"
    }
} else {
    Write-Host "Da co $($Stats.knowledge_records) ban ghi trong bo nho local; bo qua nap lai."
    Write-Host "Neu muon cap nhat corpus: python -m moc.agent --ingest"
}

Write-Host ""
Write-Host "== Khoi dong Moc Local Agent =="
if ($Serve) {
    if (-not $AllowedOrigin -or $AllowedOrigin.Count -eq 0) {
        if ($env:MOC_ALLOWED_ORIGINS) {
            $AllowedOrigin = @($env:MOC_ALLOWED_ORIGINS.Split(';') | ForEach-Object { $_.Trim() } | Where-Object { $_ })
        }
    }
    if (-not $AllowedOrigin -or $AllowedOrigin.Count -eq 0) {
        throw "Serve mode requires exact origins: use -AllowedOrigin 'https://your-pages-origin' or MOC_ALLOWED_ORIGINS."
    }
    $ServeArgs = @("--serve", "--host", "127.0.0.1", "--port", "$Port")
    foreach ($Origin in $AllowedOrigin) {
        $ServeArgs += @("--allowed-origin", $Origin)
    }
    & $Python -m moc.agent @AgentArgs @ServeArgs
} else {
    & $Python -m moc.agent @AgentArgs
}
exit $LASTEXITCODE
