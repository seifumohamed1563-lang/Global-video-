import type {
  CommentItem,
  InboxNotification,
  LiveChatMessage,
  LiveStreamRoom,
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
  audioUrl?: string;
  audioDurationSec?: number;
  status?: 'sent' | 'read';
  readAt?: string;
  sharedVideo?: SharedVideoPreview;
}

export interface RealtimeHandlers {
  onInit?: (snapshot: {
    clientId?: string;
    videoStats: Record<string, StoredVideoEngagementSnapshot>;
    chatHistory: Record<string, ChatBroadcastPayload[]>;
    publishedVideos?: VideoItem[];
    onlineUserIds?: string[];
    liveStreams?: LiveStreamRoom[];
    liveComments?: Record<string, LiveChatMessage[]>;
  }) => void;
  onVideoLike?: (videoId: string, delta: number) => void;
  onVideoComment?: (videoId: string, comment: CommentItem) => void;
  onVideoShare?: (videoId: string) => void;
  onVideoRepost?: (videoId: string, delta: number, actorHandle?: string) => void;
  onVideoPublished?: (video: VideoItem) => void;
  onChatMessage?: (payload: ChatBroadcastPayload) => void;
  onChatTyping?: (payload: {
    threadId: string;
    senderId: string;
    senderHandle: string;
    recipientId?: string;
    isTyping: boolean;
  }) => void;
  onChatRead?: (payload: {
    threadId: string;
    readerId: string;
    recipientId?: string;
    messageIds: string[];
    readAt: string;
  }) => void;
  onPresenceUpdate?: (onlineUserIds: string[]) => void;
  onNotification?: (
    recipientId: string,
    notification: InboxNotification
  ) => void;
  onLiveStreams?: (streams: LiveStreamRoom[]) => void;
  onLiveStats?: (streamId: string, viewerCount: number, likesCount: number) => void;
  onLiveEnded?: (streamId: string) => void;
  onLiveViewerJoined?: (streamId: string, viewerSocketId: string) => void;
  onLiveRtcSignal?: (
    streamId: string,
    fromSocketId: string,
    signal: Record<string, unknown>
  ) => void;
  onLiveComment?: (streamId: string, comment: LiveChatMessage) => void;
  onLiveHeart?: (streamId: string, color: string) => void;
  onStatusChange?: (connected: boolean) => void;
}

class RealtimeClient {
  private ws: WebSocket | null = null;
  private handlers: RealtimeHandlers = {};
  private liveListeners = new Set<Partial<RealtimeHandlers>>();
  private queue: string[] = [];
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private seenEvents = new Set<string>();
  private stopped = false;
  private identifiedUser: { userId: string; handle?: string } | null = null;
  private clientId: string | null = null;

  getClientId(): string | null {
    return this.clientId;
  }

  subscribeLiveEvents(listener: Partial<RealtimeHandlers>): () => void {
    this.liveListeners.add(listener);
    return () => {
      this.liveListeners.delete(listener);
    };
  }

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

