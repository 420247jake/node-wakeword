# Node Wake Word 🎤

A Node.js port of [openWakeWord](https://github.com/dscripka/openWakeWord) for local, offline wake word detection. **No API keys, no cloud services, no accounts required** - just install and start detecting!

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)

## Features

- 🔒 **100% Local** - All processing happens on your machine
- 🚀 **No API Keys** - Unlike Picovoice, no accounts or licenses needed
- 🎯 **High Accuracy** - 92-99% detection accuracy with pre-trained models
- 🔊 **Voice Activity Detection** - Built-in VAD to reduce false positives
- 💻 **Cross-Platform** - Works on Windows, macOS, and Linux
- ⚡ **Real-time** - Low-latency streaming audio processing

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/yourusername/node-wakeword.git
cd node-wakeword
npm install
```

### 2. Download Models

**Windows (PowerShell):**
```powershell
# Allow script execution for this session
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\download-models.ps1
```

**macOS/Linux:**
```bash
chmod +x download-models.sh
./download-models.sh
```

### 3. Install SoX (Audio Capture)

**Windows:**
```powershell
choco install sox.portable
# Or download from: https://sox.sourceforge.io/
```

**macOS:**
```bash
brew install sox
```

**Linux:**
```bash
sudo apt-get install sox
```

### 4. Run the Demo

```bash
npm start
```

Say **"Hey Jarvis"** and watch it detect!

## Usage

### Basic Example

```javascript
import { WakeWordEngine } from 'node-wakeword';

const engine = new WakeWordEngine({
    wakeWord: 'hey_jarvis',
    threshold: 0.5,
    debug: true
});

// Load models
await engine.load();

// Handle detection
engine.on('wakeword', ({ keyword, score, vadScore }) => {
    console.log(`Detected "${keyword}" with ${(score * 100).toFixed(1)}% confidence`);
});

// Process audio frames (1280 samples = 80ms at 16kHz)
await engine.processFrame(audioFrame);
```

### With Microphone Stream

```javascript
import { WakeWordEngine } from 'node-wakeword';
import record from 'node-record-lpcm16';

const engine = new WakeWordEngine({ wakeWord: 'hey_jarvis' });
await engine.load();

engine.on('wakeword', ({ keyword, score }) => {
    console.log(`Wake word detected: ${keyword} (${(score * 100).toFixed(1)}%)`);
});

const recording = record.record({
    sampleRate: 16000,
    channels: 1,
    audioType: 'raw'
});

engine.processStream(recording.stream());
```

## Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `wakeWord` | string | `'hey_jarvis'` | Wake word model to use |
| `threshold` | number | `0.5` | Detection threshold (0-1) |
| `vadThreshold` | number | `0.3` | VAD threshold for speech confirmation |
| `modelsPath` | string | `'./models'` | Path to ONNX models directory |
| `sampleRate` | number | `16000` | Audio sample rate (must be 16kHz) |
| `frameSize` | number | `1280` | Audio frame size (80ms chunks) |
| `debug` | boolean | `false` | Enable debug logging |

## Available Wake Words

Pre-trained models from openWakeWord:

| Model | File | Description |
|-------|------|-------------|
| Hey Jarvis | `hey_jarvis_v0.1.onnx` | ✅ Tested & Working |
| Alexa | `alexa_v0.1.onnx` | Available |
| Hey Mycroft | `hey_mycroft_v0.1.onnx` | Available |
| Hey Rhasspy | `hey_rhasspy_v0.1.onnx` | Available |

Download additional models from [openWakeWord releases](https://github.com/dscripka/openWakeWord/releases).

## Training Custom Wake Words

Want "Hey Claude" or your own phrase? Use the openWakeWord training notebook:

1. Open [Google Colab Training Notebook](https://colab.research.google.com/github/dscripka/openWakeWord/blob/main/notebooks/automatic_model_training.ipynb)
2. Modify the config:
   ```python
   config["target_phrase"] = ["hey claude"]
   config["model_name"] = "hey_claude"
   config["n_samples"] = 10000
   ```
3. Run all cells (~30-60 minutes)
4. Download the generated `.onnx` file
5. Place in `models/` folder

See also: [Community Wake Words Collection](https://github.com/fwartner/home-assistant-wakewords-collection)

## Architecture

```
Audio Input (16kHz, 16-bit, Mono)
        │
        ▼
┌───────────────────┐
│  Melspectrogram   │  1280 samples → 5 mel frames (32 bins each)
│      Model        │  Transform: (value / 10.0) + 2.0
└───────────────────┘
        │
        ▼
┌───────────────────┐
│    Embedding      │  76 mel frames → 96-dim feature vector
│      Model        │  Sliding window, step = 8 frames
└───────────────────┘
        │
        ▼
┌───────────────────┐
│   Wake Word       │  16 embeddings → detection score (0-1)
│     Model         │  Threshold comparison
└───────────────────┘
        │
        ▼
┌───────────────────┐
│   Silero VAD      │  Voice Activity Detection confirmation
│                   │  Reduces false positives
└───────────────────┘
```

## API Reference

### WakeWordEngine

#### Constructor
```javascript
new WakeWordEngine(options)
```

#### Methods

| Method | Description |
|--------|-------------|
| `load()` | Load ONNX models (async) |
| `processFrame(audioData)` | Process single 80ms audio frame |
| `processStream(stream)` | Process continuous audio stream |
| `stop()` | Stop listening |
| `reset()` | Reset internal buffers |

#### Events

| Event | Payload | Description |
|-------|---------|-------------|
| `loaded` | - | Models loaded successfully |
| `wakeword` | `{ keyword, score, vadScore, timestamp }` | Wake word detected |
| `error` | `Error` | Processing error |
| `stopped` | - | Engine stopped |

## Troubleshooting

### "spawn sox ENOENT"
SoX is not installed or not in PATH. Install SoX and ensure it's accessible.

### Detection always returns 0
- Check audio is 16kHz mono
- Verify models are downloaded correctly
- Try lowering `threshold` to 0.3 for testing

### High false positive rate
- Increase `threshold` (e.g., 0.7)
- Ensure `vadThreshold` is set appropriately
- Check for background noise

### Windows PowerShell script blocked
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

## Performance

Tested on various hardware:

| Platform | CPU | Latency | Notes |
|----------|-----|---------|-------|
| Windows 11 | i7-10700 | ~50ms | Primary development |
| macOS M1 | Apple Silicon | ~30ms | Excellent performance |
| Linux x64 | Various | ~40ms | Server deployments |

## Credits

- [openWakeWord](https://github.com/dscripka/openWakeWord) - Original Python implementation by David Scripka
- [Google Speech Embedding](https://tfhub.dev/google/speech_embedding/1) - Pre-trained embedding model
- [Silero VAD](https://github.com/snakers4/silero-vad) - Voice Activity Detection
- [Deep Core Labs](https://deepcorelabs.com/open-wake-word-on-the-web/) - Web implementation insights

## License

MIT License - see [LICENSE](LICENSE) for details.

## Contributing

Contributions welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) first.

---

**Made with ❤️ for the voice-first future**
