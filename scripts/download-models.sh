#!/bin/bash
# OpenWakeWord Model Downloader for Linux/Mac

MODELS_DIR="$(dirname "$0")/models"
mkdir -p "$MODELS_DIR"

echo "Downloading OpenWakeWord ONNX models..."
echo "Target directory: $MODELS_DIR"

declare -A MODELS=(
    ["melspectrogram.onnx"]="https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/melspectrogram.onnx"
    ["embedding_model.onnx"]="https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/embedding_model.onnx"
    ["silero_vad.onnx"]="https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/silero_vad.onnx"
    ["hey_jarvis_v0.1.onnx"]="https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/hey_jarvis_v0.1.onnx"
)

for model in "${!MODELS[@]}"; do
    output="$MODELS_DIR/$model"
    url="${MODELS[$model]}"
    
    if [ -f "$output" ]; then
        echo "  [SKIP] $model - already exists"
        continue
    fi
    
    echo "  [DOWNLOADING] $model..."
    if curl -L -o "$output" "$url" 2>/dev/null; then
        size=$(du -h "$output" | cut -f1)
        echo "  [OK] $model - $size"
    else
        echo "  [ERROR] Failed to download $model"
    fi
done

echo ""
echo "Download complete! Models saved to:"
ls -lh "$MODELS_DIR"/*.onnx 2>/dev/null || echo "No models found"
echo ""
echo "Next step: Run 'npm install' then 'npm start' to test wake word detection"