  identifyUser(userId: string, handle?: string) {
    this.identifiedUser = { userId, handle };
    this.emit({ type: 'client:identify', userId, handle });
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
        if (this.identifiedUser) {
          this.emit({
            type: 'client:identify',
            userId: this.identifiedUser.userId,
            handle: this.identifiedUser.handle,
          });
        }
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
            this.clientId = msg.clientId ?? null;
            this.handlers.onInit?.({
              clientId: msg.clientId,
              videoStats: msg.videoStats ?? {},
              chatHistory: msg.chatHistory ?? {},
              publishedVideos: msg.publishedVideos ?? [],
              onlineUserIds: msg.onlineUserIds ?? [],
              liveStreams: msg.liveStreams ?? [],
              liveComments: msg.liveComments ?? {},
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
          } else if (msg.type === 'chat:typing') {
            this.handlers.onChatTyping?.({
              threadId: msg.threadId,
              senderId: msg.senderId,
              senderHandle: msg.senderHandle,
              recipientId: msg.recipientId,
              isTyping: Boolean(msg.isTyping),
            });
          } else if (msg.type === 'chat:read') {
            this.handlers.onChatRead?.({
              threadId: msg.threadId,
              readerId: msg.readerId,
              recipientId: msg.recipientId,
              messageIds: msg.messageIds ?? [],
              readAt: msg.readAt,
            });
          } else if (msg.type === 'presence:update') {
            this.handlers.onPresenceUpdate?.(msg.onlineUserIds ?? []);
          } else if (
            msg.type === 'notification:new' &&
            msg.notification &&
            typeof msg.recipientId === 'string'
          ) {
            this.handlers.onNotification?.(
              msg.recipientId,
              msg.notification as InboxNotification
            );
          } else if (msg.type === 'live:streams') {
            this.handlers.onLiveStreams?.(msg.streams ?? []);
            this.liveListeners.forEach((l) => l.onLiveStreams?.(msg.streams ?? []));
          } else if (msg.type === 'live:stats') {
            this.handlers.onLiveStats?.(msg.streamId, msg.viewerCount, msg.likesCount);
            this.liveListeners.forEach((l) =>
              l.onLiveStats?.(msg.streamId, msg.viewerCount, msg.likesCount)
            );
          } else if (msg.type === 'live:ended') {
            this.handlers.onLiveEnded?.(msg.streamId);
            this.liveListeners.forEach((l) => l.onLiveEnded?.(msg.streamId));
          } else if (msg.type === 'live:viewer-joined') {
            this.liveListeners.forEach((l) =>
              l.onLiveViewerJoined?.(msg.streamId, msg.viewerSocketId)
            );
          } else if (msg.type === 'live:rtc-signal') {
            this.liveListeners.forEach((l) =>
              l.onLiveRtcSignal?.(msg.streamId, msg.fromSocketId, msg.signal)
            );
          } else if (msg.type === 'live:comment') {
            this.handlers.onLiveComment?.(msg.streamId, msg.comment);
            this.liveListeners.forEach((l) =>
              l.onLiveComment?.(msg.streamId, msg.comment)
            );
          } else if (msg.type === 'live:heart') {
            this.liveListeners.forEach((l) =>
              l.onLiveHeart?.(msg.streamId, msg.color || '#FF0050')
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
      if (this.queue.length > 80) this.queue.shift();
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

  emitChatTyping(params: {
    threadId: string;
    senderId: string;
    senderHandle: string;
    recipientId?: string;
    isTyping: boolean;
  }) {
    this.emit({ type: 'chat:typing', ...params });
  }

  emitChatRead(params: {
    threadId: string;
    readerId: string;
    recipientId?: string;
    messageIds?: string[];
  }) {
    this.emit({ type: 'chat:read', ...params });
  }

  emitLiveStart(params: {
    streamId: string;
    hostId: string;
    hostHandle: string;
    hostName: string;
    hostColor: string;
    title: string;
  }) {
    this.emit({ type: 'live:start', ...params });
  }

  emitLiveStop(streamId: string) {
    this.emit({ type: 'live:stop', streamId });
  }

  emitLiveJoin(streamId: string) {
    this.emit({ type: 'live:join', streamId });
  }

  emitLiveLeave(streamId: string) {
    this.emit({ type: 'live:leave', streamId });
  }

  emitLiveRtcSignal(params: {
    targetSocketId: string;
    streamId: string;
    signal: Record<string, unknown>;
  }) {
    this.emit({ type: 'live:rtc-signal', ...params });
  }

  emitLiveComment(streamId: string, comment: LiveChatMessage) {
    this.emit({ type: 'live:comment', streamId, comment });
  }

  emitLiveHeart(streamId: string, color?: string) {
    this.emit({ type: 'live:heart', streamId, color });
  }
}

export const realtimeClient = new RealtimeClient();
