# Builds the SIGNED Play Store release: release/MallMogul.aab (upload this to Play Console) and a signed
# release/MallMogul-release.apk (same app, for installing on a phone to test it).
# Needs: Node, a JDK 17+ (JAVA_HOME or the path below), and the Android SDK (ANDROID_HOME).
# Also needs the upload key in ~/.mallmogul/keystore.properties (see docs/09-play-store.md).
# Run:   npm run android:release
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# JAVA_HOME must point at the JDK folder (not its bin folder); fall back to a few common places.
if (-not $env:JAVA_HOME -or -not (Test-Path "$env:JAVA_HOME\bin\java.exe")) {
  $found = @('D:\Program Files\Java\jdk-23', 'C:\Program Files\Android\Android Studio\jbr', 'C:\Program Files\Java\jdk-21') |
    Where-Object { Test-Path "$_\bin\java.exe" } | Select-Object -First 1
  if (-not $found) { throw 'No JDK found: set JAVA_HOME to a JDK 17+ folder.' }
  $env:JAVA_HOME = $found
}
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = 'D:\SDKs_and_Tools\Android\SDK' }
if (-not (Test-Path $env:ANDROID_HOME)) { throw "Android SDK not found at $env:ANDROID_HOME (set ANDROID_HOME)." }

# Gradle's JVM talks over a Windows local socket whose path must be short: use a short temp folder.
$short = 'C:\jtmp'
New-Item -ItemType Directory -Force $short | Out-Null
$env:TEMP = $short
$env:TMP = $short

$props = Join-Path $env:USERPROFILE '.mallmogul\keystore.properties'
if (-not (Test-Path $props)) { throw "Upload key not found: $props (see docs/09-play-store.md)." }

npm run build
npx cap sync android
Push-Location android
.\gradlew.bat bundleRelease assembleRelease --console=plain
if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'Gradle build failed.' }
Pop-Location
New-Item -ItemType Directory -Force release | Out-Null
Copy-Item android\app\build\outputs\bundle\release\app-release.aab release\MallMogul.aab -Force
Copy-Item android\app\build\outputs\apk\release\app-release.apk release\MallMogul-release.apk -Force
Write-Host "Play Store bundle ready: $root\release\MallMogul.aab"
