param(
  [switch]$SkipTypecheck,
  [switch]$SkipBuild,
  [switch]$SyncNginx
)

$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$envFile = Join-Path $PSScriptRoot '.env.deploy.local'

# Load deploy/.env.deploy.local if present
$cfg = @{}
if (Test-Path $envFile) {
  Get-Content $envFile -Encoding UTF8 | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith('#') -and $line.Contains('=')) {
      $idx = $line.IndexOf('=')
      $k = $line.Substring(0, $idx).Trim()
      $v = $line.Substring($idx + 1).Trim()
      $cfg[$k] = $v
    }
  }
}

$deployHost = if ($env:DEPLOY_HOST) { $env:DEPLOY_HOST } else { $cfg['DEPLOY_HOST'] }
$deployUser = if ($env:DEPLOY_USER) { $env:DEPLOY_USER } elseif ($cfg['DEPLOY_USER']) { $cfg['DEPLOY_USER'] } else { 'ubuntu' }
$deployPort = if ($env:DEPLOY_PORT) { $env:DEPLOY_PORT } elseif ($cfg['DEPLOY_PORT']) { $cfg['DEPLOY_PORT'] } else { '22' }
$sshKey     = if ($env:DEPLOY_SSH_KEY) { $env:DEPLOY_SSH_KEY } else { $cfg['DEPLOY_SSH_KEY'] }
$remoteBase = if ($env:DEPLOY_REMOTE_BASE) { $env:DEPLOY_REMOTE_BASE } elseif ($cfg['DEPLOY_REMOTE_BASE']) { $cfg['DEPLOY_REMOTE_BASE'] } else { '/srv/online-guanglv' }
$publicUrl  = if ($env:DEPLOY_PUBLIC_URL) { $env:DEPLOY_PUBLIC_URL } elseif ($cfg['DEPLOY_PUBLIC_URL']) { $cfg['DEPLOY_PUBLIC_URL'] } else { "http://$deployHost" }

if (-not $deployHost -or -not $sshKey) {
  throw "Missing deploy config! Copy deploy/.env.deploy.example to deploy/.env.deploy.local and fill DEPLOY_HOST and DEPLOY_SSH_KEY."
}
if (-not (Test-Path $sshKey)) {
  throw "SSH private key not found at: $sshKey"
}

