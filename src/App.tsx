import { useRef, useState, useEffect } from "react";
import { AudioRecorder } from "./services/audioRecorder";
import { DeepgramService, type TranscriptionResult } from "./services/deepgramService";
import "./App.css";

function App() {
  const recorderRef = useRef<AudioRecorder | null>(null);
  const deepgramRef = useRef<DeepgramService | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [transcription, setTranscription] = useState<string>("");
  const [interimTranscription, setInterimTranscription] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [apiKey, setApiKey] = useState<string>(
    localStorage.getItem("deepgramApiKey") || ""
  );
  const [showApiKeyInput, setShowApiKeyInput] = useState<boolean>(
    !localStorage.getItem("deepgramApiKey")
  );
  const [history, setHistory] = useState<string[]>([]);
  const [theme, setTheme] = useState<"light" | "dark">(
    () => (localStorage.getItem("theme") as "light" | "dark") || "dark"
  );

  // Initialize Deepgram service when API key changes
  useEffect(() => {
    if (apiKey) {
      deepgramRef.current = new DeepgramService(apiKey);
      localStorage.setItem("deepgramApiKey", apiKey);
      setShowApiKeyInput(false);
    }
  }, [apiKey]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleSaveApiKey = () => {
    if (apiKey.trim()) {
      setShowApiKeyInput(false);
    } else {
      setError("API key cannot be empty");
    }
  };

  const startRecording = async () => {
    setError("");
    setTranscription("");
    setInterimTranscription("");

    if (!apiKey) {
      setError("Please provide a Deepgram API key");
      setShowApiKeyInput(true);
      return;
    }

    try {
      setIsConnecting(true);

      // Initialize recorder
      recorderRef.current = new AudioRecorder();

      // Initialize Deepgram connection
      deepgramRef.current = new DeepgramService(apiKey);

      await deepgramRef.current.connect(
        (result: TranscriptionResult) => {
          if (result.isFinal) {
            setTranscription((prev) => (prev ? prev + " " + result.text : result.text));
            setInterimTranscription("");
          } else {
            setInterimTranscription(result.text);
          }
        },
        (error: Error) => {
          const msg = error.message;
          console.error("Connection error:", msg);
          
          // Provide specific helpful messages
          if (msg.includes("too short")) {
            setError("Invalid API key. Make sure you copied the entire secret from Deepgram Console.");
            setShowApiKeyInput(true);
          } else if (msg.includes("WebSocket error")) {
            setError("Connection failed. Check: 1) API key is correct, 2) Internet connection, 3) Key hasn't been revoked");
            setShowApiKeyInput(true);
          } else if (msg.includes("401") || msg.includes("unauthorized")) {
            setError("Unauthorized - API key is invalid or expired. Get a new one from console.deepgram.com");
            setShowApiKeyInput(true);
          } else {
            setError(msg || "Connection failed. Please check your API key and try again.");
            setShowApiKeyInput(true);
          }
          console.error("Deepgram error:", error);
        },
        () => {
          setIsConnecting(false);
        }
      );

      // Start recording
      await recorderRef.current.start((pcm16Data: Uint8Array) => {
        deepgramRef.current?.sendAudio(pcm16Data);
      });

      setIsRecording(true);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      setError(errorMsg);
      setIsConnecting(false);
      console.error("Recording error:", err);
    }
  };

  const stopRecording = async () => {
    try {
      // Stop recorder
      recorderRef.current?.stop();
      recorderRef.current = null;

      // Finalize Deepgram connection
      await deepgramRef.current?.finalize();
      deepgramRef.current?.disconnect();

      // Save transcription to history
      const finalText = transcription || interimTranscription;
      if (finalText) {
        setHistory((prev) => [...prev, finalText]);
        setTranscription(finalText);
      }
      setInterimTranscription("");

      setIsRecording(false);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      setError(errorMsg);
      console.error("Stop recording error:", err);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setError(""); // Clear error to show success feedback
  };

  const clearHistory = () => {
    setHistory([]);
  };

  return (
    <div className="app">
      <div className="container">
        <div className="top-bar">
          <div className="brand">
            <div className="logo-mark">WF</div>
            <div>
              <h1>Wispr Flow</h1>
              <p className="subtitle">Voice-to-Text Transcription</p>
            </div>
          </div>
          <div className="top-actions">
            <div className="pill" title={apiKey ? "API key saved" : "API key required"}>
              {apiKey ? "API key saved" : "API key needed"}
            </div>
            <button
              onClick={toggleTheme}
              className="theme-toggle"
              aria-label="Toggle light or dark mode"
            >
              {theme === "dark" ? "🌞 Light" : "🌙 Dark"}
            </button>
          </div>
        </div>

        <header className="header">
          <h1>Capture ideas with your voice</h1>
          <p className="subtitle">Press to record, speak, then copy or revisit your transcripts.</p>
          <div className="tips-grid">
            <div className="tip-card">🎤 Tip: Hold the mic close and speak clearly for best accuracy.</div>
            <div className="tip-card">🔑 Your Deepgram key is stored locally in the browser.</div>
            <div className="tip-card">📋 Copy final or interim text with a single click.</div>
          </div>
        </header>

        {showApiKeyInput && (
          <div className="api-key-section">
            <h2>Setup Deepgram API Key</h2>
            <p>
              Get your free API key from{" "}
              <a href="https://console.deepgram.com" target="_blank" rel="noopener noreferrer">
                Deepgram Console
              </a>
            </p>
            <div className="input-group">
              <input
                type="password"
                placeholder="Enter your Deepgram API key"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && handleSaveApiKey()}
                className="api-input"
              />
              <button onClick={handleSaveApiKey} className="btn btn-primary">
                Save API Key
              </button>
            </div>
          </div>
        )}

        {error && <div className="error-message">{error}</div>}

        <div className="status-row">
          <div className="pill">{isRecording ? "Recording live" : "Idle"}</div>
          {isConnecting && <div className="pill">Connecting to Deepgram…</div>}
          {transcription && <div className="pill">Transcript ready</div>}
        </div>

        <div className="main-content">
          <div className="recording-section">
            <div className={`record-button-container ${isRecording ? "recording" : ""}`}>
              {!isRecording ? (
                <button
                  onClick={startRecording}
                  disabled={isConnecting || !apiKey}
                  className="record-button"
                >
                  <div className="record-face">
                    <span className="record-icon">{isConnecting ? "⏳" : "🎙️"}</span>
                    <div className="record-text">
                      <span className="record-title">
                        {isConnecting ? "Connecting" : "Push to Talk"}
                      </span>
                      <span className="record-sub">
                        {isConnecting ? "Starting stream" : "Tap to start"}
                      </span>
                    </div>
                  </div>
                </button>
              ) : (
                <button onClick={stopRecording} className="record-button recording-active">
                  <div className="record-face">
                    <span className="record-icon">⏹️</span>
                    <div className="record-text">
                      <span className="record-title">Stop</span>
                      <span className="record-sub">Save transcript</span>
                    </div>
                  </div>
                </button>
              )}
            </div>

            {isRecording && (
              <div className="recording-indicator">
                <div className="pulse"></div>
                <span>Recording...</span>
              </div>
            )}
          </div>

          {(transcription || interimTranscription) && (
            <div className="transcription-display">
              <h2>Transcription</h2>
              <div className="text-box">
                <p className="final-text">{transcription}</p>
                {interimTranscription && (
                  <p className="interim-text">{interimTranscription}</p>
                )}
              </div>
              <button
                onClick={() => copyToClipboard(transcription || interimTranscription)}
                className="btn btn-secondary"
              >
                📋 Copy to Clipboard
              </button>
            </div>
          )}

          <div className="history-section">
            <div className="history-header">
              <h2>History</h2>
              <button onClick={clearHistory} className="btn btn-danger">
                Clear
              </button>
            </div>
            {history.length === 0 ? (
              <div className="empty-state">No transcripts yet. Record something and it will appear here.</div>
            ) : (
              <div className="history-list">
                {history.map((item, index) => (
                  <div key={index} className="history-item">
                    <p>{item}</p>
                    <button
                      onClick={() => copyToClipboard(item)}
                      className="copy-btn"
                      title="Copy to clipboard"
                    >
                      📋
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {apiKey && (
          <button
            onClick={() => {
              setShowApiKeyInput(true);
              setApiKey("");
              localStorage.removeItem("deepgramApiKey");
            }}
            className="btn btn-link"
          >
            Change API Key
          </button>
        )}
      </div>
    </div>
  );
}

export default App;
