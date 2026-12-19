# Sesterix Release Script
# Usage: .\scripts\release.ps1 -Version "1.0.7" -Notes "Description des changements"
# Follows BUILD_GUIDE.md procedure exactly.

param(
    [Parameter(Mandatory=$true)]
    [string]$Version,
    
    [Parameter(Mandatory=$false)]
    [string]$Notes = "Mise a jour v$Version",
    
    [Parameter(Mandatory=$false)]
    [switch]$SkipSidecar,
    
    [Parameter(Mandatory=$false)]
    [switch]$DryRun
)

$ErrorActionPreference = "Continue"
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not (Test-Path "$ProjectRoot\package.json")) {
    $ProjectRoot = Split-Path -Parent $PSScriptRoot
}
if (-not (Test-Path "$ProjectRoot\package.json")) {
    Write-Host "ERROR: Cannot find project root (package.json not found)" -ForegroundColor Red
    exit 1
}

Set-Location $ProjectRoot
Write-Host "`n=== Sesterix Release v$Version ===" -ForegroundColor Cyan
Write-Host "Project root: $ProjectRoot"

# --- Pre-flight checks ---
Write-Host "`n[0/8] Pre-flight checks..." -ForegroundColor Yellow

# Check tools
foreach ($tool in @("cargo", "npx", "git", "gh")) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        Write-Host "ERROR: $tool not found in PATH" -ForegroundColor Red
        exit 1
    }
}

# Signing key (rotated 2026-12: the old one is exposed in the git history, see docs/security-review-2026-12.md).
# An installed copy only accepts an update signed with the key whose public part was built into IT,
# i.e. the one of the previous release. The key is therefore chosen from the previous tag:
#   previous release already carries the new public key -> sign with the new key (password in .secrets)
#   otherwise -> transition release: sign with the old key; this release ships the new public key
$UpdaterKeyDir = Join-Path (Split-Path -Parent $ProjectRoot) ".secrets\sesterix-updater"
$PrevTag = git describe --tags --abbrev=0 --match "v*" 2>$null
if (-not $PrevTag) {
    Write-Host "ERROR: no previous release tag (v*) reachable from HEAD" -ForegroundColor Red
    exit 1
}
$TrustedPubB64 = ((git show "${PrevTag}:src-tauri/tauri.conf.json") -join "`n" | ConvertFrom-Json).plugins.updater.pubkey
if (-not $TrustedPubB64) {
    Write-Host "ERROR: cannot read the updater public key of $PrevTag" -ForegroundColor Red
    exit 1
}
$NewPubFile = Join-Path $UpdaterKeyDir "updater.pub.b64"
$NewPubB64 = if (Test-Path $NewPubFile) { (Get-Content $NewPubFile -Raw).Trim() } else { "" }
if ($NewPubB64 -and $TrustedPubB64 -eq $NewPubB64) {
    $PrivateKeyPath = Join-Path $UpdaterKeyDir "updater.key"
    $KeyPassword = (Get-Content (Join-Path $UpdaterKeyDir "password.txt") -Raw).Trim()
    Write-Host "  Signing key: updater key in .secrets\sesterix-updater" -ForegroundColor Green
} else {
    $PrivateKeyPath = Join-Path $ProjectRoot "src-tauri\.tauri-private-key"
    $KeyPassword = ""
    Write-Host "  Signing key: OLD key (transition release, $PrevTag and earlier still trust it)" -ForegroundColor Yellow
}
if (-not (Test-Path $PrivateKeyPath)) {
    Write-Host "ERROR: Private key not found at $PrivateKeyPath" -ForegroundColor Red
    exit 1
}
# Public key of the previous release, to check the signature before publishing
$TrustedPubFile = Join-Path $env:TEMP "sesterix-trusted-updater.pub"
[System.IO.File]::WriteAllText($TrustedPubFile, [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($TrustedPubB64)))

# Build gen-tauri-keys every time (incremental): an older build has no "verify" command
$SignerExe = Join-Path $ProjectRoot "scripts\gen-keys\target\release\gen-tauri-keys.exe"
Push-Location (Join-Path $ProjectRoot "scripts\gen-keys")
cargo build --release 2>&1 | Out-Null
Pop-Location
if (-not (Test-Path $SignerExe)) {
    Write-Host "ERROR: Failed to build signer tool" -ForegroundColor Red
    exit 1
}

