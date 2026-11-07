# Captures the emulator screen every 4 s until tools/capture.stop exists. Emulator only.
# Each capture runs with a 10 s timeout so a stuck adb call cannot block the loop.
param([string]$Device = 'emulator-5554')
if ($Device -notlike 'emulator-*') { throw 'Emulator only: never capture or test on a real phone here' }
$root = Split-Path $PSScriptRoot -Parent
$shots = Join-Path $root 'evidence\android\tour-live'
$stop = Join-Path $PSScriptRoot 'capture.stop'
New-Item -ItemType Directory -Force $shots | Out-Null
$n = (Get-ChildItem $shots -Filter *.png).Count
while (-not (Test-Path $stop)) {
  Start-Sleep -Seconds 4
  $n++
  $file = Join-Path $shots ('{0:D4}.png' -f $n)
  $p = Start-Process -FilePath cmd.exe -ArgumentList "/c adb -s $Device exec-out screencap -p > `"$file`"" -WindowStyle Hidden -PassThru
  if (-not $p.WaitForExit(10000)) { $p.Kill($true) }
}
