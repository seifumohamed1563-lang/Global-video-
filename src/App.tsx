import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Compass,
  Home,
  MessageSquare,
  Plus,
  Radio,
  RotateCcw,
  User,
  X,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { BottomNav } from './components/BottomNav';
import { CommentsContent, CommentsSheet } from './components/CommentsSheet';
import { CreatorAvatar } from './components/CreatorAvatar';
import { CreatorModal } from './components/CreatorModal';
import { DiscoverView } from './components/DiscoverView';
import { GLOBAL_LIVE_CHAT_THREAD_ID, InboxView } from './components/InboxView';
import { LiveView } from './components/LiveView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ShareSheet } from './components/ShareSheet';
import { SplashScreen } from './components/SplashScreen';
import { TopCategoryTabs } from './components/TopCategoryTabs';
import { UploadView } from './components/UploadView';
import { VideoCard } from './components/VideoCard';
import {
  CURRENT_USER,
  SEED_CREATORS,
  SEED_INBOX,
  SEED_THREADS,
  SEED_VIDEOS,
  sortVideosByTrending,
} from './data/seedVideos';
import { supabase } from './lib/supabase';
import {
  getGuestActivity,
  getOrCreateGuestProfile,
  recordGuestBookmark,
  recordGuestFollow,
  recordGuestLike,
  recordGuestRepost,
  recordGuestVideoUpload,
} from './services/guestSession';
import {
  isNotificationSoundMuted,
  playNotificationChime,
  setNotificationSoundMuted,
} from './services/notificationSound';
import {
  getBrowserPushStatus,
  requestBrowserPushPermission,
  triggerBrowserPushNotification,
  type BrowserPushStatus,
} from './services/pushNotifications';
import {
  realtimeClient,
  type ChatBroadcastPayload,
} from './services/realtimeClient';
import {
  ensureUserProfile,
  fetchCreatorByHandleOrId,
  fetchCreatorDirectory,
  fetchRemoteVideos,
  fetchUserDirectMessages,
  fetchUserFollows,
  fetchUserNotifications,
  fetchVideoById,
  linkGuestActivityToAccount,
  makePairThreadKey,
  markDirectMessagesReadInSupabase,
  markNotificationsRead,
  persistComment,
  persistDirectMessage,
  persistFollowToggle,
  persistLikeToggle,
  persistRepostToggle,
  persistShareIncrement,
  subscribeToSupabaseRealtime,
} from './services/supabaseService';
import { downloadVideoFile } from './utils/downloadVideo';
import type {
  BottomNavTab,
  CategoryTab,
  Creator,
  DirectMessage,
  DirectThread,
  InboxNotification,
  LiveChatMessage,
  LiveStreamRoom,
  SharedVideoPreview,
  VideoItem,
} from './types';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_LIVE_CHAT_THREAD: DirectThread = {
  id: GLOBAL_LIVE_CHAT_THREAD_ID,
  creatorHandle: '@global.live',
  creatorName: 'Global Live Chat',
  creatorColor: '#00F2EA',
  lastActive: 'now',
  unread: false,
  messages: [],
};

function formatClockNow(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
}

