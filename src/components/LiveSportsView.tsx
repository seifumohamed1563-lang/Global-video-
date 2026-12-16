import { useMemo, useState } from 'react';
import { Calendar, RefreshCw } from 'lucide-react';
import type { FootballMatch } from '../types';
import { MatchCard } from './MatchCard';

interface LiveSportsViewProps {
  matches: FootballMatch[];
  counts: { live: number; upcoming: number; completed: number };
  selectedDate: string;
  provider: string;
  loading: boolean;
  error: string | null;
  followedMatchIds: Set<string>;
  onChangeDate: (date: string) => void;
  onToggleFollowMatch: (match: FootballMatch) => void;
  onRefresh: () => void;
}

type SportsFilter = 'all' | 'live' | 'upcoming' | 'completed';

export function LiveSportsView({
  matches,
  counts,
  selectedDate,
  provider,
  loading,
  error,
  followedMatchIds,
  onChangeDate,
  onToggleFollowMatch,
  onRefresh,
}: LiveSportsViewProps) {
  const [filter, setFilter] = useState<SportsFilter>('all');
  const [leagueFilter, setLeagueFilter] = useState<string>('all');

  const leagues = useMemo(() => {
    return Array.from(new Set(matches.map((m) => m.league).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b)
    );
  }, [matches]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (filter !== 'all' && m.status !== filter) return false;
      if (leagueFilter !== 'all' && m.league !== leagueFilter) return false;
      return true;
    });
  }, [matches, filter, leagueFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-stone-200 dark:border-white/10">
        <div>
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Real-time scores, goals &amp; fixtures · {provider}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-950 dark:text-white">
            Live Football Center
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center">
            <Calendar className="w-3.5 h-3.5 text-stone-500 absolute left-3 pointer-events-none" />
            <input
              type="date"
              aria-label="Select matchday date"
              value={selectedDate}
              onChange={(e) => onChangeDate(e.target.value)}
              className="min-h-[42px] pl-9 pr-3 rounded-xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-xs font-mono font-semibold text-stone-800 dark:text-stone-100"
            />
          </div>

          <select
            aria-label="Filter by competition"
            value={leagueFilter}
            onChange={(e) => setLeagueFilter(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-xs font-semibold text-stone-800 dark:text-stone-100 max-w-[210px]"
          >
            <option value="all">All Competitions ({leagues.length})</option>
            {leagues.map((lg) => (
              <option key={lg} value={lg}>
                {lg}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh live scores"
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-xs font-semibold text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Match status tabs */}
      <div
        role="tablist"
        aria-label="Match status"
        className="grid grid-cols-2 sm:inline-grid sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-stone-200/70 dark:bg-[#131720] border border-stone-200/80 dark:border-white/10"
      >
        {(
          [
            { id: 'all', label: `All (${matches.length})` },
            { id: 'live', label: `Live (${counts.live})` },
            { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
            { id: 'completed', label: `Completed (${counts.completed})` },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors font-mono tabular-nums ${
                active
                  ? 'bg-white dark:bg-[#1E2534] text-stone-950 dark:text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && matches.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-48 rounded-2xl bg-stone-200/70 dark:bg-white/5 animate-pulse"
            />
          ))}
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-center space-y-2">
          <p className="font-display text-lg font-bold text-stone-900 dark:text-white">
            {filter === 'live'
              ? 'No matches in play at this moment'
              : 'No matches found for this filter'}
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {filter === 'live'
              ? 'Switch to Upcoming or Completed to inspect today’s fixtures and recent full-time results.'
              : 'Try selecting All Competitions or picking another date.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMatches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              isFollowed={followedMatchIds.has(match.id)}
              onToggleFollow={onToggleFollowMatch}
            />
          ))}
        </div>
      )}
    </div>
  );
}
