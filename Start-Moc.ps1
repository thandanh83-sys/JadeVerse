#requires -Version 5.1
[CmdletBinding()]
param(
    [string]$InstallRoot = (Join-Path $HOME "Moc-System"),
    [int]$Port = 8000
)

$ErrorActionPreference = "Stop"
$RepoUrl = "https://github.com/thandanh83-sys/JadeVerse.git"
$Repo = Join-Path $InstallRoot "JadeVerse"

function Step([string]$Message) {
    Write-Host ""
    Write-Host ("========== " + $Message + " ==========") -ForegroundColor Cyan
}

Step "1/3 — Kiểm tra Git và đồng bộ Mộc"
$git = Get-Command git -ErrorAction SilentlyContinue
if (-not $git) { throw "Không tìm thấy Git. Cài Git rồi chạy lại." }
New-Item -ItemType Directory -Force -Path $InstallRoot | Out-Null

if (-not (Test-Path (Join-Path $Repo ".git"))) {
    if (Test-Path $Repo) {
        throw "Thư mục $Repo đã tồn tại nhưng không phải Git repository. Không tự ý ghi đè."
    }
    & git clone --recurse-submodules $RepoUrl $Repo
    if ($LASTEXITCODE -ne 0) { throw "Git clone thất bại." }
} else {
    Push-Location $Repo
    try {
        $dirty = & git status --porcelain
        if ($dirty) {
            throw "Repository có thay đổi local chưa commit. Đã dừng để bảo toàn dữ liệu: $($dirty -join '; ')"
        }
        & git fetch origin
        if ($LASTEXITCODE -ne 0) { throw "Git fetch thất bại." }
        & git switch main
        if ($LASTEXITCODE -ne 0) { throw "Không chuyển được sang nhánh main." }
        & git pull --ff-only origin main
        if ($LASTEXITCODE -ne 0) { throw "Không thể fast-forward main; không tự ý ghi đè lịch sử." }
    } finally {
        Pop-Location
    }
}

if (-not (Test-Path (Join-Path $Repo "index.html")) -or
    -not (Test-Path (Join-Path $Repo "js\runtime\rag-engine.js")) -or
    -not (Test-Path (Join-Path $Repo "js\network\data-hub.js"))) {
    throw "Thiếu entry point, RAG Engine hoặc DataHub. Không khởi chạy bản không đầy đủ."
}

Step "2/3 — Khởi chạy Mộc (không API ngoài, không chạy test lúc khởi động)"
$listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
if (-not $listener) {
    $python = Get-Command py -ErrorAction SilentlyContinue
    if ($python) {
        $server = Start-Process -FilePath $python.Source -ArgumentList @("-3", "-m", "http.server", "$Port", "--bind", "127.0.0.1") -WorkingDirectory $Repo -WindowStyle Hidden -PassThru
    } else {
        $python = Get-Command python -ErrorAction SilentlyContinue
        if (-not $python) { throw "Cần Python để phục vụ website cục bộ. Không có API Gemini hoặc bước kiểm thử nào được gọi." }
        $server = Start-Process -FilePath $python.Source -ArgumentList @("-m", "http.server", "$Port", "--bind", "127.0.0.1") -WorkingDirectory $Repo -WindowStyle Hidden -PassThru
    }
    $ready = $false
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 500
        $listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
            Select-Object -First 1
        if ($listener) { $ready = $true; break }
        if ($server.HasExited) { throw "HTTP server đã dừng ngay sau khi khởi chạy." }
    }
    if (-not $ready) { throw "Mộc không mở được cổng $Port." }
}

Step "3/3 — Mở giao diện"
$Url = "http://127.0.0.1:$Port/"
Start-Process $Url
Write-Host "[OK] Mộc đang chạy tại $Url" -ForegroundColor Green
Write-Host "[RAG] js/runtime/rag-engine.js → DataHub → Native Mộc Core"
Write-Host "[POLICY] Không Gemini API, không Groq API, không chạy test trong luồng khởi động."
