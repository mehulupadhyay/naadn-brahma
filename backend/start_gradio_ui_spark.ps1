# Launch ACE-Step on Windows ARM64 (RTX Spark) with the CUDA 13.5 PyTorch build.
# The stock start_gradio_ui.bat installs x64 CUDA 12.8 wheels and will not run here.
Set-Location $PSScriptRoot
$env:ACESTEP_LM_BACKEND = "pt"
& "$PSScriptRoot\.venv\Scripts\python.exe" -m acestep.acestep_v15_pipeline `
    --backend pt `
    --device cuda `
    --server-name 127.0.0.1 `
    --port 7860 `
    --init_service true `
    --config_path acestep-v15-turbo `
    --lm_model_path acestep-5Hz-lm-1.7B
