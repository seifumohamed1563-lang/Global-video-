import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

interface SharedVideoPayload {
  videoId: string;
  videoUrl: string;
  posterUrl: string;
  caption: string;
  creatorHandle: string;
  creatorName: string;
  audioTitle: string;
}

interface CommentPayload {
  id: string;
  authorHandle: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: string;
  likes: number;
  likedByMe?: boolean;
}

interface StoredVideoEngagement {
  likesDelta: number;
  sharesDelta: number;
  repostsDelta: number;
  extraComments: CommentPayload[];
}

interface ChatMessagePayload {
  id: string;
  threadId: string;
  recipientId?: string;
  recipientHandle: string;
  recipientName: string;
  recipientColor: string;
  senderId: string;
  senderHandle: string;
  senderName: string;
  senderColor: string;
  text: string;
  time: string;
  sharedVideo?: SharedVideoPayload;
}

type InboundEvent =
  | { type: 'video:like'; eventId: string; videoId: string; delta: number }
  | { type: 'video:comment'; eventId: string; videoId: string; comment: CommentPayload }
  | { type: 'video:share'; eventId: string; videoId: string }
  | { type: 'video:repost'; eventId: string; videoId: string; delta: number; actorHandle?: string }
  | { type: 'chat:send'; eventId: string; payload: ChatMessagePayload };

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Server-authoritative state for live engagement & real-time messaging
const videoEngagement = new Map<string, StoredVideoEngagement>();
const chatHistory = new Map<string, ChatMessagePayload[]>();
const processedEventIds = new Set<string>();

function getOrCreateVideoStats(videoId: string): StoredVideoEngagement {
  let current = videoEngagement.get(videoId);
  if (!current) {
    current = {
      likesDelta: 0,
      sharesDelta: 0,
      repostsDelta: 0,
      extraComments: [],
    };
    videoEngagement.set(videoId, current);
  }
  return current;
}

function recordEventId(eventId: string | undefined): boolean {
  if (!eventId) return true;
  if (processedEventIds.has(eventId)) return false;
  processedEventIds.add(eventId);
  if (processedEventIds.size > 5000) {
    const oldest = processedEventIds.values().next().value;
    if (oldest) processedEventIds.delete(oldest);
  }
  return true;
}

function broadcast(wss: WebSocketServer, message: unknown, exclude?: WebSocket) {
  const serialized = JSON.stringify(message);
  for (const client of wss.clients) {
    if (client !== exclude && client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, clients: wss.clients.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    // Initial authoritative snapshot sync
    const statsSnapshot: Record<string, StoredVideoEngagement> = {};
    videoEngagement.forEach((value, key) => {
      statsSnapshot[key] = value;
    });
    const chatSnapshot: Record<string, ChatMessagePayload[]> = {};
    chatHistory.forEach((value, key) => {
      chatSnapshot[key] = value;
    });

    socket.send(
      JSON.stringify({
        type: 'state:init',
        videoStats: statsSnapshot,
        chatHistory: chatSnapshot,
      })
    );

    socket.on('message', (raw) => {
      let msg: InboundEvent | null = null;
      try {
        msg = JSON.parse(raw.toString()) as InboundEvent;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (!recordEventId(msg.eventId)) return;

      if (msg.type === 'video:like' && typeof msg.videoId === 'string') {
        const delta = msg.delta >= 0 ? 1 : -1;
        const stats = getOrCreateVideoStats(msg.videoId);
        stats.likesDelta += delta;
        broadcast(
          wss,
          {
            type: 'video:like',
            eventId: msg.eventId,
            videoId: msg.videoId,
            delta,
          },
          socket
        );
      } else if (
        msg.type === 'video:comment' &&
        typeof msg.videoId === 'string' &&
        msg.comment &&
        typeof msg.comment.text === 'string'
      ) {
        const stats = getOrCreateVideoStats(msg.videoId);
        if (!stats.extraComments.some((c) => c.id === msg.comment.id)) {
          stats.extraComments = [msg.comment, ...stats.extraComments].slice(0, 100);
        }
        broadcast(
          wss,
          {
            type: 'video:comment',
            eventId: msg.eventId,
            videoId: msg.videoId,
            comment: msg.comment,
          },
          socket
        );
      } else if (msg.type === 'video:share' && typeof msg.videoId === 'string') {
        const stats = getOrCreateVideoStats(msg.videoId);
        stats.sharesDelta += 1;
        broadcast(
          wss,
          {
            type: 'video:share',
            eventId: msg.eventId,
            videoId: msg.videoId,
          },
          socket
        );
      } else if (msg.type === 'video:repost' && typeof msg.videoId === 'string') {
        const delta = msg.delta >= 0 ? 1 : -1;
        const stats = getOrCreateVideoStats(msg.videoId);
        stats.repostsDelta += delta;
        broadcast(
          wss,
          {
            type: 'video:repost',
            eventId: msg.eventId,
            videoId: msg.videoId,
            delta,
            actorHandle: msg.actorHandle,
          },
          socket
        );
      } else if (msg.type === 'chat:send' && msg.payload && msg.payload.threadId) {
        const payload = msg.payload;
        const existing = chatHistory.get(payload.threadId) ?? [];
        if (!existing.some((m) => m.id === payload.id)) {
          chatHistory.set(payload.threadId, [...existing, payload].slice(-200));
        }
        broadcast(
          wss,
          {
            type: 'chat:message',
            eventId: msg.eventId,
            payload,
          },
          socket
        );
      }
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Global Video server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
