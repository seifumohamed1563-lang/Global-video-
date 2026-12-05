import { useState } from 'react';
import { Heart, Send, X } from 'lucide-react';
import { CURRENT_USER, formatCompactCount } from '../data/seedVideos';
import type { Creator, VideoItem } from '../types';
import { CreatorAvatar } from './CreatorAvatar';

interface CommentsContentProps {
  video: VideoItem;
  currentProfile?: Creator | null;
  highlightCommentId?: string | null;
  onAddComment: (videoId: string, text: string) => void;
  onToggleCommentLike: (videoId: string, commentId: string) => void;
  onClose?: () => void;
  isSheet?: boolean;
}

export function CommentsContent({
  video,
  currentProfile,
  highlightCommentId,
  onAddComment,
  onToggleCommentLike,
  onClose,
  isSheet = false,
}: CommentsContentProps) {
  const [draft, setDraft] = useState('');
  const composerAuthor = currentProfile ?? CURRENT_USER;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onAddComment(video.id, trimmed);
    setDraft('');
  };

  return (
    <div className="flex flex-col h-full bg-[#111318] text-white">
      {isSheet && (
        <div className="pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-white/20" />
        </div>
      )}

      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-display font-bold tracking-tight">
            Comments
          </h2>
          <span className="text-xs text-white/55 tabular-nums">
            {formatCompactCount(video.commentsCount)}
          </span>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-white/65 hover:text-white rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Comments list */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {video.comments.length === 0 ? (
          <div className="py-12 text-center text-sm text-white/50">
            No comments yet. Start the conversation below.
          </div>
        ) : (
          video.comments.map((comment) => {
            const isHighlighted = highlightCommentId === comment.id;
            return (
              <div
                key={comment.id}
                className={`flex items-start gap-3 rounded-xl transition-colors ${
                  isHighlighted
                    ? 'p-2 -mx-2 bg-[#00F2EA]/10 border border-[#00F2EA]/35'
                    : ''
                }`}
              >
                <CreatorAvatar
                  name={comment.authorName}
                  handle={comment.authorHandle}
                  color={comment.authorColor}
                  size="sm"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-white/60">
                    <span className="font-semibold text-white/90 truncate">
                      {comment.authorHandle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0">{comment.createdAt}</span>
                  </div>
                  <p className="mt-1 text-[13.5px] leading-snug text-white/90 break-words">
                    {comment.text}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleCommentLike(video.id, comment.id)}
                  aria-label={
                    comment.likedByMe ? 'Unlike comment' : 'Like comment'
                  }
                  className="min-h-[40px] min-w-[36px] flex flex-col items-center justify-center gap-0.5 text-white/55 hover:text-white shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] rounded-lg"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      comment.likedByMe
                        ? 'text-[#FF2E54] fill-[#FF2E54]'
                        : 'text-white/55'
                    }`}
                  />
                  <span className="text-[11px] tabular-nums">
                    {formatCompactCount(comment.likes)}
                  </span>
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Comment composer */}
      <form
        onSubmit={handleSubmit}
        className="px-4 py-3 border-t border-white/10 bg-[#0D0F14] flex items-center gap-2.5 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <CreatorAvatar
          name={composerAuthor.displayName}
          handle={composerAuthor.handle}
          avatarUrl={composerAuthor.avatarUrl}
          color={composerAuthor.avatarColor}
          size="sm"
        />
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a comment..."
          aria-label="Write a comment"
          className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-[#181B22] border border-white/10 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FF2E54]"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Post comment"
          className="min-h-[40px] min-w-[40px] rounded-full bg-[#FF2E54] text-white flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed hover:bg-[#e82449] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

interface CommentsSheetProps {
  video: VideoItem | null;
  currentProfile?: Creator | null;
  highlightCommentId?: string | null;
  onClose: () => void;
  onAddComment: (videoId: string, text: string) => void;
  onToggleCommentLike: (videoId: string, commentId: string) => void;
}

export function CommentsSheet({
  video,
  currentProfile,
  highlightCommentId,
  onClose,
  onAddComment,
  onToggleCommentLike,
}: CommentsSheetProps) {
  if (!video) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Comments drawer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-[72dvh] rounded-t-3xl overflow-hidden border-t border-white/15 shadow-2xl"
      >
        <CommentsContent
          video={video}
          currentProfile={currentProfile}
          highlightCommentId={highlightCommentId}
          onAddComment={onAddComment}
          onToggleCommentLike={onToggleCommentLike}
          onClose={onClose}
          isSheet
        />
      </div>
    </div>
  );
}
