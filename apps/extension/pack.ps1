$manifest = Get-Content "$PSScriptRoot\manifest.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$version = $manifest.version
$archiveName = "zhijiantong-extension-v$version.zip"
$archivePath = Join-Path $PSScriptRoot $archiveName
$publicPath  = Join-Path $PSScriptRoot "..\web\public\zhijiantong-extension.zip"

$files = @("manifest.json","background.js","content.js","bridge.js","popup.html","popup.js")

if (Test-Path $archivePath) { Remove-Item $archivePath }
if (Test-Path $publicPath)  { Remove-Item $publicPath }

$tempDir = Join-Path $env:TEMP "ext-pack-$(Get-Random)"
New-Item -ItemType Directory -Path $tempDir | Out-Null
foreach ($f in $files) { Copy-Item (Join-Path $PSScriptRoot $f) $tempDir }
Compress-Archive -Path "$tempDir\*" -DestinationPath $archivePath
Remove-Item $tempDir -Recurse -Force

Copy-Item $archivePath $publicPath

Write-Host "Done: $archiveName -> web/public/zhijiantong-extension.zip"
