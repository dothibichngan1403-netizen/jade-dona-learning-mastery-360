param(
  [string]$RepoName = "jade-dona-learning-mastery-360",
  [string]$ProjectDir = "D:\AntiGravity\LearningMastery360",
  [string]$Branch = "main"
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Continue"

Write-Host "=== XUẤT BẢN JADE_DoNa LEARNING MASTERY 360° LÊN GITHUB PAGES ===" -ForegroundColor Cyan

# 1. Kiểm tra gh CLI
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  Write-Error "Không tìm thấy gh CLI. Vui lòng cài GitHub CLI và đăng nhập trước."
  exit 1
}

$owner = (& gh api user --jq ".login" 2>$null)
if ($LASTEXITCODE -ne 0 -or -not $owner) {
  Write-Error "Chưa đăng nhập GitHub CLI. Hãy chạy: gh auth login"
  exit 1
}
$owner = $owner.Trim()
$fullRepo = "$owner/$RepoName"
Write-Host "Tài khoản GitHub: $owner" -ForegroundColor Green
Write-Host "Repository đích : $fullRepo" -ForegroundColor Green

# Thư mục tạm trong ổ D (bảo vệ ổ C theo quy tắc phần cứng)
$tempDir = "D:\AntiGravity\Temp"
if (-not (Test-Path $tempDir)) { New-Item -ItemType Directory -Path $tempDir -Force | Out-Null }

# 2. Tạo repo public nếu chưa tồn tại
& gh api "repos/$fullRepo" 2>$null | Out-Null
$repoExists = ($LASTEXITCODE -eq 0)

if (-not $repoExists) {
  Write-Host "Đang tạo repository công khai $fullRepo ..." -ForegroundColor Yellow
  & gh repo create $RepoName --public --description "JADE_DoNa LEARNING MASTERY 360° - He thong dinh tuyen phuong phap hoc va dao sau sach 7 tang (PWA)" | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Error "Không thể tạo repository $fullRepo."
    exit 1
  }
  Start-Sleep -Seconds 2
} else {
  Write-Host "Repository đã tồn tại, tiến hành cập nhật file mới nhất." -ForegroundColor Gray
}

# 3. Upload toàn bộ file qua GitHub Contents API (không cần git.exe)
$files = @(
  ".nojekyll",
  "index.html",
  "styles.css",
  "data.js",
  "qr.js",
  "app.js",
  "huong-dan.html",
  "manifest.json",
  "sw.js",
  "README.md",
  "Chay_Ung_Dung.bat",
  "Deploy_GitHub.ps1",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png"
)

foreach ($relPath in $files) {
  $localPath = Join-Path $ProjectDir ($relPath -replace "/", "\")
  if (-not (Test-Path $localPath)) {
    Write-Warning "Bỏ qua file không tồn tại: $localPath"
    continue
  }

  $bytes = [System.IO.File]::ReadAllBytes($localPath)
  $b64 = [Convert]::ToBase64String($bytes)

  # Kiểm tra SHA cũ nếu file đã có trên repo (hỗ trợ chạy lại nhiều lần)
  $existingSha = $null
  $resp = & gh api "repos/$fullRepo/contents/$relPath`?ref=$Branch" 2>$null
  if ($LASTEXITCODE -eq 0 -and $resp) {
    try {
      $obj = $resp | ConvertFrom-Json
      $existingSha = $obj.sha
    } catch {
      $existingSha = $null
    }
  }

  $payload = @{
    message = "Deploy V3: $relPath"
    content = $b64
    branch  = $Branch
  }
  if ($existingSha) {
    $payload.sha = $existingSha
  }

  $tmpJson = Join-Path $tempDir ("gh_put_" + [Guid]::NewGuid().ToString("N") + ".json")
  try {
    $jsonText = $payload | ConvertTo-Json -Depth 4
    [System.IO.File]::WriteAllText($tmpJson, $jsonText, [System.Text.UTF8Encoding]::new($false))
    & gh api -X PUT "repos/$fullRepo/contents/$relPath" --input $tmpJson 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) {
      Write-Error "Lỗi upload file $relPath"
      exit 1
    }
    Write-Host "  [OK] $relPath ($($bytes.Length) bytes)" -ForegroundColor Green
  } finally {
    if (Test-Path $tmpJson) { Remove-Item $tmpJson -Force }
  }
}

# 4. Bật GitHub Pages trên nhánh main thư mục /
Write-Host "Đang kiểm tra / kích hoạt GitHub Pages..." -ForegroundColor Yellow
$pagesUrl = "https://$owner.github.io/$RepoName/"
& gh api "repos/$fullRepo/pages" 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) {
  Write-Host "GitHub Pages đã được kích hoạt sẵn." -ForegroundColor Gray
} else {
  $pagesPayload = @{
    source = @{
      branch = $Branch
      path   = "/"
    }
  } | ConvertTo-Json -Depth 4
  $tmpPages = Join-Path $tempDir ("gh_pages_" + [Guid]::NewGuid().ToString("N") + ".json")
  try {
    [System.IO.File]::WriteAllText($tmpPages, $pagesPayload, [System.Text.UTF8Encoding]::new($false))
    & gh api -X POST "repos/$fullRepo/pages" --input $tmpPages | Out-Null
    if ($LASTEXITCODE -ne 0) {
      Write-Error "Không thể kích hoạt GitHub Pages."
      exit 1
    }
    Write-Host "Đã kích hoạt GitHub Pages thành công!" -ForegroundColor Green
  } finally {
    if (Test-Path $tmpPages) { Remove-Item $tmpPages -Force }
  }
}

try {
  Set-Clipboard -Value $pagesUrl
  Write-Host "Đã copy đường dẫn vào clipboard!" -ForegroundColor Cyan
} catch {}

Write-Host ""
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  XUẤT BẢN HOÀN TẤT!" -ForegroundColor Green
Write-Host "  Link ứng dụng: $pagesUrl" -ForegroundColor White
Write-Host "  Hướng dẫn    : ${pagesUrl}huong-dan.html" -ForegroundColor White
Write-Host "=================================================================" -ForegroundColor Cyan
