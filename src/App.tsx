import { useRef, useState, useEffect } from "react";
import { AudioRecorder } from "./services/audioRecorder";
import { DeepgramService, type TranscriptionResult } from "./services/deepgramService";
import "./App.css";

function App() {
  const recorderRef = useRef<AudioRecorder | null>(null);
  const deepgramRef = useRef<DeepgramService | null>(null);
  const lastTranscriptRef = useRef<string>("");

  const [isRecording, setIsRecording] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [sessionTranscription, setSessionTranscription] = useState<string>("");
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
    setSessionTranscription("");
    setInterimTranscription("");
    lastTranscriptRef.current = "";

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
          // Accumulate transcription text intelligently
          if (result.text) {
            const currentText = result.text.trim();
            const lastText = lastTranscriptRef.current;
            
            setSessionTranscription((prev) => {
              let updated = prev;
              
              // If this is the first transcription, just set it
              if (!lastText) {
                updated = currentText;
              }
              // If new text is identical to last, skip it (no change)
              else if (currentText === lastText) {
                updated = prev;
              }
              // If new text starts with last text, extract and add only the new part
              else if (currentText.startsWith(lastText)) {
                const newPart = currentText.slice(lastText.length).trim();
                if (newPart) {
                  updated = prev ? prev + " " + newPart : prev;
                }
              }
              // If the text is completely different or refined, use it
              else {
                updated = currentText;
              }
              
              // Update the ref to track what we last processed
              lastTranscriptRef.current = currentText;
              return updated;
            });
          }
          
          // Only show interim updates if not final
          if (!result.isFinal && result.text) {
            setInterimTranscription(result.text);
          } else {
            setInterimTranscription("");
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
      setIsDisconnecting(true);
      
      // Stop recorder
      recorderRef.current?.stop();
      recorderRef.current = null;

      // Finalize Deepgram connection
      await deepgramRef.current?.finalize();
      deepgramRef.current?.disconnect();

      // Save complete session transcription to history
      const finalText = sessionTranscription || interimTranscription;
      if (finalText) {
        setHistory((prev) => [...prev, finalText]);
      }
      setInterimTranscription("");

      setIsRecording(false);
      setIsDisconnecting(false);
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
      <div className="sidebar">
        <div className="brand">
          <div className="logo-mark">WF</div>
          <h1>Wispr Flow</h1>
          <p className="subtitle">Voice-to-Text</p>
        </div>

        <button
          onClick={toggleTheme}
          className="theme-toggle"
          aria-label="Toggle light or dark mode"
        >
          {theme === "dark" ? "🌞 Light Mode" : "🌙 Dark Mode"}
        </button>

        {showApiKeyInput && (
          <div className="api-key-section">
            <h2>API Key Setup</h2>
            <p>
              Get your free key from{" "}
              <a href="https://console.deepgram.com" target="_blank" rel="noopener noreferrer">
                Deepgram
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
                Save
              </button>
            </div>
          </div>
        )}

        <div className="status-row">
          <div className="pill">{isRecording ? "🔴 Recording" : "⚪ Idle"}</div>
          {isConnecting && <div className="pill">⏳ Connecting</div>}
          {isDisconnecting && <div className="pill">🔌 Disconnecting</div>}
        </div>

        <div className="history-section">
          <div className="history-header">
            <h2>History</h2>
            {history.length > 0 && (
              <button onClick={clearHistory} className="btn btn-danger" style={{ fontSize: '0.75rem', padding: '6px 12px' }}>
                Clear
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <div className="empty-state">No recordings yet</div>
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

      <div className="main-panel">
        <header className="header">
          <h1>Voice Transcription</h1>
          <p className="subtitle">
            Press the record button and speak clearly. Your transcript will appear instantly.
          </p>
        </header>

        {error && <div className="error-message">{error}</div>}

        <div className="main-content">
          <div className="recording-section">
            <div className="record-button-container">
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
                        {isConnecting ? "Connecting" : "Record"}
                      </span>
                      <span className="record-sub">
                        {isConnecting ? "Please wait..." : "Click to start"}
                      </span>
                    </div>
                  </div>
                </button>
              ) : (
                <button onClick={stopRecording} disabled={isDisconnecting} className="record-button recording-active">
                  <div className="record-face">
                    <span className="record-icon">{isDisconnecting ? "🔌" : "⏹️"}</span>
                    <div className="record-text">
                      <span className="record-title">{isDisconnecting ? "Stopping" : "Stop"}</span>
                      <span className="record-sub">
                        {isDisconnecting ? "Disconnecting..." : "End recording"}
                      </span>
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

          {(sessionTranscription || interimTranscription) && (
            <div className="transcription-display">
              <h2>Current Transcription</h2>
              <div className="text-box">
                <p className="final-text">{sessionTranscription}</p>
                {interimTranscription && (
                  <p className="interim-text">{interimTranscription}</p>
                )}
              </div>
              <button
                onClick={() => copyToClipboard(sessionTranscription || interimTranscription)}
                className="btn btn-secondary"
              >
                📋 Copy to Clipboard
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
