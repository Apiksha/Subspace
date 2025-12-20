# Wispr Flow Clone - Voice-to-Text Desktop App

A practical, functional clone of Wispr Flow built with Tauri and Deepgram for real-time voice-to-text transcription. This desktop application demonstrates integration of speech recognition into a cross-platform application with a focus on clean architecture and user experience.

## Overview

This project showcases:

- **Real-time speech recognition** using Deepgram's live transcription API
- **Cross-platform desktop support** via Tauri framework
- **Clean separation of concerns** with dedicated audio and transcription services
- **Responsive UI** with intuitive push-to-talk interface
- **Microphone access** with proper permission handling

## Documented Decisions (Architecture, Assumptions, Limitations)

### Architectural choices

- **UI vs services split**: mic capture/encoding lives in `src/services/audioRecorder.ts`, transcription in `src/services/deepgramService.ts`, and the UI orchestration in `src/App.tsx`. This keeps the React component mostly about state + rendering.
- **HTTP chunk transcription (Deepgram REST)**: this project sends short PCM16 chunks to Deepgram’s `listen` endpoint periodically and updates the UI as results arrive. This avoids maintaining a long-lived WebSocket connection in the prototype and keeps the integration simple to reason about.
- **State kept in React**: recording/connect/disconnect flags and the current “session transcript” live in component state; service instances live in refs.
- **Theme via CSS variables**: light/dark themes are implemented with CSS custom properties in `src/index.css`, with component styling in `src/App.css`.

### Assumptions

- The runtime has microphone permissions available (browser/Tauri webview prompt).
- Audio is captured as mono and encoded as PCM16 at 16kHz for Deepgram.
- The user provides a valid Deepgram API key.

### Known limitations

- **Latency**: stopping can take a moment because the app finalizes the last audio chunk(s) before disconnecting.
- **Network/bandwidth overhead**: chunked HTTP transcription can send overlapping context for accuracy.
- **No diarization/speaker separation**.
- **No export formats** beyond clipboard/history (no file export).
- **API key storage**: stored in `localStorage` for convenience; not suitable for shared machines.

## Features

### Core Functionality

- 🎙️ **Push-to-Talk Interface** - Intuitive circular button for voice input
- 🔊 **Live Transcription** - Real-time speech recognition with interim results
- 💾 **Transcription History** - Save and access previous transcriptions
- 📋 **Copy to Clipboard** - Easy copying of transcribed text
- 🔐 **API Key Management** - Secure storage of Deepgram credentials in localStorage
- ⚠️ **Error Handling** - Graceful handling of network, permission, and API errors

### Architecture Highlights

- **AudioRecorder Service** - Handles microphone access and PCM16 audio encoding
- **DeepgramService** - Chunked HTTP transcription via Deepgram `listen` endpoint
- **React Component State Management** - Clean, functional component patterns
- **Responsive Design** - Works on desktop and tablet screens

## Technical Stack

| Component              | Technology                            |
| ---------------------- | ------------------------------------- |
| **Desktop Framework**  | Tauri 2.9.5                           |
| **Frontend**           | React 19.2.0 + TypeScript             |
| **Build Tool**         | Vite 7.2.4                            |
| **Speech Recognition** | Deepgram API (Live Transcription)     |
| **Styling**            | CSS3 (Flexbox, Gradients, Animations) |

## Prerequisites

- **Node.js** 16+ and npm
- **Rust** 1.77.2+ (for Tauri)
- **Deepgram Account** with API key (free tier available)

### Get Deepgram API Key

