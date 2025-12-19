/**
 * Enhanced Audio Recorder with WAV encoding support
 * Captures microphone input and encodes to PCM16 for streaming to Deepgram
 */

export class AudioRecorder {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private audioBuffer: Float32Array[] = [];
  private onAudioData: ((data: Uint8Array) => void) | null = null;
  private isRecording = false;

  /**
   * Start recording audio from microphone
   */
  async start(onAudioData: (data: Uint8Array) => void): Promise<void> {
    try {
      // Request microphone access
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });

      this.audioContext = new AudioContext({ sampleRate: 16000 });
      this.onAudioData = onAudioData;
      this.isRecording = true;

      const source = this.audioContext.createMediaStreamSource(
        this.mediaStream
      );

      // Create script processor for audio chunks
      this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);

      this.processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        this.audioBuffer.push(new Float32Array(input));

        // Send audio data immediately in PCM16 format for streaming
        const pcm16 = this.encodePCM16(input);
        this.onAudioData?.(pcm16);
      };

      source.connect(this.processor);
      this.processor.connect(this.audioContext.destination);
    } catch (error) {
      console.error("Microphone access denied or failed:", error);
      throw error;
    }
  }

  /**
   * Convert Float32 audio data to PCM16 (16-bit PCM)
   * This is the format Deepgram expects
   */
  private encodePCM16(float32Array: Float32Array): Uint8Array {
    const pcm16 = new Int16Array(float32Array.length);

    for (let i = 0; i < float32Array.length; i++) {
      // Clamp value between -1 and 1
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      // Convert to 16-bit integer
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }

    return new Uint8Array(pcm16.buffer);
  }

  /**
   * Stop recording and clean up resources
   */
  stop(): void {
    this.isRecording = false;
    this.processor?.disconnect();
    this.audioContext?.close();

    this.mediaStream?.getTracks().forEach((track) => track.stop());

    this.processor = null;
    this.audioContext = null;
    this.mediaStream = null;
    this.audioBuffer = [];
  }

  /**
   * Get the current recording state
   */
  getIsRecording(): boolean {
    return this.isRecording;
  }

  /**
   * Get all audio data collected so far as WAV file
   */
  getWAVData(): Uint8Array {
    const sampleRate = 16000;
    const numChannels = 1;
    const bitDepth = 16;

    // Flatten all buffers
    const totalLength = this.audioBuffer.reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    const audioData = new Float32Array(totalLength);
    let offset = 0;

    for (const chunk of this.audioBuffer) {
      audioData.set(chunk, offset);
      offset += chunk.length;
    }

    // Create WAV file header and encode audio
    return this.createWAVFile(
      audioData,
      sampleRate,
      numChannels,
      bitDepth
    );
  }

  /**
   * Create a WAV file from audio data
   */
  private createWAVFile(
    audioData: Float32Array,
    sampleRate: number,
    numChannels: number,
    bitDepth: number
  ): Uint8Array {
    const bytesPerSample = bitDepth / 8;
    const subChunkSize = audioData.length * bytesPerSample;

    const buffer = new Uint8Array(44 + subChunkSize);
    const view = new DataView(buffer.buffer);

    // Helper function to write strings
    const writeString = (offset: number, string: string) => {
      for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    };

    // WAV header
    writeString(0, "RIFF");
    view.setUint32(4, 36 + subChunkSize, true); // File size - 8
    writeString(8, "WAVE");

    // fmt subchunk
    writeString(12, "fmt ");
    view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
    view.setUint16(20, 1, true); // Audio format (1 for PCM)
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * bytesPerSample, true); // Byte rate
    view.setUint16(32, numChannels * bytesPerSample, true); // Block align
    view.setUint16(34, bitDepth, true);

    // data subchunk
    writeString(36, "data");
    view.setUint32(40, subChunkSize, true);

    // Convert float32 to PCM16 and write
    const offset = 44;
    for (let i = 0; i < audioData.length; i++) {
      const s = Math.max(-1, Math.min(1, audioData[i]));
      const pcm16 = s < 0 ? s * 0x8000 : s * 0x7fff;
      view.setInt16(offset + i * 2, pcm16, true);
    }

    return buffer;
  }
}
