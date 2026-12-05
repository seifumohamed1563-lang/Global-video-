import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Link2,
  MessageCircle,
  MessageSquare,
  Repeat2,
  Search,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { SEED_CREATORS } from '../data/seedVideos';
import type { Creator, VideoItem } from '../types';
import { CreatorAvatar } from './CreatorAvatar';

interface ShareSheetProps {
  video: VideoItem | null;
  contacts?: Creator[];
  currentUserId?: string | null;
  onClose: () => void;
  onShareComplete: (videoId: string, label: string) => void;
  onSendVideoDM: (recipient: Creator, video: VideoItem, note?: string) => void;
  onOpenChatWithCreator: (creator: Creator) => void;
  onRepostVideo: (videoId: string) => void;
  onDownloadVideo?: (video: VideoItem) => void;
}

export function ShareSheet({
  video,
  contacts = [],
  currentUserId,
  onClose,
  onShareComplete,
  onSendVideoDM,
  onOpenChatWithCreator,
  onRepostVideo,
  onDownloadVideo,
}: ShareSheetProps) {
  const [copied, setCopied] = useState(false);
  const [sentToIds, setSentToIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [dmNote, setDmNote] = useState('');

  const availableRecipients = useMemo(() => {
    const merged = new Map<string, Creator>();
    [...contacts, ...Object.values(SEED_CREATORS)].forEach((c) => {
      if (currentUserId && c.id === currentUserId) return;
      if (video && c.id === video.creator.id) {
        // Still allow sending to creator if desired, or keep distinct
      }
      if (!merged.has(c.id)) {
        merged.set(c.id, c);
      }
    });
    const list = Array.from(merged.values());
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.handle.toLowerCase().includes(q)
    );
  }, [contacts, currentUserId, video, searchQuery]);

  if (!video) return null;

  const shareUrl = `${window.location.origin}/?v=${encodeURIComponent(video.id)}`;
  const shareText = `Watch ${video.creator.displayName} (${video.creator.handle}) on Global Video: "${video.caption.slice(
    0,
    80
  )}"`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `${shareText}\n${shareUrl}`
  )}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(
    shareUrl
  )}&text=${encodeURIComponent(shareText)}`;
  const smsHref = `sms:?&body=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard fallback in restricted contexts
    }
    setCopied(true);
    onShareComplete(video.id, 'Shareable deep link copied');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Global Video · ${video.creator.handle}`,
          text: shareText,
          url: shareUrl,
        });
        onShareComplete(video.id, 'Shared link');
        return;
      } catch {
        // Fallback to copy if cancelled
      }
    }
    await handleCopyLink();
  };

  const handleSendToFriend = (recipient: Creator) => {
    onSendVideoDM(recipient, video, dmNote.trim() || undefined);
    if (!sentToIds.includes(recipient.id)) {
      setSentToIds((prev) => [...prev, recipient.id]);
    }
    setDmNote('');
    onShareComplete(video.id, `Video sent to ${recipient.handle}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share video"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#0E1015] border-t lg:border border-white/15 rounded-t-3xl lg:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white shadow-2xl space-y-4"
      >
        <div className="lg:hidden pb-1 flex justify-center -mt-2">
          <span className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold tracking-tight">
              Share video
            </h2>
            <p className="text-[11px] text-white/50">
              Send playable clip in-app or share direct deep link
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-white/65 hover:text-white rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF0050]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Instant In-App DM Sharing */}
        <div className="space-y-2.5 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search people to DM..."
                className="w-full h-9 pl-8 pr-3 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
              />
            </div>
            <input
              type="text"
              value={dmNote}
              onChange={(e) => setDmNote(e.target.value)}
              placeholder="Add note..."
              className="w-32 h-9 px-2.5 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
            />
          </div>

          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1">
            {availableRecipients.map((contact) => {
              const isSent = sentToIds.includes(contact.id);
              return (
                <div
                  key={contact.id}
                  className="flex flex-col items-center gap-1.5 min-w-[70px] shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => handleSendToFriend(contact)}
                    className="relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00F2EA] rounded-full"
                    aria-label={`Send video to ${contact.displayName}`}
                  >
                    <CreatorAvatar
                      name={contact.displayName}
                      handle={contact.handle}
                      avatarUrl={contact.avatarUrl}
                      color={contact.avatarColor}
                      size="lg"
                    />
                    {isSent ? (
                      <span className="absolute inset-0 rounded-full bg-black/65 flex items-center justify-center text-[#00F2EA] ring-2 ring-[#00F2EA]">
                        <Check className="w-5 h-5 stroke-[2.75]" />
                      </span>
                    ) : (
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#FF0050] text-white flex items-center justify-center ring-2 ring-[#0E1015] opacity-95 group-hover:scale-110 transition-transform">
                        <Send className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                  <span className="text-[11px] text-white/85 truncate max-w-[70px]">
                    {isSent ? 'Sent!' : contact.displayName.split(' ')[0]}
                  </span>
                  {isSent && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChatWithCreator(contact);
                        onClose();
                      }}
                      className="text-[10px] font-semibold text-[#00F2EA] hover:underline"
                    >
                      Open chat
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Shareable Deep Link URL Preview */}
        <div className="flex items-center gap-2 p-2 rounded-xl bg-black border border-white/10">
          <span className="text-[11px] text-white/60 truncate flex-1 pl-1 select-all">
            {shareUrl}
          </span>
          <button
            type="button"
            onClick={handleCopyLink}
            className="h-8 px-3 rounded-lg bg-[#181B22] hover:bg-[#232732] text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#00F2EA]" />
            ) : (
              <Link2 className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {/* External Platforms + Repost + Download */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onShareComplete(video.id, 'Shared via WhatsApp')}
            className="min-h-[68px] rounded-2xl bg-[#161922] hover:bg-[#1E222E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <MessageCircle className="w-5 h-5 text-emerald-400" />
            <span className="text-[11px] font-medium text-white/90">WhatsApp</span>
          </a>

          <a
            href={telegramHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onShareComplete(video.id, 'Shared via Telegram')}
            className="min-h-[68px] rounded-2xl bg-[#161922] hover:bg-[#1E222E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <Send className="w-5 h-5 text-sky-400" />
            <span className="text-[11px] font-medium text-white/90">Telegram</span>
          </a>

          <a
            href={smsHref}
            onClick={() => onShareComplete(video.id, 'Shared via SMS')}
            className="min-h-[68px] rounded-2xl bg-[#161922] hover:bg-[#1E222E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <MessageSquare className="w-5 h-5 text-amber-300" />
            <span className="text-[11px] font-medium text-white/90">SMS</span>
          </a>

          <button
            type="button"
            onClick={() => {
              onRepostVideo(video.id);
              onClose();
            }}
            className="min-h-[68px] rounded-2xl bg-[#161922] hover:bg-[#1E222E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <Repeat2
              className={`w-5 h-5 ${
                video.repostedByMe ? 'text-[#00F2EA]' : 'text-white/90'
              }`}
            />
            <span className="text-[11px] font-medium text-white/90">
              {video.repostedByMe ? 'Reposted' : 'Repost'}
            </span>
          </button>

          {onDownloadVideo && (
            <button
              type="button"
              onClick={() => {
                onDownloadVideo(video);
                onClose();
              }}
              className="min-h-[68px] rounded-2xl bg-[#161922] hover:bg-[#1E222E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-5 h-5 text-[#00F2EA]" />
              <span className="text-[11px] font-medium text-white/90">Save</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[68px] rounded-2xl bg-[#161922] hover:bg-[#1E222E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <Share2 className="w-5 h-5 text-[#FF0050]" />
            <span className="text-[11px] font-medium text-white/90">More</span>
          </button>
        </div>
      </div>
    </div>
  );
}
