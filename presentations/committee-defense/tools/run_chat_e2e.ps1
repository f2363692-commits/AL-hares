# Real chat between two devices on different networks: Windows (initiator) ↔ Android emulator (responder).
# integration_test/chat_e2e_test.dart exchanges address + public key through JSON files; this script bridges
# the host folder and the app's external files folder on the emulator with adb push/pull.
# Emulator only: flutter test uninstalls the app (and its data) at the end.
param([string]$Device = 'emulator-5554')
if ($Device -notlike 'emulator-*') { throw 'Emulator only' }
$root = Split-Path $PSScriptRoot -Parent
$app = Join-Path (Split-Path (Split-Path $root -Parent) -Parent) 'al_haris'
$xdir = Join-Path $root 'evidence\communication\e2e-exchange'
$logA = Join-Path $root 'evidence\communication\T-CM-04_responder_android.log'
$logW = Join-Path $root 'evidence\communication\T-CM-04_initiator_windows.log'
$remote = '/storage/emulated/0/Android/data/com.alharis.al_haris/files'
New-Item -ItemType Directory -Force $xdir | Out-Null
Get-ChildItem $xdir -Filter *.json | ForEach-Object { Remove-Item $_.FullName }

function Adb([string[]]$a, [int]$ms = 15000) {
  $p = Start-Process adb -ArgumentList (@('-s', $Device) + $a) -NoNewWindow -PassThru -RedirectStandardOutput "$env:TEMP\e2e_adb.txt" -RedirectStandardError "$env:TEMP\e2e_adb_err.txt"
  if (-not $p.WaitForExit($ms)) { $p.Kill($true) }
}

# 1) المستجيب على المحاكي أولًا لأن بناءه أبطأ
$and = Start-Process pwsh -ArgumentList '-NoProfile', '-Command', "Set-Location '$app'; flutter test integration_test/chat_e2e_test.dart -d $Device --dart-define=E2E_ROLE=responder 2>&1 | Out-File '$logA' -Encoding utf8" -PassThru -WindowStyle Minimized
# 2) ننتظر أن يكتب المستجيب ملفه على الجهاز، ثم نبدأ المبادر على Windows
$win = $null
$deadline = (Get-Date).AddMinutes(25)
while ((Get-Date) -lt $deadline -and -not $and.HasExited) {
  Start-Sleep -Seconds 3
  Adb @('pull', "$remote/responder.json", (Join-Path $xdir 'responder.json'))
  if (-not $win -and (Test-Path (Join-Path $xdir 'responder.json'))) {
    $win = Start-Process pwsh -ArgumentList '-NoProfile', '-Command', "Set-Location '$app'; flutter test integration_test/chat_e2e_test.dart -d windows --dart-define=E2E_ROLE=initiator --dart-define=E2E_DIR='$xdir' 2>&1 | Out-File '$logW' -Encoding utf8" -PassThru -WindowStyle Minimized
  }
  if (Test-Path (Join-Path $xdir 'initiator.json')) { Adb @('push', (Join-Path $xdir 'initiator.json'), "$remote/initiator.json") }
  if ($win -and $win.HasExited -and $and.HasExited) { break }
}
$and.WaitForExit()
if ($win) { $win.WaitForExit() }
'--- responder (Android) ---'; Get-Content $logA -Tail 6 -Encoding utf8
'--- initiator (Windows) ---'; if (Test-Path $logW) { Get-Content $logW -Tail 6 -Encoding utf8 }
