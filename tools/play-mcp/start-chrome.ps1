# Starts a Chrome the Play MCP can attach to. Uses its own profile, so your everyday Chrome is untouched.
# First run: sign in to the Google account that owns the Play Console in the window that opens. Later runs stay signed in.
$port = 9222
$profile = Join-Path $env:USERPROFILE '.mallmogul\play-chrome-profile'
New-Item -ItemType Directory -Force $profile | Out-Null
$chrome = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Chrome not found' }
Start-Process $chrome -ArgumentList "--remote-debugging-port=$port", "--user-data-dir=`"$profile`"", 'https://play.google.com/console'
Write-Host "Chrome started with debugging on http://127.0.0.1:$port (profile: $profile)"
