# Exercise the bundled scanner with a disposable Steam library and no system changes.
$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '..'
$scanner = [scriptblock]::Create((Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $root 'src-tauri\src\discover.ps1')))
$fixture = Join-Path $root ".tools\scan-test-$([guid]::NewGuid())"
$apps = Join-Path $fixture 'steamapps'
New-Item -ItemType Directory -Path "$apps\common\Puzzle" -Force | Out-Null
New-Item -ItemType File -Path "$fixture\steam.exe" | Out-Null
Set-Content -LiteralPath "$apps\libraryfolders.vdf" -Value '"libraryfolders" {}'
function Invoke-FixtureScan {
    # Limit discovery to this fixture without touching the Steam registry or installed games.
    function Get-ItemPropertyValue { return $fixture }
    function Get-AppxPackage { return @() }
    function Get-StartApps { return @() }
    $output = & $scanner | ConvertFrom-Json
    return @($output | Where-Object platform -eq 'Steam')
}
function Write-FixtureManifest([int]$state) {
    Set-Content -Encoding UTF8 -LiteralPath "$apps\appmanifest_222222.acf" -Value @"
"AppState"
{
 "appid" "222222"
 "installdir" "Puzzle"
 "name" "Puzzle (test)"
 "StateFlags" "$state"
}
"@
}
$empty=@(Invoke-FixtureScan)
Write-FixtureManifest 4
$added=@(Invoke-FixtureScan)
$again=@(Invoke-FixtureScan)
Write-FixtureManifest 2
$gone=@(Invoke-FixtureScan)
Write-FixtureManifest 4
$back=@(Invoke-FixtureScan)
$counts = @($empty.Count,$added.Count,$again.Count,$gone.Count,$back.Count) -join ','
if ($counts -ne '0,1,1,0,1' -or $added[0].target -ne 'steam://rungameid/222222') {throw "Unexpected scan result $counts"}
if ($added[0].install -ne "$fixture\steamapps\common\Puzzle") {throw 'Missing Steam game directory'}
"Steam fixture (empty, added, unchanged, removed, restored): $counts"