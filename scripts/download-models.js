#!/usr/bin/env node
/**
 * Download openWakeWord ONNX models
 * Cross-platform Node.js script
 */

import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODELS_DIR = path.join(__dirname, '..', 'models');
const BASE_URL = 'https://github.com/dscripka/openWakeWord/releases/download/v0.5.1';

const MODELS = [
    { name: 'melspectrogram.onnx', required: true, description: 'Audio preprocessing' },
    { name: 'embedding_model.onnx', required: true, description: 'Speech feature extraction' },
    { name: 'hey_jarvis_v0.1.onnx', required: true, description: 'Hey Jarvis wake word' },
    { name: 'silero_vad.onnx', required: true, description: 'Voice Activity Detection' },
    // Optional additional wake words
    { name: 'alexa_v0.1.onnx', required: false, description: 'Alexa wake word' },
    { name: 'hey_mycroft_v0.1.onnx', required: false, description: 'Hey Mycroft wake word' },
];

function downloadFile(url, dest) {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(dest);
        
        const request = (url) => {
            https.get(url, (response) => {
                // Handle redirects (GitHub releases redirect)
                if (response.statusCode === 302 || response.statusCode === 301) {
                    request(response.headers.location);
                    return;
                }
                
                if (response.statusCode !== 200) {
                    reject(new Error(`HTTP ${response.statusCode}: ${url}`));
                    return;
                }
                
                const totalSize = parseInt(response.headers['content-length'], 10);
                let downloadedSize = 0;
                
                response.on('data', (chunk) => {
                    downloadedSize += chunk.length;
                    const percent = totalSize ? Math.round((downloadedSize / totalSize) * 100) : '?';
                    process.stdout.write(`\r  Downloading: ${percent}%`);
                });
                
                response.pipe(file);
                
                file.on('finish', () => {
                    file.close();
                    console.log(' ✓');
                    resolve();
                });
            }).on('error', (err) => {
                fs.unlink(dest, () => {});
                reject(err);
            });
        };
        
        request(url);
    });
}

async function main() {
    console.log('╔═══════════════════════════════════════════╗');
    console.log('║   Node Wake Word - Model Downloader       ║');
    console.log('╚═══════════════════════════════════════════╝');
    console.log('');
    
    // Create models directory
    if (!fs.existsSync(MODELS_DIR)) {
        fs.mkdirSync(MODELS_DIR, { recursive: true });
        console.log(`Created models directory: ${MODELS_DIR}`);
    }
    
    const requiredModels = MODELS.filter(m => m.required);
    const optionalModels = MODELS.filter(m => !m.required);
    
    console.log(`\nDownloading ${requiredModels.length} required models...\n`);
    
    for (const model of requiredModels) {
        const dest = path.join(MODELS_DIR, model.name);
        
        if (fs.existsSync(dest)) {
            console.log(`✓ ${model.name} (already exists)`);
            continue;
        }
        
        console.log(`• ${model.name} - ${model.description}`);
        
        try {
            await downloadFile(`${BASE_URL}/${model.name}`, dest);
        } catch (error) {
            console.error(`\n✗ Failed to download ${model.name}: ${error.message}`);
            process.exit(1);
        }
    }
    
    console.log('\n═══════════════════════════════════════════');
    console.log('✓ All required models downloaded!');
    console.log('');
    console.log('Run the demo with: npm start');
    console.log('');
    
    if (optionalModels.length > 0) {
        console.log('Optional wake words available:');
        for (const model of optionalModels) {
            console.log(`  • ${model.name} - ${model.description}`);
        }
        console.log('\nDownload manually from:');
        console.log(`  ${BASE_URL}/`);
    }
}

main().catch(console.error);
