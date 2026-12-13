# 从当前工作树运行，关闭服务时移除本次建立的映射。
param([string]$Adb = 'adb')
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if ($Adb -eq 'adb' -and !(Get-Command adb -ErrorAction SilentlyContinue)) {
  $Adb=Join-Path $env:TEMP 'gl-phone-05\platform-tools\adb.exe'
}
if ((& $Adb get-state) -ne 'device') {throw '请连接一台已授权的安卓手机'}
if (!(Test-NetConnection 127.0.0.1 -Port 3001 -InformationLevel Quiet)) {throw '请先启动本地 pnpm dev:server'}
if (!(Test-Path apps/web-client/dist-gl05/index.html)) {throw '请先构建 dist-gl05'}
& $Adb reverse --no-rebind tcp:5307 tcp:5307
if ($LASTEXITCODE -ne 0) {throw '无法建立 USB 映射，请检查 5307 是否已使用'}
try {
  Write-Host '服务启动后扫码，按 Ctrl+C 停止。二维码在 docs/verify-gl-world-05/wechat/qr.png'
  node scripts/gl_wechat.mjs
} finally {
  & $Adb reverse --remove tcp:5307
}
