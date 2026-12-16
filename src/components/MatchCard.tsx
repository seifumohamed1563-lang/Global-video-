import { useState } from 'react';
import { Bell, BellRing, ExternalLink } from 'lucide-react';
import { formatKickoffTime, sanitizeExternalUrl } from '../data/options';
import type { FootballMatch } from '../types';

interface MatchCardProps {
  match: FootballMatch;
  isFollowed: boolean;
  onToggleFollow: (match: FootballMatch) => void;
}

function TeamCrest({
  name,
  logoUrl,
}: {
  name: string;
  logoUrl: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const safeLogo = !failed ? sanitizeExternalUrl(logoUrl) : null;
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase();

  if (safeLogo) {
    return (
      <img
        src={safeLogo}
        alt={`${name} crest`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-7 h-7 object-contain shrink-0"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="w-7 h-7 rounded-full bg-stone-100 dark:bg-white/10 border border-stone-200 dark:border-white/15 flex items-center justify-center text-[10px] font-bold text-stone-700 dark:text-stone-200 shrink-0"
    >
      {initials || 'FC'}
    </span>
  );
}

export function MatchCard({
  match,
  isFollowed,
  onToggleFollow,
}: MatchCardProps) {
  const isLive = match.status === 'live';
  const isCompleted = match.status === 'completed';
  const safeMatchUrl = sanitizeExternalUrl(match.matchUrl);

  const homeGoals = match.events.filter((e) => e.team === 'home');
  const awayGoals = match.events.filter((e) => e.team === 'away');

  return (
    <article
      className={`bg-white dark:bg-[#131720] rounded-2xl p-4 sm:p-5 border transition-colors ${
        isLive
          ? 'border-red-500/45 dark:border-red-500/45 shadow-sm'
          : 'border-stone-200 dark:border-white/10 shadow-xs'
      }`}
    >
      {/* League & status row */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100 dark:border-white/8">
        <div className="min-w-0 flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
          <span className="font-semibold text-stone-800 dark:text-stone-200 truncate">
            {match.league}
          </span>
          {match.stage && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{match.stage}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/35 text-red-600 dark:text-red-400 font-mono text-xs font-bold tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-red-600 dark:bg-red-400 animate-pulse" />
              <span>LIVE {match.statusLabel}</span>
            </span>
          ) : isCompleted ? (
            <span className="font-mono text-xs font-semibold text-stone-500 dark:text-stone-400 tabular-nums">
              {match.statusLabel || 'FT'}
            </span>
          ) : (
            <span className="font-mono text-xs font-medium text-stone-600 dark:text-stone-300 tabular-nums">
              {formatKickoffTime(match.kickoffIso)}
            </span>
          )}
        </div>
      </div>

      {/* Scoreboard */}
      <div className="py-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TeamCrest
              name={match.homeTeam.name}
              logoUrl={match.homeTeam.logoUrl}
            />
            <span
              className={`text-sm sm:text-base truncate ${
                isCompleted &&
                (match.homeTeam.score ?? 0) > (match.awayTeam.score ?? 0)
                  ? 'font-bold text-stone-950 dark:text-white'
                  : 'font-semibold text-stone-800 dark:text-stone-100'
              }`}
            >
              {match.homeTeam.name}
            </span>
          </div>
          <span className="font-mono text-lg font-bold tabular-nums text-stone-950 dark:text-white shrink-0">
            {match.homeTeam.score !== null ? match.homeTeam.score : '—'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TeamCrest
              name={match.awayTeam.name}
              logoUrl={match.awayTeam.logoUrl}
            />
            <span
              className={`text-sm sm:text-base truncate ${
                isCompleted &&
                (match.awayTeam.score ?? 0) > (match.homeTeam.score ?? 0)
                  ? 'font-bold text-stone-950 dark:text-white'
                  : 'font-semibold text-stone-800 dark:text-stone-100'
              }`}
            >
              {match.awayTeam.name}
            </span>
          </div>
          <span className="font-mono text-lg font-bold tabular-nums text-stone-950 dark:text-white shrink-0">
            {match.awayTeam.score !== null ? match.awayTeam.score : '—'}
          </span>
        </div>
      </div>

      {/* Goal & Red Card Timeline */}
      {match.events.length > 0 && (
        <div className="pt-2.5 pb-1 border-t border-stone-100 dark:border-white/8 grid grid-cols-2 gap-3 text-xs text-stone-600 dark:text-stone-300">
          <div className="space-y-1">
            {homeGoals.map((ev, idx) => (
              <div
                key={`h-${idx}-${ev.minute}`}
                className="flex items-center gap-1.5 truncate"
              >
                <span aria-hidden="true">
                  {ev.type === 'red_card' ? '🟥' : '⚽'}
                </span>
                <span className="truncate">{ev.player}</span>
                <span className="font-mono text-[11px] text-stone-400 tabular-nums shrink-0">
                  {ev.minute}
                </span>
              </div>
            ))}
          </div>
          <div className="space-y-1 text-right">
            {awayGoals.map((ev, idx) => (
              <div
                key={`a-${idx}-${ev.minute}`}
                className="flex items-center justify-end gap-1.5 truncate"
              >
                <span className="font-mono text-[11px] text-stone-400 tabular-nums shrink-0">
                  {ev.minute}
                </span>
                <span className="truncate">{ev.player}</span>
                <span aria-hidden="true">
                  {ev.type === 'red_card' ? '🟥' : '⚽'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="pt-2 border-t border-stone-100 dark:border-white/8 flex items-center justify-between gap-2 text-xs">
        <span className="text-stone-500 dark:text-stone-400 font-mono tabular-nums">
          {new Date(match.kickoffIso).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          })}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleFollow(match)}
            aria-label={
              isFollowed
                ? 'Disable goal alerts for this match'
                : 'Enable goal alerts for this match'
            }
            className={`min-h-[40px] px-2.5 rounded-lg inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap ${
              isFollowed
                ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10'
                : 'text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-white/5'
            }`}
          >
            {isFollowed ? (
              <BellRing className="w-3.5 h-3.5" />
            ) : (
              <Bell className="w-3.5 h-3.5" />
            )}
            <span>{isFollowed ? 'Alerts on' : 'Notify'}</span>
          </button>

          {safeMatchUrl && (
            <a
              href={safeMatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-2.5 rounded-lg inline-flex items-center gap-1 font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-white/5 whitespace-nowrap"
            >
              <span>Match center</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
