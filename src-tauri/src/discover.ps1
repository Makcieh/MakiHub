# Read local launcher records only. No game or shortcut is executed.
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$games = [Collections.Generic.List[object]]::new()
$seen = @{}
function Add-DetectedGame($key, $name, $kind, $target, $platform, $art = '', $install = '', $executable = '', $icon = '') {
    if (!$name -or !$target -or $seen[$key] -or $seen["target:$target"]) { return }
    $seen[$key] = $true
    $seen["target:$target"] = $true
    $games.Add([PSCustomObject]@{
        source = "$key"; name = $name.Trim(); kind = $kind
        target = "$target"; platform = $platform; art = "$art"; icon = "$icon"
        install = "$install"; executable = "$executable"
    })
}
function Read-VdfField($raw, $field) {
    [regex]::Match($raw, ('(?im)^\s*"' + $field + '"\s*"([^"]+)"')).Groups[1].Value
}

$steam = Get-ItemPropertyValue 'HKCU:\Software\Valve\Steam' SteamPath
if (!$steam) { $steam = Get-ItemPropertyValue 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam' InstallPath }
if ($steam -and (Test-Path -LiteralPath "$steam\steam.exe" -PathType Leaf)) {
    $vdf = Get-Content -Raw -Encoding UTF8 -LiteralPath "$steam\steamapps\libraryfolders.vdf"
    $roots = @($steam) + @([regex]::Matches("$vdf", '(?im)^\s*"(?:path|\d+)"\s*"([A-Z]:[^"]+)"') | ForEach-Object { $_.Groups[1].Value.Replace('\\','\') })
    foreach ($root in ($roots | Sort-Object -Unique)) {
        foreach ($file in Get-ChildItem -LiteralPath "$root\steamapps" -Filter 'appmanifest_*.acf' -File) {
            $raw = Get-Content -Raw -Encoding UTF8 -LiteralPath $file.FullName
            $id = Read-VdfField $raw 'appid'
            $name = Read-VdfField $raw 'name'
            $folder = Read-VdfField $raw 'installdir'
            $state = Read-VdfField $raw 'StateFlags'
            if ($id -notmatch '^\d+$' -or !$folder -or !([int]$state -band 4)) { continue }
            if ($id -in @('228980','1670460','431960','250820','1070560') -or $name -match 'Dedicated Server|Redistributable|^Proton |^Steam (Linux|VR|Runtime)|^Steamworks|^GameMaker|^Wallpaper Engine') { continue }
            if (!(Test-Path -LiteralPath "$root\steamapps\common\$folder" -PathType Container)) { continue }
            $cache = "$steam\appcache\librarycache"
            $art = ''
            foreach ($image in @("$cache\$id\library_600x900.jpg","$cache\${id}_library_600x900.jpg","$cache\$id\header.jpg")) {
                if (Test-Path -LiteralPath $image -PathType Leaf) { $art = $image; break }
            }
            if (!$art) {
                $capsule = Get-ChildItem -LiteralPath "$cache\$id" -File -Filter 'library_*.jpg' -Recurse -Depth 1 |
                    Where-Object { $_.Name -in @('library_capsule.jpg','library_600x900.jpg') } | Select-Object -First 1
                if ($capsule) { $art = $capsule.FullName }
            }
            # Steam stores its square game icon as a hash-named JPEG beside the covers.
            $icon = Get-ChildItem -LiteralPath "$cache\$id" -File -Filter '*.jpg' |
                Where-Object { $_.Name -match '^[0-9a-f]{40}\.jpg$' -and $_.Length -le 32768 } |
                Select-Object -First 1 -ExpandProperty FullName
            Add-DetectedGame "steam:$id" $name uri "steam://rungameid/$id" Steam $art "$root\steamapps\common\$folder" -icon $icon
        }
    }
}
$epicDir = "$env:ProgramData\Epic\EpicGamesLauncher\Data\Manifests"
foreach ($file in Get-ChildItem -LiteralPath $epicDir -Filter '*.item' -File) {
    try { $app = Get-Content -Raw -LiteralPath $file.FullName -Encoding UTF8 | ConvertFrom-Json -ErrorAction Stop } catch { continue }
    if ($app.bIsIncompleteInstall -or $app.bIsApplication -eq $false -or !$app.LaunchExecutable -or !$app.AppName) { continue }
    if ($app.MainGameAppName -and $app.MainGameAppName -ne $app.AppName) { continue }
    if ($app.AppCategories -contains 'plugins' -or $app.AppName -like 'UE_*') { continue }
    if (!(Test-Path -LiteralPath (Join-Path $app.InstallLocation $app.LaunchExecutable) -PathType Leaf)) { continue }
    $slug = [uri]::EscapeDataString($app.AppName)
    Add-DetectedGame "epic:$slug" $app.DisplayName uri "com.epicgames.launcher://apps/$($slug)?action=launch&silent=true" Epic '' $app.InstallLocation
}

# AUMIDs and package registrations avoid accessing restricted WindowsApps executables.
function Get-PackageArtwork($package, $appId) {
    if (!$package.InstallLocation) { return '' }
    $manifest = Get-AppxPackageManifest -Package $package
    $entry = $manifest.Package.Applications.Application | Where-Object Id -eq $appId | Select-Object -First 1
    $visual = $entry.VisualElements
    # Windows often ships only scaled variants of the manifest's nominal logo path.
    foreach ($logo in @($visual.Square44x44Logo, $visual.Square150x150Logo, $manifest.Package.Properties.Logo)) {
        if (!$logo -or $logo -notmatch '\.png$' -or $logo -match '\.\.|:') { continue }
        $path = Join-Path $package.InstallLocation $logo
        $folder = Split-Path -Parent $path
        $stem = [IO.Path]::GetFileNameWithoutExtension($path)
        $files = Get-ChildItem -LiteralPath $folder -File -Filter "$stem*.png" |
            Where-Object { $_.BaseName -notmatch 'contrast-|lightunplated' -and ($_.BaseName -eq $stem -or $_.BaseName.StartsWith("$stem.")) }
        $large = $files | Where-Object Name -match 'targetsize-256' | Sort-Object Length -Descending | Select-Object -First 1
        if ($large) { return $large.FullName }
        if ($files) { $best = $files | Sort-Object Length -Descending | Select-Object -First 1 }
        if ($best -and $logo -ne $visual.Square44x44Logo) { return $best.FullName }
    }
    return "$($best.FullName)"
}
function Get-ShortcutArtwork($shortcut) {
    $path = [Environment]::ExpandEnvironmentVariables(($shortcut.IconLocation -replace ',-?\d+$','').Trim('"'))
    if ($path -match '^[A-Z]:[\\/].+\.(ico|png|jpg|jpeg)$' -and (Test-Path -LiteralPath $path -PathType Leaf)) { return $path }
    return ''
}
$packages = @{}
$registrations = @{}
foreach ($package in Get-AppxPackage -PackageTypeFilter Main) {
    $registrations[$package.PackageFamilyName] = $package
    if ($package.InstallLocation -and (Test-Path -LiteralPath "$($package.InstallLocation)\MicrosoftGame.config" -PathType Leaf)) {
        $packages[$package.PackageFamilyName] = $true
    }
}
foreach ($entry in Get-StartApps) {
    $id = $entry.AppID
    $name = $entry.Name
    if ($id -match '^googleplaygames://launch/\?id=([\w.]+)') {
        Add-DetectedGame ('play:' + $Matches[1]) $name uri $id 'Google Play'
    } elseif ($id -match '^[\w.-]+![\w.-]+$') {
        $family, $appId = $id.Split('!',2)
        if ($name -match 'Minecraft' -or $family -match '^Microsoft\.(Minecraft|4297127D64EC6)') {
            Add-DetectedGame "app:$id" $name app $id Minecraft (Get-PackageArtwork $registrations[$family] $appId)
        } elseif ($packages[$family] -or $family -match 'SolitaireCollection|Microsoft\.(Minesweeper|Mahjong|Sudoku|Jigsaw|Forza|Halo|SeaofThieves)|ROBLOXCorporation|CandyCrush' -or $id -match '!Game$') {
            Add-DetectedGame "app:$id" $name app $id Xbox (Get-PackageArtwork $registrations[$family] $appId)
        }
    }
}

# Preserve launcher arguments (including Riot's game selection) by using the original shortcut.
$shell = New-Object -ComObject WScript.Shell
$menus = @([Environment]::GetFolderPath('Programs'),[Environment]::GetFolderPath('CommonPrograms'))
foreach ($menu in $menus) {
    if (!$menu) { continue }
    foreach ($link in Get-ChildItem -LiteralPath $menu -Filter '*.lnk' -File -Recurse) {
        $name = $link.BaseName
        if ($link.Directory.Name -eq 'Google Play Games') {
            $game = $games | Where-Object { $_.platform -eq 'Google Play' -and $_.name -eq $name } | Select-Object -First 1
            if ($game) { $game.art = Get-ShortcutArtwork ($shell.CreateShortcut($link.FullName)) }
            continue
        }
        if ($name -match 'uninstall|remove|support|manual|repair|dedicated server|game bar|riot client|epic games launcher|google play games') { continue }
        if ($name -notmatch '^(VALORANT|League of Legends|Legends of Runeterra|Roblox Player|Genshin Impact|Honkai.*|Zenless Zone Zero|Prism Launcher|Modrinth App|Minecraft.*|Launch Neverness To Everness)$' -and $link.DirectoryName -notmatch '\\(Games|GOG.com|Riot Games)(\\|$)') { continue }
        $shortcut = $shell.CreateShortcut($link.FullName)
        $exe = $shortcut.TargetPath
        if (!$exe -or $exe -notlike '*.exe' -or !(Test-Path -LiteralPath $exe -PathType Leaf)) { continue }
        $platform = if ($name -match 'Minecraft|Prism|Modrinth') { 'Minecraft' } elseif ($name -match 'VALORANT|League of Legends|Legends of Runeterra') { 'Riot' } else { 'Local' }
        $gameExe = ''
        if ($name -eq 'VALORANT' -or $name -eq 'League of Legends') {
            # The shortcut points at the shared Riot Client, not the game's window.
            $product, $relative = if ($name -eq 'VALORANT') {
                'valorant.live', 'ShooterGame\Binaries\Win64\VALORANT-Win64-Shipping.exe'
            } else { 'league_of_legends.live', 'Game\League of Legends.exe' }
            $settings = Get-Content -LiteralPath "$env:ProgramData\Riot Games\Metadata\$product\$product.product_settings.yaml"
            $location = $settings | Where-Object { $_ -match '^product_install_full_path:' } | Select-Object -First 1
            if ($location) { $gameExe = Join-Path ($location.Split(':',2)[1].Trim().Trim('"')) $relative }
        } elseif ($platform -eq 'Local' -and !$shortcut.Arguments) {
            $gameExe = $exe
        }
        Add-DetectedGame "link:$name" ($name -replace '^Launch ','') lnk $link.FullName $platform (Get-ShortcutArtwork $shortcut) '' $gameExe
    }
}
ConvertTo-Json -InputObject $games.ToArray() -Compress