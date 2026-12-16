import { ArrowRight, RefreshCw } from 'lucide-react';
import {
  COUNTRY_OPTIONS,
  LANGUAGE_OPTIONS,
  NEWS_CATEGORIES,
} from '../data/options';
import type {
  FootballMatch,
  NavTab,
  NewsArticle,
  NewsCategory,
  UserPreferences,
} from '../types';
import { MatchCard } from './MatchCard';
import { NewsCard } from './NewsCard';

interface HomeViewProps {
  news: NewsArticle[];
  matches: FootballMatch[];
  loadingNews: boolean;
  loadingMatches: boolean;
  newsError: string | null;
  footballError: string | null;
  newsProvider: string;
  footballProvider: string;
  prefs: UserPreferences;
  savedIds: Set<string>;
  followedMatchIds: Set<string>;
  onToggleSave: (article: NewsArticle) => void;
  onShareArticle: (article: NewsArticle) => void;
  onToggleFollowMatch: (match: FootballMatch) => void;
  onNavigate: (tab: NavTab, category?: NewsCategory) => void;
  onRefreshAll: () => void;
}

export function HomeView({
  news,
  matches,
  loadingNews,
  loadingMatches,
  newsError,
  footballError,
  newsProvider,
  footballProvider,
  prefs,
  savedIds,
  followedMatchIds,
  onToggleSave,
  onShareArticle,
  onToggleFollowMatch,
  onNavigate,
  onRefreshAll,
}: HomeViewProps) {
  const countryLabel =
    COUNTRY_OPTIONS.find((c) => c.code === prefs.country)?.label || 'Global';
  const langLabel =
    LANGUAGE_OPTIONS.find((l) => l.code === prefs.language)?.label || 'English';

  const liveMatches = matches.filter((m) => m.status === 'live');
  const spotlightMatches =
    liveMatches.length > 0 ? liveMatches.slice(0, 3) : matches.slice(0, 3);

  const leadArticle = news[0] ?? null;
  const secondaryArticles = news.slice(1, 7);

  return (
    <div className="space-y-8">
      {/* Edition header strip */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-stone-200 dark:border-white/10">
        <div>
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            {countryLabel} · {langLabel} · Live Edition
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-stone-950 dark:text-white [text-wrap:balance]">
            The World. Right Now.
          </h1>
        </div>

        <button
          type="button"
          onClick={onRefreshAll}
          className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-xs font-semibold text-stone-800 dark:text-stone-200 inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap transition-colors"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${
              loadingNews || loadingMatches ? 'animate-spin' : ''
            }`}
          />
          <span>Refresh live feed</span>
        </button>
      </section>

      {/* Live Football Spotlight */}
      <section aria-label="Live football scoreboard" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-stone-950 dark:text-white">
              {liveMatches.length > 0
                ? 'Live Football Scores'
                : 'Matchday Scoreboard'}
            </h2>
            {liveMatches.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-red-600 dark:text-red-400 tabular-nums">
                <span className="w-2 h-2 rounded-full bg-red-600 dark:bg-red-400 animate-pulse" />
                {liveMatches.length} live
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('sports')}
            className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>All matches</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {footballError ? (
          <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-sm text-red-700 dark:text-red-300">
            {footballError}
          </div>
        ) : loadingMatches && spotlightMatches.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-44 rounded-2xl bg-stone-200/70 dark:bg-white/5 animate-pulse"
              />
            ))}
          </div>
        ) : spotlightMatches.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-sm text-stone-500 dark:text-stone-400">
            No scheduled fixtures returned right now from {footballProvider}.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {spotlightMatches.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                isFollowed={followedMatchIds.has(match.id)}
                onToggleFollow={onToggleFollowMatch}
              />
            ))}
          </div>
        )}
      </section>

      {/* Quick Category Jump */}
      <section aria-label="News categories" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-stone-950 dark:text-white">
            Breaking Global News
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('news', 'all')}
            className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Browse all categories</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {NEWS_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('news', cat.id)}
              className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 hover:border-red-500/50 text-xs font-semibold text-stone-700 dark:text-stone-200 whitespace-nowrap shrink-0 transition-colors"
            >
              {cat.label}
            </button>
          ))}
        </div>

        {newsError ? (
          <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-sm text-red-700 dark:text-red-300">
            {newsError}
          </div>
        ) : loadingNews && news.length === 0 ? (
          <div className="space-y-4">
            <div className="h-72 rounded-2xl bg-stone-200/70 dark:bg-white/5 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-56 rounded-2xl bg-stone-200/70 dark:bg-white/5 animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : !leadArticle ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-sm text-stone-500 dark:text-stone-400">
            No live dispatches matched this region and language yet ({newsProvider}).
          </div>
        ) : (
          <div className="space-y-5">
            <NewsCard
              article={leadArticle}
              featured
              isSaved={savedIds.has(leadArticle.id)}
              onToggleSave={onToggleSave}
              onShare={onShareArticle}
            />

            {secondaryArticles.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {secondaryArticles.map((art) => (
                  <NewsCard
                    key={art.id}
                    article={art}
                    isSaved={savedIds.has(art.id)}
                    onToggleSave={onToggleSave}
                    onShare={onShareArticle}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <p className="text-xs text-stone-500 dark:text-stone-400">
        Live sources: {newsProvider} · {footballProvider}
      </p>
    </div>
  );
}
