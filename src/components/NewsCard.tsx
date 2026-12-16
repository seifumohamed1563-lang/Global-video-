import { useState } from 'react';
import { Bookmark, ExternalLink, Newspaper, Share2 } from 'lucide-react';
import { formatRelativeTime, sanitizeExternalUrl } from '../data/options';
import type { NewsArticle } from '../types';

interface NewsCardProps {
  article: NewsArticle;
  featured?: boolean;
  isSaved: boolean;
  onToggleSave: (article: NewsArticle) => void;
  onShare: (article: NewsArticle) => void;
}

export function NewsCard({
  article,
  featured = false,
  isSaved,
  onToggleSave,
  onShare,
}: NewsCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = sanitizeExternalUrl(article.url);
  const safeImage = !imgFailed ? sanitizeExternalUrl(article.imageUrl) : null;

  if (featured) {
    return (
      <article className="bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-7 relative min-h-[220px] lg:min-h-[320px] bg-stone-100 dark:bg-[#191F2C]">
          {safeImage ? (
            <img
              src={safeImage}
              alt={article.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
          ) : (
            <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center gap-2 p-6 text-stone-400 dark:text-stone-500 bg-gradient-to-br from-stone-100 to-stone-200/70 dark:from-[#171C28] dark:to-[#10141C]">
              <Newspaper className="w-8 h-8 opacity-60" />
              <span className="text-xs font-medium">{article.sourceName}</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center flex-wrap gap-2 text-xs text-stone-500 dark:text-stone-400">
              {article.isBreaking && (
                <span className="font-semibold text-red-600 dark:text-red-400 uppercase tracking-wider">
                  Breaking
                </span>
              )}
              {article.isBreaking && <span aria-hidden="true">·</span>}
              <span className="font-medium text-stone-700 dark:text-stone-300 capitalize">
                {article.category}
              </span>
              <span aria-hidden="true">·</span>
              <span>{article.sourceName}</span>
              <span aria-hidden="true">·</span>
              <time
                dateTime={article.publishedAt}
                className="font-mono tabular-nums"
              >
                {formatRelativeTime(article.publishedAt)}
              </time>
            </div>

            <h2 className="font-display text-2xl sm:text-[1.65rem] font-bold leading-snug tracking-tight text-stone-950 dark:text-white [text-wrap:balance]">
              {safeUrl ? (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline decoration-red-600/60 underline-offset-4"
                >
                  {article.title}
                </a>
              ) : (
                article.title
              )}
            </h2>

            <p className="text-sm sm:text-[15px] text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-4">
              {article.summary}
            </p>
          </div>

          <div className="pt-3 border-t border-stone-200/80 dark:border-white/10 flex items-center justify-between gap-2">
            {safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-semibold text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
              >
                <span>Read full dispatch</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleSave(article)}
                aria-label={isSaved ? 'Remove bookmark' : 'Save article'}
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                  isSaved
                    ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10'
                    : 'text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-white/5'
                }`}
              >
                <Bookmark
                  className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={() => onShare(article)}
                aria-label="Share article"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-white/5 transition-colors"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-xs flex flex-col">
      {safeImage && (
        <div className="aspect-[16/9] w-full bg-stone-100 dark:bg-[#191F2C] border-b border-stone-200/80 dark:border-white/8 overflow-hidden">
          <img
            src={safeImage}
            alt={article.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="p-4 sm:p-5 flex flex-col flex-1 justify-between gap-3">
        <div className="space-y-2">
          <div className="flex items-center flex-wrap gap-1.5 text-xs text-stone-500 dark:text-stone-400">
            {article.isBreaking && (
              <>
                <span className="font-semibold text-red-600 dark:text-red-400">
                  Breaking
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="capitalize">{article.category}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[140px]">{article.sourceName}</span>
            <span aria-hidden="true">·</span>
            <time
              dateTime={article.publishedAt}
              className="font-mono tabular-nums"
            >
              {formatRelativeTime(article.publishedAt)}
            </time>
          </div>

          <h3 className="font-display text-lg font-bold leading-snug tracking-tight text-stone-950 dark:text-white [text-wrap:balance]">
            {safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline decoration-red-600/50 underline-offset-4"
              >
                {article.title}
              </a>
            ) : (
              article.title
            )}
          </h3>

          <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-3">
            {article.summary}
          </p>
        </div>

        <div className="pt-2.5 border-t border-stone-100 dark:border-white/8 flex items-center justify-between gap-2">
          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 min-h-[44px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:text-red-600 dark:hover:text-red-400 whitespace-nowrap"
            >
              <span>Read source</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleSave(article)}
              aria-label={isSaved ? 'Remove bookmark' : 'Save article'}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                isSaved
                  ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10'
                  : 'text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-white/5'
              }`}
            >
              <Bookmark
                className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={() => onShare(article)}
              aria-label="Share article"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-white/5 transition-colors"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
