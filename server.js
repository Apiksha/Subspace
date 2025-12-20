import express from 'express';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import cors from 'cors';
import WebSocket from 'ws';

const app = express();
app.use(cors());
app.use(express.json());

const server = createServer(app);
const wss = new WebSocketServer({ server });

// Store active connections
const connections = new Map();

wss.on('connection', (clientWs, req) => {
  const connectionId = Date.now() + Math.random();
  let deepgramWs = null;
  
  // Extract API key from query params
  const url = new URL(req.url, `http://${req.headers.host}`);
  const apiKey = url.searchParams.get('api_key');

  console.log(`[${connectionId}] 🔗 New client connection`);
  console.log(`[${connectionId}] Query URL:`, req.url);

  if (!apiKey) {
    console.error(`[${connectionId}] ❌ No API key provided in query params`);
    const errorMsg = JSON.stringify({
      type: 'error',
      error: 'API key is required in query params (ws://localhost:8080?api_key=YOUR_KEY)',
    });
    clientWs.send(errorMsg);
    clientWs.close();
    return;
  }

  const maskedKey = apiKey.substring(0, 8) + '...' + apiKey.substring(apiKey.length - 4);
  console.log(`[${connectionId}] 🔐 Client connected with API key (${maskedKey})`);

  // Connect to Deepgram
  const deepgramUrl = `wss://api.deepgram.com/v1/listen?encoding=linear16&sample_rate=16000&model=nova-2&interim_results=true&punctuate=true`;
  
  console.log(`[${connectionId}] 🔗 Connecting to Deepgram...`);
  deepgramWs = new WebSocket(deepgramUrl, {
    headers: {
      'Authorization': `Token ${apiKey}`,
      'User-Agent': 'wispr-flow-proxy/1.0',
    },
  });

  let isDeepgramConnected = false;

  deepgramWs.on('open', () => {
    console.log(`[${connectionId}] ✅ Connected to Deepgram`);
    isDeepgramConnected = true;
  });

  deepgramWs.on('message', (data) => {
    // Forward Deepgram responses (JSON transcription results) to client
    try {
      console.log(`[${connectionId}] 📤 Forwarding Deepgram message to client`);
      clientWs.send(data);
    } catch (e) {
      console.error(`[${connectionId}] Error forwarding message:`, e.message);
    }
  });

  deepgramWs.on('error', (error) => {
    console.error(`[${connectionId}] ❌ Deepgram connection error:`, error.message);
    isDeepgramConnected = false;
    
    try {
      const errorMsg = JSON.stringify({
        type: 'error',
        error: `Deepgram connection failed: ${error.message}. Check your API key.`,
      });
      clientWs.send(errorMsg);
    } catch (e) {
      console.error(`[${connectionId}] Error sending error message:`, e.message);
    }
  });

  deepgramWs.on('close', () => {
    console.log(`[${connectionId}] 🔌 Deepgram disconnected`);
    isDeepgramConnected = false;
  });

  // Handle incoming client messages (binary PCM16 audio)
  clientWs.on('message', (data) => {
    if (!isDeepgramConnected) {
      console.warn(`[${connectionId}] ⚠️  Deepgram not connected yet, dropping ${data.length} bytes`);
      return;
    }

    try {
      // Forward binary audio data directly to Deepgram
      if (deepgramWs && deepgramWs.readyState === WebSocket.OPEN) {
        deepgramWs.send(data);
        console.log(`[${connectionId}] 🔊 Sent ${data.length} bytes of audio to Deepgram`);
      } else {
        console.warn(`[${connectionId}] ⚠️  Deepgram WebSocket not open (state: ${deepgramWs?.readyState})`);
      }
    } catch (error) {
      console.error(`[${connectionId}] Error sending audio to Deepgram:`, error.message);
    }
  });

  clientWs.on('close', () => {
    console.log(`[${connectionId}] 👋 Client disconnected`);
    
    // Close Deepgram connection when client disconnects
    if (deepgramWs && deepgramWs.readyState === WebSocket.OPEN) {
      deepgramWs.close();
    }
    
    connections.delete(connectionId);
  });

  clientWs.on('error', (error) => {
    console.error(`[${connectionId}] ❌ Client WebSocket error:`, error.message);
  });

  connections.set(connectionId, { clientWs, deepgramWs });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`✅ Deepgram WebSocket proxy listening on ws://localhost:${PORT}`);
});
