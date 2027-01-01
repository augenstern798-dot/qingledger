param(
    [string]$JdkHome = $env:JAVA_HOME,
    [string]$SdkHome = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }),
    [string]$BuildToolsVersion = "35.0.0",
    [string]$PlatformVersion = "android-35",
    [int]$VersionCode = 2,
    [string]$VersionName = "1.1.0",
    [string]$KeystorePass = $(if ($env:KEYSTORE_PASS) { $env:KEYSTORE_PASS } else { "qingzhang2027" }),
    [string]$KeyAlias = "qingzhang"
)

$ErrorActionPreference = "Stop"

if (-not $JdkHome -or -not (Test-Path "$JdkHome\bin\javac.exe")) {
    throw "JDK 17+ not found. Set JAVA_HOME or pass -JdkHome <path>."
}
if (-not $SdkHome -or -not (Test-Path "$SdkHome\platforms\$PlatformVersion\android.jar")) {
    throw "Android SDK ($PlatformVersion) not found. Set ANDROID_HOME or pass -SdkHome <path>."
}

$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$BuildTools = Join-Path $SdkHome "build-tools\$BuildToolsVersion"
$AndroidJar = Join-Path $SdkHome "platforms\$PlatformVersion\android.jar"

$env:JAVA_HOME = $JdkHome
$env:PATH = "$JdkHome\bin;$BuildTools;$env:PATH"

$WorkRoot = Join-Path $env:TEMP "qingledger-apk-build"
$StageDir = Join-Path $WorkRoot "stage"
$OutDir = Join-Path $WorkRoot "out"
$KeystoreDir = Join-Path $ProjectRoot "keystore"
$KeystorePath = Join-Path $WorkRoot "qingzhang-release.jks"
$SavedKeystore = Join-Path $KeystoreDir "qingzhang-release.jks"

Write-Host "[1/8] Preparing clean ASCII build staging in $WorkRoot..."
if (Test-Path $WorkRoot) {
    Remove-Item -Recurse -Force $WorkRoot
}
New-Item -ItemType Directory -Force -Path "$StageDir\assets","$OutDir\gen","$OutDir\classes","$OutDir\dex","$KeystoreDir" | Out-Null

Copy-Item -Force "$ProjectRoot\android\AndroidManifest.xml" "$StageDir\AndroidManifest.xml"
Copy-Item -Recurse -Force "$ProjectRoot\android\res" "$StageDir\res"
Copy-Item -Recurse -Force "$ProjectRoot\android\src" "$StageDir\src"
Copy-Item -Force "$ProjectRoot\web\*" "$StageDir\assets\"

if (Test-Path $SavedKeystore) {
    Copy-Item -Force $SavedKeystore $KeystorePath
} else {
    Write-Host "[2/8] Generating local signing keystore (ignored by git)..."
    & "$JdkHome\bin\keytool.exe" -genkeypair `
        -keystore $KeystorePath `
        -storepass $KeystorePass `
        -keypass $KeystorePass `
        -alias $KeyAlias `
        -keyalg RSA -keysize 2048 -validity 10000 `
        -dname "CN=QingLedger, OU=Mobile, O=QingZhang, L=Shanghai, S=Shanghai, C=CN"
    if ($LASTEXITCODE -ne 0) { throw "keytool failed" }
    Copy-Item -Force $KeystorePath $SavedKeystore
}

Write-Host "[3/8] Compiling Android resources with aapt2..."
& "$BuildTools\aapt2.exe" compile --dir "$StageDir\res" -o "$OutDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

Write-Host "[4/8] Linking resources, manifest, and web assets..."
& "$BuildTools\aapt2.exe" link `
    --min-sdk-version 26 `
    --target-sdk-version 35 `
    --version-code $VersionCode `
    --version-name $VersionName `
    -I $AndroidJar `
    --manifest "$StageDir\AndroidManifest.xml" `
    -A "$StageDir\assets" `
    --java "$OutDir\gen" `
    -o "$OutDir\unaligned.apk" `
    "$OutDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Host "[5/8] Compiling Java sources..."
$JavaFiles = @(Get-ChildItem -Recurse -Filter "*.java" "$StageDir\src","$OutDir\gen" | ForEach-Object { $_.FullName })
& "$JdkHome\bin\javac.exe" -source 11 -target 11 -encoding UTF-8 -classpath $AndroidJar -d "$OutDir\classes" @JavaFiles
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

Write-Host "[6/8] Translating bytecode to DEX with d8..."
$ClassFiles = @(Get-ChildItem -Recurse -Filter "*.class" "$OutDir\classes" | ForEach-Object { $_.FullName })
& "$BuildTools\d8.bat" --release --min-api 26 --lib $AndroidJar --output "$OutDir\dex" @ClassFiles
if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

Write-Host "[7/8] Packaging classes.dex & running zipalign..."
& "$JdkHome\bin\jar.exe" uf "$OutDir\unaligned.apk" -C "$OutDir\dex" classes.dex
if ($LASTEXITCODE -ne 0) { throw "jar uf failed" }

& "$BuildTools\zipalign.exe" -f -p 4 "$OutDir\unaligned.apk" "$OutDir\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

Write-Host "[8/8] Signing & verifying final release APK..."
$FinalAsciiApk = "$OutDir\QingLedger-v$VersionName.apk"
& "$BuildTools\apksigner.bat" sign `
    --ks $KeystorePath `
    --ks-key-alias $KeyAlias `
    --ks-pass "pass:$KeystorePass" `
    --key-pass "pass:$KeystorePass" `
    --out $FinalAsciiApk `
    "$OutDir\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw "apksigner sign failed" }

& "$BuildTools\apksigner.bat" verify --verbose $FinalAsciiApk
if ($LASTEXITCODE -ne 0) { throw "apksigner verify failed" }

$ZipEntries = & "$JdkHome\bin\jar.exe" tf $FinalAsciiApk
$BadPaths = @($ZipEntries | Where-Object { $_ -like "*\*" })
if ($BadPaths.Count -gt 0) {
    throw "APK contains Windows backslash paths: $($BadPaths -join ', ')"
}

$DestApk = Join-Path $ProjectRoot "QingLedger-v$VersionName.apk"
Copy-Item -Force $FinalAsciiApk $DestApk

$Info = Get-Item $DestApk
Write-Host "SUCCESS! APK built and verified:"
Write-Host "  Output : $DestApk"
Write-Host "  Size   : $([Math]::Round($Info.Length / 1KB, 1)) KB"
