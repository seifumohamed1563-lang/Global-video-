import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Film,
  Heart,
  MessageCircle,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  Radio,
  Repeat2,
  Send,
  Share2,
  Smile,
  Square,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SEED_CREATORS } from '../data/seedVideos';
import type { BrowserPushStatus } from '../services/pushNotifications';
import { uploadVoiceNote } from '../services/supabaseService';
import type {
  Creator,
  DirectThread,
  InboxNotification,
  NotificationType,
  SharedVideoPreview,
} from '../types';
import { CreatorAvatar } from './CreatorAvatar';

export const GLOBAL_LIVE_CHAT_THREAD_ID = 'global-live-chat';

const QUICK_EMOJIS = [
  '❤️',
  '😂',
  '🔥',
  '👏',
  '😍',
  '🙌',
  '🎉',
  '🤯',
  '👍',
  '💯',
  '✨',
  '🎬',
  '🎵',
  '🚀',
];

type NotificationFilter = 'all' | 'likes' | 'comments' | 'reposts' | 'social';

interface InboxViewProps {
  currentUserId: string;
  notifications: InboxNotification[];
  threads: DirectThread[];
  contacts?: Creator[];
  onlineUserIds?: string[];
  typingByThread?: Record<string, boolean>;
  initialThreadId?: string | null;
  pushStatus: BrowserPushStatus;
  soundMuted: boolean;
  onToggleSoundMuted: () => void;
  onRequestPushPermission: () => void;
  onClearInitialThread?: () => void;
  onMarkAllRead: () => void;
  onMarkThreadRead: (threadId: string) => void;
  onTypingChange: (threadId: string, isTyping: boolean) => void;
  onOpenNotification: (notification: InboxNotification) => void;
  onSelectVideo: (videoId: string) => void;
  onSendMessage: (
    threadId: string,
    text: string,
    options?: { audioUrl?: string; audioDurationSec?: number }
  ) => void;
  onStartThreadWithCreator: (creator: Creator) => string;
}

