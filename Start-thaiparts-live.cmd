@echo off
setlocal
cd /d "%~dp0"
title thaiparts - Live mode
echo Paste your OpenAI API key at the masked prompt and press Enter.
echo The key is used for this run. Press Enter without a key to cancel.
echo.
powershell.exe -NoLogo -NoProfile -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$key = Read-Host 'OpenAI API key' -AsSecureString;" ^
  "try {" ^
  "  if ($key.Length -eq 0) { exit 0 };" ^
  "  $env:OPENAI_API_KEY = [Net.NetworkCredential]::new('', $key).Password.Trim();" ^
  "  if ($env:OPENAI_API_KEY) { & '.\Start-thaiparts.cmd'; exit $LASTEXITCODE }" ^
  "} finally {" ^
  "  $key.Dispose(); Remove-Item Env:\OPENAI_API_KEY -ErrorAction SilentlyContinue" ^
  "}"
