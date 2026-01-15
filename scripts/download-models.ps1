# OpenWakeWord Model Downloader for Windows
# Run this script in PowerShell to download the required ONNX models

$modelsDir = Join-Path $PSScriptRoot "models"

# Create models directory if it doesn't exist
if (-not (Test-Path $modelsDir)) {
    New-Item -ItemType Directory -Path $modelsDir | Out-Null
}

Write-Host "Downloading OpenWakeWord ONNX models..." -ForegroundColor Cyan
Write-Host "Target directory: $modelsDir" -ForegroundColor Gray

$models = @{
    "melspectrogram.onnx" = "https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/melspectrogram.onnx"
    "embedding_model.onnx" = "https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/embedding_model.onnx"
    "silero_vad.onnx" = "https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/silero_vad.onnx"
    "hey_jarvis_v0.1.onnx" = "https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/hey_jarvis_v0.1.onnx"
}

foreach ($model in $models.GetEnumerator()) {
    $outputPath = Join-Path $modelsDir $model.Key
    
    if (Test-Path $outputPath) {
        Write-Host "  [SKIP] $($model.Key) - already exists" -ForegroundColor Yellow
        continue
    }
    
    Write-Host "  [DOWNLOADING] $($model.Key)..." -ForegroundColor White
    try {
        Invoke-WebRequest -Uri $model.Value -OutFile $outputPath -UseBasicParsing
        $size = (Get-Item $outputPath).Length / 1MB
        Write-Host "  [OK] $($model.Key) - $([math]::Round($size, 2)) MB" -ForegroundColor Green
    }
    catch {
        Write-Host "  [ERROR] Failed to download $($model.Key): $_" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "Download complete! Models saved to:" -ForegroundColor Cyan
Get-ChildItem $modelsDir -Filter "*.onnx" | ForEach-Object {
    $sizeMB = $_.Length / 1MB
    Write-Host "  - $($_.Name) ($([math]::Round($sizeMB, 2)) MB)" -ForegroundColor White
}

Write-Host ""
Write-Host "Next step: Run 'npm install' then 'npm start' to test wake word detection" -ForegroundColor Yellow
