/**
 * Wake Word Detection Demo
 * 
 * Listens to microphone and detects "Hey Jarvis"
 * Run with: npm start
 */

import { WakeWordEngine } from './WakeWordEngine.js';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('╔════════════════════════════════════════════╗');
console.log('║      Node Wake Word Detection Demo         ║');
console.log('║   Say "Hey Jarvis" to trigger detection    ║');
console.log('║   Press Ctrl+C to stop                     ║');
console.log('╚════════════════════════════════════════════╝');
console.log('');

// Find SoX executable
function findSox() {
    // Check common locations
    const possiblePaths = [
        'sox', // System PATH
        'C:/Program Files/sox-14.4.2/sox.exe',
        'C:/Program Files (x86)/sox-14.4.2/sox.exe',
        path.join(__dirname, '..', '..', 'sox-14.4.2', 'sox.exe'), // Local folder
    ];
    
    for (const soxPath of possiblePaths) {
        try {
            if (soxPath === 'sox') return 'sox'; // Trust PATH
            if (fs.existsSync(soxPath)) return soxPath;
        } catch (e) {}
    }
    
    return 'sox'; // Default to PATH
}

const SOX_PATH = findSox();

// Create engine
const engine = new WakeWordEngine({
    wakeWord: 'hey_jarvis',
    threshold: 0.5,      // Adjust for sensitivity (lower = more sensitive)
    vadThreshold: 0.2,   // Voice activity threshold
    debug: process.argv.includes('--debug')
});

// Handle detection events
engine.on('loaded', () => {
    console.log('🎤 Listening for "Hey Jarvis"...\n');
});

engine.on('wakeword', ({ keyword, score, vadScore }) => {
    console.log('');
    console.log('🔊 ════════════════════════════════════════');
    console.log(`   WAKE WORD DETECTED: "${keyword}"`);
    console.log(`   Confidence: ${(score * 100).toFixed(1)}%`);
    console.log(`   Voice Activity: ${(vadScore * 100).toFixed(1)}%`);
    console.log('   ════════════════════════════════════════');
    console.log('');
});

engine.on('error', (err) => {
    console.error('❌ Engine Error:', err.message);
});

// Start microphone recording using SoX
function startMicrophone() {
    const isWindows = process.platform === 'win32';
    
    const args = isWindows ? [
        '-t', 'waveaudio', 'default',  // Windows audio input
        '--no-show-progress',
        '-r', '16000',                  // Sample rate
        '-c', '1',                       // Mono
        '-b', '16',                      // 16-bit
        '-e', 'signed-integer',
        '-t', 'raw',                     // Raw output
        '-'                              // Output to stdout
    ] : [
        '-d',                            // Default input device
        '--no-show-progress',
        '-r', '16000',
        '-c', '1',
        '-b', '16',
        '-e', 'signed-integer',
        '-t', 'raw',
        '-'
    ];
    
    const soxProcess = spawn(SOX_PATH, args, {
        stdio: ['ignore', 'pipe', 'pipe']
    });
    
    soxProcess.on('error', (err) => {
        console.error('❌ SoX Error:', err.message);
        console.error('');
        console.error('Make sure SoX is installed:');
        console.error('  Windows: choco install sox.portable');
        console.error('  macOS:   brew install sox');
        console.error('  Linux:   sudo apt-get install sox');
        process.exit(1);
    });
    
    soxProcess.stderr.on('data', (data) => {
        const msg = data.toString();
        if (msg.includes('FAIL') || msg.includes('error')) {
            console.error('SoX Error:', msg);
        }
    });
    
    soxProcess.on('close', (code) => {
        if (code !== 0 && code !== null) {
            console.log(`SoX exited with code ${code}`);
        }
    });
    
    return soxProcess;
}

// Main
async function main() {
    try {
        // Load models
        await engine.load();
        
        // Start recording
        const soxProcess = startMicrophone();
        
        // Process audio stream
        let buffer = new Float32Array(0);
        const FRAME_SIZE = 1280;
        
        soxProcess.stdout.on('data', async (chunk) => {
            // Convert buffer to Float32Array
            const samples = new Float32Array(chunk.length / 2);
            for (let i = 0; i < samples.length; i++) {
                const sample = chunk.readInt16LE(i * 2);
                samples[i] = sample / 32768.0;
            }
            
            // Accumulate in buffer
            const newBuffer = new Float32Array(buffer.length + samples.length);
            newBuffer.set(buffer);
            newBuffer.set(samples, buffer.length);
            buffer = newBuffer;
            
            // Process complete frames
            while (buffer.length >= FRAME_SIZE) {
                const frame = buffer.slice(0, FRAME_SIZE);
                buffer = buffer.slice(FRAME_SIZE);
                
                try {
                    await engine.processFrame(frame);
                } catch (error) {
                    console.error('Frame error:', error.message);
                }
            }
        });
        
        console.log('✅ Recording started!\n');
        
        // Handle Ctrl+C
        process.on('SIGINT', () => {
            console.log('\n\n👋 Goodbye!');
            soxProcess.kill();
            engine.stop();
            process.exit(0);
        });
        
        // Keep process alive
        process.stdin.resume();
        
    } catch (error) {
        console.error('❌ Failed to start:', error.message);
        process.exit(1);
    }
}

main();