# Depot GitHub renomme en Aschefr/Sesterix : latest.json et la release pointent vers le nouveau nom.
# Refuser de publier tant que le depot local vise encore l'ancien (renommer le depot puis git remote set-url).
$originUrl = git remote get-url origin 2>&1
if ($originUrl -notmatch 'Aschefr/Sesterix(\.git)?$') {
    Write-Host "ERROR: origin ($originUrl) does not point to Aschefr/Sesterix. Rename the GitHub repo, then: git remote set-url origin https://github.com/Aschefr/Sesterix.git" -ForegroundColor Red
    exit 1
}

# Updater bridge to the new key (docs/BUILD_GUIDE.md, "Pont vers la nouvelle cle de mise a jour"):
# from 1.21.2 the app reads latest-v2.json only; latest.json is read by every version up to 1.21.1.
# Until the switch (scripts/updater_bridge_freeze.ps1) a release writes both; afterwards latest.json is frozen for good.
$UpdaterEndpoints = @((Get-Content "src-tauri\tauri.conf.json" -Raw | ConvertFrom-Json).plugins.updater.endpoints)
if ($UpdaterEndpoints.Count -eq 0 -or ($UpdaterEndpoints | Where-Object { $_ -notmatch '/latest-v2\.json$' })) {
    Write-Host "ERROR: src-tauri/tauri.conf.json must list .../latest-v2.json updater endpoints only (latest.json belongs to versions up to 1.21.1)" -ForegroundColor Red
    exit 1
}
$LegacyManifestFrozen = Test-Path "latest.json.frozen"
if ($LegacyManifestFrozen -and (git status --porcelain -- latest.json latest.json.frozen)) {
    Write-Host "ERROR: latest.json is frozen (latest.json.frozen) but has local changes: git checkout -- latest.json latest.json.frozen" -ForegroundColor Red
    exit 1
}

# Check for uncommitted changes (informational only — script commits all at step 6)
$dirty = git status --porcelain 2>&1
if ($dirty) {
    Write-Host "INFO: Uncommitted changes will be included in the release commit:" -ForegroundColor Yellow
    Write-Host $dirty
}

Write-Host "  All checks passed" -ForegroundColor Green

# --- Step 1: Version bump ---
Write-Host "`n[1/8] Bumping version to $Version..." -ForegroundColor Yellow

