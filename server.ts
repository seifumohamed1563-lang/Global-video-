import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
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

interface ActorPayload {
  id: string;
  handle: string;
  displayName: string;
  avatarColor: string;
}

interface NotificationPayload {
  id: string;
  type: 'like' | 'comment' | 'repost' | 'share' | 'follow' | 'message';
  actorId?: string;
  actorHandle: string;
  actorName: string;
  actorColor: string;
  message: string;
  timestamp: string;
  unread: boolean;
  videoId?: string;
  commentId?: string;
  threadId?: string;
  posterUrl?: string;
}

type InboundEvent =
  | {
      type: 'video:like';
      eventId: string;
      videoId: string;
      delta: number;
      actor?: ActorPayload;
      targetOwnerId?: string;
      posterUrl?: string;
    }
  | {
      type: 'video:comment';
      eventId: string;
      videoId: string;
      comment: CommentPayload;
      actor?: ActorPayload;
      targetOwnerId?: string;
      posterUrl?: string;
    }
  | {
      type: 'video:share';
      eventId: string;
      videoId: string;
      actor?: ActorPayload;
      targetOwnerId?: string;
      posterUrl?: string;
    }
  | {
      type: 'video:repost';
      eventId: string;
      videoId: string;
      delta: number;
      actorHandle?: string;
      actor?: ActorPayload;
      targetOwnerId?: string;
      posterUrl?: string;
    }
  | {
      type: 'user:follow';
      eventId: string;
      follower: ActorPayload;
      followingId: string;
    }
  | { type: 'video:publish'; eventId: string; video: Record<string, unknown> }
  | { type: 'chat:send'; eventId: string; payload: ChatMessagePayload };

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.join(os.tmpdir(), 'global-video-uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Server-authoritative state for live engagement, uploaded clips & real-time messaging
const videoEngagement = new Map<string, StoredVideoEngagement>();
const chatHistory = new Map<string, ChatMessagePayload[]>();
const publishedVideos: Array<Record<string, unknown>> = [];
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
  app.use('/uploads', express.static(UPLOADS_DIR));
  app.use(express.json({ limit: '1mb' }));

  app.post(
    '/api/videos/upload',
    express.raw({
      type: ['video/*', 'application/octet-stream'],
      limit: '100mb',
    }),
    (req, res) => {
      try {
        const body = req.body as Buffer;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          res.status(400).json({ error: 'Empty video file.' });
          return;
        }
        const rawExt = String(req.headers['x-file-ext'] ?? 'mp4')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        const allowedExts = new Set(['mp4', 'webm', 'mov', 'm4v']);
        const ext = allowedExts.has(rawExt) ? rawExt : 'mp4';
        const safeName = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
        const destPath = path.join(UPLOADS_DIR, safeName);
        fs.writeFileSync(destPath, body);
        res.json({ videoUrl: `/uploads/${safeName}` });
      } catch {
        res.status(500).json({ error: 'Failed to store uploaded video.' });
      }
    }
  );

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
        publishedVideos,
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

      const emitRealtimeNotification = (
        recipientId: string | undefined,
        actor: ActorPayload | undefined,
        partial: Omit<
          NotificationPayload,
          'id' | 'actorId' | 'actorHandle' | 'actorName' | 'actorColor' | 'timestamp' | 'unread'
        >
      ) => {
        if (!recipientId || !actor || recipientId === actor.id) return;
        const notification: NotificationPayload = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          actorId: actor.id,
          actorHandle: actor.handle,
          actorName: actor.displayName,
          actorColor: actor.avatarColor,
          timestamp: 'Just now',
          unread: true,
          ...partial,
        };
        broadcast(
          wss,
          {
            type: 'notification:new',
            eventId: `notif-${msg?.eventId ?? Date.now()}`,
            recipientId,
            notification,
          },
          socket
        );
      };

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
        if (delta > 0) {
          emitRealtimeNotification(msg.targetOwnerId, msg.actor, {
            type: 'like',
            message: 'liked your video',
            videoId: msg.videoId,
            posterUrl: msg.posterUrl,
          });
        }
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
        emitRealtimeNotification(msg.targetOwnerId, msg.actor, {
          type: 'comment',
          message: `commented: "${msg.comment.text.slice(0, 80)}"`,
          videoId: msg.videoId,
          commentId: msg.comment.id,
          posterUrl: msg.posterUrl,
        });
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
        emitRealtimeNotification(msg.targetOwnerId, msg.actor, {
          type: 'share',
          message: 'shared your video',
          videoId: msg.videoId,
          posterUrl: msg.posterUrl,
        });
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
        if (delta > 0) {
          emitRealtimeNotification(msg.targetOwnerId, msg.actor, {
            type: 'repost',
            message: 'reposted your video',
            videoId: msg.videoId,
            posterUrl: msg.posterUrl,
          });
        }
      } else if (
        msg.type === 'user:follow' &&
        msg.follower &&
        typeof msg.followingId === 'string'
      ) {
        emitRealtimeNotification(msg.followingId, msg.follower, {
          type: 'follow',
          message: 'started following you',
        });
      } else if (
        msg.type === 'video:publish' &&
        msg.video &&
        typeof msg.video.id === 'string' &&
        typeof msg.video.videoUrl === 'string'
      ) {
        if (!publishedVideos.some((v) => v.id === msg.video.id)) {
          publishedVideos.unshift(msg.video);
          if (publishedVideos.length > 50) publishedVideos.pop();
        }
        broadcast(
          wss,
          {
            type: 'video:publish',
            eventId: msg.eventId,
            video: msg.video,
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
        if (payload.threadId !== 'global-live-chat' && payload.recipientId) {
          emitRealtimeNotification(
            payload.recipientId,
            {
              id: payload.senderId,
              handle: payload.senderHandle,
              displayName: payload.senderName,
              avatarColor: payload.senderColor,
            },
            {
              type: 'message',
              message: payload.sharedVideo
                ? 'sent you a video'
                : `sent you a message: "${(payload.text || 'New message').slice(0, 70)}"`,
              threadId: payload.threadId,
            }
          );
        }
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
