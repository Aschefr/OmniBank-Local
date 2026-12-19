# Updater bridge, final switch: freeze latest.json for good.
# Usage (from main, once, at the end of the transition):
#   .\scripts\updater_bridge_freeze.ps1                    # version offered in latest-v2.json
#   .\scripts\updater_bridge_freeze.ps1 -DryRun            # everything in a temp folder, the repo is left untouched
#   -OldKeyPath <file>   old private key, default src-tauri\.tauri-private-key (not versioned: main checkout only)
#
# Why: every version up to 1.21.1 reads latest.json. Up to 1.20.1 they only trust the OLD updater key,
# 1.21.0 and 1.21.1 only the new one, and latest.json carries a single signature. From 1.21.2 the app
# reads latest-v2.json only (release.ps1 writes it on every release).
# During the transition latest.json offers 1.21.2+ signed with the new key, so 1.21.0/1.21.1 move to it.
# This script then points latest.json at the version of latest-v2.json, signed with the OLD key on the very
# MSI published on GitHub: versions up to 1.20.1 install it on their own and follow latest-v2.json afterwards.
# Copies still on 1.21.0/1.21.1 after the switch can no longer update on their own (manual MSI).
#
# It writes latest.json and latest.json.frozen, then stops: review, commit and push by hand.
# Afterwards release.ps1 never writes latest.json again, and tests/test_updater_bridge.py fails if it changes.
param(
    [string]$Version,
    [string]$OldKeyPath,
    [switch]$DryRun
)

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

