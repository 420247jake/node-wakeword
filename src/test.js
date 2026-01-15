/**
 * Node Wake Word - Test Suite
 * 
 * Basic tests to verify the engine loads and processes correctly
 */

import { WakeWordEngine } from './WakeWordEngine.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODELS_PATH = path.join(__dirname, '..', 'models');

console.log('╔═══════════════════════════════════════════╗');
console.log('║       Node Wake Word - Test Suite         ║');
console.log('╚═══════════════════════════════════════════╝');
console.log('');

async function runTests() {
    let passed = 0;
    let failed = 0;
    
    // Test 1: Check models exist
    console.log('Test 1: Checking models exist...');
    const requiredModels = [
        'melspectrogram.onnx',
        'embedding_model.onnx',
        'hey_jarvis_v0.1.onnx',
        'silero_vad.onnx'
    ];
    
    let allModelsExist = true;
    for (const model of requiredModels) {
        const modelPath = path.join(MODELS_PATH, model);
        if (fs.existsSync(modelPath)) {
            console.log(`  ✓ ${model}`);
        } else {
            console.log(`  ✗ ${model} - MISSING`);
            allModelsExist = false;
        }
    }
    
    if (allModelsExist) {
        console.log('  ✓ PASSED\n');
        passed++;
    } else {
        console.log('  ✗ FAILED - Run: npm run download-models\n');
        failed++;
        return { passed, failed };
    }
    
    // Test 2: Load engine
    console.log('Test 2: Loading WakeWordEngine...');
    const engine = new WakeWordEngine({
        wakeWord: 'hey_jarvis',
        debug: false
    });
    
    try {
        await engine.load();
        console.log('  ✓ Engine loaded successfully');
        console.log('  ✓ PASSED\n');
        passed++;
    } catch (error) {
        console.log(`  ✗ Failed to load: ${error.message}`);
        console.log('  ✗ FAILED\n');
        failed++;
        return { passed, failed };
    }
    
    // Test 3: Process silent frame
    console.log('Test 3: Processing silent audio frame...');
    try {
        const silentFrame = new Float32Array(1280).fill(0);
        const result = await engine.processFrame(silentFrame);
        console.log('  ✓ Frame processed without error');
        console.log('  ✓ PASSED\n');
        passed++;
    } catch (error) {
        console.log(`  ✗ Frame processing failed: ${error.message}`);
        console.log('  ✗ FAILED\n');
        failed++;
    }
    
    // Test 4: Process multiple frames (warm up buffers)
    console.log('Test 4: Processing multiple frames (buffer warmup)...');
    try {
        for (let i = 0; i < 100; i++) {
            // Generate slight noise
            const frame = new Float32Array(1280);
            for (let j = 0; j < 1280; j++) {
                frame[j] = (Math.random() - 0.5) * 0.01; // Very quiet noise
            }
            await engine.processFrame(frame);
        }
        console.log('  ✓ 100 frames processed');
        console.log(`  ✓ Mel buffer: ${engine.melBuffer.length} frames`);
        console.log(`  ✓ Embedding buffer: ${engine.embeddingBuffer.length} embeddings`);
        console.log('  ✓ PASSED\n');
        passed++;
    } catch (error) {
        console.log(`  ✗ Multi-frame processing failed: ${error.message}`);
        console.log('  ✗ FAILED\n');
        failed++;
    }
    
    // Test 5: Reset engine
    console.log('Test 5: Resetting engine...');
    try {
        engine.reset();
        if (engine.melBuffer.length === 0 && engine.embeddingBuffer.length === 0) {
            console.log('  ✓ Buffers cleared');
            console.log('  ✓ PASSED\n');
            passed++;
        } else {
            console.log('  ✗ Buffers not cleared');
            console.log('  ✗ FAILED\n');
            failed++;
        }
    } catch (error) {
        console.log(`  ✗ Reset failed: ${error.message}`);
        console.log('  ✗ FAILED\n');
        failed++;
    }
    
    return { passed, failed };
}

// Run tests
runTests().then(({ passed, failed }) => {
    console.log('═══════════════════════════════════════════');
    console.log(`Results: ${passed} passed, ${failed} failed`);
    console.log('');
    
    if (failed === 0) {
        console.log('✅ All tests passed!');
        process.exit(0);
    } else {
        console.log('❌ Some tests failed');
        process.exit(1);
    }
}).catch(error => {
    console.error('Test runner error:', error);
    process.exit(1);
});
