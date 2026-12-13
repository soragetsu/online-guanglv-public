# 在工作树根目录运行，使用已连接的 Android Chrome 和本地正式预览。
param([string]$Adb="$env:TEMP\gl-phone-05\platform-tools\adb.exe")
$ErrorActionPreference='Stop'
if(!(Test-Path $Adb)){$Adb=(Get-Command adb).Source}
if((& $Adb get-state) -ne 'device'){throw '请连接已授权的手机'}
if((Invoke-WebRequest http://127.0.0.1:5310).StatusCode -ne 200){throw '请先启动本地预览'}
& $Adb shell am start -n com.android.chrome/com.google.android.apps.chrome.Main
if($LASTEXITCODE){throw 'Chrome 无法进入前台'}
& $Adb reverse --no-rebind tcp:5310 tcp:5310
if($LASTEXITCODE){throw '手机端 5310 端口已占用'}
try {
  $port=(& $Adb forward tcp:0 localabstract:chrome_devtools_remote).Trim()
  if(!$port){throw '手机浏览器调试接口不可用'}
  $endpoint="http://127.0.0.1:$port"
  $tab=Invoke-RestMethod -Method Put "$endpoint/json/new?http://127.0.0.1:5310/?skipOnboarding=1"
  $env:HUB_TEST_TAB=$tab.id
  Start-Sleep 3
  node docs/hub-05/final/phone.mjs $port wide wide
  if($LASTEXITCODE){throw '未进入横屏'}
  if(!(& $Adb shell dumpsys window | Select-String 'mCurrentFocus=.*com.android.chrome')){throw 'Chrome 未在前台'}
  node docs/hub-05/final/phone.mjs $port play mobile
  if($LASTEXITCODE){throw '手机交互验证未完成'}
} finally {
  if($tab.id){Invoke-RestMethod "$endpoint/json/close/$($tab.id)" -ErrorAction SilentlyContinue}
  Remove-Item Env:HUB_TEST_TAB -ErrorAction SilentlyContinue
  if($port){& $Adb forward --remove "tcp:$port"}
  & $Adb reverse --remove tcp:5310
}
