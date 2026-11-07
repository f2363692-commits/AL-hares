# تشغيل جولة الواجهة على محاكي Android مع لقطات شاشة حقيقية كل 4 ثوانٍ عبر adb.
# تحذير: flutter test يحذف التطبيق من الجهاز في النهاية مع بياناته — استخدم المحاكي فقط، لا الهاتف الحقيقي.
param([string]$Device = 'emulator-5554')
$root = Split-Path $PSScriptRoot -Parent
$shots = Join-Path $root 'evidence\android\tour-live'
$log = Join-Path $root 'evidence\testing-results\T-AND_ui_tour.log'
New-Item -ItemType Directory -Force $shots | Out-Null
if ($Device -notlike 'emulator-*') { throw 'يُسمح بالمحاكي فقط حتى لا تُحذف بيانات هاتف حقيقي' }
$app = Join-Path (Split-Path (Split-Path $root -Parent) -Parent) 'al_haris'
$job = Start-Job -ScriptBlock { param($a, $d, $l) Set-Location $a; flutter devices --device-timeout 30 | Out-Null; flutter test integration_test/ui_tour_test.dart -d $d 2>&1 | Out-File $l -Encoding utf8 } -ArgumentList $app, $Device, $log
$n = 0
while ($job.State -eq 'Running') {
  Start-Sleep -Seconds 4
  $n++
  $file = Join-Path $shots ('{0:D4}.png' -f $n)
  cmd /c "adb -s $Device exec-out screencap -p > `"$file`""
}
Receive-Job $job | Out-Null
Get-Content $log -Tail 5