export function InboxView({
  currentUserId,
  notifications,
  threads,
  contacts = [],
  onlineUserIds = [],
  typingByThread = {},
  initialThreadId = null,
  pushStatus,
  soundMuted,
  onToggleSoundMuted,
  onRequestPushPermission,
  onClearInitialThread,
  onMarkAllRead,
  onMarkThreadRead,
  onTypingChange,
  onOpenNotification,
  onSelectVideo,
  onSendMessage,
  onStartThreadWithCreator,
}: InboxViewProps) {
  const [section, setSection] = useState<'activity' | 'messages' | 'live'>(
    initialThreadId
      ? initialThreadId === GLOBAL_LIVE_CHAT_THREAD_ID
        ? 'live'
        : 'messages'
      : 'activity'
  );
  const [notifFilter, setNotifFilter] = useState<NotificationFilter>('all');
  const [activeThreadId, setActiveThreadId] = useState<string | null>(
    initialThreadId && initialThreadId !== GLOBAL_LIVE_CHAT_THREAD_ID
      ? initialThreadId
      : null
  );
  const [messageDraft, setMessageDraft] = useState('');
  const [liveDraft, setLiveDraft] = useState('');
  const [showNewChatPicker, setShowNewChatPicker] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Real voice note recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingStartedAtRef = useRef<number>(0);
  const typingTimeoutRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const liveEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialThreadId) {
      if (initialThreadId === GLOBAL_LIVE_CHAT_THREAD_ID) {
        setSection('live');
        setActiveThreadId(null);
      } else {
        setSection('messages');
        setActiveThreadId(initialThreadId);
        onMarkThreadRead(initialThreadId);
      }
      onClearInitialThread?.();
    }
  }, [initialThreadId, onClearInitialThread, onMarkThreadRead]);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;
  const liveThread =
    threads.find((t) => t.id === GLOBAL_LIVE_CHAT_THREAD_ID) ?? null;
  const dmThreads = threads.filter((t) => t.id !== GLOBAL_LIVE_CHAT_THREAD_ID);

  // Mark active thread messages read automatically whenever messages arrive while viewing
  useEffect(() => {
    if (!activeThread) return;
    const hasUnread =
      activeThread.unread ||
      activeThread.messages.some(
        (m) => m.sender === 'them' && m.status !== 'read'
      );
    if (hasUnread) {
      onMarkThreadRead(activeThread.id);
    }
  }, [activeThread, activeThread?.messages.length, onMarkThreadRead]);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
      }
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => n.unread).length,
    [notifications]
  );
  const unreadDmCount = useMemo(
    () =>
      dmThreads.reduce(
        (sum, t) => sum + (t.unreadCount ?? (t.unread ? 1 : 0)),
        0
      ),
    [dmThreads]
  );

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'all') return notifications;
    if (notifFilter === 'likes') {
      return notifications.filter((n) => n.type === 'like');
    }
    if (notifFilter === 'comments') {
      return notifications.filter(
        (n) => n.type === 'comment' || n.type === 'mention'
      );
    }
    if (notifFilter === 'reposts') {
      return notifications.filter(
        (n) => n.type === 'repost' || n.type === 'share'
      );
    }
    return notifications.filter(
      (n) => n.type === 'follow' || n.type === 'message'
    );
  }, [notifications, notifFilter]);

  const onlineSet = useMemo(() => new Set(onlineUserIds), [onlineUserIds]);

  const isThreadOnline = (thread: DirectThread): boolean => {
    if (thread.isOnline) return true;
    if (thread.recipientId && onlineSet.has(thread.recipientId)) return true;
    // Seeded active creators stay reachable
    return Object.values(SEED_CREATORS).some((c) => c.id === thread.recipientId);
  };

  useEffect(() => {
    if (activeThread) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [
    activeThread?.messages.length,
    activeThreadId,
    activeThread && typingByThread[activeThread.id],
  ]);

  useEffect(() => {
    if (section === 'live' && liveThread) {
      liveEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [section, liveThread?.messages.length]);

  const allContacts = useMemo(() => {
    const map = new Map<string, Creator>();
    [...contacts, ...Object.values(SEED_CREATORS)].forEach((c) => {
      if (!map.has(c.id)) map.set(c.id, c);
    });
    return Array.from(map.values());
  }, [contacts]);

  const handleDraftChange = (val: string) => {
    setMessageDraft(val);
    if (!activeThread) return;
    onTypingChange(activeThread.id, val.trim().length > 0);
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    if (val.trim().length > 0) {
      typingTimeoutRef.current = window.setTimeout(() => {
        onTypingChange(activeThread.id, false);
      }, 2200);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !messageDraft.trim()) return;
    onSendMessage(activeThread.id, messageDraft.trim());
    onTypingChange(activeThread.id, false);
    setMessageDraft('');
    setShowEmojiPicker(false);
  };

  const handleSendLive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveDraft.trim()) return;
    onSendMessage(GLOBAL_LIVE_CHAT_THREAD_ID, liveDraft.trim());
    setLiveDraft('');
  };

  const startVoiceRecording = async () => {
    setVoiceError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recordingStartedAtRef.current = Date.now();
      setRecordingSec(0);
      setIsRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.start();
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSec(
          Math.max(1, Math.round((Date.now() - recordingStartedAtRef.current) / 1000))
        );
      }, 400);
    } catch {
      setVoiceError('Allow microphone permission to record a voice note.');
    }
  };

  const cancelVoiceRecording = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((t) => t.stop());
      };
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    setIsRecording(false);
    setRecordingSec(0);
  };

  const sendVoiceRecording = () => {
    if (!activeThread || !mediaRecorderRef.current) return;
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const duration = Math.max(
      1,
      Math.round((Date.now() - recordingStartedAtRef.current) / 1000)
    );
    const recorder = mediaRecorderRef.current;
    const threadId = activeThread.id;

    recorder.onstop = async () => {
      recorder.stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(audioChunksRef.current, {
        type: recorder.mimeType || 'audio/webm',
      });
      audioChunksRef.current = [];
      setIsRecording(false);
      setRecordingSec(0);
      if (blob.size < 200) return;

      setUploadingVoice(true);
      const uploadedUrl = await uploadVoiceNote(blob, currentUserId);
      const fallbackUrl = uploadedUrl ?? URL.createObjectURL(blob);
      setUploadingVoice(false);

      onSendMessage(threadId, '', {
        audioUrl: fallbackUrl,
        audioDurationSec: duration,
      });
    };

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    mediaRecorderRef.current = null;
  };

  if (activeThread) {
    const partnerOnline = isThreadOnline(activeThread);
    const partnerTyping =
      Boolean(typingByThread[activeThread.id]) || Boolean(activeThread.isTyping);

    return (
      <section
        aria-label={`Conversation with ${activeThread.creatorName}`}
        className="h-full w-full flex flex-col bg-[#06070B] text-white pb-14 lg:pb-0"
      >
        <header className="h-15 px-4 border-b border-white/10 bg-[#0A0C12]/95 backdrop-blur-xl flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                onTypingChange(activeThread.id, false);
                setActiveThreadId(null);
              }}
              aria-label="Back to inbox"
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center text-white/80 hover:text-white rounded-full"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="relative shrink-0">
              <CreatorAvatar
                name={activeThread.creatorName}
                handle={activeThread.creatorHandle}
                color={activeThread.creatorColor}
                size="sm"
              />
              {partnerOnline && (
                <span
                  aria-label="Online"
                  className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#0A0C12]"
                />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-display font-bold truncate">
                {activeThread.creatorName}
              </div>
              <div
                className={`text-[11px] truncate ${
                  partnerTyping
                    ? 'text-[#00F2EA] font-medium'
                    : partnerOnline
                    ? 'text-emerald-400'
                    : 'text-white/55'
                }`}
              >
                {partnerTyping
                  ? 'typing...'
                  : partnerOnline
                  ? 'Online'
                  : activeThread.creatorHandle}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleSoundMuted}
            aria-label={soundMuted ? 'Unmute chat chime' : 'Mute chat chime'}
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/5 flex items-center justify-center text-white/65 hover:text-white"
          >
            {soundMuted ? (
              <VolumeX className="w-4 h-4 text-white/45" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#00F2EA]" />
            )}
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 max-w-2xl w-full mx-auto">
          {activeThread.messages.map((msg) => {
            const isMine = msg.sender === 'me';
            const isRead = msg.status === 'read' || Boolean(msg.readAt);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  isMine ? 'items-end' : 'items-start'
                }`}
              >
                {!isMine && (msg.senderName || msg.senderHandle) && (
                  <span className="mb-1 text-[11px] font-medium text-[#00F2EA]">
                    {msg.senderName || msg.senderHandle}
                  </span>
                )}
                {msg.sharedVideo && (
                  <SharedVideoChatCard
                    preview={msg.sharedVideo}
                    isMine={isMine}
                    onOpenFullVideo={() =>
                      onSelectVideo(msg.sharedVideo!.videoId)
                    }
                  />
                )}
                {msg.audioUrl && (
                  <VoiceNoteBubble
                    audioUrl={msg.audioUrl}
                    durationSec={msg.audioDurationSec ?? 3}
                    isMine={isMine}
                  />
                )}
                {msg.text && (
                  <div
                    className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed shadow-sm ${
                      msg.sharedVideo || msg.audioUrl ? 'mt-1.5' : ''
                    } ${
                      isMine
                        ? 'bg-gradient-to-tr from-[#FF0050] to-[#FF2E54] text-white rounded-br-sm'
                        : 'bg-[#151923] text-white/95 border border-white/10 rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                )}
                <div className="mt-1 flex items-center gap-1 text-[11px] text-white/40 tabular-nums">
                  <span>{msg.time}</span>
                  {isMine &&
                    (isRead ? (
                      <CheckCheck
                        aria-label="Read"
                        className="w-3.5 h-3.5 text-[#38BDF8]"
                      />
                    ) : (
                      <Check
                        aria-label="Sent"
                        className="w-3.5 h-3.5 text-white/45"
                      />
                    ))}
                </div>
              </div>
            );
          })}

          {partnerTyping && (
            <div className="flex flex-col items-start">
              <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-[#151923] border border-white/10 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00F2EA] animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#00F2EA] animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#00F2EA] animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Emoji Quick Tray & Composer */}
        <div className="border-t border-white/10 bg-[#0A0C12] max-w-2xl w-full mx-auto">
          {voiceError && (
            <div className="px-4 pt-2 text-[11px] text-[#FF2E54]">
              {voiceError}
            </div>
          )}
          {showEmojiPicker && (
            <div className="px-3 pt-2.5 pb-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleDraftChange(`${messageDraft}${emoji}`)}
                  className="min-w-[36px] h-9 rounded-xl bg-[#141824] hover:bg-[#1E2436] text-lg flex items-center justify-center shrink-0 transition-colors"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {isRecording ? (
            <div className="p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-medium text-white">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF0050] animate-pulse" />
                <span>Recording voice note...</span>
                <span className="font-mono text-xs tabular-nums text-[#00F2EA]">
                  {formatAudioTime(recordingSec)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelVoiceRecording}
                  aria-label="Discard voice note"
                  className="h-10 px-3 rounded-full bg-[#181C26] text-white/75 hover:text-white flex items-center gap-1.5 text-xs"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  onClick={sendVoiceRecording}
                  aria-label="Send voice note"
                  className="h-10 px-4 rounded-full bg-gradient-to-tr from-[#FF0050] to-[#FF2E54] text-white font-semibold text-xs flex items-center gap-1.5"
                >
                  <Square className="w-3 h-3 fill-white" />
                  <span>Send</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSend} className="p-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEmojiPicker((s) => !s)}
                aria-label="Toggle emojis"
                className={`min-h-[42px] min-w-[42px] rounded-full flex items-center justify-center transition-colors shrink-0 ${
                  showEmojiPicker
                    ? 'bg-[#1C2230] text-[#00F2EA]'
                    : 'bg-[#141720] text-white/65 hover:text-white'
                }`}
              >
                <Smile className="w-5 h-5" />
              </button>

              <input
                type="text"
                value={messageDraft}
                onChange={(e) => handleDraftChange(e.target.value)}
                placeholder={`Message ${activeThread.creatorName}...`}
                className="flex-1 h-11 px-4 rounded-full bg-[#141720] border border-white/10 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#00F2EA]"
              />

              {messageDraft.trim() ? (
                <button
                  type="submit"
                  aria-label="Send message"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-gradient-to-tr from-[#FF0050] to-[#FF2E54] text-white flex items-center justify-center transition-transform active:scale-95 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startVoiceRecording}
                  disabled={uploadingVoice}
                  aria-label="Record voice message"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-[#141720] hover:bg-[#1D2230] border border-white/10 text-[#00F2EA] flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
                >
                  <Mic className="w-5 h-5" />
                </button>
              )}
            </form>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Notifications and inbox"
      className="h-full w-full overflow-y-auto bg-black text-white pb-20 lg:pb-8"
    >
      <div className="max-w-2xl mx-auto px-4 pt-4">
        <div className="flex items-center justify-between pb-3 gap-2">
          <h1 className="text-lg font-display font-bold tracking-tight whitespace-nowrap">
            Notifications & Inbox
          </h1>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleSoundMuted}
              aria-label={
                soundMuted
                  ? 'Unmute notification chime'
                  : 'Mute notification chime'
              }
              className="min-h-[40px] min-w-[40px] rounded-lg text-white/70 hover:text-white hover:bg-white/5 flex items-center justify-center"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-white/45" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#00F2EA]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setSection('messages');
                setShowNewChatPicker((prev) => !prev);
              }}
              className="min-h-[40px] px-2.5 rounded-lg text-xs font-semibold text-[#00F2EA] hover:bg-white/5 flex items-center gap-1.5 whitespace-nowrap"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>New Chat</span>
            </button>
            <button
              type="button"
              onClick={onMarkAllRead}
              className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-white/70 hover:text-white hover:bg-white/5 flex items-center gap-1.5 whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Mark read</span>
            </button>
          </div>
        </div>

        {/* Segmented control */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0E1015] border border-white/10 mb-4">
          <button
            type="button"
            onClick={() => {
              setSection('activity');
              setShowNewChatPicker(false);
            }}
            className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              section === 'activity'
                ? 'bg-[#181B22] text-white'
                : 'text-white/55 hover:text-white'
            }`}
          >
            <Bell className="w-3.5 h-3.5 text-[#FF0050]" />
            <span>Activity</span>
            {unreadNotifCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF0050] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSection('messages')}
            className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              section === 'messages'
                ? 'bg-[#181B22] text-white'
                : 'text-white/55 hover:text-white'
            }`}
          >
            <span>Messages</span>
            {unreadDmCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF0050] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {unreadDmCount > 99 ? '99+' : unreadDmCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('live');
              setShowNewChatPicker(false);
            }}
            className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              section === 'live'
                ? 'bg-[#181B22] text-white'
                : 'text-white/55 hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5 text-[#00F2EA]" />
            <span>Live Chat</span>
          </button>
        </div>

        {showNewChatPicker && (
          <div className="mb-4 p-3 rounded-2xl bg-[#0D0F14] border border-white/12 space-y-2.5">
            <div className="text-xs font-semibold text-white/70">
              Start an instant conversation
            </div>
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
              {allContacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    const id = onStartThreadWithCreator(c);
                    setActiveThreadId(id);
                    onMarkThreadRead(id);
                    setShowNewChatPicker(false);
                  }}
                  className="flex flex-col items-center gap-1.5 min-w-[66px] shrink-0 hover:opacity-90"
                >
                  <CreatorAvatar
                    name={c.displayName}
                    handle={c.handle}
                    avatarUrl={c.avatarUrl}
                    color={c.avatarColor}
                    size="md"
                  />
                  <span className="text-[11px] text-white/85 truncate max-w-[68px]">
                    {c.displayName.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {section === 'live' ? (
          <div className="rounded-2xl border border-white/10 bg-[#08090D] flex flex-col h-[calc(100dvh-13.5rem)] lg:h-[calc(100dvh-10rem)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
              <span className="text-xs font-semibold text-white">
                Global Community Live Chat
              </span>
              <span className="text-[11px] font-medium text-[#00F2EA] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#00F2EA] animate-pulse" />
                Live
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {(liveThread?.messages ?? []).map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === 'me' ? 'items-end' : 'items-start'
                  }`}
                >
                  {msg.sender === 'them' && (
                    <span className="mb-1 text-[11px] font-semibold text-[#00F2EA]">
                      {msg.senderName || msg.senderHandle || 'Viewer'}
                    </span>
                  )}
                  {msg.sharedVideo && (
                    <SharedVideoChatCard
                      preview={msg.sharedVideo}
                      isMine={msg.sender === 'me'}
                      onOpenFullVideo={() =>
                        onSelectVideo(msg.sharedVideo!.videoId)
                      }
                    />
                  )}
                  {msg.text && (
                    <div
                      className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-sm leading-relaxed ${
                        msg.sharedVideo ? 'mt-1.5' : ''
                      } ${
                        msg.sender === 'me'
                          ? 'bg-gradient-to-tr from-[#FF0050] to-[#FF2E54] text-white rounded-br-sm'
                          : 'bg-[#161922] text-white/95 border border-white/10 rounded-bl-sm'
                      }`}
                    >
                      {msg.text}
                    </div>
                  )}
                  <span className="mt-1 text-[10px] text-white/40 tabular-nums">
                    {msg.time}
                  </span>
                </div>
              ))}
              <div ref={liveEndRef} />
            </div>

            <form
              onSubmit={handleSendLive}
              className="p-3 border-t border-white/10 bg-[#0A0C12] flex items-center gap-2"
            >
              <input
                type="text"
                value={liveDraft}
                onChange={(e) => setLiveDraft(e.target.value)}
                placeholder="Say hello in Global Live Chat..."
                className="flex-1 h-11 px-4 rounded-full bg-[#141720] border border-white/10 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#00F2EA]"
              />
              <button
                type="submit"
                disabled={!liveDraft.trim()}
                aria-label="Send live chat message"
                className="min-h-[44px] min-w-[44px] rounded-full bg-gradient-to-tr from-[#FF0050] to-[#FF2E54] text-white flex items-center justify-center disabled:opacity-35 transition-opacity"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        ) : section === 'activity' ? (
          <div className="space-y-3">
            {pushStatus !== 'unsupported' && pushStatus !== 'granted' && (
              <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-white/12 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#FF0050]/15 text-[#FF0050] flex items-center justify-center shrink-0">
                    <BellRing className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      Real-time Push Alerts
                    </div>
                    <div className="text-[11px] text-white/55 truncate">
                      {pushStatus === 'denied'
                        ? 'Blocked in browser settings — allow notifications to get alerts'
                        : 'Get instant alerts for likes, comments, follows & messages'}
                    </div>
                  </div>
                </div>
                {pushStatus === 'default' && (
                  <button
                    type="button"
                    onClick={onRequestPushPermission}
                    className="h-9 px-3.5 rounded-xl bg-[#FF0050] hover:bg-[#e60047] text-white text-xs font-semibold shrink-0 whitespace-nowrap transition-colors"
                  >
                    Enable
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {(
                [
                  { id: 'all', label: 'All activity' },
                  { id: 'likes', label: 'Likes' },
                  { id: 'comments', label: 'Comments' },
                  { id: 'reposts', label: 'Reposts & Shares' },
                  { id: 'social', label: 'Follows & DMs' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setNotifFilter(f.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    notifFilter === f.id
                      ? 'bg-white text-black'
                      : 'bg-[#12151D] text-white/65 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredNotifications.length === 0 ? (
              <div className="py-12 text-center space-y-1.5">
                <p className="text-sm font-medium text-white/75">
                  No activity here yet
                </p>
                <p className="text-xs text-white/45">
                  Likes, comments, reposts, shares, follows, and messages will appear here live.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/8">
                {filteredNotifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenNotification(item)}
                    className={`w-full py-3.5 px-2.5 flex items-center gap-3 text-left hover:bg-white/[0.04] rounded-xl transition-colors ${
                      item.unread ? 'bg-white/[0.02]' : ''
                    }`}
                  >
                    <div className="relative shrink-0">
                      <CreatorAvatar
                        name={item.actorName}
                        handle={item.actorHandle}
                        color={item.actorColor}
                        size="md"
                      />
                      <NotificationTypeBadge type={item.type} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-white/95 leading-snug">
                        <span className="font-semibold">
                          {item.actorName || item.actorHandle}
                        </span>{' '}
                        <span className="text-white/75">{item.message}</span>
                      </div>
                      <div className="mt-1 text-xs text-white/45 flex items-center gap-1.5">
                        <span>{item.actorHandle}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.timestamp}</span>
                        {item.unread && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#FF0050] font-semibold">
                              New
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    {item.posterUrl ? (
                      <img
                        src={item.posterUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-11 h-14 rounded-lg object-cover shrink-0 border border-white/10"
                      />
                    ) : item.type === 'follow' ? (
                      <span className="h-8 px-3 rounded-lg bg-[#181B22] border border-white/10 text-xs font-semibold text-white/85 flex items-center shrink-0">
                        View
                      </span>
                    ) : item.type === 'message' ? (
                      <span className="h-8 px-3 rounded-lg bg-[#FF0050]/15 text-xs font-semibold text-[#FF0050] flex items-center shrink-0">
                        Reply
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {dmThreads.map((thread) => {
              const lastMsg = thread.messages[thread.messages.length - 1];
              const isTyping =
                Boolean(typingByThread[thread.id]) || Boolean(thread.isTyping);
              const online = isThreadOnline(thread);
              const unreadCount =
                thread.unreadCount ?? (thread.unread ? 1 : 0);

              const previewText = isTyping
                ? 'typing...'
                : lastMsg?.sharedVideo
                ? lastMsg.text
                  ? `Shared video: ${lastMsg.text}`
                  : `Shared a video by ${lastMsg.sharedVideo.creatorHandle}`
                : lastMsg?.audioUrl
                ? `Voice message (${formatAudioTime(lastMsg.audioDurationSec ?? 3)})`
                : lastMsg?.text || 'Start a conversation';

              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => {
                    setActiveThreadId(thread.id);
                    onMarkThreadRead(thread.id);
                  }}
                  className="w-full py-3.5 px-2.5 flex items-center gap-3 text-left hover:bg-white/[0.04] rounded-xl transition-colors"
                >
                  <div className="relative shrink-0">
                    <CreatorAvatar
                      name={thread.creatorName}
                      handle={thread.creatorHandle}
                      color={thread.creatorColor}
                      size="md"
                    />
                    {online && (
                      <span
                        aria-label="Online"
                        className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-black"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {thread.creatorName}
                      </span>
                      <span className="text-xs text-white/45 tabular-nums shrink-0">
                        {thread.lastActive}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p
                        className={`text-xs truncate flex items-center gap-1 min-w-0 ${
                          isTyping
                            ? 'text-[#00F2EA] font-medium'
                            : unreadCount > 0
                            ? 'text-white font-medium'
                            : 'text-white/60'
                        }`}
                      >
                        {!isTyping && lastMsg?.sharedVideo && (
                          <Film className="w-3.5 h-3.5 text-[#00F2EA] shrink-0" />
                        )}
                        {!isTyping && lastMsg?.audioUrl && (
                          <Mic className="w-3.5 h-3.5 text-[#00F2EA] shrink-0" />
                        )}
                        <span className="truncate">{previewText}</span>
                      </p>
                      {unreadCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF0050] text-white text-[11px] font-bold tabular-nums flex items-center justify-center shrink-0">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function formatAudioTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function VoiceNoteBubble({
  audioUrl,
  durationSec,
  isMine,
}: {
  audioUrl: string;
  durationSec: number;
  isMine: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.play().then(() => setPlaying(true)).catch(() => {});
    }
  };

  return (
    <div
      className={`min-w-[200px] max-w-[260px] px-3 py-2 rounded-2xl flex items-center gap-2.5 ${
        isMine
          ? 'bg-gradient-to-tr from-[#FF0050] to-[#FF2E54] text-white rounded-br-sm'
          : 'bg-[#151923] text-white border border-white/10 rounded-bl-sm'
      }`}
    >
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onEnded={() => setPlaying(false)}
        className="hidden"
      />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
          isMine ? 'bg-white/20 text-white' : 'bg-[#00F2EA]/15 text-[#00F2EA]'
        }`}
      >
        {playing ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>
      <div className="flex-1 flex items-center gap-0.5 h-6">
        {[40, 70, 50, 90, 60, 80, 45, 75, 55, 85, 50, 65].map((h, i) => (
          <span
            key={i}
            style={{ height: `${h}%` }}
            className={`flex-1 rounded-full transition-opacity ${
              playing ? 'animate-pulse opacity-100' : 'opacity-70'
            } ${isMine ? 'bg-white' : 'bg-[#00F2EA]'}`}
          />
        ))}
      </div>
      <span className="text-[11px] font-mono tabular-nums shrink-0 opacity-90">
        {formatAudioTime(durationSec)}
      </span>
    </div>
  );
}

