/**
 * Node.js Wake Word Engine
 * Port of openWakeWord for Node.js - 100% local, no API keys
 * 
 * Architecture:
 * 1. Melspectrogram Model - converts 80ms audio to mel spectrogram [1, 1, 5, 32]
 * 2. Embedding Model - extracts speech features from 76 mel frames [1, 76, 32, 1]
 * 3. Wake Word Model - detects specific phrases from 16 embeddings
 * 4. VAD (Silero) - voice activity detection
 */

import * as ort from 'onnxruntime-node';
import { EventEmitter } from 'events';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class WakeWordEngine extends EventEmitter {
    constructor(options = {}) {
        super();
        
        this.options = {
            modelsPath: options.modelsPath || path.join(__dirname, '..', 'models'),
            wakeWord: options.wakeWord || 'hey_jarvis',
            threshold: options.threshold ?? 0.5,
            vadThreshold: options.vadThreshold ?? 0.3, // Lowered for better detection
            sampleRate: 16000,
            frameSize: 1280, // 80ms at 16kHz
            debug: options.debug ?? false,
            ...options
        };
        
        // Model sessions
        this.melSession = null;
        this.embeddingSession = null;
        this.wakeWordSession = null;
        this.vadSession = null;
        
        // Buffers for the pipeline
        this.melBuffer = []; // Stores mel spectrogram frames [time, 32]
        this.embeddingBuffer = []; // Stores embeddings for wake word detection
        this.vadState = { h: null, c: null }; // Silero VAD state
        
        // State
        this.isLoaded = false;
        this.isListening = false;
        this.frameCount = 0;
        
        // Constants from openWakeWord (verified from model inspection)
        this.MEL_BINS = 32; // Mel frequency bins
        this.MEL_FRAMES_PER_CHUNK = 5; // Each 80ms chunk produces 5 mel frames
        this.MEL_FRAMES_REQUIRED = 76; // Frames needed for embedding
        this.EMBEDDINGS_REQUIRED = 16; // Embeddings needed for wake word
        this.EMBEDDING_SIZE = null; // Will be determined at runtime
    }
    
    /**
     * Load all ONNX models
     */
    async load() {
        if (this.isLoaded) return;
        
        try {
            const modelPaths = {
                mel: path.join(this.options.modelsPath, 'melspectrogram.onnx'),
                embedding: path.join(this.options.modelsPath, 'embedding_model.onnx'),
                wakeWord: path.join(this.options.modelsPath, `${this.options.wakeWord}_v0.1.onnx`),
                vad: path.join(this.options.modelsPath, 'silero_vad.onnx')
            };
            
            // Verify all models exist
            for (const [name, modelPath] of Object.entries(modelPaths)) {
                if (!fs.existsSync(modelPath)) {
                    throw new Error(`Model not found: ${modelPath}\nRun 'npm run download-models' first.`);
                }
            }
            
            this.log(`Loading models from ${this.options.modelsPath}...`);
            
            // Load models
            this.melSession = await ort.InferenceSession.create(modelPaths.mel);
            this.log('  ✓ Melspectrogram model loaded');
            
            this.embeddingSession = await ort.InferenceSession.create(modelPaths.embedding);
            this.log('  ✓ Embedding model loaded');
            
            this.wakeWordSession = await ort.InferenceSession.create(modelPaths.wakeWord);
            this.log(`  ✓ Wake word model loaded (${this.options.wakeWord})`);
            
            this.vadSession = await ort.InferenceSession.create(modelPaths.vad);
            this.log('  ✓ VAD model loaded');
            
            // Initialize VAD state
            this.initVadState();
            
            this.isLoaded = true;
            this.emit('loaded');
            this.log('All models loaded successfully!');
            
        } catch (error) {
            this.emit('error', error);
            throw error;
        }
    }
    
    /**
     * Initialize Silero VAD hidden state
     */
    initVadState() {
        // Silero VAD uses LSTM with hidden state
        const zeros = new Float32Array(2 * 64).fill(0);
        this.vadState = {
            h: new ort.Tensor('float32', zeros, [2, 1, 64]),
            c: new ort.Tensor('float32', zeros, [2, 1, 64])
        };
    }
    
    /**
     * Process a single audio frame (1280 samples = 80ms at 16kHz)
     */
    async processFrame(audioData) {
        if (!this.isLoaded) {
            throw new Error('Models not loaded. Call load() first.');
        }
        
        // Ensure correct frame size
        if (audioData.length !== this.options.frameSize) {
            throw new Error(`Expected ${this.options.frameSize} samples, got ${audioData.length}`);
        }
        
        // Convert to Float32Array if needed
        const samples = audioData instanceof Float32Array ? audioData : new Float32Array(audioData);
        
        this.frameCount++;
        
        // Stage 1: Audio -> Melspectrogram (produces 5 mel frames per chunk)
        const melFrames = await this.computeMelspectrogram(samples);
        
        // Add new mel frames to buffer
        for (const frame of melFrames) {
            this.melBuffer.push(frame);
        }
        
        // Stage 2: Melspectrogram -> Embeddings (when buffer has enough frames)
        // Each embedding uses 76 mel frames, then we slide by 8
        let lastResult = null;
        
        while (this.melBuffer.length >= this.MEL_FRAMES_REQUIRED) {
            const embedding = await this.computeEmbedding();
            this.embeddingBuffer.push(embedding);
            
            // Slide mel window by 8 frames (as per openWakeWord)
            this.melBuffer.splice(0, 8);
            
            // Stage 3: Check wake word score immediately after each new embedding
            // This ensures we check continuously as audio streams in
            if (this.embeddingBuffer.length >= this.EMBEDDINGS_REQUIRED) {
                // Use the 16 most recent embeddings
                const recentEmbeddings = this.embeddingBuffer.slice(-this.EMBEDDINGS_REQUIRED);
                const score = await this.computeWakeWordScoreFrom(recentEmbeddings);
                
                // Check VAD to confirm human speech
                const vadScore = await this.computeVAD(samples);
                
                // Debug output periodically
                if (this.options.debug && this.frameCount % 50 === 0) {
                    console.log(`[DEBUG] Frame ${this.frameCount}: WW=${score.toFixed(3)} VAD=${vadScore.toFixed(3)} embBuf=${this.embeddingBuffer.length}`);
                }
                
                // Emit detection if above threshold
                if (score >= this.options.threshold && vadScore >= this.options.vadThreshold) {
                    this.emit('wakeword', {
                        keyword: this.options.wakeWord,
                        score: score,
                        vadScore: vadScore,
                        timestamp: Date.now()
                    });
                }
                
                lastResult = { wakeWordScore: score, vadScore };
                
                // Keep embedding buffer from growing too large (keep last ~20)
                if (this.embeddingBuffer.length > 20) {
                    this.embeddingBuffer.shift();
                }
            }
        }
        
        return lastResult;
    }
    
    /**
     * Stage 1: Compute melspectrogram from audio frame
     * Input: 1280 samples (80ms)
     * Output: 5 mel frames, each with 32 bins
     */
    async computeMelspectrogram(samples) {
        const inputTensor = new ort.Tensor('float32', samples, [1, samples.length]);
        
        const results = await this.melSession.run({ input: inputTensor });
        // CRITICAL: ONNX Runtime reuses memory buffers - we must copy the data!
        const melOutput = new Float32Array(results.output.data); // Make a COPY, not a reference
        const dims = results.output.dims; // [1, 1, 5, 32]
        
        const numFrames = dims[2]; // 5
        const melBins = dims[3]; // 32
        
        // Extract and transform each frame
        // CRITICAL: Apply transformation (value / 10.0) + 2.0
        const frames = [];
        for (let f = 0; f < numFrames; f++) {
            const frame = new Float32Array(melBins);
            for (let b = 0; b < melBins; b++) {
                const value = melOutput[f * melBins + b];
                frame[b] = (value / 10.0) + 2.0;
            }
            frames.push(frame);
        }
        
        return frames;
    }
    
    /**
     * Stage 2: Compute embeddings from mel buffer
     * Input: 76 mel frames [76, 32]
     * Output: Embedding vector
     */
    async computeEmbedding() {
        // Take the first 76 mel frames
        const melWindow = this.melBuffer.slice(0, this.MEL_FRAMES_REQUIRED);
        
        // Flatten to [76 * 32] then reshape to [1, 76, 32, 1]
        const flatMel = new Float32Array(this.MEL_FRAMES_REQUIRED * this.MEL_BINS);
        
        for (let i = 0; i < this.MEL_FRAMES_REQUIRED; i++) {
            const frame = melWindow[i];
            for (let j = 0; j < this.MEL_BINS; j++) {
                flatMel[i * this.MEL_BINS + j] = frame ? frame[j] : 0;
            }
        }
        
        // Embedding model expects [batch, time, mel_bins, channels] = [1, 76, 32, 1]
        const inputTensor = new ort.Tensor('float32', flatMel, [1, this.MEL_FRAMES_REQUIRED, this.MEL_BINS, 1]);
        
        const results = await this.embeddingSession.run({ 'input_1': inputTensor });
        // CRITICAL: Copy the data - ONNX Runtime reuses memory buffers!
        const embData = new Float32Array(results['conv2d_19'].data);
        
        // Store embedding size for wake word model
        if (!this.EMBEDDING_SIZE) {
            this.EMBEDDING_SIZE = embData.length;
            this.log(`  Embedding size: ${this.EMBEDDING_SIZE}`);
        }
        
        return Array.from(embData);
    }
    
    /**
     * Stage 3: Compute wake word score from embeddings
     * Input: Array of 16 embeddings
     * Output: Score between 0-1
     */
    async computeWakeWordScoreFrom(embeddings) {
        const embSize = this.EMBEDDING_SIZE || embeddings[0].length;
        
        // Flatten embeddings: [16, embSize]
        const flatEmbeddings = new Float32Array(this.EMBEDDINGS_REQUIRED * embSize);
        
        for (let i = 0; i < this.EMBEDDINGS_REQUIRED; i++) {
            const emb = embeddings[i] || new Array(embSize).fill(0);
            for (let j = 0; j < embSize; j++) {
                flatEmbeddings[i * embSize + j] = emb[j] || 0;
            }
        }
        
        // Wake word model expects [batch, time_steps, features] = [1, 16, embSize]
        const inputTensor = new ort.Tensor('float32', flatEmbeddings, [1, this.EMBEDDINGS_REQUIRED, embSize]);
        
        const results = await this.wakeWordSession.run({ 'x.1': inputTensor });
        const score = results['53'].data[0];
        
        // Apply sigmoid if score is in logit form (large positive/negative values)
        if (Math.abs(score) > 10) {
            return 1 / (1 + Math.exp(-score));
        }
        
        return Math.max(0, Math.min(1, score)); // Clamp to [0, 1]
    }
    
    /**
     * Legacy method for backward compatibility
     */
    async computeWakeWordScore() {
        const recentEmbeddings = this.embeddingBuffer.slice(-this.EMBEDDINGS_REQUIRED);
        return this.computeWakeWordScoreFrom(recentEmbeddings);
    }
    
    /**
     * Voice Activity Detection using Silero VAD
     */
    async computeVAD(samples) {
        const inputTensor = new ort.Tensor('float32', samples, [1, samples.length]);
        const srTensor = new ort.Tensor('int64', BigInt64Array.from([BigInt(this.options.sampleRate)]), []);
        
        const results = await this.vadSession.run({
            input: inputTensor,
            sr: srTensor,
            h: this.vadState.h,
            c: this.vadState.c
        });
        
        // Update state for next call
        this.vadState.h = results.hn;
        this.vadState.c = results.cn;
        
        return results.output.data[0];
    }
    
    /**
     * Process continuous audio stream
     */
    processStream(audioStream) {
        this.isListening = true;
        let buffer = new Float32Array(0);
        
        audioStream.on('data', async (chunk) => {
            if (!this.isListening) return;
            
            // Convert buffer to Float32Array
            const samples = this.bufferToFloat32(chunk);
            
            // Accumulate in buffer
            const newBuffer = new Float32Array(buffer.length + samples.length);
            newBuffer.set(buffer);
            newBuffer.set(samples, buffer.length);
            buffer = newBuffer;
            
            // Process complete frames
            while (buffer.length >= this.options.frameSize) {
                const frame = buffer.slice(0, this.options.frameSize);
                buffer = buffer.slice(this.options.frameSize);
                
                try {
                    await this.processFrame(frame);
                } catch (error) {
                    this.emit('error', error);
                }
            }
        });
        
        audioStream.on('end', () => {
            this.isListening = false;
            this.emit('end');
        });
        
        audioStream.on('error', (err) => {
            this.emit('error', err);
        });
    }
    
    /**
     * Convert PCM buffer to Float32Array normalized to [-1, 1]
     */
    bufferToFloat32(buffer) {
        const samples = new Float32Array(buffer.length / 2);
        for (let i = 0; i < samples.length; i++) {
            // 16-bit signed PCM
            const sample = buffer.readInt16LE(i * 2);
            samples[i] = sample / 32768.0;
        }
        return samples;
    }
    
    /**
     * Stop listening
     */
    stop() {
        this.isListening = false;
        this.emit('stopped');
    }
    
    /**
     * Reset buffers
     */
    reset() {
        this.melBuffer = [];
        this.embeddingBuffer = [];
        this.frameCount = 0;
        this.initVadState();
    }
    
    /**
     * Debug logger
     */
    log(...args) {
        if (this.options.debug) {
            console.log('[WakeWord]', ...args);
        }
    }
}

export default WakeWordEngine;
