import { useState } from 'react';
import { ArrowLeft, CheckCheck, Send } from 'lucide-react';
import type { DirectThread, InboxNotification } from '../types';
import { CreatorAvatar } from './CreatorAvatar';

interface InboxViewProps {
  notifications: InboxNotification[];
  threads: DirectThread[];
  onMarkAllRead: () => void;
  onSelectVideo: (videoId: string) => void;
  onSendMessage: (threadId: string, text: string) => void;
}

export function InboxView({
  notifications,
  threads,
  onMarkAllRead,
  onSelectVideo,
  onSendMessage,
}: InboxViewProps) {
  const [section, setSection] = useState<'activity' | 'messages'>('activity');
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messageDraft, setMessageDraft] = useState('');

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !messageDraft.trim()) return;
    onSendMessage(activeThread.id, messageDraft.trim());
    setMessageDraft('');
  };

  if (activeThread) {
    return (
      <section
        aria-label={`Conversation with ${activeThread.creatorName}`}
        className="h-full w-full flex flex-col bg-black text-white pb-14 lg:pb-0"
      >
        <header className="h-14 px-4 border-b border-white/10 flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveThreadId(null)}
            aria-label="Back to inbox"
            className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center text-white/80 hover:text-white rounded-full"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <CreatorAvatar
            name={activeThread.creatorName}
            handle={activeThread.creatorHandle}
            color={activeThread.creatorColor}
            size="sm"
          />
          <div className="min-w-0">
            <div className="text-sm font-display font-bold truncate">
              {activeThread.creatorName}
            </div>
            <div className="text-xs text-white/55 truncate">
              {activeThread.creatorHandle}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 max-w-2xl w-full mx-auto">
          {activeThread.messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.sender === 'me' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                  msg.sender === 'me'
                    ? 'bg-[#FF2E54] text-white rounded-br-sm'
                    : 'bg-[#181B22] text-white/95 border border-white/10 rounded-bl-sm'
                }`}
              >
                {msg.text}
              </div>
              <span className="mt-1 text-[11px] text-white/40 tabular-nums">
                {msg.time}
              </span>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSend}
          className="p-3 border-t border-white/10 bg-[#0D0F14] flex items-center gap-2 max-w-2xl w-full mx-auto"
        >
          <input
            type="text"
            value={messageDraft}
            onChange={(e) => setMessageDraft(e.target.value)}
            placeholder={`Message ${activeThread.creatorName}...`}
            className="flex-1 h-11 px-4 rounded-full bg-[#181B22] border border-white/10 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FF2E54]"
          />
          <button
            type="submit"
            disabled={!messageDraft.trim()}
            aria-label="Send message"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[#FF2E54] text-white flex items-center justify-center disabled:opacity-35"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </section>
    );
  }

  return (
    <section
      aria-label="Inbox and activity"
      className="h-full w-full overflow-y-auto bg-black text-white pb-20 lg:pb-8"
    >
      <div className="max-w-2xl mx-auto px-4 pt-4">
        <div className="flex items-center justify-between pb-3">
          <h1 className="text-lg font-display font-bold tracking-tight">
            Inbox
          </h1>
          <button
            type="button"
            onClick={onMarkAllRead}
            className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-white/70 hover:text-white hover:bg-white/5 flex items-center gap-1.5"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark all read</span>
          </button>
        </div>

        {/* Segmented control */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#111318] border border-white/8 mb-4">
          <button
            type="button"
            onClick={() => setSection('activity')}
            className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
              section === 'activity'
                ? 'bg-[#181B22] text-white'
                : 'text-white/55 hover:text-white'
            }`}
          >
            Activity
          </button>
          <button
            type="button"
            onClick={() => setSection('messages')}
            className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
              section === 'messages'
                ? 'bg-[#181B22] text-white'
                : 'text-white/55 hover:text-white'
            }`}
          >
            Messages
          </button>
        </div>

        {section === 'activity' ? (
          <div className="divide-y divide-white/8">
            {notifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.videoId) onSelectVideo(item.videoId);
                }}
                className="w-full py-3.5 px-2 flex items-center gap-3 text-left hover:bg-white/[0.03] rounded-xl transition-colors"
              >
                <CreatorAvatar
                  name={item.actorName}
                  handle={item.actorHandle}
                  color={item.actorColor}
                  size="md"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-white/95 leading-snug">
                    <span className="font-semibold">{item.actorHandle}</span>{' '}
                    <span className="text-white/75">{item.message}</span>
                  </div>
                  <div className="mt-1 text-xs text-white/45 flex items-center gap-2">
                    <span>{item.timestamp}</span>
                    {item.unread && (
                      <span className="text-[#FF2E54] font-semibold">New</span>
                    )}
                  </div>
                </div>
                {item.posterUrl && (
                  <img
                    src={item.posterUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-11 h-14 rounded-lg object-cover shrink-0 border border-white/10"
                  />
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {threads.map((thread) => {
              const lastMsg = thread.messages[thread.messages.length - 1];
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => setActiveThreadId(thread.id)}
                  className="w-full py-3.5 px-2 flex items-center gap-3 text-left hover:bg-white/[0.03] rounded-xl transition-colors"
                >
                  <CreatorAvatar
                    name={thread.creatorName}
                    handle={thread.creatorHandle}
                    color={thread.creatorColor}
                    size="md"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {thread.creatorName}
                      </span>
                      <span className="text-xs text-white/45 tabular-nums shrink-0">
                        {thread.lastActive}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-white/65 truncate">
                      {lastMsg ? lastMsg.text : 'Start a conversation'}
                    </p>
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
