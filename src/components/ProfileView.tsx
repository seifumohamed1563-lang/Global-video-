import {
  Bell,
  Bookmark,
  Globe,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { COUNTRY_OPTIONS, LANGUAGE_OPTIONS } from '../data/options';
import type { BrowserPushStatus } from '../services/pushNotifications';
import type {
  FootballMatch,
  HealthStatus,
  NavTab,
  NewsArticle,
  UserPreferences,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  prefs: UserPreferences;
  healthStatus: HealthStatus | null;
  pushStatus: BrowserPushStatus;
  savedArticles: NewsArticle[];
  followedMatches: FootballMatch[];
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onRequestPushPermission: () => void;
  onNavigate: (tab: NavTab) => void;
  onOpenNotifications: () => void;
}

export function ProfileView({
  prefs,
  healthStatus,
  pushStatus,
  savedArticles,
  followedMatches,
  onUpdatePrefs,
  onRequestPushPermission,
  onNavigate,
  onOpenNotifications,
}: ProfileViewProps) {
  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-8">
      <div className="pb-4 border-b border-stone-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Personalize region, language, alerts &amp; API providers
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-950 dark:text-white">
            Profile &amp; Settings
          </h1>
        </div>
        <PWAInstallButton />
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('news')}
          className="p-4 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-left hover:border-red-500/40 transition-colors"
        >
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
            <Bookmark className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            <span>Saved Articles</span>
          </div>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-stone-950 dark:text-white">
            {savedArticles.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('sports')}
          className="p-4 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 text-left hover:border-red-500/40 transition-colors"
        >
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
            <Bell className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            <span>Followed Matches</span>
          </div>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-stone-950 dark:text-white">
            {followedMatches.length}
          </p>
        </button>
      </div>

      {/* Country & Language */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-red-600 dark:text-red-400" />
          <h2 className="font-display text-lg font-bold text-stone-950 dark:text-white">
            Country &amp; Language
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="pref-country"
              className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5"
            >
              Country / Region
            </label>
            <select
              id="pref-country"
              value={prefs.country}
              onChange={(e) => onUpdatePrefs({ country: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-[#0B0D11] border border-stone-200 dark:border-white/15 text-sm text-stone-900 dark:text-white"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="pref-language"
              className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5"
            >
              Edition Language
            </label>
            <select
              id="pref-language"
              value={prefs.language}
              onChange={(e) => onUpdatePrefs({ language: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-[#0B0D11] border border-stone-200 dark:border-white/15 text-sm text-stone-900 dark:text-white"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Theme, Auto-Refresh & Notifications */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 space-y-4">
        <h2 className="font-display text-lg font-bold text-stone-950 dark:text-white">
          Preferences &amp; Alerts
        </h2>

        <div className="divide-y divide-stone-100 dark:divide-white/8">
          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {prefs.theme === 'dark' ? (
                <Moon className="w-4 h-4 text-stone-500 dark:text-stone-300" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500" />
              )}
              <div>
                <p className="text-sm font-semibold text-stone-900 dark:text-white">
                  Appearance Theme
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Switch between crisp daylight and dark reading mode
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdatePrefs({
                  theme: prefs.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="min-h-[40px] px-4 rounded-xl bg-stone-100 dark:bg-white/10 text-xs font-semibold text-stone-900 dark:text-white whitespace-nowrap"
            >
              {prefs.theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <RefreshCw className="w-4 h-4 text-stone-500 dark:text-stone-300" />
              <div>
                <p className="text-sm font-semibold text-stone-900 dark:text-white">
                  Auto-Refresh Live Scores &amp; News
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Syncs football scores every 30s and news every 90s
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdatePrefs({ autoRefresh: !prefs.autoRefresh })}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                prefs.autoRefresh
                  ? 'bg-red-600 text-white'
                  : 'bg-stone-100 dark:bg-white/10 text-stone-700 dark:text-stone-300'
              }`}
            >
              {prefs.autoRefresh ? 'Enabled' : 'Paused'}
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {prefs.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-stone-500 dark:text-stone-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-stone-400" />
              )}
              <div>
                <p className="text-sm font-semibold text-stone-900 dark:text-white">
                  Alert Sound Chime
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Play a chime when goals or breaking headlines arrive
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })
              }
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                prefs.soundEnabled
                  ? 'bg-red-600 text-white'
                  : 'bg-stone-100 dark:bg-white/10 text-stone-700 dark:text-stone-300'
              }`}
            >
              {prefs.soundEnabled ? 'On' : 'Muted'}
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Bell className="w-4 h-4 text-stone-500 dark:text-stone-300" />
              <div>
                <p className="text-sm font-semibold text-stone-900 dark:text-white">
                  Browser &amp; Android Push Notifications
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Status: <strong className="capitalize">{pushStatus}</strong>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {pushStatus !== 'granted' && pushStatus !== 'unsupported' && (
                <button
                  type="button"
                  onClick={onRequestPushPermission}
                  className="min-h-[40px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  Allow Alerts
                </button>
              )}
              <button
                type="button"
                onClick={onOpenNotifications}
                className="min-h-[40px] px-3.5 rounded-xl bg-stone-100 dark:bg-white/10 text-xs font-semibold text-stone-900 dark:text-white whitespace-nowrap"
              >
                View Feed
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Secure API Integration & Setup Instructions */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/10 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="font-display text-lg font-bold text-stone-950 dark:text-white">
            Secure API Integration &amp; Setup Guide
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-[#0B0D11] border border-stone-200/80 dark:border-white/10 space-y-1">
            <p className="text-stone-500 dark:text-stone-400">
              Active News Provider
            </p>
            <p className="font-semibold text-stone-900 dark:text-white">
              {healthStatus?.providers.news || 'Global Public RSS'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-[#0B0D11] border border-stone-200/80 dark:border-white/10 space-y-1">
            <p className="text-stone-500 dark:text-stone-400">
              Active Football Provider
            </p>
            <p className="font-semibold text-stone-900 dark:text-white">
              {healthStatus?.providers.football || 'BBC Sport Live & OpenLigaDB'}
            </p>
          </div>
        </div>

        <div className="text-xs text-stone-600 dark:text-stone-300 space-y-2.5 leading-relaxed">
          <p>
            <strong>Server-Side Security:</strong> All news and live football
            requests route through the Express backend (<code>/api/news</code>,{' '}
            <code>/api/football</code>, <code>/api/search</code>). No API keys
            are ever stored or exposed in browser code.
          </p>
          <p>
            <strong>Zero-Key Live Mode Active:</strong> WHAT&apos;S NEW runs
            immediately using verified real-time BBC, NYT, Al Jazeera, France 24,
            DW, BBC Sport Scores, and OpenLigaDB feeds.
          </p>
          <p>
            <strong>Optional API Upgrades:</strong> To upgrade to commercial
            quotas, add any of these keys in your server environment Secrets
            panel (never prefix with <code>VITE_</code>):
          </p>
          <ul className="list-disc list-inside space-y-1 font-mono text-[11px] text-stone-700 dark:text-stone-300">
            <li>
              GNEWS_API_KEY{' '}
              {healthStatus?.configuredKeys.gnews ? '(Configured)' : '(Optional)'}
            </li>
            <li>
              NEWSAPI_KEY{' '}
              {healthStatus?.configuredKeys.newsapi
                ? '(Configured)'
                : '(Optional)'}
            </li>
            <li>
              API_FOOTBALL_KEY{' '}
              {healthStatus?.configuredKeys.apiFootball
                ? '(Configured)'
                : '(Optional)'}
            </li>
            <li>
              FOOTBALL_DATA_API_KEY{' '}
              {healthStatus?.configuredKeys.footballData
                ? '(Configured)'
                : '(Optional)'}
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
