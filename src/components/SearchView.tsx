import { useEffect, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { searchAllContent } from '../services/apiClient';
import type { FootballMatch, NewsArticle } from '../types';
import { MatchCard } from './MatchCard';
import { NewsCard } from './NewsCard';

interface SearchViewProps {
  country: string;
  language: string;
  savedIds: Set<string>;
  followedMatchIds: Set<string>;
  onToggleSave: (article: NewsArticle) => void;
  onShareArticle: (article: NewsArticle) => void;
  onToggleFollowMatch: (match: FootballMatch) => void;
}

const SUGGESTED_QUERIES = [
  'Premier League',
  'Champions League',
  'Technology',
  'Economy',
  'Election',
  'Climate',
];

export function SearchView({
  country,
  language,
  savedIds,
  followedMatchIds,
  onToggleSave,
  onShareArticle,
  onToggleFollowMatch,
}: SearchViewProps) {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [newsResults, setNewsResults] = useState<NewsArticle[]>([]);
  const [matchResults, setMatchResults] = useState<FootballMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = async (term: string) => {
    const trimmed = term.trim();
    setSubmittedQuery(trimmed);
    if (!trimmed) {
      setNewsResults([]);
      setMatchResults([]);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await searchAllContent({
        query: trimmed,
        country,
        language,
      });
      setNewsResults(res.news);
      setMatchResults(res.matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSubmittedQuery('');
      setNewsResults([]);
      setMatchResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      runSearch(trimmed);
    }, 380);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, country, language]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-stone-200 dark:border-white/10 space-y-4">
        <div>
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Search across live football fixtures &amp; global news
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-950 dark:text-white">
            Search WHAT&apos;S NEW
          </h1>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="relative max-w-2xl"
        >
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search teams, players, leagues, breaking topics..."
            aria-label="Search news and football matches"
            className="w-full min-h-[48px] pl-10 pr-12 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/15 text-sm text-stone-950 dark:text-white placeholder:text-stone-400 focus:outline-none focus:border-red-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </form>

        <div className="flex items-center gap-2 flex-wrap">
          {SUGGESTED_QUERIES.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => setQuery(topic)}
              className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 hover:border-red-500/50 text-xs font-semibold text-stone-700 dark:text-stone-200 transition-colors"
            >
              {topic}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && (
        <div className="py-10 flex items-center justify-center gap-2.5 text-sm text-stone-500 dark:text-stone-400">
          <Loader2 className="w-4 h-4 animate-spin text-red-600" />
          <span>Searching live dispatches &amp; matches...</span>
        </div>
      )}

      {!loading && submittedQuery && matchResults.length === 0 && newsResults.length === 0 && (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-center space-y-2">
          <p className="font-display text-lg font-bold text-stone-900 dark:text-white">
            No live results for &ldquo;{submittedQuery}&rdquo;
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Try a broader keyword, team name, or switch Country to Global in Profile.
          </p>
        </div>
      )}

      {!loading && matchResults.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-stone-950 dark:text-white">
            Matching Football Fixtures ({matchResults.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {matchResults.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                isFollowed={followedMatchIds.has(match.id)}
                onToggleFollow={onToggleFollowMatch}
              />
            ))}
          </div>
        </section>
      )}

      {!loading && newsResults.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-stone-950 dark:text-white">
            Matching News Dispatches ({newsResults.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {newsResults.map((art) => (
              <NewsCard
                key={art.id}
                article={art}
                isSaved={savedIds.has(art.id)}
                onToggleSave={onToggleSave}
                onShare={onShareArticle}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
