import { Bookmark, RefreshCw } from 'lucide-react';
import {
  COUNTRY_OPTIONS,
  LANGUAGE_OPTIONS,
  NEWS_CATEGORIES,
} from '../data/options';
import type { NewsArticle, NewsCategory } from '../types';
import { NewsCard } from './NewsCard';

interface NewsViewProps {
  articles: NewsArticle[];
  savedArticles: NewsArticle[];
  selectedCategory: NewsCategory;
  country: string;
  language: string;
  provider: string;
  loading: boolean;
  error: string | null;
  showSavedOnly: boolean;
  savedIds: Set<string>;
  onSelectCategory: (category: NewsCategory) => void;
  onChangeCountry: (country: string) => void;
  onChangeLanguage: (language: string) => void;
  onToggleSavedOnly: () => void;
  onToggleSave: (article: NewsArticle) => void;
  onShareArticle: (article: NewsArticle) => void;
  onRefresh: () => void;
}

export function NewsView({
  articles,
  savedArticles,
  selectedCategory,
  country,
  language,
  provider,
  loading,
  error,
  showSavedOnly,
  savedIds,
  onSelectCategory,
  onChangeCountry,
  onChangeLanguage,
  onToggleSavedOnly,
  onToggleSave,
  onShareArticle,
  onRefresh,
}: NewsViewProps) {
  const displayed = showSavedOnly ? savedArticles : articles;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-stone-200 dark:border-white/10">
        <div>
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Real-time dispatches · {provider}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-950 dark:text-white">
            Global Newsroom
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select country"
            value={country}
            onChange={(e) => onChangeCountry(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-xs font-semibold text-stone-800 dark:text-stone-100"
          >
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Select language"
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-xs font-semibold text-stone-800 dark:text-stone-100"
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleSavedOnly}
            className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              showSavedOnly
                ? 'bg-red-600 border-red-600 text-white'
                : 'bg-white dark:bg-[#131720] border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-200'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Saved ({savedArticles.length})</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh news"
            className="min-h-[42px] min-w-[42px] px-3 rounded-xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-200 inline-flex items-center justify-center"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Category segmented control */}
      {!showSavedOnly && (
        <div
          role="tablist"
          aria-label="News categories"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-xl bg-stone-200/70 dark:bg-[#131720] border border-stone-200/80 dark:border-white/10"
        >
          {NEWS_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectCategory(cat.id)}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#1E2534] text-stone-950 dark:text-white shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && displayed.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-64 rounded-2xl bg-stone-200/70 dark:bg-white/5 animate-pulse"
            />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-center space-y-2">
          <p className="font-display text-lg font-bold text-stone-900 dark:text-white">
            {showSavedOnly ? 'No saved articles yet' : 'No articles found'}
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {showSavedOnly
              ? 'Tap the bookmark icon on any story to save it for later reading.'
              : 'Try switching to All News, Global, or English.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayed.map((article) => (
            <NewsCard
              key={article.id}
              article={article}
              isSaved={savedIds.has(article.id)}
              onToggleSave={onToggleSave}
              onShare={onShareArticle}
            />
          ))}
        </div>
      )}
    </div>
  );
}