function NotificationTypeBadge({ type }: { type: NotificationType }) {
  const config: Record<
    NotificationType,
    { bg: string; icon: React.ReactNode }
  > = {
    like: {
      bg: 'bg-[#FF0050]',
      icon: <Heart className="w-2.5 h-2.5 text-white fill-white" />,
    },
    comment: {
      bg: 'bg-[#00F2EA]',
      icon: <MessageCircle className="w-2.5 h-2.5 text-black fill-black" />,
    },
    mention: {
      bg: 'bg-[#00F2EA]',
      icon: <MessageCircle className="w-2.5 h-2.5 text-black" />,
    },
    repost: {
      bg: 'bg-emerald-500',
      icon: <Repeat2 className="w-2.5 h-2.5 text-white" />,
    },
    share: {
      bg: 'bg-sky-500',
      icon: <Share2 className="w-2.5 h-2.5 text-white" />,
    },
    follow: {
      bg: 'bg-violet-500',
      icon: <UserPlus className="w-2.5 h-2.5 text-white" />,
    },
    message: {
      bg: 'bg-[#FF2E54]',
      icon: <Send className="w-2.5 h-2.5 text-white" />,
    },
  };

  const entry = config[type] ?? config.like;
  return (
    <span
      aria-hidden="true"
      className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full ${entry.bg} border-2 border-black flex items-center justify-center`}
    >
      {entry.icon}
    </span>
  );
}

interface SharedVideoChatCardProps {
  preview: SharedVideoPreview;
  isMine: boolean;
  onOpenFullVideo: () => void;
}

function SharedVideoChatCard({
  preview,
  isMine,
  onOpenFullVideo,
}: SharedVideoChatCardProps) {
  const [playingInline, setPlayingInline] = useState(false);
  const [muted, setMuted] = useState(true);

  return (
    <div
      className={`w-48 rounded-2xl overflow-hidden border bg-[#0E1015] shadow-lg ${
        isMine ? 'border-[#FF0050]/45' : 'border-white/15'
      }`}
    >
      <div className="relative aspect-[9/16] bg-black">
        {playingInline ? (
          <video
            src={preview.videoUrl}
            poster={preview.posterUrl || undefined}
            autoPlay
            loop
            muted={muted}
            playsInline
            onClick={() => setPlayingInline(false)}
            className="w-full h-full object-cover cursor-pointer"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlayingInline(true)}
            aria-label={`Play shared video by ${preview.creatorHandle}`}
            className="relative w-full h-full block group"
          >
            {preview.posterUrl ? (
              <img
                src={preview.posterUrl}
                alt={preview.caption}
                className="w-full h-full object-cover"
              />
            ) : (
              <video
                src={preview.videoUrl}
                muted
                playsInline
                preload="metadata"
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-black/30 group-hover:bg-black/20 flex items-center justify-center transition-colors">
              <span className="w-11 h-11 rounded-full bg-black/70 backdrop-blur-md border border-white/25 flex items-center justify-center text-white">
                <Play className="w-5 h-5 fill-white ml-0.5" />
              </span>
            </div>
          </button>
        )}

        {playingInline && (
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute preview' : 'Mute preview'}
            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center"
          >
            {muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#00F2EA]" />
            )}
          </button>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/90 via-black/45 to-transparent text-left">
          <div className="text-[11px] font-bold text-white truncate">
            {preview.creatorHandle}
          </div>
          <p className="text-[10.5px] text-white/80 line-clamp-2 leading-snug mt-0.5">
            {preview.caption}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenFullVideo}
        className="w-full h-9 px-3 bg-[#141720] hover:bg-[#1C202C] border-t border-white/10 text-[11px] font-semibold text-[#00F2EA] flex items-center justify-center gap-1.5 transition-colors"
      >
        <Play className="w-3 h-3 fill-[#00F2EA]" />
        <span>Watch full screen</span>
      </button>
    </div>
  );
}