1. Visit [Deepgram Console](https://console.deepgram.com)
2. Sign up for a free account
3. Generate an API key in the console
4. Copy and paste it into the app when prompted

## Installation & Setup

### 1. Clone or Extract the Project

```bash
cd wispr-flow-clone
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Run Development Server

```bash
npm run tauri dev
```

This command:

- Starts the Vite dev server on `http://localhost:5173`
- Launches the Tauri desktop application
- Enables hot module reloading for faster development

### 4. Build for Production

```bash
npm run build
npm run tauri build
```

Generated binaries will be in `src-tauri/target/release/bundle/`

## Usage

### First Time Setup

1. Launch the app
2. Click the **"Setup Deepgram API Key"** section
3. Paste your Deepgram API key and click **"Save API Key"**
4. The key is saved in browser localStorage for future sessions

### Recording Voice

1. Click the large **🎙️ Push to Talk** button
2. Speak clearly into your microphone
3. The app will show real-time transcription as you speak
4. Click **⏹️ Stop** when finished
5. The transcription is saved to history and can be copied

### Managing Transcriptions

- **Copy** - Click the 📋 button next to any transcription
- **History** - View all previous transcriptions in the history panel
- **Clear** - Delete all history with the Clear button
- **Change API Key** - Use the "Change API Key" button to switch credentials

## Project Architecture

### Directory Structure

```
wispr-flow-clone/
├── src/
│   ├── App.tsx              # Main React component
│   ├── App.css              # Application styling
│   ├── index.css            # Global styles
│   ├── main.tsx             # React entry point
│   └── services/
│       ├── audioRecorder.ts # Microphone capture & PCM16 encoding
│       └── deepgramService.ts # Deepgram transcription (HTTP)
├── src-tauri/
│   ├── src/
│   │   ├── main.rs          # Tauri main process
│   │   └── lib.rs           # Tauri builder setup
│   ├── Cargo.toml           # Rust dependencies
│   └── tauri.conf.json      # Tauri configuration
├── package.json             # Node dependencies
├── tsconfig.json            # TypeScript configuration
└── vite.config.ts           # Vite configuration
```

### Key Services

#### AudioRecorder Service (`src/services/audioRecorder.ts`)

Handles microphone input and audio processing:

- Requests microphone permissions via `getUserMedia()`
- Captures audio at 16kHz sample rate (Deepgram requirement)
- Encodes Float32 audio to PCM16 format for streaming
- Implements proper cleanup on stop

**Key Methods:**

- `start(callback)` - Begin recording
- `stop()` - Stop recording and release resources
- `getIsRecording()` - Check recording state
- `getWAVData()` - Export audio as WAV file

#### DeepgramService (`src/services/deepgramService.ts`)

Manages transcription via chunked HTTP requests:

- Validates API key (basic status check)
- Buffers PCM16 audio chunks while recording
- Periodically POSTs audio to Deepgram `listen` endpoint
- Parses responses and emits transcript updates to the UI
- Implements error handling and connection state management

**Key Methods:**

- `connect(callbacks)` - Validate credentials and initialize session
- `sendAudio(data)` - Buffer audio and trigger periodic transcription
- `finalize()` - Send last buffered audio for transcription
- `disconnect()` - Clear session state

#### React Component State Management (`src/App.tsx`)

Clean functional component using hooks:

- `useState` for UI state (recording, transcription, error, API key)
- `useRef` for service instances (AudioRecorder, DeepgramService)
- `useEffect` for API key persistence
- Error boundaries and graceful fallbacks

## Implementation Details

### Audio Processing Pipeline

1. **Capture** - WebAudio API captures raw Float32 audio
2. **Encode** - Convert Float32 to PCM16 (16-bit signed integer)
3. **Stream** - Send PCM16 bytes directly to Deepgram
4. **Transcribe** - Deepgram processes audio in real-time
5. **Display** - Show interim and final transcription results

### Deepgram WebSocket Protocol

### Deepgram HTTP transcription

```text
POST https://api.deepgram.com/v1/listen
Query:
  encoding=linear16
  sample_rate=16000
  model=nova-2
  punctuate=true
Headers:
  Authorization: Token <DEEPGRAM_API_KEY>
  Content-Type: application/octet-stream
Body:
  PCM16 audio bytes
```

### State Flow

```
App Component
├── isRecording: boolean
├── isConnecting: boolean
├── isDisconnecting: boolean
├── sessionTranscription: string (current session)
├── interimTranscription: string (live text)
├── error: string (error message)
├── apiKey: string (Deepgram credentials)
├── showApiKeyInput: boolean
└── history: string[] (previous transcriptions)
```

## Error Handling

The application handles common failure scenarios:

| Error                            | Handling                              |
| -------------------------------- | ------------------------------------- |
| **Microphone Permission Denied** | Show error message, allow retry       |
| **Network Disconnection**        | Display error, can restart recording  |
| **Invalid API Key**              | Validation before connection          |
| **Deepgram Request Errors**      | Graceful disconnect and error message |
| **Audio Processing Errors**      | Log and inform user                   |

## Known Limitations

1. **No Audio Visualization** - Current version doesn't include waveform display
2. **No Audio Playback** - Transcriptions are text-only
3. **No Language Selection** - Uses English model by default
4. **Single Session Only** - One recording session at a time
5. **No File Export** - Transcriptions aren't exported to files (clipboard only)
6. **localStorage Dependency** - API key stored in browser

## Performance Considerations

- **Microphone Access** - Uses `echoCancellation` and `noiseSuppression` for better quality
- **Audio Chunk Size** - 4096 samples per chunk (250ms at 16kHz) balances latency and overhead
- **Memory Management** - Proper cleanup of audio context and resources
- **Chunked HTTP Transcription** - Periodic POSTs trade simplicity for a bit more latency/bandwidth
- **UI Responsiveness** - Non-blocking async operations

## Security & Privacy

- **API Key Storage** - Currently stored in localStorage (browser-based)
- **No Data Logging** - Audio is streamed directly to Deepgram
- **HTTPS/WSS Only** - Secure connections for API calls
- **Local Processing** - No transcription server in this implementation

## Development Workflow

### Local Development

```bash
# Watch mode with hot reload
npm run tauri dev

# Run linter
npm run lint

# TypeScript check (included in build)
npm run build
```

### Building

```bash
# Development build
npm run tauri build

# Production optimizations
npm run build       # TypeScript + Vite minification
npm run tauri build # Bundle with Tauri
```

## Customization Guide

### Change UI Colors

Edit theme tokens in `src/index.css` under `:root` and `[data-theme="light"]`.

### Change Deepgram Model

Edit `src/services/deepgramService.ts` where the `fetch("https://api.deepgram.com/v1/listen?...model=nova-2...")` URL is constructed.

Available models: `nova-2`, `nova`, `enhanced`, `base`

### Modify Audio Settings

Edit `src/services/audioRecorder.ts`, in `start()` method:

```typescript
audio: {
  channelCount: 1,        // Mono audio
  sampleRate: 16000,      // 16kHz (Deepgram requirement)
  echoCancellation: true, // Reduce echo
  noiseSuppression: true  // Reduce background noise
}
```

## Troubleshooting

### Issue: "Microphone access denied"

- Check browser permissions for microphone
- On Linux: Install `libappindicator3-dev` (required by Tauri)
- Restart the application

### Issue: "WebSocket connection failed"

### Issue: "Deepgram request failed" (HTTP error)

- Verify Deepgram API key is correct
- Check internet connection
- Confirm the key is active and not revoked

### Issue: No audio appears in transcription

- Speak clearly and loudly
- Check microphone is working in system settings
- Test microphone with another app first

### Issue: Application crashes on startup

- Ensure Node.js 16+ is installed
- Run `npm install` again
- Delete `node_modules` and reinstall
- Check Rust version: `rustc --version` (should be 1.77.2+)

## Testing Checklist

Before considering the project complete:

- [ ] Microphone permission request appears
- [ ] Push-to-talk button starts recording
- [ ] Recording indicator shows animated pulse
- [ ] Interim transcriptions appear in real-time
- [ ] Final transcriptions are saved
- [ ] Copy to clipboard works
- [ ] History displays previous transcriptions
- [ ] History clear button removes all items
- [ ] API key persists across app restarts
- [ ] Error messages display for permission denials
- [ ] Stop button terminates recording properly
- [ ] App works on different network conditions

## Code Quality

### Code Organization

- Separation of concerns: UI, services, configuration
- Single responsibility principle for each service
- Functional React components with hooks
- TypeScript for type safety

### Best Practices

- Error boundaries and try-catch blocks
- Resource cleanup (audio context, WebSocket)
- Clear variable naming and comments
- Consistent code formatting

## License

This project is provided as-is for educational and technical evaluation purposes.

## Acknowledgments

Built as a practical demonstration of:

- Cross-platform desktop application development
- Real-time speech recognition integration
- Clean code architecture patterns
- User-focused product development

---

**Status**: Production-Ready Prototype  
**Version**: 1.0.0  
**Last Updated**: December 2024
**Last Updated**: December 2025
