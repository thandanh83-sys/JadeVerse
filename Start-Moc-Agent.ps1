[CmdletBinding()]
param(
    [string]$Python = "python",
    [string]$Database = "",
    [switch]$Serve,
    [int]$Port = 8765,
    [string[]]$AllowedOrigin = @(),
    [switch]$Supervise,
    [int]$MaxRestarts = 5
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

Write-Host "SQLite hien co $($Stats.knowledge_records) ban ghi van hoc."
Write-Host "Bo chay ben duoi se dong bo toan bo tep du lieu duoc ho tro trong data/ va index repository rieng truoc khi nhan cau hoi."

Write-Host ""
Write-Host "== Khoi dong Moc Local Agent =="
if ($Supervise -and -not $Serve) {
    throw "-Supervise requires -Serve."
}
if ($MaxRestarts -lt 0) {
    throw "-MaxRestarts must be >= 0 (0 means unlimited restarts)."
}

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
    if ($Supervise) {
        $ServeArgs += @("--supervise", "--supervisor-max-restarts", "$MaxRestarts")
    }
    foreach ($Origin in $AllowedOrigin) {
        $ServeArgs += @("--allowed-origin", $Origin)
    }
    & $Python -m moc.agent @AgentArgs @ServeArgs
} else {
    & $Python -m moc.agent @AgentArgs
}
exit $LASTEXITCODE
