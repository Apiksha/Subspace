import express from 'express';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import cors from 'cors';
import WebSocket from 'ws';
import dns from 'dns';
import { promises as dnsPromises } from 'dns';

// Configure DNS with multiple resolvers
dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1', '1.0.0.1']);

const app = express();
app.use(cors());
app.use(express.json());

const server = createServer(app);
const wss = new WebSocketServer({ server });

// Store active connections
const connections = new Map();

wss.on('connection', (clientWs) => {
  const connectionId = Date.now() + Math.random();
  let deepgramWs = null;
  let apiKey = null;

  clientWs.on('message', async (data) => {
    try {
      const message = JSON.parse(data.toString());

      // First message should contain the API key
      if (message.type === 'auth' && message.apiKey) {
        apiKey = message.apiKey;
        console.log(`[${connectionId}] Client authenticated with API key`);

        try {
          // Try to resolve DNS first
          console.log(`[${connectionId}] Resolving live.deepgram.com...`);
          const address = await dnsPromises.resolve4('live.deepgram.com');
          console.log(`[${connectionId}] Resolved to IP: ${address[0]}`);
        } catch (dnsErr) {
          console.warn(`[${connectionId}] DNS resolution failed, attempting direct connection: ${dnsErr.message}`);
        }

        // Connect to Deepgram with the provided API key
        const deepgramUrl = `wss://live.deepgram.com/v1/listen?encoding=linear16&sample_rate=16000&model=nova-2&interim_results=true`;
        console.log(`[${connectionId}] Connecting to Deepgram: ${deepgramUrl}`);
        
        deepgramWs = new WebSocket(deepgramUrl, {
          headers: {
            'Authorization': `Token ${apiKey}`,
            'User-Agent': 'wispr-flow-proxy/1.0',
          },
        });

        deepgramWs.on('open', () => {
          console.log(`[${connectionId}] ✅ Connected to Deepgram`);
          clientWs.send(JSON.stringify({ type: 'connected' }));
        });

        deepgramWs.on('message', (data) => {
          // Forward Deepgram responses to client
          try {
            clientWs.send(data);
          } catch (e) {
            console.error(`[${connectionId}] Error forwarding message:`, e.message);
          }
        });

        deepgramWs.on('error', (error) => {
          console.error(`[${connectionId}] ❌ Deepgram connection error:`, error.message);
          console.error(`[${connectionId}] Error code:`, error.code);
          console.error(`[${connectionId}] Error errno:`, error.errno);
          clientWs.send(
            JSON.stringify({
              type: 'error',
              error: `Connection failed: ${error.message}. Your API key may be invalid or Deepgram service is unreachable.`,
            })
          );
        });

        deepgramWs.on('close', () => {
          console.log(`[${connectionId}] Deepgram disconnected`);
          if (clientWs.readyState === 1) {
            clientWs.send(JSON.stringify({ type: 'disconnected' }));
          }
        });
      } else if (message.type === 'audio' && deepgramWs && deepgramWs.readyState === 1) {
        // Forward audio data to Deepgram
        const audioBuffer = Buffer.from(message.audio, 'base64');
        deepgramWs.send(audioBuffer, (err) => {
          if (err) console.error(`[${connectionId}] Error sending audio:`, err.message);
        });
      }
    } catch (e) {
      console.error(`[${connectionId}] Message error:`, e.message);
    }
  });

  clientWs.on('close', () => {
    console.log(`[${connectionId}] Client disconnected`);
    if (deepgramWs) {
      deepgramWs.close();
    }
    connections.delete(connectionId);
  });

  clientWs.on('error', (error) => {
    console.error(`[${connectionId}] Client error:`, error.message);
  });

  connections.set(connectionId, { clientWs, deepgramWs });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`✅ Deepgram WebSocket proxy listening on ws://localhost:${PORT}`);
});
