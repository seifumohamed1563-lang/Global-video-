import type {
  CommentItem,
  InboxNotification,
  SharedVideoPreview,
  VideoItem,
} from '../types';

export interface StoredVideoEngagementSnapshot {
  likesDelta: number;
  sharesDelta: number;
  repostsDelta: number;
  extraComments: CommentItem[];
}

export interface RealtimeActorMeta {
  id: string;
  handle: string;
  displayName: string;
  avatarColor: string;
}

export interface ChatBroadcastPayload {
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
  sharedVideo?: SharedVideoPreview;
}

export interface RealtimeHandlers {
  onInit?: (snapshot: {
    videoStats: Record<string, StoredVideoEngagementSnapshot>;
    chatHistory: Record<string, ChatBroadcastPayload[]>;
    publishedVideos?: VideoItem[];
  }) => void;
  onVideoLike?: (videoId: string, delta: number) => void;
  onVideoComment?: (videoId: string, comment: CommentItem) => void;
  onVideoShare?: (videoId: string) => void;
  onVideoRepost?: (videoId: string, delta: number, actorHandle?: string) => void;
  onVideoPublished?: (video: VideoItem) => void;
  onChatMessage?: (payload: ChatBroadcastPayload) => void;
  onNotification?: (
    recipientId: string,
    notification: InboxNotification
  ) => void;
  onStatusChange?: (connected: boolean) => void;
}

class RealtimeClient {
  private ws: WebSocket | null = null;
  private handlers: RealtimeHandlers = {};
  private queue: string[] = [];
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private seenEvents = new Set<string>();
  private stopped = false;

  connect(handlers: RealtimeHandlers) {
    this.handlers = handlers;
    this.stopped = false;
    this.openSocket();
  }

  disconnect() {
    this.stopped = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  private openSocket() {
    if (typeof window === 'undefined' || this.stopped) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectAttempt = 0;
        this.handlers.onStatusChange?.(true);
        while (this.queue.length > 0 && socket.readyState === WebSocket.OPEN) {
          const item = this.queue.shift();
          if (item) socket.send(item);
        }
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string);
          if (!msg || typeof msg !== 'object') return;

          if (msg.eventId) {
            if (this.seenEvents.has(msg.eventId)) return;
            this.seenEvents.add(msg.eventId);
            if (this.seenEvents.size > 3000) {
              const first = this.seenEvents.values().next().value;
              if (first) this.seenEvents.delete(first);
            }
          }

          if (msg.type === 'state:init') {
            this.handlers.onInit?.({
              videoStats: msg.videoStats ?? {},
              chatHistory: msg.chatHistory ?? {},
              publishedVideos: msg.publishedVideos ?? [],
            });
          } else if (msg.type === 'video:like') {
            this.handlers.onVideoLike?.(msg.videoId, msg.delta);
          } else if (msg.type === 'video:comment') {
            this.handlers.onVideoComment?.(msg.videoId, msg.comment);
          } else if (msg.type === 'video:share') {
            this.handlers.onVideoShare?.(msg.videoId);
          } else if (msg.type === 'video:repost') {
            this.handlers.onVideoRepost?.(msg.videoId, msg.delta, msg.actorHandle);
          } else if (msg.type === 'video:publish' && msg.video) {
            this.handlers.onVideoPublished?.(msg.video as VideoItem);
          } else if (msg.type === 'chat:message') {
            this.handlers.onChatMessage?.(msg.payload);
          } else if (
            msg.type === 'notification:new' &&
            msg.notification &&
            typeof msg.recipientId === 'string'
          ) {
            this.handlers.onNotification?.(
              msg.recipientId,
              msg.notification as InboxNotification
            );
          }
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        this.handlers.onStatusChange?.(false);
        this.ws = null;
        if (!this.stopped) {
          const delay = Math.min(8000, 1000 * Math.pow(1.5, this.reconnectAttempt));
          this.reconnectAttempt += 1;
          this.reconnectTimer = window.setTimeout(() => this.openSocket(), delay);
        }
      };

      socket.onerror = () => {
        // Error handler triggers onclose reconnect
      };
    } catch {
      // Fallback safely if WebSocket fails in restricted context
    }
  }

  private emit(payload: Record<string, unknown>) {
    const eventId = `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const serialized = JSON.stringify({ ...payload, eventId });
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(serialized);
    } else {
      this.queue.push(serialized);
      if (this.queue.length > 50) this.queue.shift();
    }
  }

  emitLike(
    videoId: string,
    delta: 1 | -1,
    meta?: {
      actor?: RealtimeActorMeta;
      targetOwnerId?: string;
      posterUrl?: string;
    }
  ) {
    this.emit({ type: 'video:like', videoId, delta, ...meta });
  }

  emitComment(
    videoId: string,
    comment: CommentItem,
    meta?: {
      actor?: RealtimeActorMeta;
      targetOwnerId?: string;
      posterUrl?: string;
    }
  ) {
    this.emit({ type: 'video:comment', videoId, comment, ...meta });
  }

  emitShare(
    videoId: string,
    meta?: {
      actor?: RealtimeActorMeta;
      targetOwnerId?: string;
      posterUrl?: string;
    }
  ) {
    this.emit({ type: 'video:share', videoId, ...meta });
  }

  emitRepost(
    videoId: string,
    delta: 1 | -1,
    actorHandle?: string,
    meta?: {
      actor?: RealtimeActorMeta;
      targetOwnerId?: string;
      posterUrl?: string;
    }
  ) {
    this.emit({ type: 'video:repost', videoId, delta, actorHandle, ...meta });
  }

  emitFollow(follower: RealtimeActorMeta, followingId: string) {
    this.emit({ type: 'user:follow', follower, followingId });
  }

  emitVideoPublished(video: VideoItem) {
    this.emit({ type: 'video:publish', video });
  }

  emitChatMessage(payload: ChatBroadcastPayload) {
    this.emit({ type: 'chat:send', payload });
  }
}

export const realtimeClient = new RealtimeClient();