function Fail([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

function Get-TagConf([string]$Tag) {
    $raw = git show "${Tag}:src-tauri/tauri.conf.json" 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $raw) { return $null }
    return ($raw -join "`n" | ConvertFrom-Json)
}

function Write-PubKeyFile([string]$B64, [string]$Path) {
    [System.IO.File]::WriteAllText($Path, [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($B64)))
}

Write-Host "`n=== Updater bridge: freeze latest.json ===" -ForegroundColor Cyan
if ($DryRun) { Write-Host "  DRY RUN: nothing is written in the repository" -ForegroundColor Yellow }

# --- 1. State of the repository ---
if (Test-Path "latest.json.frozen") { Fail "latest.json is already frozen (latest.json.frozen): the switch is done" }
if (-not $DryRun) {
    $branch = git rev-parse --abbrev-ref HEAD
    if ($branch -ne "main") { Fail "run it from main (current branch: $branch), like release.ps1" }
    if (git status --porcelain -- latest.json latest-v2.json) { Fail "latest.json or latest-v2.json has local changes" }
}
if (Test-Path "latest-v2.json") {
    $Manifest = Get-Content "latest-v2.json" -Raw | ConvertFrom-Json
} elseif ($DryRun) {
    Write-Host "  latest-v2.json does not exist yet: dry run reads latest.json instead" -ForegroundColor Yellow
    $Manifest = Get-Content "latest.json" -Raw | ConvertFrom-Json
} else {
    Fail "latest-v2.json not found: publish 1.21.2 (or later) with release.ps1 first"
}
if (-not $Version) { $Version = $Manifest.version }
if ($Version -ne $Manifest.version) { Fail "the manifest offers $($Manifest.version), not ${Version}: freeze latest.json on the version new copies get" }

$Tag = "v$Version"
$MsiName = "Sesterix_${Version}_x64_fr-FR.msi"
$Url = "https://github.com/Aschefr/Sesterix/releases/download/$Tag/$MsiName"
$Platform = $Manifest.platforms.'windows-x86_64'
if ($Platform.url -ne $Url) { Fail "unexpected MSI address in the manifest: $($Platform.url)" }

# --- 2. The target version must read latest-v2.json and trust the new key ---
$Conf = Get-TagConf $Tag
if (-not $Conf) { Fail "tag $Tag not found (git fetch --tags)" }
$Endpoints = @($Conf.plugins.updater.endpoints)
if ($Endpoints.Count -eq 0 -or ($Endpoints | Where-Object { $_ -notmatch '/latest-v2\.json$' })) {
    if ($DryRun) {
        Write-Host "  WARNING: $Tag still reads latest.json (allowed in a dry run only)" -ForegroundColor Yellow
    } else {
        Fail "$Tag still reads latest.json: freezing on it would leave its users on the old key"
    }
}
$NewPub = $Conf.plugins.updater.pubkey

# --- 3. Old public key: the one of every release from 1.0.3 to 1.20.1 ---
$OldPub = $null
$OldTags = git tag -l "v*" | Where-Object {
    $v = $null
    [version]::TryParse($_.Substring(1), [ref]$v) -and $v -ge [version]"1.0.3" -and $v -lt [version]"1.21.0"
}
foreach ($t in $OldTags) {
    $p = (Get-TagConf $t).plugins.updater.pubkey
    if (-not $p) { Fail "cannot read the updater public key of $t" }
    if ($OldPub -and $p -ne $OldPub) { Fail "$t does not trust the same key as the other releases before 1.21.0" }
    $OldPub = $p
}
if (-not $OldPub) { Fail "no release tag between 1.0.3 and 1.20.1 found" }
if ($NewPub -eq $OldPub) { Fail "$Tag still trusts the old key" }
Write-Host "  Old key: the same public key in the $(@($OldTags).Count) releases from 1.0.3 to 1.20.1" -ForegroundColor Green

$OldKey = if ($OldKeyPath) { $OldKeyPath } else { Join-Path $ProjectRoot "src-tauri\.tauri-private-key" }
if (-not (Test-Path $OldKey)) { Fail "old private key not found at $OldKey" }

# --- 4. Signer (same tool as release.ps1) ---
$SignerExe = Join-Path $ProjectRoot "scripts\gen-keys\target\release\gen-tauri-keys.exe"
Push-Location (Join-Path $ProjectRoot "scripts\gen-keys")
cargo build --release 2>&1 | Out-Null
Pop-Location
if (-not (Test-Path $SignerExe)) { Fail "failed to build the signer tool" }

# --- 5. The MSI published on GitHub, byte for byte ---
$Work = Join-Path $env:TEMP "sesterix-bridge-$Version"
if (Test-Path $Work) { Remove-Item $Work -Recurse -Force }
New-Item -ItemType Directory $Work | Out-Null
$Msi = Join-Path $Work $MsiName
gh release download $Tag -R Aschefr/Sesterix -p $MsiName -D $Work 2>&1 | Out-Null
if (-not (Test-Path $Msi)) { Fail "cannot download $MsiName from the $Tag release" }
$Asset = ((gh api "repos/Aschefr/Sesterix/releases/tags/$Tag") -join "`n" | ConvertFrom-Json).assets | Where-Object { $_.name -eq $MsiName }
$Hash = (Get-FileHash $Msi -Algorithm SHA256).Hash.ToLower()
if ($Asset.digest -and $Asset.digest -ne "sha256:$Hash") { Fail "downloaded MSI does not match the GitHub digest ($($Asset.digest))" }
Write-Host "  MSI: $MsiName, sha256 $Hash" -ForegroundColor Green

# Same file as the one new copies install: the manifest signature (new key) must accept it
$NewSig = Join-Path $Work "manifest.sig"
[System.IO.File]::WriteAllText($NewSig, [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($Platform.signature)))
$NewPubFile = Join-Path $Work "new.pub"
Write-PubKeyFile $NewPub $NewPubFile
$check = & $SignerExe verify $Msi $NewSig $NewPubFile 2>&1
if ($LASTEXITCODE -ne 0 -or -not ($check -match "Signature OK")) { Fail "the manifest signature does not match this MSI: $check" }
Write-Host "  Manifest signature (new key) matches the downloaded MSI" -ForegroundColor Green

# --- 6. Sign with the OLD key and check it with the old public key ---
Remove-Item Env:SESTERIX_UPDATER_KEY_PASSWORD -ErrorAction SilentlyContinue
$signOutput = & $SignerExe sign $Msi $OldKey 2>&1
$sigB64 = ($signOutput | Select-String "=== Base64 signature" -Context 0,1).Context.PostContext[0].Trim()
if (-not $sigB64) { Fail "signing with the old key failed" }
$OldPubFile = Join-Path $Work "old.pub"
Write-PubKeyFile $OldPub $OldPubFile
$check = & $SignerExe verify $Msi "$Msi.sig" $OldPubFile 2>&1
if ($LASTEXITCODE -ne 0 -or -not ($check -match "Signature OK")) { Fail "the old public key refuses the new signature: $check" }
$check = & $SignerExe verify $Msi "$Msi.sig" $NewPubFile 2>&1
if ($LASTEXITCODE -eq 0) { Fail "the new public key accepts the old-key signature: wrong key file" }
Write-Host "  Old-key signature accepted by the old public key (releases 1.0.3 to 1.20.1)" -ForegroundColor Green

# --- 7. latest.json + latest.json.frozen ---
$PubDate = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$LatestJson = [ordered]@{
    version = $Version
    notes = $Manifest.notes
    pub_date = $PubDate
    platforms = [ordered]@{
        "windows-x86_64" = [ordered]@{
            signature = $sigB64
            url = $Url
        }
    }
} | ConvertTo-Json -Depth 10
$Sha = [System.Security.Cryptography.SHA256]::Create()
$SigSha = -join ($Sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($sigB64)) | ForEach-Object { $_.ToString("x2") })
$Frozen = [ordered]@{
    frozen_version = $Version
    url = $Url
    signature_sha256 = $SigSha
    frozen_at = $PubDate
    why = "Versions up to 1.21.1 read latest.json; it offers this version signed with the old updater key. Releases go to latest-v2.json only. Never change latest.json again (scripts/updater_bridge_freeze.ps1)."
} | ConvertTo-Json

$OutDir = if ($DryRun) { $Work } else { $ProjectRoot }
$Utf8NoBom = New-Object System.Text.UTF8Encoding $False
[System.IO.File]::WriteAllText((Join-Path $OutDir "latest.json"), $LatestJson + "`n", $Utf8NoBom)
[System.IO.File]::WriteAllText((Join-Path $OutDir "latest.json.frozen"), $Frozen + "`n", $Utf8NoBom)

if ($DryRun) {
    Write-Host "`n[DRY RUN] Result in $Work (latest.json, latest.json.frozen, MSI and signatures)" -ForegroundColor Yellow
    exit 0
}
Remove-Item $Work -Recurse -Force

Write-Host "`n=== latest.json frozen on $Version (old-key signature) ===" -ForegroundColor Green
Write-Host "Review, then publish (CLAUDE.md section 7: forced push):"
Write-Host "  git diff -- latest.json"
Write-Host "  git add latest.json latest.json.frozen"
Write-Host "  git commit -m `"chore(updater): freeze latest.json on v$Version for releases up to 1.21.1`""
Write-Host "  git push origin main --force"
Write-Host "Then bring dev to main (git checkout dev; git merge --ff-only main; git push origin dev --force)."