export default function App() {
  const [videos, setVideos] = useState<VideoItem[]>(() => {
    const act = getGuestActivity();
    const liked = new Set(act.likedVideoIds);
    const reposted = new Set(act.repostedVideoIds);
    const bookmarked = new Set(act.bookmarkedVideoIds);
    const hydrated = SEED_VIDEOS.map((v) => ({
      ...v,
      likedByMe: v.likedByMe || liked.has(v.id),
      repostedByMe: v.repostedByMe || reposted.has(v.id),
      bookmarkedByMe: v.bookmarkedByMe || bookmarked.has(v.id),
    }));
    return sortVideosByTrending(hydrated);
  });
  const [authUser, setAuthUser] = useState<SupabaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<Creator | null>(() =>
    getOrCreateGuestProfile()
  );
  const [directoryCreators, setDirectoryCreators] = useState<Creator[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signup' | 'login'>('signup');
  const [authReason, setAuthReason] = useState<string | null>(null);

  const [activeNav, setActiveNav] = useState<BottomNavTab>('home');
  const [activeCategory, setActiveCategory] = useState<CategoryTab>('For You');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);

  const [followedCreatorIds, setFollowedCreatorIds] = useState<string[]>(() =>
    Array.from(
      new Set([SEED_CREATORS.music.id, ...getGuestActivity().followedCreatorIds])
    )
  );
  const [commentsVideoId, setCommentsVideoId] = useState<string | null>(null);
  const [highlightCommentId, setHighlightCommentId] = useState<string | null>(
    null
  );
  const [shareVideo, setShareVideo] = useState<VideoItem | null>(null);
  const [inspectedCreator, setInspectedCreator] = useState<Creator | null>(null);
  const [discoverInitialQuery, setDiscoverInitialQuery] = useState('');
  const [inboxOpenThreadId, setInboxOpenThreadId] = useState<string | null>(
    null
  );

  const [notifications, setNotifications] =
    useState<InboxNotification[]>(SEED_INBOX);
  const [threads, setThreads] = useState<DirectThread[]>(() => [
    DEFAULT_LIVE_CHAT_THREAD,
    ...SEED_THREADS,
  ]);
  const [pushStatus, setPushStatus] = useState<BrowserPushStatus>(() =>
    getBrowserPushStatus()
  );
  const [soundMuted, setSoundMuted] = useState<boolean>(() =>
    isNotificationSoundMuted()
  );
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [typingByThread, setTypingByThread] = useState<Record<string, boolean>>(
    {}
  );
  const [liveStreams, setLiveStreams] = useState<LiveStreamRoom[]>([]);
  const [liveCommentsByStream, setLiveCommentsByStream] = useState<
    Record<string, LiveChatMessage[]>
  >({});
  const [liveInitialMode, setLiveInitialMode] = useState<'watch' | 'broadcast'>(
    'watch'
  );
  const [liveBannerNotif, setLiveBannerNotif] =
    useState<InboxNotification | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);

  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const liveBannerTimerRef = useRef<number | null>(null);
  const handledDeepLinkRef = useRef<string | null>(null);
  const linkedAccountIdsRef = useRef<Set<string>>(new Set());
  const openNotificationRef = useRef<(n: InboxNotification) => void>(() => {});
  const activeNavRef = useRef<BottomNavTab>('home');
  const activeIdentityRef = useRef<{
    id: string;
    handle: string;
    name: string;
    color: string;
  }>({
    id: CURRENT_USER.id,
    handle: CURRENT_USER.handle,
    name: CURRENT_USER.displayName,
    color: CURRENT_USER.avatarColor,
  });

  useEffect(() => {
    activeNavRef.current = activeNav;
  }, [activeNav]);

  useEffect(() => {
    const active = userProfile ?? CURRENT_USER;
    const identityId = authUser?.id ?? active.id;
    activeIdentityRef.current = {
      id: identityId,
      handle: active.handle,
      name: active.fullName || active.displayName,
      color: active.avatarColor,
    };
    realtimeClient.identifyUser(identityId, active.handle);
  }, [authUser?.id, userProfile]);

  const filteredFeedVideos = useMemo(() => {
    if (activeCategory === 'For You') return videos;
    return videos.filter((v) => v.categories.includes(activeCategory));
  }, [videos, activeCategory]);

  const activeVideo =
    filteredFeedVideos[activeIndex] ?? filteredFeedVideos[0] ?? null;

  const unreadInboxCount = useMemo(() => {
    const unreadNotifs = notifications.filter((n) => n.unread).length;
    const unreadMsgs = threads.reduce(
      (sum, t) => sum + (t.unreadCount ?? (t.unread ? 1 : 0)),
      0
    );
    return unreadNotifs + unreadMsgs;
  }, [notifications, threads]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  const handleToggleSoundMuted = useCallback(() => {
    setSoundMuted((prev) => {
      const next = !prev;
      setNotificationSoundMuted(next);
      showToast(
        next ? 'Notification sound muted' : 'Notification sound enabled'
      );
      if (!next) {
        playNotificationChime('activity');
      }
      return next;
    });
  }, [showToast]);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        window.clearTimeout(toastTimeoutRef.current);
      }
      if (liveBannerTimerRef.current) {
        window.clearTimeout(liveBannerTimerRef.current);
      }
    };
  }, []);

  const pushIncomingNotification = useCallback((item: InboxNotification) => {
    let added = false;
    setNotifications((prev) => {
      if (prev.some((n) => n.id === item.id)) {
        return prev;
      }
      added = true;
      return [item, ...prev].slice(0, 100);
    });

    if (added) {
      playNotificationChime(item.type === 'message' ? 'message' : 'activity');
      setLiveBannerNotif(item);
      if (liveBannerTimerRef.current) {
        window.clearTimeout(liveBannerTimerRef.current);
      }
      liveBannerTimerRef.current = window.setTimeout(() => {
        setLiveBannerNotif(null);
      }, 5000);

      triggerBrowserPushNotification({
        title: `${item.actorName || item.actorHandle} · Global Video`,
        body: item.message,
        tag: item.id,
        onClick: () => openNotificationRef.current(item),
      });
    }
  }, []);

  const mergeIncomingChatMessage = useCallback(
    (
      payload: ChatBroadcastPayload,
      options?: { notifyBanner?: boolean }
    ) => {
      const me = activeIdentityRef.current;
      const isFromMe =
        payload.senderId === me.id || payload.senderHandle === me.handle;

      const partnerHandle = isFromMe
        ? payload.recipientHandle
        : payload.senderHandle;
      const partnerName = isFromMe ? payload.recipientName : payload.senderName;
      const partnerColor = isFromMe
        ? payload.recipientColor
        : payload.senderColor;
      const partnerId = isFromMe ? payload.recipientId : payload.senderId;

      const nextMsg: DirectMessage = {
        id: payload.id,
        sender: isFromMe ? 'me' : 'them',
        senderId: payload.senderId,
        senderHandle: payload.senderHandle,
        senderName: payload.senderName,
        text: payload.text,
        time: payload.time,
        audioUrl: payload.audioUrl,
        audioDurationSec: payload.audioDurationSec,
        status: payload.status ?? (payload.readAt ? 'read' : 'sent'),
        readAt: payload.readAt,
        sharedVideo: payload.sharedVideo,
      };

      if (payload.threadId === GLOBAL_LIVE_CHAT_THREAD_ID) {
        setThreads((prev) => {
          const idx = prev.findIndex(
            (t) => t.id === GLOBAL_LIVE_CHAT_THREAD_ID
          );
          if (idx >= 0) {
            const existing = prev[idx];
            if (existing.messages.some((m) => m.id === nextMsg.id)) {
              return prev;
            }
            const updated: DirectThread = {
              ...existing,
              lastActive: 'now',
              unread: !isFromMe,
              unreadCount: !isFromMe
                ? (existing.unreadCount ?? 0) + 1
                : existing.unreadCount ?? 0,
              messages: [...existing.messages, nextMsg],
            };
            return [updated, ...prev.filter((_, i) => i !== idx)];
          }
          return [
            {
              ...DEFAULT_LIVE_CHAT_THREAD,
              unread: !isFromMe,
              unreadCount: !isFromMe ? 1 : 0,
              messages: [nextMsg],
            },
            ...prev,
          ];
        });
        return;
      }

      let wasAdded = false;
      setThreads((prev) => {
        const idx = prev.findIndex(
          (t) =>
            t.id === payload.threadId ||
            t.creatorHandle === partnerHandle ||
            (partnerId && t.recipientId === partnerId)
        );
        if (idx >= 0) {
          const existing = prev[idx];
          if (existing.messages.some((m) => m.id === nextMsg.id)) {
            return prev;
          }
          wasAdded = true;
          const nextUnreadCount = !isFromMe
            ? (existing.unreadCount ?? (existing.unread ? 1 : 0)) + 1
            : existing.unreadCount ?? 0;
          const updated: DirectThread = {
            ...existing,
            lastActive: 'now',
            unread: !isFromMe || existing.unread,
            unreadCount: nextUnreadCount,
            messages: [...existing.messages, nextMsg],
          };
          return [updated, ...prev.filter((_, i) => i !== idx)];
        }
        wasAdded = true;
        const created: DirectThread = {
          id: payload.threadId,
          recipientId: partnerId,
          creatorHandle: partnerHandle,
          creatorName: partnerName,
          creatorColor: partnerColor,
          lastActive: 'now',
          unread: !isFromMe,
          unreadCount: !isFromMe ? 1 : 0,
          messages: [nextMsg],
        };
        return [created, ...prev];
      });

      if (
        options?.notifyBanner &&
        wasAdded &&
        !isFromMe &&
        activeNavRef.current !== 'inbox'
      ) {
        const previewMsg = payload.sharedVideo
          ? 'Sent you a video'
          : payload.audioUrl
          ? 'Sent you a voice message'
          : payload.text || 'New message';
        playNotificationChime('message');
        const bannerNotif: InboxNotification = {
          id: `dm-banner-${payload.id}`,
          type: 'message',
          actorId: payload.senderId,
          actorHandle: payload.senderHandle,
          actorName: payload.senderName,
          actorColor: payload.senderColor,
          message: previewMsg,
          timestamp: 'Just now',
          unread: true,
          threadId: payload.threadId,
        };
        setLiveBannerNotif(bannerNotif);
        if (liveBannerTimerRef.current) {
          window.clearTimeout(liveBannerTimerRef.current);
        }
        liveBannerTimerRef.current = window.setTimeout(() => {
          setLiveBannerNotif(null);
        }, 5000);
      }
    },
    []
  );

  // Connect real-time WebSocket stream & Supabase Realtime stream
  useEffect(() => {
    realtimeClient.connect({
      onInit: ({
        videoStats,
        chatHistory,
        publishedVideos,
        onlineUserIds: onlineIds,
        liveStreams: initialStreams,
        liveComments: initialLiveComments,
      }) => {
        if (onlineIds) setOnlineUserIds(onlineIds);
        if (initialStreams) setLiveStreams(initialStreams);
        if (initialLiveComments) setLiveCommentsByStream(initialLiveComments);
        if (
          (publishedVideos && publishedVideos.length > 0) ||
          (videoStats && Object.keys(videoStats).length > 0)
        ) {
          setVideos((prev) => {
            const existingIds = new Set(prev.map((v) => v.id));
            const incoming = (publishedVideos ?? []).filter(
              (v) => !existingIds.has(v.id)
            );
            const merged =
              incoming.length > 0
                ? sortVideosByTrending([...incoming, ...prev])
                : prev;
            if (!videoStats || Object.keys(videoStats).length === 0) {
              return merged;
            }
            return merged.map((v) => {
              const s = videoStats[v.id];
              if (!s) return v;
              const existingCommentIds = new Set(v.comments.map((c) => c.id));
              const newComments = (s.extraComments ?? []).filter(
                (c) => !existingCommentIds.has(c.id)
              );
              return {
                ...v,
                likes: Math.max(0, v.likes + (s.likesDelta ?? 0)),
                shares: Math.max(0, v.shares + (s.sharesDelta ?? 0)),
                reposts: Math.max(0, v.reposts + (s.repostsDelta ?? 0)),
                commentsCount: Math.max(
                  v.commentsCount + newComments.length,
                  v.comments.length + newComments.length
                ),
                comments: [...newComments, ...v.comments],
              };
            });
          });
        }
        if (chatHistory) {
          Object.values(chatHistory).forEach((list) => {
            list.forEach((msg) => mergeIncomingChatMessage(msg));
          });
        }
      },
      onVideoLike: (videoId, delta) => {
        setVideos((prev) =>
          prev.map((v) =>
            v.id === videoId
              ? { ...v, likes: Math.max(0, v.likes + delta) }
              : v
          )
        );
      },
      onVideoComment: (videoId, comment) => {
        setVideos((prev) =>
          prev.map((v) => {
            if (v.id !== videoId) return v;
            if (v.comments.some((c) => c.id === comment.id)) return v;
            return {
              ...v,
              commentsCount: v.commentsCount + 1,
              comments: [comment, ...v.comments],
            };
          })
        );
      },
      onVideoShare: (videoId) => {
        setVideos((prev) =>
          prev.map((v) =>
            v.id === videoId ? { ...v, shares: v.shares + 1 } : v
          )
        );
      },
      onVideoRepost: (videoId, delta) => {
        setVideos((prev) =>
          prev.map((v) =>
            v.id === videoId
              ? { ...v, reposts: Math.max(0, v.reposts + delta) }
              : v
          )
        );
      },
      onVideoPublished: (video) => {
        setVideos((prev) =>
          prev.some((v) => v.id === video.id)
            ? prev
            : sortVideosByTrending([video, ...prev])
        );
      },
      onChatMessage: (payload) => {
        mergeIncomingChatMessage(payload, { notifyBanner: true });
      },
      onChatTyping: ({ threadId, senderId, isTyping }) => {
        const me = activeIdentityRef.current;
        if (senderId === me.id) return;
        setTypingByThread((prev) => ({ ...prev, [threadId]: isTyping }));
      },
      onChatRead: ({ threadId, readerId, readAt }) => {
        const me = activeIdentityRef.current;
        if (readerId === me.id) return;
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.sender === 'me'
                      ? { ...m, status: 'read', readAt }
                      : m
                  ),
                }
              : t
          )
        );
      },
      onPresenceUpdate: (onlineIds) => {
        setOnlineUserIds(onlineIds);
      },
      onLiveStreams: (streams) => {
        setLiveStreams(streams);
      },
      onLiveStats: (streamId, viewerCount, likesCount) => {
        setLiveStreams((prev) =>
          prev.map((s) =>
            s.id === streamId ? { ...s, viewerCount, likesCount } : s
          )
        );
      },
      onLiveEnded: (streamId) => {
        setLiveStreams((prev) => prev.filter((s) => s.id !== streamId));
      },
      onLiveComment: (streamId, comment) => {
        setLiveCommentsByStream((prev) => {
          const list = prev[streamId] ?? [];
          if (list.some((c) => c.id === comment.id)) return prev;
          return { ...prev, [streamId]: [...list, comment] };
        });
      },
      onNotification: (recipientId, notif) => {
        const me = activeIdentityRef.current;
        if (recipientId !== me.id || notif.actorId === me.id) return;
        pushIncomingNotification(notif);
      },
    });

    const unsubscribeSupabase = subscribeToSupabaseRealtime({
      currentUserId: authUser?.id ?? null,
      onVideoInserted: (video) => {
        setVideos((prev) =>
          prev.some((v) => v.id === video.id || v.videoUrl === video.videoUrl)
            ? prev
            : sortVideosByTrending([video, ...prev])
        );
      },
      onVideoCountsUpdated: (row) => {
        setVideos((prev) =>
          prev.map((v) =>
            v.id === row.id
              ? {
                  ...v,
                  likes: Math.max(0, row.likes_count ?? v.likes),
                  commentsCount: Math.max(
                    row.comments_count ?? v.commentsCount,
                    v.comments.length
                  ),
                  shares: Math.max(0, row.shares_count ?? v.shares),
                  reposts: Math.max(0, row.reposts_count ?? v.reposts),
                }
              : v
          )
        );
      },
      onCommentInserted: (videoId, comment) => {
        setVideos((prev) =>
          prev.map((v) => {
            if (v.id !== videoId) return v;
            if (v.comments.some((c) => c.id === comment.id)) return v;
            return {
              ...v,
              commentsCount: Math.max(v.commentsCount + 1, v.comments.length + 1),
              comments: [comment, ...v.comments],
            };
          })
        );
      },
      onDirectMessageInserted: (row) => {
        const me = activeIdentityRef.current;
        if (row.senderId !== me.id && row.recipientId !== me.id) return;
        const d = new Date(row.createdAt);
        const time = `${String(d.getHours()).padStart(2, '0')}:${String(
          d.getMinutes()
        ).padStart(2, '0')}`;
        const partnerId = row.senderId === me.id ? row.recipientId : row.senderId;
        const dirMatch = directoryCreators.find((c) => c.id === partnerId);
        mergeIncomingChatMessage(
          {
            id: row.id,
            threadId: row.threadKey,
            recipientId: partnerId,
            recipientHandle: dirMatch?.handle ?? '@creator',
            recipientName: dirMatch?.displayName ?? 'Creator',
            recipientColor: dirMatch?.avatarColor ?? '#2B3344',
            senderId: row.senderId,
            senderHandle:
              row.senderId === me.id
                ? me.handle
                : dirMatch?.handle ?? '@creator',
            senderName:
              row.senderId === me.id
                ? me.name
                : dirMatch?.displayName ?? 'Creator',
            senderColor:
              row.senderId === me.id
                ? me.color
                : dirMatch?.avatarColor ?? '#2B3344',
            text: row.text,
            time,
            audioUrl: row.audioUrl,
            audioDurationSec: row.audioDurationSec,
            status: row.readAt ? 'read' : 'sent',
            readAt: row.readAt,
            sharedVideo: row.sharedVideo,
          },
          { notifyBanner: true }
        );
      },
      onDirectMessageUpdated: ({ id, threadKey, readAt }) => {
        if (!readAt) return;
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadKey
              ? {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === id ? { ...m, status: 'read', readAt } : m
                  ),
                }
              : t
          )
        );
      },
      onNotificationInserted: (notif) => {
        const me = activeIdentityRef.current;
        if (notif.actorId === me.id) return;
        pushIncomingNotification(notif);
      },
    });

    return () => {
      realtimeClient.disconnect();
      unsubscribeSupabase();
    };
  }, [
    mergeIncomingChatMessage,
    directoryCreators,
    authUser?.id,
    pushIncomingNotification,
  ]);

  // Load Supabase session + remote trending videos + directory + notifications + DM history
  useEffect(() => {
    let active = true;

    const syncSession = async (user: SupabaseUser | null) => {
      if (!active) return;
      setAuthUser(user);
      try {
        let profile: Creator | null = null;
        if (user) {
          if (!user.is_anonymous && !linkedAccountIdsRef.current.has(user.id)) {
            linkedAccountIdsRef.current.add(user.id);
            const priorGuest = getOrCreateGuestProfile();
            const { linkedLikes, linkedVideos } =
              await linkGuestActivityToAccount({
                user,
                guestProfile: priorGuest,
              });
            if (active && (linkedLikes > 0 || linkedVideos > 0)) {
              showToast('Guest likes and videos linked to your account');
            }
          }

          profile = await ensureUserProfile(user);
          if (active && profile) {
            setUserProfile({ ...profile, isRegistered: !user.is_anonymous });
          }
        } else if (active) {
          setUserProfile(getOrCreateGuestProfile());
        }

        const [
          { videos: remoteVideos, error: remoteVideosError },
          creatorsList,
          remoteFollows,
          remoteNotifs,
        ] = await Promise.all([
          fetchRemoteVideos(user?.id),
          fetchCreatorDirectory(user?.id),
          user ? fetchUserFollows(user.id) : Promise.resolve<string[]>([]),
          user
            ? fetchUserNotifications(user.id)
            : Promise.resolve<InboxNotification[]>([]),
        ]);
        if (!active) return;

        setFeedError(remoteVideosError);
        setDirectoryCreators(creatorsList);
        if (remoteFollows.length > 0) {
          setFollowedCreatorIds((prev) =>
            Array.from(new Set([...prev, ...remoteFollows]))
          );
        }
        if (remoteNotifs.length > 0) {
          setNotifications((prev) => {
            const seen = new Set(remoteNotifs.map((n) => n.id));
            return [
              ...remoteNotifs,
              ...prev.filter((n) => !seen.has(n.id) && !n.id.startsWith('notif-')),
            ];
          });
        }

        const guestAct = getGuestActivity();
        const guestLiked = new Set(guestAct.likedVideoIds);
        const guestReposted = new Set(guestAct.repostedVideoIds);
        const guestBookmarked = new Set(guestAct.bookmarkedVideoIds);

        setVideos((prev) => {
          const remoteIds = new Set(remoteVideos.map((rv) => rv.id));
          const localAndLive = prev.filter(
            (v) =>
              (!v.isRemote || v.id.startsWith('vid-live-')) &&
              !remoteIds.has(v.id)
          );
          const merged = sortVideosByTrending([
            ...remoteVideos,
            ...localAndLive,
          ]);
          return merged.map((v) => ({
            ...v,
            likedByMe: v.likedByMe || guestLiked.has(v.id),
            repostedByMe: v.repostedByMe || guestReposted.has(v.id),
            bookmarkedByMe: v.bookmarkedByMe || guestBookmarked.has(v.id),
            creator:
              user &&
              profile &&
              v.creator.id.startsWith('guest-') &&
              v.isUserUpload
                ? profile
                : v.creator,
          }));
        });

        if (user) {
          const dmRows = await fetchUserDirectMessages(user.id);
          if (!active) return;
          dmRows.forEach((row) => {
            const partnerId =
              row.senderId === user.id ? row.recipientId : row.senderId;
            const partner = creatorsList.find((c) => c.id === partnerId);
            const d = new Date(row.createdAt);
            mergeIncomingChatMessage({
              id: row.id,
              threadId: row.threadKey,
              recipientId: partnerId,
              recipientHandle: partner?.handle ?? '@creator',
              recipientName: partner?.displayName ?? 'Creator',
              recipientColor: partner?.avatarColor ?? '#2B3344',
              senderId: row.senderId,
              senderHandle:
                row.senderId === user.id
                  ? profile?.handle ?? '@me'
                  : partner?.handle ?? '@creator',
              senderName:
                row.senderId === user.id
                  ? profile?.displayName ?? 'Me'
                  : partner?.displayName ?? 'Creator',
              senderColor:
                row.senderId === user.id
                  ? profile?.avatarColor ?? '#2B3344'
                  : partner?.avatarColor ?? '#2B3344',
              text: row.text,
              time: `${String(d.getHours()).padStart(2, '0')}:${String(
                d.getMinutes()
              ).padStart(2, '0')}`,
              audioUrl: row.audioUrl,
              audioDurationSec: row.audioDurationSec,
              status: row.readAt ? 'read' : 'sent',
              readAt: row.readAt,
              sharedVideo: row.sharedVideo,
            });
          });
        }
      } catch (err) {
        if (active) {
          setFeedError(
            err instanceof Error
              ? `Supabase connection error: ${err.message}`
              : 'Could not reach Supabase to load videos.'
          );
        }
      }
    };

    supabase.auth
      .getSession()
      .then(({ data }) => {
        const existingUser = data.session?.user ?? null;
        syncSession(existingUser);
        if (!existingUser) {
          const guest = getOrCreateGuestProfile();
          supabase.auth
            .signInAnonymously({
              options: {
                data: {
                  full_name: guest.displayName,
                  display_name: guest.displayName,
                  handle: guest.handle,
                },
              },
            })
            .catch(() => {});
        }
      })
      .catch(() => {});

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncSession(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [mergeIncomingChatMessage]);

  const handleJumpToVideo = useCallback(
    (videoId: string) => {
      setActiveCategory('For You');
      setActiveNav('home');
      setVideos((prev) => {
        const idx = prev.findIndex((v) => v.id === videoId);
        const targetIdx = idx >= 0 ? idx : 0;
        setActiveIndex(targetIdx);
        window.requestAnimationFrame(() => {
          if (feedScrollRef.current) {
            feedScrollRef.current.scrollTo({
              top: targetIdx * feedScrollRef.current.clientHeight,
              behavior: 'auto',
            });
          }
        });
        return prev;
      });
    },
    []
  );

  // Handle Deep Links (?v=..., /video/..., ?profile=..., /u/...)
  useEffect(() => {
    const resolveDeepLink = async () => {
      const url = new URL(window.location.href);
      const videoParam =
        url.searchParams.get('v') ||
        (url.pathname.startsWith('/video/')
          ? decodeURIComponent(url.pathname.replace('/video/', ''))
          : null);
      const profileParam =
        url.searchParams.get('profile') ||
        (url.pathname.startsWith('/u/')
          ? decodeURIComponent(url.pathname.replace('/u/', ''))
          : null);

      const linkKey = `${videoParam ?? ''}|${profileParam ?? ''}`;
      if (!videoParam && !profileParam) return;
      if (handledDeepLinkRef.current === linkKey) return;

      if (videoParam) {
        const foundLocal = videos.find((v) => v.id === videoParam);
        if (foundLocal) {
          handledDeepLinkRef.current = linkKey;
          handleJumpToVideo(foundLocal.id);
          return;
        }
        const remote = await fetchVideoById(videoParam, authUser?.id);
        if (remote) {
          handledDeepLinkRef.current = linkKey;
          setVideos((prev) =>
            prev.some((v) => v.id === remote.id) ? prev : [remote, ...prev]
          );
          handleJumpToVideo(remote.id);
        }
      } else if (profileParam) {
        const norm = profileParam.trim().toLowerCase();
        const normHandle = norm.startsWith('@') ? norm : `@${norm}`;
        const localCandidates: Creator[] = [
          ...Object.values(SEED_CREATORS),
          ...directoryCreators,
          ...videos.map((v) => v.creator),
          ...(userProfile ? [userProfile] : []),
          CURRENT_USER,
        ];
        const localMatch = localCandidates.find(
          (c) =>
            c.id === profileParam ||
            c.handle.toLowerCase() === normHandle ||
            c.handle.toLowerCase() === norm
        );
        if (localMatch) {
          handledDeepLinkRef.current = linkKey;
          setInspectedCreator(localMatch);
          return;
        }
        const remoteCreator = await fetchCreatorByHandleOrId(profileParam);
        if (remoteCreator) {
          handledDeepLinkRef.current = linkKey;
          setInspectedCreator(remoteCreator);
        }
      }
    };

    resolveDeepLink();
    const onPopState = () => {
      handledDeepLinkRef.current = null;
      resolveDeepLink();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [videos, directoryCreators, userProfile, authUser?.id, handleJumpToVideo]);

  const openAuthModal = useCallback(
    (reason?: string, mode: 'signup' | 'login' = 'signup') => {
      setAuthReason(reason ?? null);
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    []
  );

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUserProfile(getOrCreateGuestProfile());
    showToast('Switched to guest profile');
  };

  // FYP & Trending refresh
  const handleRefreshTrending = useCallback(async () => {
    setActiveCategory('For You');
    setActiveIndex(0);
    setVideos((prev) => sortVideosByTrending(prev));
    if (feedScrollRef.current) {
      feedScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    try {
      const { videos: remoteVideos, error: remoteError } =
        await fetchRemoteVideos(authUser?.id);
      setFeedError(remoteError);
      setVideos((prev) => {
        const remoteIds = new Set(remoteVideos.map((rv) => rv.id));
        const localAndLive = prev.filter(
          (v) =>
            (!v.isRemote || v.id.startsWith('vid-live-')) &&
            !remoteIds.has(v.id)
        );
        return sortVideosByTrending([...remoteVideos, ...localAndLive]);
      });
    } catch (err) {
      setFeedError(
        err instanceof Error
          ? `Failed to refresh videos: ${err.message}`
          : 'Failed to refresh videos from Supabase.'
      );
    }
    showToast('For You updated with trending videos');
  }, [authUser?.id, showToast]);

  const handleSelectCategory = (category: CategoryTab) => {
    setActiveCategory(category);
    setActiveIndex(0);
    if (category === 'For You') {
      setVideos((prev) => sortVideosByTrending(prev));
      fetchRemoteVideos(authUser?.id)
        .then(({ videos: remoteVideos, error: remoteError }) => {
          setFeedError(remoteError);
          setVideos((prev) => {
            const remoteIds = new Set(remoteVideos.map((rv) => rv.id));
            const localAndLive = prev.filter(
              (v) =>
                (!v.isRemote || v.id.startsWith('vid-live-')) &&
                !remoteIds.has(v.id)
            );
            return sortVideosByTrending([...remoteVideos, ...localAndLive]);
          });
        })
        .catch((err) => {
          setFeedError(
            err instanceof Error
              ? err.message
              : 'Could not load videos from Supabase.'
          );
        });
    }
    if (feedScrollRef.current) {
      feedScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleFeedScroll = () => {
    const container = feedScrollRef.current;
    if (!container) return;
    const height = container.clientHeight;
    if (height <= 0) return;
    const nextIndex = Math.round(container.scrollTop / height);
    if (
      nextIndex !== activeIndex &&
      nextIndex >= 0 &&
      nextIndex < filteredFeedVideos.length
    ) {
      setActiveIndex(nextIndex);
    }
  };

  // Reliable scroll-to-play detection via IntersectionObserver across touch, wheel & resize
  useEffect(() => {
    if (activeNav !== 'home') return;
    const container = feedScrollRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;

    const slides = container.querySelectorAll<HTMLElement>(
      '[data-video-slide-index]'
    );
    if (slides.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx: number | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const raw = entry.target.getAttribute('data-video-slide-index');
            const parsed = raw !== null ? Number(raw) : NaN;
            if (Number.isFinite(parsed)) {
              bestRatio = entry.intersectionRatio;
              bestIdx = parsed;
            }
          }
        }
        if (bestIdx !== null && bestRatio >= 0.55) {
          setActiveIndex((prev) => (prev !== bestIdx ? bestIdx! : prev));
        }
      },
      { root: container, threshold: [0.55, 0.75, 0.9] }
    );

    slides.forEach((slide) => observer.observe(slide));
    return () => observer.disconnect();
  }, [activeNav, filteredFeedVideos]);

  const scrollToIndex = useCallback(
    (index: number) => {
      const container = feedScrollRef.current;
      if (!container) return;
      const clamped = Math.max(
        0,
        Math.min(filteredFeedVideos.length - 1, index)
      );
      setActiveIndex(clamped);
      container.scrollTo({
        top: clamped * container.clientHeight,
        behavior: 'smooth',
      });
    },
    [filteredFeedVideos.length]
  );

  useEffect(() => {
    if (activeNav !== 'home') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeNav, activeIndex, scrollToIndex]);

  const handleToggleLike = async (videoId: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target) return;

    const nextLiked = !target.likedByMe;
    const delta = nextLiked ? 1 : -1;
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? {
              ...v,
              likedByMe: nextLiked,
              likes: Math.max(0, v.likes + delta),
            }
          : v
      )
    );
    const activeCreator = userProfile ?? getOrCreateGuestProfile();
    realtimeClient.emitLike(videoId, delta, {
      actor: {
        id: authUser?.id ?? activeCreator.id,
        handle: activeCreator.handle,
        displayName: activeCreator.displayName,
        avatarColor: activeCreator.avatarColor,
      },
      targetOwnerId: target.creator.id,
      posterUrl: target.posterUrl,
    });

    if (!authUser || authUser.is_anonymous) {
      recordGuestLike(videoId, nextLiked);
    }

    if (target.isRemote && authUser && UUID_REGEX.test(videoId)) {
      await persistLikeToggle(videoId, authUser.id, nextLiked).catch(() => {});
    }
  };

  const handleEnsureLike = async (videoId: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target || target.likedByMe) return;

    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId && !v.likedByMe
          ? {
              ...v,
              likedByMe: true,
              likes: v.likes + 1,
            }
          : v
      )
    );
    const activeCreator = userProfile ?? getOrCreateGuestProfile();
    realtimeClient.emitLike(videoId, 1, {
      actor: {
        id: authUser?.id ?? activeCreator.id,
        handle: activeCreator.handle,
        displayName: activeCreator.displayName,
        avatarColor: activeCreator.avatarColor,
      },
      targetOwnerId: target.creator.id,
      posterUrl: target.posterUrl,
    });

    if (!authUser || authUser.is_anonymous) {
      recordGuestLike(videoId, true);
    }

    if (target.isRemote && authUser && UUID_REGEX.test(videoId)) {
      await persistLikeToggle(videoId, authUser.id, true).catch(() => {});
    }
  };

  const handleToggleBookmark = (videoId: string) => {
    let savedNow = false;
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        savedNow = !v.bookmarkedByMe;
        return {
          ...v,
          bookmarkedByMe: savedNow,
          bookmarks: savedNow ? v.bookmarks + 1 : Math.max(0, v.bookmarks - 1),
        };
      })
    );
    recordGuestBookmark(videoId, savedNow);
    showToast(savedNow ? 'Saved to your bookmarks' : 'Removed from bookmarks');
  };

  const handleToggleRepost = async (videoId: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target) return;

    const nextReposted = !target.repostedByMe;
    const delta = nextReposted ? 1 : -1;
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? {
              ...v,
              repostedByMe: nextReposted,
              reposts: Math.max(0, v.reposts + delta),
            }
          : v
      )
    );
    const activeCreator = userProfile ?? getOrCreateGuestProfile();
    realtimeClient.emitRepost(videoId, delta, activeCreator.handle, {
      actor: {
        id: authUser?.id ?? activeCreator.id,
        handle: activeCreator.handle,
        displayName: activeCreator.displayName,
        avatarColor: activeCreator.avatarColor,
      },
      targetOwnerId: target.creator.id,
      posterUrl: target.posterUrl,
    });
    if (!authUser || authUser.is_anonymous) {
      recordGuestRepost(videoId, nextReposted);
    }
    showToast(
      nextReposted ? 'Reposted to your followers' : 'Removed repost'
    );

    if (target.isRemote && authUser && UUID_REGEX.test(videoId)) {
      await persistRepostToggle(videoId, authUser.id, nextReposted).catch(
        () => {}
      );
    }
  };

  const handleToggleFollow = async (creatorId: string) => {
    const exists = followedCreatorIds.includes(creatorId);
    const shouldFollow = !exists;

    setFollowedCreatorIds((prev) =>
      shouldFollow
        ? prev.includes(creatorId)
          ? prev
          : [...prev, creatorId]
        : prev.filter((id) => id !== creatorId)
    );
    showToast(shouldFollow ? 'Following creator' : 'Unfollowed creator');

    const activeCreator = userProfile ?? getOrCreateGuestProfile();
    if (shouldFollow) {
      realtimeClient.emitFollow(
        {
          id: authUser?.id ?? activeCreator.id,
          handle: activeCreator.handle,
          displayName: activeCreator.displayName,
          avatarColor: activeCreator.avatarColor,
        },
        creatorId
      );
    }

    if (!authUser || authUser.is_anonymous) {
      recordGuestFollow(creatorId, shouldFollow);
    }

    if (authUser && creatorId !== authUser.id) {
      await persistFollowToggle(authUser.id, creatorId, shouldFollow).catch(
        () => {}
      );
    }
  };

  const handleAddComment = async (videoId: string, text: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target) return;

    const activeCreator = userProfile ?? getOrCreateGuestProfile();
    const actorMeta = {
      id: authUser?.id ?? activeCreator.id,
      handle: activeCreator.handle,
      displayName: activeCreator.displayName,
      avatarColor: activeCreator.avatarColor,
    };

    if (target.isRemote && authUser && UUID_REGEX.test(videoId)) {
      const { comment } = await persistComment(
        videoId,
        authUser.id,
        text,
        activeCreator
      );
      if (comment) {
        setVideos((prev) =>
          prev.map((v) => {
            if (v.id !== videoId) return v;
            if (v.comments.some((c) => c.id === comment.id)) return v;
            return {
              ...v,
              commentsCount: v.commentsCount + 1,
              comments: [comment, ...v.comments],
            };
          })
        );
        realtimeClient.emitComment(videoId, comment, {
          actor: actorMeta,
          targetOwnerId: target.creator.id,
          posterUrl: target.posterUrl,
        });
        return;
      }
    }

    const newComment = {
      id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorHandle: activeCreator.handle,
      authorName: activeCreator.displayName,
      authorColor: activeCreator.avatarColor,
      text,
      createdAt: 'Just now',
      likes: 0,
      likedByMe: false,
    };

    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        return {
          ...v,
          commentsCount: v.commentsCount + 1,
          comments: [newComment, ...v.comments],
        };
      })
    );
    realtimeClient.emitComment(videoId, newComment, {
      actor: actorMeta,
      targetOwnerId: target.creator.id,
      posterUrl: target.posterUrl,
    });
  };

  const handleToggleCommentLike = (videoId: string, commentId: string) => {
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        return {
          ...v,
          comments: v.comments.map((c) => {
            if (c.id !== commentId) return c;
            const nextLiked = !c.likedByMe;
            return {
              ...c,
              likedByMe: nextLiked,
              likes: nextLiked ? c.likes + 1 : Math.max(0, c.likes - 1),
            };
          }),
        };
      })
    );
  };

  const handleShareComplete = (videoId: string, label: string) => {
    const target = videos.find((v) => v.id === videoId);
    const activeCreator = userProfile ?? getOrCreateGuestProfile();
    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, shares: v.shares + 1 } : v))
    );
    realtimeClient.emitShare(videoId, {
      actor: {
        id: authUser?.id ?? activeCreator.id,
        handle: activeCreator.handle,
        displayName: activeCreator.displayName,
        avatarColor: activeCreator.avatarColor,
      },
      targetOwnerId: target?.creator.id,
      posterUrl: target?.posterUrl,
    });
    if (UUID_REGEX.test(videoId)) {
      persistShareIncrement(videoId);
    }
    showToast(label);
  };

  const handleDownloadVideo = useCallback(
    async (video: VideoItem) => {
      showToast('Downloading video...');
      const status = await downloadVideoFile(
        video.videoUrl,
        `${video.creator.handle}-${video.id}`
      );
      showToast(
        status === 'downloaded' ? 'Video saved to device' : 'Download started'
      );
    },
    [showToast]
  );

  const ensureThreadForCreator = useCallback(
    (creator: Creator): string => {
      const me = activeIdentityRef.current;
      const uuidRe =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const derivedThreadId =
        uuidRe.test(me.id) && uuidRe.test(creator.id)
          ? makePairThreadKey(me.id, creator.id)
          : `dm-${creator.id}`;

      const existingMatch = threads.find(
        (t) =>
          t.id === derivedThreadId ||
          t.recipientId === creator.id ||
          t.creatorHandle === creator.handle
      );
      if (existingMatch) {
        return existingMatch.id;
      }

      setThreads((prev) => {
        if (
          prev.some(
            (t) =>
              t.id === derivedThreadId ||
              t.recipientId === creator.id ||
              t.creatorHandle === creator.handle
          )
        ) {
          return prev;
        }
        const created: DirectThread = {
          id: derivedThreadId,
          recipientId: creator.id,
          creatorHandle: creator.handle,
          creatorName: creator.displayName,
          creatorColor: creator.avatarColor,
          lastActive: 'now',
          unread: false,
          messages: [],
        };
        return [created, ...prev];
      });
      return derivedThreadId;
    },
    [threads]
  );

  const handleSendVideoDM = (
    recipient: Creator,
    video: VideoItem,
    note?: string
  ) => {
    const me = activeIdentityRef.current;
    const threadId = ensureThreadForCreator(recipient);
    const messageId = `msg-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const timeStr = formatClockNow();

    const sharedVideo: SharedVideoPreview = {
      videoId: video.id,
      videoUrl: video.videoUrl,
      posterUrl: video.posterUrl,
      caption: video.caption,
      creatorHandle: video.creator.handle,
      creatorName: video.creator.displayName,
      audioTitle: video.audioTitle,
    };

    const text = note?.trim() || '';

    const payload: ChatBroadcastPayload = {
      id: messageId,
      threadId,
      recipientId: recipient.id,
      recipientHandle: recipient.handle,
      recipientName: recipient.displayName,
      recipientColor: recipient.avatarColor,
      senderId: me.id,
      senderHandle: me.handle,
      senderName: me.name,
      senderColor: me.color,
      text,
      time: timeStr,
      sharedVideo,
    };

    mergeIncomingChatMessage(payload);
    realtimeClient.emitChatMessage(payload);

    if (authUser) {
      persistDirectMessage({
        senderId: authUser.id,
        recipientId: recipient.id,
        text,
        sharedVideo,
      });
    }
  };

  const handleOpenChatWithCreator = (creator: Creator) => {
    const threadId = ensureThreadForCreator(creator);
    setInboxOpenThreadId(threadId);
    setActiveNav('inbox');
  };

  const handlePublishVideo = (newVideo: VideoItem) => {
    setVideos((prev) => [
      newVideo,
      ...prev.filter((v) => v.id !== newVideo.id),
    ]);
    if (!authUser || authUser.is_anonymous) {
      recordGuestVideoUpload(newVideo);
    }
    realtimeClient.emitVideoPublished(newVideo);
    setActiveCategory('For You');
    setActiveNav('home');
    setActiveIndex(0);
    window.requestAnimationFrame(() => {
      if (feedScrollRef.current) {
        feedScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
    });
    showToast('Video published to For You feed');
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    setThreads((prev) =>
      prev.map((t) => ({ ...t, unread: false, unreadCount: 0 }))
    );
    if (authUser) {
      markNotificationsRead(authUser.id);
    }
    showToast('Notifications & inbox marked as read');
  };

  const handleMarkThreadRead = useCallback(
    (threadId: string) => {
      const me = activeIdentityRef.current;
      let targetRecipientId: string | undefined;
      let readMessageIds: string[] = [];

      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== threadId) return t;
          targetRecipientId = t.recipientId;
          readMessageIds = t.messages
            .filter((m) => m.sender === 'them')
            .map((m) => m.id);
          return {
            ...t,
            unread: false,
            unreadCount: 0,
            messages: t.messages.map((m) =>
              m.sender === 'them' ? { ...m, status: 'read' } : m
            ),
          };
        })
      );

      if (threadId !== GLOBAL_LIVE_CHAT_THREAD_ID) {
        realtimeClient.emitChatRead({
          threadId,
          readerId: me.id,
          recipientId: targetRecipientId,
          messageIds: readMessageIds,
        });
        if (authUser) {
          markDirectMessagesReadInSupabase(threadId, authUser.id);
        }
      }
    },
    [authUser]
  );

  const handleTypingChange = useCallback(
    (threadId: string, isTyping: boolean) => {
      const me = activeIdentityRef.current;
      const target = threads.find((t) => t.id === threadId);
      realtimeClient.emitChatTyping({
        threadId,
        senderId: me.id,
        senderHandle: me.handle,
        recipientId: target?.recipientId,
        isTyping,
      });
    },
    [threads]
  );

  const handleRequestPushAlerts = async () => {
    const next = await requestBrowserPushPermission();
    setPushStatus(next);
    if (next === 'granted') {
      showToast('Push notifications enabled');
    } else if (next === 'denied') {
      showToast('Browser notifications blocked in settings');
    }
  };

  const handleOpenNotification = useCallback(
    (item: InboxNotification) => {
      setLiveBannerNotif(null);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n))
      );
      if (authUser) {
        markNotificationsRead(authUser.id, item.id);
      }

      if (item.type === 'message' || item.threadId) {
        const matchedThread = threads.find(
          (t) =>
            (item.threadId && t.id === item.threadId) ||
            (item.actorId && t.recipientId === item.actorId) ||
            t.creatorHandle.toLowerCase() === item.actorHandle.toLowerCase()
        );
        const targetThreadId =
          matchedThread?.id ??
          ensureThreadForCreator({
            id: item.actorId || `notif-actor-${item.actorHandle}`,
            handle: item.actorHandle,
            displayName: item.actorName || item.actorHandle,
            bio: '',
            avatarColor: item.actorColor || '#2B3344',
            verified: false,
            followers: 0,
            following: 0,
          });
        setInboxOpenThreadId(targetThreadId);
        setActiveNav('inbox');
        return;
      }

      if (item.type === 'follow') {
        const candidate =
          directoryCreators.find(
            (c) =>
              (item.actorId && c.id === item.actorId) ||
              c.handle.toLowerCase() === item.actorHandle.toLowerCase()
          ) ??
          Object.values(SEED_CREATORS).find(
            (c) => c.handle.toLowerCase() === item.actorHandle.toLowerCase()
          ) ??
          videos.find(
            (v) =>
              (item.actorId && v.creator.id === item.actorId) ||
              v.creator.handle.toLowerCase() === item.actorHandle.toLowerCase()
          )?.creator ?? {
            id: item.actorId || `creator-${item.actorHandle}`,
            handle: item.actorHandle,
            displayName: item.actorName || item.actorHandle,
            bio: 'Global Video creator',
            avatarColor: item.actorColor || '#2B3344',
            verified: false,
            followers: 0,
            following: 0,
          };
        setInspectedCreator(candidate);
        return;
      }

      if (item.videoId) {
        handleJumpToVideo(item.videoId);
        if (item.type === 'comment' || item.type === 'mention') {
          setHighlightCommentId(item.commentId ?? null);
          setCommentsVideoId(item.videoId);
        } else {
          setHighlightCommentId(null);
        }
      }
    },
    [
      authUser,
      directoryCreators,
      ensureThreadForCreator,
      handleJumpToVideo,
      threads,
      videos,
    ]
  );

  useEffect(() => {
    openNotificationRef.current = handleOpenNotification;
  }, [handleOpenNotification]);

  const handleSendMessage = (
    threadId: string,
    text: string,
    options?: { audioUrl?: string; audioDurationSec?: number }
  ) => {
    const me = activeIdentityRef.current;
    const targetThread = threads.find((t) => t.id === threadId);
    if (!targetThread) return;

    const messageId = `msg-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const timeStr = formatClockNow();

    const payload: ChatBroadcastPayload = {
      id: messageId,
      threadId: targetThread.id,
      recipientId: targetThread.recipientId,
      recipientHandle: targetThread.creatorHandle,
      recipientName: targetThread.creatorName,
      recipientColor: targetThread.creatorColor,
      senderId: me.id,
      senderHandle: me.handle,
      senderName: me.name,
      senderColor: me.color,
      text,
      time: timeStr,
      audioUrl: options?.audioUrl,
      audioDurationSec: options?.audioDurationSec,
      status: 'sent',
    };

    mergeIncomingChatMessage(payload);
    realtimeClient.emitChatMessage(payload);

    if (
      authUser &&
      targetThread.id !== GLOBAL_LIVE_CHAT_THREAD_ID &&
      targetThread.recipientId
    ) {
      persistDirectMessage({
        senderId: authUser.id,
        recipientId: targetThread.recipientId,
        text,
        audioUrl: options?.audioUrl,
        audioDurationSec: options?.audioDurationSec,
      });
    }
  };

  const commentsSheetVideo =
    videos.find((v) => v.id === commentsVideoId) ?? null;

  return (
    <div className="h-[100dvh] w-full bg-black text-[#F5F7FA] flex overflow-hidden">
      <SplashScreen durationMs={1800} />

      {/* Desktop Left Navigation Rail */}
      <aside
        aria-label="Workspace navigation"
        className="hidden lg:flex w-60 shrink-0 flex-col justify-between border-r border-white/10 bg-[#050608] px-4 py-5"
      >
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => {
              setActiveNav('home');
              handleRefreshTrending();
            }}
            className="px-2 flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF0050] rounded-lg"
          >
            <img
              src="/icon.svg"
              alt=""
              aria-hidden="true"
              className="w-8 h-8 rounded-lg shrink-0 shadow-[0_0_16px_rgba(0,242,234,0.2)]"
            />
            <span className="text-lg font-display font-extrabold tracking-tight text-white whitespace-nowrap">
              Global Video
            </span>
          </button>

          <nav className="space-y-1">
            <DesktopNavItem
              icon={<Home className="w-5 h-5" />}
              label="Home"
              active={activeNav === 'home'}
              onClick={() => setActiveNav('home')}
            />
            <DesktopNavItem
              icon={<Compass className="w-5 h-5" />}
              label="Discover"
              active={activeNav === 'discover'}
              onClick={() => setActiveNav('discover')}
            />
            <DesktopNavItem
              icon={<Radio className="w-5 h-5" />}
              label="Live"
              active={activeNav === 'live'}
              badgeCount={liveStreams.length}
              onClick={() => {
                setLiveInitialMode('watch');
                setActiveNav('live');
              }}
            />
            <DesktopNavItem
              icon={<Plus className="w-5 h-5" />}
              label="Upload"
              active={activeNav === 'upload'}
              onClick={() => setActiveNav('upload')}
            />
            <DesktopNavItem
              icon={<MessageSquare className="w-5 h-5" />}
              label="Inbox"
              active={activeNav === 'inbox'}
              badgeCount={unreadInboxCount}
              onClick={() => setActiveNav('inbox')}
            />
            <DesktopNavItem
              icon={<User className="w-5 h-5" />}
              label="Profile"
              active={activeNav === 'profile'}
              onClick={() => setActiveNav('profile')}
            />
          </nav>

          {/* Creators quick list */}
          <div className="pt-4 border-t border-white/10">
            <h2 className="px-2 text-xs font-semibold text-white/45 mb-2.5">
              Creators
            </h2>
            <div className="space-y-1">
              {Object.values(SEED_CREATORS).map((creator) => {
                const following = followedCreatorIds.includes(creator.id);
                return (
                  <button
                    key={creator.id}
                    type="button"
                    onClick={() => setInspectedCreator(creator)}
                    className="w-full px-2 py-2 rounded-xl flex items-center gap-2.5 hover:bg-white/5 transition-colors text-left"
                  >
                    <CreatorAvatar
                      name={creator.displayName}
                      handle={creator.handle}
                      color={creator.avatarColor}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white/90 truncate">
                        {creator.displayName}
                      </div>
                      <div className="text-[11px] text-white/45 truncate">
                        {following ? 'Following' : creator.handle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <PWAInstallButton className="w-full" />

          {(() => {
            const activeSidebarProfile =
              userProfile ?? getOrCreateGuestProfile();
            const isSignedAccount =
              Boolean(authUser && !authUser.is_anonymous) ||
              Boolean(activeSidebarProfile.isRegistered);
            return (
              <div className="space-y-2">
                {!isSignedAccount && (
                  <button
                    type="button"
                    onClick={() =>
                      openAuthModal(
                        'Save likes and videos permanently in 1 tap.',
                        'signup'
                      )
                    }
                    className="w-full h-10 px-3 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] hover:opacity-95 text-white text-xs font-semibold flex items-center justify-center transition-opacity"
                  >
                    Quick Sign Up / Google
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveNav('profile')}
                  className="w-full px-2 py-2 rounded-xl hover:bg-white/5 flex items-center gap-2.5 transition-colors text-left"
                >
                  <CreatorAvatar
                    name={activeSidebarProfile.displayName}
                    handle={activeSidebarProfile.handle}
                    avatarUrl={activeSidebarProfile.avatarUrl}
                    color={activeSidebarProfile.avatarColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {activeSidebarProfile.fullName ||
                        activeSidebarProfile.displayName}
                    </div>
                    <div className="text-[11px] text-white/50 truncate">
                      {activeSidebarProfile.handle}
                    </div>
                  </div>
                </button>
              </div>
            );
          })()}
        </div>
      </aside>

      {/* Main Content Stage */}
      <main className="flex-1 min-w-0 h-full relative flex flex-col">
        {activeNav === 'home' && (
          <div className="flex-1 h-full flex flex-col lg:flex-row overflow-hidden">
            {/* Center Video Column */}
            <div className="relative flex-1 h-full flex flex-col items-center justify-center bg-black">
              {/* Mobile Top Category Tabs overlay */}
              <div className="lg:hidden w-full">
                <TopCategoryTabs
                  activeCategory={activeCategory}
                  onSelectCategory={handleSelectCategory}
                  onRefreshTrending={handleRefreshTrending}
                  onOpenLive={() => {
                    setLiveInitialMode('watch');
                    setActiveNav('live');
                  }}
                  liveCount={liveStreams.length}
                  onOpenSearch={() => {
                    setDiscoverInitialQuery('');
                    setActiveNav('discover');
                  }}
                  variant="overlay"
                />
              </div>

              {/* Desktop Top Category Tabs above stage */}
              <div className="hidden lg:block w-full">
                <TopCategoryTabs
                  activeCategory={activeCategory}
                  onSelectCategory={handleSelectCategory}
                  onRefreshTrending={handleRefreshTrending}
                  onOpenLive={() => {
                    setLiveInitialMode('watch');
                    setActiveNav('live');
                  }}
                  liveCount={liveStreams.length}
                  onOpenSearch={() => {
                    setDiscoverInitialQuery('');
                    setActiveNav('discover');
                  }}
                  variant="desktop"
                />
              </div>

              {/* Vertical Snap Video Container */}
              <div className="relative flex-1 w-full flex items-center justify-center lg:py-4 overflow-hidden">
                <div
                  ref={feedScrollRef}
                  onScroll={handleFeedScroll}
                  className="w-full h-full lg:h-full lg:max-h-[calc(100dvh-5.5rem)] lg:w-auto lg:aspect-[9/16] lg:rounded-2xl lg:border lg:border-white/10 lg:shadow-2xl overflow-y-scroll snap-y snap-mandatory no-scrollbar bg-black"
                >
                  {filteredFeedVideos.length === 0 ? (
                    <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center space-y-3">
                      <p className="text-sm font-medium text-white/80">
                        No clips in {activeCategory} yet
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSelectCategory('For You')}
                        className="h-10 px-4 rounded-xl bg-[#FF2E54] text-white text-xs font-semibold"
                      >
                        Return to For You
                      </button>
                    </div>
                  ) : (
                    filteredFeedVideos.map((video, idx) => (
                      <VideoCard
                        key={video.id}
                        slideIndex={idx}
                        video={video}
                        isActive={idx === activeIndex && activeNav === 'home'}
                        isMuted={isMuted}
                        isFollowing={followedCreatorIds.includes(
                          video.creator.id
                        )}
                        onToggleMute={() => setIsMuted((prev) => !prev)}
                        onToggleLike={handleToggleLike}
                        onEnsureLike={handleEnsureLike}
                        onToggleBookmark={handleToggleBookmark}
                        onToggleRepost={handleToggleRepost}
                        onToggleFollow={handleToggleFollow}
                        onOpenComments={(id) => setCommentsVideoId(id)}
                        onOpenShare={(v) => setShareVideo(v)}
                        onDownloadVideo={handleDownloadVideo}
                        onSelectCreator={(c) => setInspectedCreator(c)}
                        onSelectHashtag={(tag) => {
                          setDiscoverInitialQuery(tag);
                          setActiveNav('discover');
                        }}
                      />
                    ))
                  )}
                </div>

                {/* Desktop Up / Down feed controls */}
                {filteredFeedVideos.length > 1 && (
                  <div className="hidden lg:flex flex-col gap-2 ml-4">
                    <button
                      type="button"
                      onClick={() => scrollToIndex(activeIndex - 1)}
                      disabled={activeIndex === 0}
                      aria-label="Previous video"
                      className="w-11 h-11 rounded-full bg-[#181B22] border border-white/10 flex items-center justify-center text-white/85 hover:bg-[#222630] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronUp className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToIndex(activeIndex + 1)}
                      disabled={activeIndex >= filteredFeedVideos.length - 1}
                      aria-label="Next video"
                      className="w-11 h-11 rounded-full bg-[#181B22] border border-white/10 flex items-center justify-center text-white/85 hover:bg-[#222630] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronDown className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Desktop Right Comments Panel */}
            {activeVideo && (
              <aside
                aria-label="Live comments panel"
                className="hidden xl:flex w-[340px] shrink-0 border-l border-white/10 flex-col bg-[#08090D]"
              >
                <CommentsContent
                  video={activeVideo}
                  currentProfile={userProfile}
                  highlightCommentId={highlightCommentId}
                  onAddComment={handleAddComment}
                  onToggleCommentLike={handleToggleCommentLike}
                />
              </aside>
            )}
          </div>
        )}

        {activeNav === 'discover' && (
          <DiscoverView
            videos={videos}
            initialQuery={discoverInitialQuery}
            onSelectVideo={handleJumpToVideo}
          />
        )}

        {activeNav === 'live' && (
          <LiveView
            authUserId={authUser?.id ?? null}
            currentProfile={userProfile ?? getOrCreateGuestProfile()}
            liveStreams={liveStreams}
            initialCommentsByStream={liveCommentsByStream}
            initialMode={liveInitialMode}
            onLiveStreamsChange={setLiveStreams}
            onShowToast={showToast}
            onClose={() => setActiveNav('home')}
          />
        )}

        {activeNav === 'upload' && (
          <UploadView
            authUserId={authUser?.id ?? null}
            currentProfile={userProfile}
            onPublishVideo={handlePublishVideo}
            onGoLive={() => {
              setLiveInitialMode('broadcast');
              setActiveNav('live');
            }}
            onCancel={() => setActiveNav('home')}
          />
        )}

        {activeNav === 'inbox' && (
          <InboxView
            currentUserId={authUser?.id ?? userProfile?.id ?? CURRENT_USER.id}
            notifications={notifications}
            threads={threads}
            contacts={directoryCreators}
            onlineUserIds={onlineUserIds}
            typingByThread={typingByThread}
            initialThreadId={inboxOpenThreadId}
            pushStatus={pushStatus}
            soundMuted={soundMuted}
            onToggleSoundMuted={handleToggleSoundMuted}
            onRequestPushPermission={handleRequestPushAlerts}
            onClearInitialThread={() => setInboxOpenThreadId(null)}
            onMarkAllRead={handleMarkAllRead}
            onMarkThreadRead={handleMarkThreadRead}
            onTypingChange={handleTypingChange}
            onOpenNotification={handleOpenNotification}
            onSelectVideo={handleJumpToVideo}
            onSendMessage={handleSendMessage}
            onStartThreadWithCreator={ensureThreadForCreator}
          />
        )}

        {activeNav === 'profile' && (
          <ProfileView
            authUserId={authUser?.id ?? null}
            authEmail={authUser?.email ?? null}
            currentProfile={userProfile}
            videos={videos}
            followedCreatorIds={followedCreatorIds}
            soundMuted={soundMuted}
            onToggleSoundMuted={handleToggleSoundMuted}
            onProfileUpdated={(updated) => {
              setUserProfile(updated);
              setVideos((prev) =>
                prev.map((v) =>
                  v.creator.id === updated.id ? { ...v, creator: updated } : v
                )
              );
              showToast('Profile updated');
            }}
            onRequireAuth={(reason) => openAuthModal(reason)}
            onSignOut={handleSignOut}
            onSelectVideo={handleJumpToVideo}
            onOpenUpload={() => setActiveNav('upload')}
            onShareProfileLink={() => showToast('Profile deep link copied')}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <BottomNav
        activeTab={activeNav}
        onSelectTab={(tab) => {
          if (tab === 'discover') setDiscoverInitialQuery('');
          if (tab === 'live') setLiveInitialMode('watch');
          setActiveNav(tab);
        }}
        unreadInboxCount={unreadInboxCount}
        liveCount={liveStreams.length}
      />

      {/* Mobile & Tablet Comments Bottom Sheet */}
      <div className="xl:hidden">
        <CommentsSheet
          video={commentsSheetVideo}
          currentProfile={userProfile}
          highlightCommentId={highlightCommentId}
          onClose={() => {
            setCommentsVideoId(null);
            setHighlightCommentId(null);
          }}
          onAddComment={handleAddComment}
          onToggleCommentLike={handleToggleCommentLike}
        />
      </div>

      {/* Share Sheet (Deep Links + In-App DM Video Sharing + Repost) */}
      <ShareSheet
        video={shareVideo}
        contacts={directoryCreators}
        currentUserId={authUser?.id}
        onClose={() => setShareVideo(null)}
        onShareComplete={handleShareComplete}
        onSendVideoDM={handleSendVideoDM}
        onOpenChatWithCreator={handleOpenChatWithCreator}
        onRepostVideo={handleToggleRepost}
        onDownloadVideo={handleDownloadVideo}
      />

      {/* Creator Profile Modal */}
      <CreatorModal
        creator={inspectedCreator}
        videos={videos}
        isFollowing={
          inspectedCreator
            ? followedCreatorIds.includes(inspectedCreator.id)
            : false
        }
        onToggleFollow={handleToggleFollow}
        onSelectVideo={handleJumpToVideo}
        onMessageCreator={handleOpenChatWithCreator}
        onCopyProfileLink={() => showToast('Profile deep link copied')}
        onClose={() => setInspectedCreator(null)}
      />

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        reasonMessage={authReason}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthReason(null);
        }}
        onAuthSuccess={(msg, options) => {
          if (options?.localProfile) {
            const lp = options.localProfile;
            setUserProfile(lp);
            setVideos((prev) =>
              prev.map((v) =>
                v.creator.id === lp.id || v.isUserUpload
                  ? { ...v, creator: lp }
                  : v
              )
            );
          }
          if (options?.redirectToFeed) {
            setCommentsVideoId(null);
            setShareVideo(null);
            setInspectedCreator(null);
            setActiveNav('home');
            handleSelectCategory('For You');
            setActiveIndex(0);
            window.requestAnimationFrame(() => {
              if (feedScrollRef.current) {
                feedScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
              }
            });
          }
          showToast(msg);
        }}
      />

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Live Interactive Notification Pop-up Banner */}
      {liveBannerNotif && (
        <div className="fixed top-14 lg:top-4 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,380px)] rounded-2xl bg-[#10131C]/95 backdrop-blur-xl border border-[#00F2EA]/35 shadow-[0_14px_40px_rgba(0,0,0,0.75)] flex items-center gap-2 pr-2 transition-all">
          <button
            type="button"
            onClick={() => handleOpenNotification(liveBannerNotif)}
            className="flex-1 min-w-0 p-3 flex items-center gap-3 text-left hover:bg-white/[0.03] rounded-l-2xl transition-colors"
          >
            <CreatorAvatar
              name={liveBannerNotif.actorName}
              handle={liveBannerNotif.actorHandle}
              color={liveBannerNotif.actorColor}
              size="sm"
            />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                <span className="truncate">
                  {liveBannerNotif.actorName || liveBannerNotif.actorHandle}
                </span>
                <span className="text-[10px] font-semibold text-[#00F2EA] shrink-0">
                  {liveBannerNotif.type === 'message' ? 'Message' : 'Activity'}
                </span>
              </div>
              <div className="text-[11.5px] text-white/80 truncate mt-0.5">
                {liveBannerNotif.message}
              </div>
            </div>
            <span className="text-[11px] font-bold text-[#FF0050] shrink-0 whitespace-nowrap">
              {liveBannerNotif.type === 'message' ? 'Reply' : 'Open'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setLiveBannerNotif(null)}
            aria-label="Dismiss notification banner"
            className="w-8 h-8 rounded-full text-white/45 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* On-screen Supabase Error Banner */}
      {feedError && (
        <div
          role="alert"
          className="fixed top-14 lg:top-4 left-1/2 -translate-x-1/2 z-[60] w-[min(94vw,440px)] rounded-2xl bg-[#1C1116]/95 backdrop-blur-xl border border-[#FF2E54]/45 shadow-[0_14px_40px_rgba(0,0,0,0.8)] px-3.5 py-2.5 flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-[#FF2E54] shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-bold text-[#FF6B84] uppercase tracking-wide">
              Supabase Feed Error
            </div>
            <p className="text-xs text-white/90 break-words">{feedError}</p>
          </div>
          <button
            type="button"
            onClick={() => handleRefreshTrending()}
            className="h-8 px-2.5 rounded-lg bg-[#FF2E54] hover:bg-[#e82449] text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Retry</span>
          </button>
          <button
            type="button"
            onClick={() => setFeedError(null)}
            aria-label="Dismiss error"
            className="w-7 h-7 rounded-full text-white/50 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Ephemeral Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 lg:top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#181B22]/95 backdrop-blur-md border border-white/15 text-xs font-medium text-white shadow-xl pointer-events-none"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

interface DesktopNavItemProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badgeCount?: number;
  onClick: () => void;
}

function DesktopNavItem({
  icon,
  label,
  active,
  badgeCount,
  onClick,
}: DesktopNavItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`w-full h-11 px-3 rounded-xl flex items-center justify-between text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] ${
        active
          ? 'bg-white/10 text-white font-semibold'
          : 'text-white/65 hover:text-white hover:bg-white/5'
      }`}
    >
      <span className="flex items-center gap-3">
        <span className={active ? 'text-[#FF2E54]' : ''}>{icon}</span>
        <span>{label}</span>
      </span>
      {typeof badgeCount === 'number' && badgeCount > 0 && (
        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF2E54] text-white text-[11px] font-semibold tabular-nums flex items-center justify-center">
          {badgeCount}
        </span>
      )}
    </button>
  );
}