# package.json + tauri.conf.json + app/main.py - use Python per G-07 rule (safe JSON encoding)
python -c @"
import json, sys, re
v = sys.argv[1]
for path in ['package.json', 'src-tauri/tauri.conf.json']:
    with open(path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    data['version'] = v
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write('\n')

with open('app/main.py', 'r', encoding='utf-8', newline='') as f:
    content = re.sub(r'version=\x22[0-9\.]+\x22', f'version=\x22{v}\x22', f.read())
with open('app/main.py', 'w', encoding='utf-8', newline='') as f:
    f.write(content)
# iOS : MARKETING_VERSION = version, CURRENT_PROJECT_VERSION = même calcul que le versionCode Android
major, minor, patch = (int(re.match(r'\d+', x).group()) for x in v.split('.')[:3])
pbx = 'ios/App/App.xcodeproj/project.pbxproj'
with open(pbx, 'r', encoding='utf-8', newline='') as f:
    content = f.read()
content = re.sub(r'MARKETING_VERSION = [^;]+;', f'MARKETING_VERSION = {v};', content)
content = re.sub(r'CURRENT_PROJECT_VERSION = [^;]+;', f'CURRENT_PROJECT_VERSION = {major * 10000 + minor * 100 + patch};', content)
with open(pbx, 'w', encoding='utf-8', newline='') as f:
    f.write(content)
print(f'Bumped to {v}')
"@ $Version

Write-Host "  package.json: $Version" -ForegroundColor Green
Write-Host "  tauri.conf.json: $Version" -ForegroundColor Green
Write-Host "  app/main.py: $Version" -ForegroundColor Green
Write-Host "  iOS project.pbxproj: $Version (Android lit package.json)" -ForegroundColor Green

# --- Step 2: Build sidecar ---
if (-not $SkipSidecar) {
    Write-Host "`n[2/8] Building sidecar (PyInstaller)..." -ForegroundColor Yellow
    & powershell -ExecutionPolicy Bypass -File ".\scripts\build_sidecar_onedir.ps1"
    $sidecarPath = "src-tauri\resources\sesterix-moteur"
    if (-not (Test-Path $sidecarPath)) {
        Write-Host "ERROR: Sidecar not found at $sidecarPath" -ForegroundColor Red
        exit 1
    }
    # Calculate folder size
    $sidecarSize = [math]::Round(((Get-ChildItem $sidecarPath -Recurse | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
    Write-Host "  Sidecar Dir: $sidecarSize MB" -ForegroundColor Green
} else {
    Write-Host "`n[2/8] Skipping sidecar build (-SkipSidecar)" -ForegroundColor DarkGray
}

# --- Step 2b: Validate sidecar with smoke test ---
Write-Host "`n[2b/8] Verifying sidecar health (Smoke Test)..." -ForegroundColor Yellow
$sidecarExe = Join-Path $ProjectRoot "src-tauri\resources\sesterix-moteur\sesterix-moteur.exe"
if (-not (Test-Path $sidecarExe)) {
    Write-Host "ERROR: Sidecar executable not found at $sidecarExe" -ForegroundColor Red
    exit 1
}
# Smoke test on a temporary data folder, never the machine's real data (see sidecar_smoke.ps1)
. (Join-Path $PSScriptRoot "sidecar_smoke.ps1")
$smokeStdout = Join-Path $ProjectRoot "build\release_smoke_stdout.log"
$smokeStderr = Join-Path $ProjectRoot "build\release_smoke_stderr.log"
if (-not (Invoke-SidecarSmokeTest -Exe $sidecarExe -StdoutLog $smokeStdout -StderrLog $smokeStderr)) {
    Write-Host "CRITICAL ERROR: Sidecar Smoke Test failed! Aborting release build." -ForegroundColor Red
    exit 1
}
Write-Host "  Sidecar is healthy and ready for bundling." -ForegroundColor Green

# --- Step 3: Build MSI ---
Write-Host "`n[3/8] Building MSI (npx tauri build)..." -ForegroundColor Yellow
$prevPref = $ErrorActionPreference
$ErrorActionPreference = "SilentlyContinue"
npx tauri build 2>&1 | ForEach-Object {
    $line = $_.ToString()
    if ($line -match "Finished|Built|bundle") { Write-Host "  $line" -ForegroundColor Green }
}
$ErrorActionPreference = $prevPref
$msiName = "Sesterix_${Version}_x64_fr-FR.msi"
$msiPath = "src-tauri\target\release\bundle\msi\$msiName"
if (-not (Test-Path $msiPath)) {
    Write-Host "ERROR: MSI not found at $msiPath" -ForegroundColor Red
    exit 1
}
$msiSize = [math]::Round((Get-Item $msiPath).Length / 1MB, 1)
Write-Host "  MSI: $msiSize MB" -ForegroundColor Green

# --- Step 3b: Validate MSI with Smoke Test ---
Write-Host "`n[3b/8] Verifying packaged MSI (MSI Smoke Test)..." -ForegroundColor Yellow
$msiSmokeScript = Join-Path $ProjectRoot "scripts\test_msi_smoke.ps1"
if (-not (Test-Path $msiSmokeScript)) {
    Write-Host "ERROR: MSI smoke test script not found at $msiSmokeScript" -ForegroundColor Red
    exit 1
}
& powershell -ExecutionPolicy Bypass -File $msiSmokeScript -MsiPath $msiPath
if ($LASTEXITCODE -ne 0) {
    Write-Host "CRITICAL ERROR: MSI Smoke Test failed! Packaged MSI is defective. Aborting release." -ForegroundColor Red
    exit 1
}
Write-Host "  MSI package verified and certified healthy." -ForegroundColor Green

# --- Step 4: Sign MSI ---
Write-Host "`n[4/8] Signing MSI with gen-tauri-keys..." -ForegroundColor Yellow
$env:SESTERIX_UPDATER_KEY_PASSWORD = $KeyPassword
$signOutput = & $SignerExe sign $msiPath $PrivateKeyPath 2>&1
Remove-Item Env:SESTERIX_UPDATER_KEY_PASSWORD -ErrorAction SilentlyContinue
Write-Host $signOutput

# Installed copies must accept this update: check the signature with the public key of $PrevTag
$verifyOutput = & $SignerExe verify $msiPath "$msiPath.sig" $TrustedPubFile 2>&1
if ($LASTEXITCODE -ne 0 -or -not ($verifyOutput -match "Signature OK")) {
    Write-Host "ERROR: installed copies of $PrevTag would refuse this update: $verifyOutput" -ForegroundColor Red
    exit 1
}
Write-Host "  Signature accepted by the public key of $PrevTag" -ForegroundColor Green

# Extract base64 signature
$sigB64 = ($signOutput | Select-String "=== Base64 signature" -Context 0,1).Context.PostContext[0].Trim()
if (-not $sigB64) {
    Write-Host "ERROR: Failed to extract base64 signature" -ForegroundColor Red
    exit 1
}
Write-Host "  Signature length: $($sigB64.Length) chars" -ForegroundColor Green

# --- Step 5: Update latest-v2.json (and latest.json until the switch) ---
Write-Host "`n[5/8] Updating latest-v2.json..." -ForegroundColor Yellow
$pubDate = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$latestJson = @{
    version = $Version
    notes = $Notes
    pub_date = $pubDate
    platforms = @{
        "windows-x86_64" = @{
            signature = $sigB64
            url = "https://github.com/Aschefr/Sesterix/releases/download/v$Version/$msiName"
        }
    }
} | ConvertTo-Json -Depth 10

$utf8NoBom = New-Object System.Text.UTF8Encoding $False
[System.IO.File]::WriteAllText((Join-Path $PWD "latest-v2.json"), $latestJson, $utf8NoBom)
Write-Host "  latest-v2.json updated (No BOM)" -ForegroundColor Green
if ($LegacyManifestFrozen) {
    Write-Host "  latest.json left untouched: frozen for versions up to 1.21.1 (latest.json.frozen)" -ForegroundColor DarkGray
} else {
    # Transition: 1.21.0 and 1.21.1 (new key, read latest.json) move to this release
    [System.IO.File]::WriteAllText((Join-Path $PWD "latest.json"), $latestJson, $utf8NoBom)
    Write-Host "  latest.json updated too (transition for 1.21.0/1.21.1, until scripts/updater_bridge_freeze.ps1)" -ForegroundColor Green
}

if ($DryRun) {
    Write-Host "`n[DRY RUN] Stopping before git operations." -ForegroundColor Yellow
    Write-Host "  MSI: $msiPath"
    Write-Host "  Signature: $($sigB64.Substring(0, 40))..."
    exit 0
}

# --- Step 6: Git commit + tag ---
Write-Host "`n[6/8] Git commit + tag..." -ForegroundColor Yellow
git add -A
git commit -m "release: v$Version - $Notes"
git tag -a "v$Version" -m "Sesterix v$Version"
Write-Host "  Committed and tagged v$Version" -ForegroundColor Green

# --- Step 7: Git push ---
Write-Host "`n[7/8] Pushing to GitHub..." -ForegroundColor Yellow
git push origin main --tags 2>&1 | ForEach-Object { Write-Host "  $_" }
Write-Host "  Pushed" -ForegroundColor Green

# --- Step 8: GitHub Release ---
Write-Host "`n[8/8] Creating GitHub release..." -ForegroundColor Yellow

# Delete existing release/tag if exists
gh release delete "v$Version" -y 2>&1 | Out-Null

$notesFilePath = Join-Path $ProjectRoot "scratch\release_notes_v$Version.md"
if (Test-Path $notesFilePath) {
    Write-Host "  Using rich release notes from: $notesFilePath" -ForegroundColor Cyan
    gh release create "v$Version" $msiPath `
        --title "Sesterix v$Version" `
        --notes-file $notesFilePath
} else {
    gh release create "v$Version" $msiPath `
        --title "Sesterix v$Version" `
        --notes $Notes
}

# --- Step 9: Docker Hub Release ---
Write-Host "`n[9/9] Building and pushing Docker image..." -ForegroundColor Yellow

# Multi-architecture image (PC/serveurs x86 et ARM : Raspberry Pi, NAS ARM), poussee en une fois.
# Necessite le magasin d'images containerd de Docker Desktop (multi-plateforme).
# Image publiee sous le nouveau nom (aschefr/sesterix) et, pendant la transition, sous l'ancien
# (aschefr/omnibank-local) : 3 mois apres la 1.17.0, soit jusqu'a fin mars 2027. Ensuite, supprimer le second build ci-dessous.
docker buildx build --platform linux/amd64,linux/arm64 -f docker/Dockerfile.standalone `
    -t aschefr/sesterix:$Version -t aschefr/sesterix:latest --push .
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Docker multi-arch build/push failed" -ForegroundColor Red
    exit 1
}
# Ancien nom : meme image plus SESTERIX_LEGACY_IMAGE=1, qui fait afficher dans l'appli comment passer a aschefr/sesterix.
docker buildx build --platform linux/amd64,linux/arm64 -f docker/Dockerfile.legacy-image `
    --build-arg BASE_IMAGE=aschefr/sesterix:$Version `
    -t aschefr/omnibank-local:$Version -t aschefr/omnibank-local:latest --push docker
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Docker legacy-name build/push failed" -ForegroundColor Red
    exit 1
}

Write-Host "`n=== Release v$Version complete! ===" -ForegroundColor Green
$releaseUrl = "https://github.com/Aschefr/Sesterix/releases/tag/v$Version"
Write-Host "  GitHub: $releaseUrl"
Write-Host "  Docker: https://hub.docker.com/r/aschefr/sesterix (also aschefr/omnibank-local until end of March 2027)"