Push-Location $repoRoot
try {
  if (-not $SkipTypecheck -and -not $SkipBuild) {
    Write-Host "[1/5] Running pnpm typecheck..." -ForegroundColor Cyan
    pnpm typecheck
    if ($LASTEXITCODE -ne 0) { throw "pnpm typecheck failed." }
  }

  if (-not $SkipBuild) {
    Write-Host "[2/5] Building production web-client bundle..." -ForegroundColor Cyan
    pnpm build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build failed." }
  }

  $distDir = Join-Path $repoRoot 'apps\web-client\dist'
  if (-not (Test-Path (Join-Path $distDir 'index.html'))) {
    throw "Build output not found at $distDir"
  }

  # Write deploy-meta.json into dist for live release verification (safe on untagged commits)
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $gitSha = (git rev-parse --short HEAD 2>$null)
  $gitBranch = (git rev-parse --abbrev-ref HEAD 2>$null)
  $gitTag = (git describe --tags --always 2>$null)
  $ErrorActionPreference = $prevEap
  $shaPart = if ($gitSha) { $gitSha } else { 'local' }
  $releaseId = (Get-Date -Format 'yyyyMMdd-HHmmss') + "-" + $shaPart
  $meta = [ordered]@{
    releaseId   = $releaseId
    gitSha      = $gitSha
    gitBranch   = $gitBranch
    gitTag      = $gitTag
    deployedAt  = (Get-Date).ToString('o')
  } | ConvertTo-Json
  [System.IO.File]::WriteAllText((Join-Path $distDir 'deploy-meta.json'), $meta, (New-Object System.Text.UTF8Encoding($false)))

  $archivePath = Join-Path $env:TEMP "online-guanglv-$releaseId.tar.gz"
  Write-Host "[3/5] Packing dist archive ($releaseId)..." -ForegroundColor Cyan
  if (Test-Path $archivePath) { Remove-Item $archivePath -Force }
  tar -czf $archivePath -C $distDir .
  if ($LASTEXITCODE -ne 0) { throw "tar compression failed." }

  $sizeMb = [Math]::Round((Get-Item $archivePath).Length / 1MB, 2)
  Write-Host "      Archive ready: $sizeMb MB" -ForegroundColor DarkGray

  $sshOpts = @('-i', $sshKey, '-p', $deployPort, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=no')
  $scpOpts = @('-i', $sshKey, '-P', $deployPort, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=no')
  $remoteTarget = "$deployUser@$deployHost"

  if ($SyncNginx) {
    Write-Host "[3.5/5] Syncing Nginx site config..." -ForegroundColor Cyan
    $nginxLocal = Join-Path $PSScriptRoot 'nginx-online-guanglv.conf'
    & scp @scpOpts $nginxLocal "${remoteTarget}:/tmp/online-guanglv.nginx.conf"
    if ($LASTEXITCODE -ne 0) { throw "Failed to upload nginx config." }
    & ssh @sshOpts $remoteTarget "sudo mv /tmp/online-guanglv.nginx.conf /etc/nginx/sites-available/online-guanglv && sudo ln -sfn /etc/nginx/sites-available/online-guanglv /etc/nginx/sites-enabled/online-guanglv && sudo rm -f /etc/nginx/sites-enabled/default && sudo nginx -t && sudo systemctl reload nginx"
    if ($LASTEXITCODE -ne 0) { throw "Failed to apply nginx config." }
  }

  Write-Host "[4/5] Uploading and atomically activating release $releaseId on $deployHost..." -ForegroundColor Cyan
  $remoteTar = "/tmp/online-guanglv-$releaseId.tar.gz"
  & scp @scpOpts $archivePath "${remoteTarget}:${remoteTar}"
  if ($LASTEXITCODE -ne 0) { throw "scp upload failed." }

  $remoteCmd = "set -e; mkdir -p $remoteBase/releases/$releaseId; tar -xzf $remoteTar -C $remoteBase/releases/$releaseId; rm -f $remoteTar; ln -sfn $remoteBase/releases/$releaseId $remoteBase/current; cd $remoteBase/releases && ls -1dt */ | tail -n +6 | xargs -r rm -rf"
  & ssh @sshOpts $remoteTarget $remoteCmd
  if ($LASTEXITCODE -ne 0) { throw "Remote release activation failed." }

  Remove-Item $archivePath -Force -ErrorAction SilentlyContinue

  Write-Host "[5/5] Verifying remote HTTP health & release metadata..." -ForegroundColor Cyan
  $remoteCheck = & ssh @sshOpts $remoteTarget "curl -fsS http://127.0.0.1/deploy-meta.json"
  Write-Host "      Server local check OK: $remoteCheck" -ForegroundColor Green

  try {
    $pub = Invoke-WebRequest -Uri "$publicUrl/deploy-meta.json" -UseBasicParsing -TimeoutSec 6
    if ($pub.StatusCode -eq 200) {
      Write-Host "      Public HTTP verified ($publicUrl): HTTP 200 OK!" -ForegroundColor Green
    }
  } catch {
    Write-Warning "Server localhost Nginx is LIVE, but public access to $publicUrl timed out or failed: $($_.Exception.Message)"
    Write-Warning "Check Tencent Cloud Lighthouse Console -> Firewall -> Allow TCP 80 (HTTP)."
  }

  Write-Host "`nDeploy complete! Release: $releaseId -> $publicUrl/" -ForegroundColor Green
} finally {
  Pop-Location
}
