/**
 * Deepgram transcription service
 * Handles real-time speech-to-text transcription via Deepgram REST API
 */

export interface TranscriptionResult {
  text: string;
  isFinal: boolean;
  confidence?: number;
}

export class DeepgramService {
  private apiKey: string;
  private audioChunks: Uint8Array[] = [];
  private isConnected = false;
  private isRecording = false;
  private finalizedText = "";
  private lastFullTranscript = "";
  private onTranscription: ((result: TranscriptionResult) => void) | null = null;
  private onError: ((error: Error) => void) | null = null;

  constructor(apiKey: string) {
    this.apiKey = apiKey.trim();
  }

  /**
   * Connect to Deepgram (initialize)
   */
  async connect(
    onTranscription: (result: TranscriptionResult) => void,
    onError: (error: Error) => void,
    onConnectionOpen?: () => void
  ): Promise<void> {
    if (this.isConnected) {
      return;
    }

    // Validate API key before connecting
    if (!this.apiKey || this.apiKey.length < 20) {
      const error = new Error("API key is too short or invalid. Get one from console.deepgram.com");
      onError(error);
      throw error;
    }

    this.onTranscription = onTranscription;
    this.onError = onError;
    this.audioChunks = [];
    this.finalizedText = "";
    this.lastFullTranscript = "";
    this.isRecording = true;

    try {
      // Test the API key by making a simple request
      const response = await fetch("https://api.deepgram.com/v1/status", {
        headers: {
          Authorization: `Token ${this.apiKey}`,
        },
      });

      if (!response.ok) {
        throw new Error("Invalid API key or authentication failed");
      }

      console.log("✅ Connected to Deepgram!");
      this.isConnected = true;
      onConnectionOpen?.();
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      console.error("❌ Connection error:", err.message);
      this.onError?.(err);
      throw err;
    }
  }

  /**
   * Send audio data to Deepgram
   */
  sendAudio(audioData: Uint8Array | ArrayBuffer): void {
    if (!this.isConnected || !this.isRecording) {
      console.warn("Service is not connected or recording");
      return;
    }

    // Store audio chunks
    const audioArray = audioData instanceof ArrayBuffer ? new Uint8Array(audioData) : audioData;
    this.audioChunks.push(audioArray);

    // Transcribe after every few chunks to get real-time feedback
    if (this.audioChunks.length % 4 === 0) {
      this.transcribeAudio();
    }
  }

  /**
   * Transcribe accumulated audio
   */
  private async transcribeAudio(): Promise<void> {
    if (this.audioChunks.length === 0) return;

    try {
      // Combine all audio chunks
      const totalLength = this.audioChunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const combinedAudio = new Uint8Array(totalLength);
      let offset = 0;
      for (const chunk of this.audioChunks) {
        combinedAudio.set(chunk, offset);
        offset += chunk.length;
      }

      console.log("Sending audio for transcription:", combinedAudio.length, "bytes");

      // Send to Deepgram REST API
      const response = await fetch(
        "https://api.deepgram.com/v1/listen?encoding=linear16&sample_rate=16000&model=nova-2&punctuate=true",
        {
          method: "POST",
          headers: {
            Authorization: `Token ${this.apiKey}`,
            "Content-Type": "application/octet-stream",
          },
          body: combinedAudio.buffer,
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      this.handleMessage(JSON.stringify(result));

      // Keep all chunks to maintain full audio context
      // This ensures we transcribe the entire audio, not just recent chunks
    } catch (error) {
      console.error("Transcription error:", error);
      const err = error instanceof Error ? error : new Error(String(error));
      this.onError?.(err);
    }
  }

  /**
   * Handle incoming transcription messages
   */
  private handleMessage(data: string | ArrayBuffer): void {
    try {
      let message: any;
      if (typeof data === "string") {
        message = JSON.parse(data);
      } else {
        // Binary data from Deepgram response
        const decoder = new TextDecoder();
        message = JSON.parse(decoder.decode(data));
      }

      // Handle Deepgram REST API response
      if (message.results?.channels?.[0]) {
        const channel = message.results.channels[0];
        const alternatives = channel.alternatives || [];
        
        if (alternatives.length > 0) {
          const transcript = alternatives[0];
          if (transcript.transcript) {
            const fullText = transcript.transcript.trim();
            
            // Send the full text from this transcription event
            const result: TranscriptionResult = {
              text: fullText,
              isFinal: true,
              confidence: transcript.confidence,
            };
            console.log("Transcription Result (REST):", result);
            this.onTranscription?.(result);
          }
        }
      } else if (message.type === "Results") {
        // Handle WebSocket-style response
        const transcript = message.channel?.alternatives?.[0];
        if (transcript?.transcript) {
          const fullText = transcript.transcript.trim();
          
          if (message.is_final === true) {
            if (fullText && fullText !== this.lastFullTranscript) {
              this.finalizedText = this.finalizedText ? 
                this.finalizedText + " " + fullText : fullText;
              this.lastFullTranscript = fullText;
            }
          }
          
          const result: TranscriptionResult = {
            text: this.finalizedText || fullText,
            isFinal: message.is_final === true,
            confidence: transcript.confidence,
          };
          console.log("Transcription Result (WebSocket):", result);
          this.onTranscription?.(result);
          this.lastFullTranscript = fullText;
        }
      } else if (message.type === "Error") {
        const error = new Error(`Deepgram error: ${message.error}`);
        this.onError?.(error);
      }
    } catch (error) {
      console.error("Error parsing Deepgram message:", error);
    }
  }

  /**
   * Close the connection and send final audio
   */
  async finalize(): Promise<void> {
    this.isRecording = false;
    // Send final audio for transcription
    if (this.audioChunks.length > 0) {
      await this.transcribeAudio();
    }
  }

  /**
   * Disconnect from Deepgram
   */
  disconnect(): void {
    this.isRecording = false;
    this.isConnected = false;
    this.audioChunks = [];
    this.finalizedText = "";
    this.lastFullTranscript = "";
  }

  /**
   * Check if connected
   */
  getIsConnected(): boolean {
    return this.isConnected;
  }
}
