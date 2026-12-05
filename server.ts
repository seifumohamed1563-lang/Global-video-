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
  audioUrl?: string;
  audioDurationSec?: number;
  status?: 'sent' | 'read';
  readAt?: string;
  sharedVideo?: SharedVideoPreviewPayload;
}

type SharedVideoPreviewPayload = SharedVideoPayload;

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

interface LiveCommentPayload {
  id: string;
  streamId: string;
  authorId: string;
  authorHandle: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: string;
}

interface StoredLiveStream {
  id: string;
  hostId: string;
  hostSocketId: string;
  hostHandle: string;
  hostName: string;
  hostColor: string;
  title: string;
  startedAt: string;
  viewerSocketIds: Set<string>;
  likesCount: number;
  comments: LiveCommentPayload[];
}

type InboundEvent =
  | {
      type: 'client:identify';
      eventId: string;
      userId: string;
      handle?: string;
    }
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
  | { type: 'chat:send'; eventId: string; payload: ChatMessagePayload }
  | {
      type: 'chat:typing';
      eventId: string;
      threadId: string;
      senderId: string;
      senderHandle: string;
      recipientId?: string;
      isTyping: boolean;
    }
  | {
      type: 'chat:read';
      eventId: string;
      threadId: string;
      readerId: string;
      recipientId?: string;
      messageIds?: string[];
    }
  | {
      type: 'live:start';
      eventId: string;
      streamId: string;
      hostId: string;
      hostHandle: string;
      hostName: string;
      hostColor: string;
      title: string;
    }
  | {
      type: 'live:stop';
      eventId: string;
      streamId: string;
    }
  | {
      type: 'live:join';
      eventId: string;
      streamId: string;
    }
  | {
      type: 'live:leave';
      eventId: string;
      streamId: string;
    }
  | {
      type: 'live:rtc-signal';
      eventId: string;
      targetSocketId: string;
      streamId: string;
      signal: Record<string, unknown>;
    }
  | {
      type: 'live:comment';
      eventId: string;
      streamId: string;
      comment: LiveCommentPayload;
    }
  | {
      type: 'live:heart';
      eventId: string;
      streamId: string;
      color?: string;
    };

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.join(os.tmpdir(), 'global-video-uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Server-authoritative state for live engagement, uploaded clips, presence, DM & live streaming
const videoEngagement = new Map<string, StoredVideoEngagement>();
const chatHistory = new Map<string, ChatMessagePayload[]>();
const publishedVideos: Array<Record<string, unknown>> = [];
const processedEventIds = new Set<string>();
const socketsById = new Map<string, WebSocket>();
const socketUserIds = new Map<string, string>();
const liveRooms = new Map<string, StoredLiveStream>();

function serializeLiveStreams() {
  return Array.from(liveRooms.values()).map((room) => ({
    id: room.id,
    hostId: room.hostId,
    hostSocketId: room.hostSocketId,
    hostHandle: room.hostHandle,
    hostName: room.hostName,
    hostColor: room.hostColor,
    title: room.title,
    viewerCount: Math.max(1, room.viewerSocketIds.size + 1),
    likesCount: room.likesCount,
    startedAt: room.startedAt,
    status: 'live' as const,
  }));
}

function getOnlineUserIds(): string[] {
  return Array.from(new Set(socketUserIds.values())).filter(Boolean);
}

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

function sendToSocket(socketId: string, message: unknown) {
  const target = socketsById.get(socketId);
  if (target && target.readyState === WebSocket.OPEN) {
    target.send(JSON.stringify(message));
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

  app.post(
    '/api/media/voice',
    express.raw({
      type: ['audio/*', 'application/octet-stream', 'video/webm'],
      limit: '15mb',
    }),
    (req, res) => {
      try {
        const body = req.body as Buffer;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          res.status(400).json({ error: 'Empty audio recording.' });
          return;
        }
        const rawExt = String(req.headers['x-file-ext'] ?? 'webm')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        const allowedExts = new Set(['webm', 'mp4', 'm4a', 'ogg', 'mp3', 'wav']);
        const ext = allowedExts.has(rawExt) ? rawExt : 'webm';
        const safeName = `voice_${Date.now()}_${crypto.randomBytes(5).toString('hex')}.${ext}`;
        const destPath = path.join(UPLOADS_DIR, safeName);
        fs.writeFileSync(destPath, body);
        res.json({ audioUrl: `/uploads/${safeName}` });
      } catch {
        res.status(500).json({ error: 'Failed to store voice message.' });
      }
    }
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      clients: wss.clients.size,
      liveStreams: liveRooms.size,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    const clientId = `sock_${crypto.randomBytes(6).toString('hex')}`;
    socketsById.set(clientId, socket);

    // Initial authoritative snapshot sync
    const statsSnapshot: Record<string, StoredVideoEngagement> = {};
    videoEngagement.forEach((value, key) => {
      statsSnapshot[key] = value;
    });
    const chatSnapshot: Record<string, ChatMessagePayload[]> = {};
    chatHistory.forEach((value, key) => {
      chatSnapshot[key] = value;
    });
    const liveCommentSnapshot: Record<string, LiveCommentPayload[]> = {};
    liveRooms.forEach((room, key) => {
      liveCommentSnapshot[key] = room.comments;
    });

    socket.send(
      JSON.stringify({
        type: 'state:init',
        clientId,
        videoStats: statsSnapshot,
        chatHistory: chatSnapshot,
        publishedVideos,
        onlineUserIds: getOnlineUserIds(),
        liveStreams: serializeLiveStreams(),
        liveComments: liveCommentSnapshot,
      })
    );

    socket.on('close', () => {
      socketsById.delete(clientId);
      const hadUser = socketUserIds.delete(clientId);
      if (hadUser) {
        broadcast(wss, {
          type: 'presence:update',
          onlineUserIds: getOnlineUserIds(),
        });
      }

      // Clean up any live stream hosted or joined by this socket
      let streamsChanged = false;
      for (const [streamId, room] of liveRooms.entries()) {
        if (room.hostSocketId === clientId) {
          liveRooms.delete(streamId);
          streamsChanged = true;
          broadcast(wss, { type: 'live:ended', streamId });
        } else if (room.viewerSocketIds.delete(clientId)) {
          broadcast(wss, {
            type: 'live:stats',
            streamId,
            viewerCount: Math.max(1, room.viewerSocketIds.size + 1),
            likesCount: room.likesCount,
          });
        }
      }
      if (streamsChanged) {
        broadcast(wss, {
          type: 'live:streams',
          streams: serializeLiveStreams(),
        });
      }
    });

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

      if (msg.type === 'client:identify' && typeof msg.userId === 'string') {
        socketUserIds.set(clientId, msg.userId);
        broadcast(wss, {
          type: 'presence:update',
          onlineUserIds: getOnlineUserIds(),
        });
      } else if (msg.type === 'video:like' && typeof msg.videoId === 'string') {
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
        const payload: ChatMessagePayload = {
          ...msg.payload,
          status: msg.payload.status ?? 'sent',
        };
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
                : payload.audioUrl
                ? 'sent you a voice message'
                : `sent you a message: "${(payload.text || 'New message').slice(0, 70)}"`,
              threadId: payload.threadId,
            }
          );
        }
      } else if (msg.type === 'chat:typing' && msg.threadId) {
        broadcast(
          wss,
          {
            type: 'chat:typing',
            threadId: msg.threadId,
            senderId: msg.senderId,
            senderHandle: msg.senderHandle,
            recipientId: msg.recipientId,
            isTyping: Boolean(msg.isTyping),
          },
          socket
        );
      } else if (msg.type === 'chat:read' && msg.threadId && msg.readerId) {
        const readAt = new Date().toISOString();
        const existing = chatHistory.get(msg.threadId);
        if (existing) {
          chatHistory.set(
            msg.threadId,
            existing.map((m) =>
              m.senderId !== msg.readerId
                ? { ...m, status: 'read', readAt }
                : m
            )
          );
        }
        broadcast(
          wss,
          {
            type: 'chat:read',
            eventId: msg.eventId,
            threadId: msg.threadId,
            readerId: msg.readerId,
            recipientId: msg.recipientId,
            messageIds: msg.messageIds ?? [],
            readAt,
          },
          socket
        );
      } else if (
        msg.type === 'live:start' &&
        typeof msg.streamId === 'string' &&
        typeof msg.title === 'string'
      ) {
        const room: StoredLiveStream = {
          id: msg.streamId,
          hostId: msg.hostId,
          hostSocketId: clientId,
          hostHandle: msg.hostHandle,
          hostName: msg.hostName,
          hostColor: msg.hostColor,
          title: msg.title.slice(0, 120),
          startedAt: new Date().toISOString(),
          viewerSocketIds: new Set<string>(),
          likesCount: 0,
          comments: [],
        };
        liveRooms.set(room.id, room);
        broadcast(wss, {
          type: 'live:streams',
          streams: serializeLiveStreams(),
        });
      } else if (msg.type === 'live:stop' && typeof msg.streamId === 'string') {
        if (liveRooms.delete(msg.streamId)) {
          broadcast(wss, { type: 'live:ended', streamId: msg.streamId });
          broadcast(wss, {
            type: 'live:streams',
            streams: serializeLiveStreams(),
          });
        }
      } else if (msg.type === 'live:join' && typeof msg.streamId === 'string') {
        const room = liveRooms.get(msg.streamId);
        if (room) {
          if (room.hostSocketId !== clientId) {
            room.viewerSocketIds.add(clientId);
          }
          const viewerCount = Math.max(1, room.viewerSocketIds.size + 1);
          broadcast(wss, {
            type: 'live:stats',
            streamId: room.id,
            viewerCount,
            likesCount: room.likesCount,
          });
          if (room.hostSocketId !== clientId) {
            sendToSocket(room.hostSocketId, {
              type: 'live:viewer-joined',
              streamId: room.id,
              viewerSocketId: clientId,
            });
          }
        }
      } else if (msg.type === 'live:leave' && typeof msg.streamId === 'string') {
        const room = liveRooms.get(msg.streamId);
        if (room && room.viewerSocketIds.delete(clientId)) {
          broadcast(wss, {
            type: 'live:stats',
            streamId: room.id,
            viewerCount: Math.max(1, room.viewerSocketIds.size + 1),
            likesCount: room.likesCount,
          });
        }
      } else if (
        msg.type === 'live:rtc-signal' &&
        typeof msg.targetSocketId === 'string' &&
        typeof msg.streamId === 'string' &&
        msg.signal
      ) {
        sendToSocket(msg.targetSocketId, {
          type: 'live:rtc-signal',
          streamId: msg.streamId,
          fromSocketId: clientId,
          signal: msg.signal,
        });
      } else if (
        msg.type === 'live:comment' &&
        typeof msg.streamId === 'string' &&
        msg.comment
      ) {
        const room = liveRooms.get(msg.streamId);
        if (room && !room.comments.some((c) => c.id === msg.comment.id)) {
          room.comments = [...room.comments, msg.comment].slice(-120);
        }
        broadcast(
          wss,
          {
            type: 'live:comment',
            eventId: msg.eventId,
            streamId: msg.streamId,
            comment: msg.comment,
          },
          socket
        );
      } else if (msg.type === 'live:heart' && typeof msg.streamId === 'string') {
        const room = liveRooms.get(msg.streamId);
        if (room) {
          room.likesCount += 1;
          broadcast(wss, {
            type: 'live:stats',
            streamId: room.id,
            viewerCount: Math.max(1, room.viewerSocketIds.size + 1),
            likesCount: room.likesCount,
          });
        }
        broadcast(
          wss,
          {
            type: 'live:heart',
            eventId: msg.eventId,
            streamId: msg.streamId,
            color: msg.color || '#FF0050',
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
