import { useState } from 'react';
import { Check, Link2, Repeat2, Send, X } from 'lucide-react';
import { SEED_CREATORS } from '../data/seedVideos';
import type { VideoItem } from '../types';
import { CreatorAvatar } from './CreatorAvatar';

interface ShareSheetProps {
  video: VideoItem | null;
  onClose: () => void;
  onShareComplete: (videoId: string, label: string) => void;
}

export function ShareSheet({
  video,
  onClose,
  onShareComplete,
}: ShareSheetProps) {
  const [copied, setCopied] = useState(false);
  const [sentToIds, setSentToIds] = useState<string[]>([]);
  const [reposted, setReposted] = useState(false);

  if (!video) return null;

  const shareUrl = `${window.location.origin}/?v=${video.id}`;
  const quickContacts = Object.values(SEED_CREATORS).filter(
    (c) => c.id !== video.creator.id
  );

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard fallback in restricted iframes
    }
    setCopied(true);
    onShareComplete(video.id, 'Link copied to clipboard');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSendToFriend = (creatorId: string, handle: string) => {
    if (sentToIds.includes(creatorId)) return;
    setSentToIds((prev) => [...prev, creatorId]);
    onShareComplete(video.id, `Sent to ${handle}`);
  };

  const handleRepost = () => {
    if (reposted) return;
    setReposted(true);
    onShareComplete(video.id, 'Reposted to your followers');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share video"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#111318] border-t lg:border border-white/15 rounded-t-3xl lg:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white shadow-2xl"
      >
        <div className="lg:hidden pb-2 flex justify-center -mt-2">
          <span className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-display font-bold tracking-tight">
            Share to
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-white/65 hover:text-white rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Send to contacts row */}
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar pb-4 border-b border-white/10">
          {quickContacts.map((contact) => {
            const isSent = sentToIds.includes(contact.id);
            return (
              <button
                key={contact.id}
                type="button"
                onClick={() => handleSendToFriend(contact.id, contact.handle)}
                className="flex flex-col items-center gap-1.5 min-w-[64px] shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] rounded-xl p-1"
              >
                <div className="relative">
                  <CreatorAvatar
                    name={contact.displayName}
                    handle={contact.handle}
                    color={contact.avatarColor}
                    size="lg"
                  />
                  {isSent && (
                    <span className="absolute inset-0 rounded-full bg-black/60 flex items-center justify-center text-emerald-400">
                      <Check className="w-5 h-5 stroke-[2.75]" />
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-white/80 truncate max-w-[68px]">
                  {isSent ? 'Sent' : contact.displayName.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-3 gap-3 pt-4">
          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[72px] rounded-2xl bg-[#181B22] hover:bg-[#20242E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
          >
            {copied ? (
              <Check className="w-5 h-5 text-emerald-400" />
            ) : (
              <Link2 className="w-5 h-5 text-white/90" />
            )}
            <span className="text-xs font-medium text-white/90">
              {copied ? 'Copied' : 'Copy link'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRepost}
            className="min-h-[72px] rounded-2xl bg-[#181B22] hover:bg-[#20242E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
          >
            <Repeat2
              className={`w-5 h-5 ${
                reposted ? 'text-[#F5B700]' : 'text-white/90'
              }`}
            />
            <span className="text-xs font-medium text-white/90">
              {reposted ? 'Reposted' : 'Repost'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onShareComplete(video.id, 'Shared to your story feed');
              onClose();
            }}
            className="min-h-[72px] rounded-2xl bg-[#181B22] hover:bg-[#20242E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
          >
            <Send className="w-5 h-5 text-white/90" />
            <span className="text-xs font-medium text-white/90">Direct</span>
          </button>
        </div>
      </div>
    </div>
  );
}
