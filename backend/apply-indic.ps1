# Copy the Indic lyric overlay onto a local ACE-Step 1.5 checkout.
param(
    [string]$AceHome = $env:ACESTEP_HOME
)
$ErrorActionPreference = "Stop"
if (-not $AceHome) {
    $AceHome = Join-Path $env:USERPROFILE "Development\ACE-Step-1.5"
}
$overlay = Join-Path $PSScriptRoot "overlay"
if (-not (Test-Path (Join-Path $AceHome "acestep\acestep_v15_pipeline.py"))) {
    Write-Error "ACE-Step was not found at $AceHome. Set ACESTEP_HOME or pass -AceHome."
}
Copy-Item -Path (Join-Path $overlay "*") -Destination $AceHome -Recurse -Force
Copy-Item (Join-Path $PSScriptRoot "start_gradio_ui_spark.ps1") $AceHome -Force
Copy-Item (Join-Path $PSScriptRoot "overrides-win-arm64.txt") $AceHome -Force
$python = Join-Path $AceHome ".venv\Scripts\python.exe"
if (Test-Path $python) {
    uv pip install --python $python indic-transliteration
} else {
    Write-Output "Python venv not found yet. After you create it, run: uv pip install --python .venv\Scripts\python.exe indic-transliteration"
}
Write-Output "Indic lyrics overlay applied to $AceHome"
