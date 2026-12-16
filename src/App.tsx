import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Home,
  Moon,
  Newspaper,
  Search,
  Sun,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { HomeView } from './components/HomeView';
import { LiveSportsView } from './components/LiveSportsView';
import { NewsView } from './components/NewsView';
import { NotificationsSheet } from './components/NotificationsSheet';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileView } from './components/ProfileView';
import { SearchView } from './components/SearchView';
import {
  fetchFootballMatches,
  fetchHealthStatus,
  fetchNews,
} from './services/apiClient';
import {
  playNotificationChime,
  setNotificationSoundMuted,
} from './services/notificationSound';
import {
  getBrowserPushStatus,
  requestBrowserPushPermission,
  triggerBrowserPushNotification,
  type BrowserPushStatus,
} from './services/pushNotifications';
import type {
  AppNotification,
  FootballMatch,
  HealthStatus,
  NavTab,
  NewsArticle,
  NewsCategory,
  UserPreferences,
} from './types';

const PREFS_KEY = 'whatsnew_prefs_v1';
const SAVED_ARTICLES_KEY = 'whatsnew_saved_articles_v1';
const FOLLOWED_MATCHES_KEY = 'whatsnew_followed_matches_v1';
const NOTIFS_KEY = 'whatsnew_notifications_v1';

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  country: 'GLOBAL',
  language: 'en',
  autoRefresh: true,
  soundEnabled: true,
  browserPushEnabled: false,
  notifyGoals: true,
  notifyBreaking: true,
};

function loadJsonStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJsonStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedCategory, setSelectedCategory] = useState<NewsCategory>('all');
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const [prefs, setPrefs] = useState<UserPreferences>(() => {
    const stored = loadJsonStorage<Partial<UserPreferences>>(PREFS_KEY, {});
    const systemDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    return {
      ...DEFAULT_PREFS,
      theme: systemDark ? 'dark' : 'light',
      ...stored,
    };
  });

  const [savedArticles, setSavedArticles] = useState<NewsArticle[]>(() =>
    loadJsonStorage<NewsArticle[]>(SAVED_ARTICLES_KEY, [])
  );
  const [followedMatchIds, setFollowedMatchIds] = useState<string[]>(() =>
    loadJsonStorage<string[]>(FOLLOWED_MATCHES_KEY, [])
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    loadJsonStorage<AppNotification[]>(NOTIFS_KEY, [])
  );

  const [news, setNews] = useState<NewsArticle[]>([]);
  const [newsProvider, setNewsProvider] = useState('Global Public RSS');
  const [loadingNews, setLoadingNews] = useState(true);
  const [newsError, setNewsError] = useState<string | null>(null);

  const [matchesDate, setMatchesDate] = useState<string>(() => todayUtc());
  const [matches, setMatches] = useState<FootballMatch[]>([]);
  const [matchCounts, setMatchCounts] = useState({
    live: 0,
    upcoming: 0,
    completed: 0,
  });
  const [footballProvider, setFootballProvider] = useState(
    'BBC Sport Live & OpenLigaDB'
  );
  const [loadingMatches, setLoadingMatches] = useState(true);
  const [footballError, setFootballError] = useState<string | null>(null);

  const [healthStatus, setHealthStatus] = useState<HealthStatus | null>(null);
  const [pushStatus, setPushStatus] = useState<BrowserPushStatus>(() =>
    getBrowserPushStatus()
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const [bannerToast, setBannerToast] = useState<{
    id: string;
    title: string;
    body: string;
    targetTab?: NavTab;
  } | null>(null);

  const prevScoresRef = useRef<Map<string, string>>(new Map());
  const seenBreakingIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  // Sync dark/light class on <html> and theme-color meta for Android Chrome
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute(
        'content',
        prefs.theme === 'dark' ? '#0B0D11' : '#FAFAF9'
      );
    }
    setNotificationSoundMuted(!prefs.soundEnabled);
    saveJsonStorage(PREFS_KEY, prefs);
  }, [prefs]);

  useEffect(() => {
    saveJsonStorage(SAVED_ARTICLES_KEY, savedArticles);
  }, [savedArticles]);

  useEffect(() => {
    saveJsonStorage(FOLLOWED_MATCHES_KEY, followedMatchIds);
  }, [followedMatchIds]);

  useEffect(() => {
    saveJsonStorage(NOTIFS_KEY, notifications);
  }, [notifications]);

  const showToast = useCallback(
    (title: string, body: string, targetTab?: NavTab) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setBannerToast({
        id: `toast-${Date.now()}`,
        title,
        body,
        targetTab,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setBannerToast(null);
      }, 4500);
    },
    []
  );

  const pushNotification = useCallback(
    (notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => {
      const full: AppNotification = {
        ...notif,
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        read: false,
      };
      setNotifications((prev) => [full, ...prev].slice(0, 60));
      if (prefs.soundEnabled) {
        playNotificationChime(notif.kind === 'goal' ? 'live' : 'activity');
      }
      showToast(notif.title, notif.body, notif.targetTab);
      if (prefs.browserPushEnabled) {
        triggerBrowserPushNotification({
          title: notif.title,
          body: notif.body,
          tag: full.id,
        }).catch(() => {});
      }
    },
    [prefs.browserPushEnabled, prefs.soundEnabled, showToast]
  );

  const loadNews = useCallback(
    async (force = false) => {
      setLoadingNews(true);
      setNewsError(null);
      try {
        const res = await fetchNews({
          category: activeTab === 'news' ? selectedCategory : 'all',
          country: prefs.country,
          language: prefs.language,
          force,
        });
        setNews(res.items);
        setNewsProvider(res.provider);

        // Notify on fresh breaking headline after initial load
        if (seenBreakingIdsRef.current.size > 0 && prefs.notifyBreaking) {
          const freshBreaking = res.items.find(
            (item) =>
              item.isBreaking && !seenBreakingIdsRef.current.has(item.id)
          );
          if (freshBreaking) {
            pushNotification({
              kind: 'breaking',
              title: `Breaking · ${freshBreaking.sourceName}`,
              body: freshBreaking.title,
              linkUrl: freshBreaking.url,
              targetTab: 'news',
            });
          }
        }
        res.items.forEach((i) => seenBreakingIdsRef.current.add(i.id));
      } catch (err) {
        setNewsError(
          err instanceof Error ? err.message : 'Could not fetch live news.'
        );
      } finally {
        setLoadingNews(false);
      }
    },
    [
      activeTab,
      selectedCategory,
      prefs.country,
      prefs.language,
      prefs.notifyBreaking,
      pushNotification,
    ]
  );

  const loadFootball = useCallback(
    async (force = false) => {
      setLoadingMatches(true);
      setFootballError(null);
      try {
        const res = await fetchFootballMatches({
          date: matchesDate,
          filter: 'all',
          force,
        });
        setMatches(res.matches);
        setMatchCounts(res.counts);
        setFootballProvider(res.provider);

        // Detect live score / status changes on followed matches (or live matches)
        const followedSet = new Set(followedMatchIds);
        if (prevScoresRef.current.size > 0 && prefs.notifyGoals) {
          for (const m of res.matches) {
            const sig = `${m.status}|${m.homeTeam.score ?? ''}-${m.awayTeam.score ?? ''}`;
            const prevSig = prevScoresRef.current.get(m.id);
            if (prevSig && prevSig !== sig) {
              const shouldAlert = followedSet.has(m.id) || m.status === 'live';
              if (shouldAlert && m.homeTeam.score !== null && m.awayTeam.score !== null) {
                pushNotification({
                  kind: m.status === 'completed' ? 'full_time' : 'goal',
                  title: `${m.homeTeam.shortName} ${m.homeTeam.score} - ${m.awayTeam.score} ${m.awayTeam.shortName}`,
                  body:
                    m.status === 'completed'
                      ? `Full time in ${m.league}`
                      : `Live update (${m.statusLabel}) · ${m.league}`,
                  targetTab: 'sports',
                });
              }
            }
          }
        }
        const nextMap = new Map<string, string>();
        for (const m of res.matches) {
          nextMap.set(
            m.id,
            `${m.status}|${m.homeTeam.score ?? ''}-${m.awayTeam.score ?? ''}`
          );
        }
        prevScoresRef.current = nextMap;
      } catch (err) {
        setFootballError(
          err instanceof Error
            ? err.message
            : 'Could not fetch live football matches.'
        );
      } finally {
        setLoadingMatches(false);
      }
    },
    [matchesDate, followedMatchIds, prefs.notifyGoals, pushNotification]
  );

  // Initial load + health check
  useEffect(() => {
    fetchHealthStatus().then((h) => {
      if (h) setHealthStatus(h);
    });
  }, []);

  useEffect(() => {
    loadNews(false);
  }, [loadNews]);

  useEffect(() => {
    loadFootball(false);
  }, [loadFootball]);

  // Automatic background refresh for live sports (30s) and breaking news (90s)
  useEffect(() => {
    if (!prefs.autoRefresh) return;
    const sportsTimer = window.setInterval(() => {
      loadFootball(false);
    }, 30_000);
    const newsTimer = window.setInterval(() => {
      loadNews(false);
    }, 90_000);
    return () => {
      window.clearInterval(sportsTimer);
      window.clearInterval(newsTimer);
    };
  }, [prefs.autoRefresh, loadFootball, loadNews]);

  // Refresh immediately when returning to the app/tab
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && prefs.autoRefresh) {
        loadFootball(false);
        loadNews(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [prefs.autoRefresh, loadFootball, loadNews]);

  const savedIds = useMemo(
    () => new Set(savedArticles.map((a) => a.id)),
    [savedArticles]
  );
  const followedSet = useMemo(
    () => new Set(followedMatchIds),
    [followedMatchIds]
  );
  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleToggleSaveArticle = (article: NewsArticle) => {
    setSavedArticles((prev) => {
      const exists = prev.some((a) => a.id === article.id);
      if (exists) {
        showToast('Removed bookmark', article.title);
        return prev.filter((a) => a.id !== article.id);
      }
      showToast('Saved for later', article.title);
      return [article, ...prev];
    });
  };

  const handleShareArticle = async (article: NewsArticle) => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: article.title,
          text: article.summary,
          url: article.url,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(article.url);
      showToast('Link copied', article.title);
    } catch {
      showToast('Share ready', article.url);
    }
  };

  const handleToggleFollowMatch = (match: FootballMatch) => {
    setFollowedMatchIds((prev) => {
      const exists = prev.includes(match.id);
      if (exists) {
        showToast(
          'Match alerts off',
          `${match.homeTeam.shortName} vs ${match.awayTeam.shortName}`
        );
        return prev.filter((id) => id !== match.id);
      }
      showToast(
        'Goal alerts enabled',
        `${match.homeTeam.shortName} vs ${match.awayTeam.shortName}`
      );
      return [...prev, match.id];
    });
  };

  const handleEnableBrowserPush = async () => {
    const status = await requestBrowserPushPermission();
    setPushStatus(status);
    if (status === 'granted') {
      setPrefs((p) => ({ ...p, browserPushEnabled: true }));
      showToast(
        'Notifications enabled',
        'You will receive live goal & breaking news alerts.'
      );
    }
  };

  const handleNavigate = (tab: NavTab, category?: NewsCategory) => {
    setActiveTab(tab);
    if (category) {
      setSelectedCategory(category);
      setShowSavedOnly(false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'news', label: 'News', icon: Newspaper },
    {
      id: 'sports',
      label: 'Live Sports',
      icon: Trophy,
      badge: matchCounts.live > 0 ? matchCounts.live : undefined,
    },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen bg-stone-50 text-stone-950 dark:bg-[#0B0D11] dark:text-stone-100 flex flex-col">
      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0B0D11]/95 backdrop-blur-md border-b border-stone-200 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded-lg"
          >
            <img
              src="/icon.svg"
              alt=""
              aria-hidden="true"
              className="w-7 h-7 rounded-lg"
            />
            <span className="font-display text-lg font-bold tracking-tight text-stone-950 dark:text-white">
              WHAT&apos;S NEW
            </span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`min-h-[40px] px-1 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors flex items-center gap-1.5 ${
                    active
                      ? 'border-red-600 text-stone-950 dark:text-white'
                      : 'border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="font-mono text-[11px] font-bold text-red-600 dark:text-red-400 tabular-nums">
                      ({item.badge})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setNotifOpen(true);
                setNotifications((prev) =>
                  prev.map((n) => ({ ...n, read: true }))
                );
              }}
              aria-label="Open notifications"
              className="relative min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-white/10 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifCount > 0 && (
                <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setPrefs((p) => ({
                  ...p,
                  theme: p.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              aria-label={
                prefs.theme === 'dark'
                  ? 'Switch to light theme'
                  : 'Switch to dark theme'
              }
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-white/10 transition-colors"
            >
              {prefs.theme === 'dark' ? (
                <Sun className="w-5 h-5" />
              ) : (
                <Moon className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Floating Notification Toast Banner */}
      {bannerToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md">
          <div
            role="status"
            onClick={() => {
              if (bannerToast.targetTab) {
                handleNavigate(bannerToast.targetTab);
              }
              setBannerToast(null);
            }}
            className="cursor-pointer rounded-2xl bg-stone-900 dark:bg-[#19202E] text-white border border-white/15 shadow-xl px-4 py-3 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-red-400">
                {bannerToast.title}
              </p>
              <p className="text-xs text-stone-200 truncate mt-0.5">
                {bannerToast.body}
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setBannerToast(null);
              }}
              aria-label="Dismiss notification"
              className="min-h-[32px] min-w-[32px] flex items-center justify-center text-stone-400 hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-12">
        {activeTab === 'home' && (
          <HomeView
            news={news}
            matches={matches}
            loadingNews={loadingNews}
            loadingMatches={loadingMatches}
            newsError={newsError}
            footballError={footballError}
            newsProvider={newsProvider}
            footballProvider={footballProvider}
            prefs={prefs}
            savedIds={savedIds}
            followedMatchIds={followedSet}
            onToggleSave={handleToggleSaveArticle}
            onShareArticle={handleShareArticle}
            onToggleFollowMatch={handleToggleFollowMatch}
            onNavigate={handleNavigate}
            onRefreshAll={() => {
              loadNews(true);
              loadFootball(true);
            }}
          />
        )}

        {activeTab === 'news' && (
          <NewsView
            articles={news}
            savedArticles={savedArticles}
            selectedCategory={selectedCategory}
            country={prefs.country}
            language={prefs.language}
            provider={newsProvider}
            loading={loadingNews}
            error={newsError}
            showSavedOnly={showSavedOnly}
            savedIds={savedIds}
            onSelectCategory={(cat) => {
              setShowSavedOnly(false);
              setSelectedCategory(cat);
            }}
            onChangeCountry={(country) => setPrefs((p) => ({ ...p, country }))}
            onChangeLanguage={(language) =>
              setPrefs((p) => ({ ...p, language }))
            }
            onToggleSavedOnly={() => setShowSavedOnly((s) => !s)}
            onToggleSave={handleToggleSaveArticle}
            onShareArticle={handleShareArticle}
            onRefresh={() => loadNews(true)}
          />
        )}

        {activeTab === 'sports' && (
          <LiveSportsView
            matches={matches}
            counts={matchCounts}
            selectedDate={matchesDate}
            provider={footballProvider}
            loading={loadingMatches}
            error={footballError}
            followedMatchIds={followedSet}
            onChangeDate={(date) => setMatchesDate(date)}
            onToggleFollowMatch={handleToggleFollowMatch}
            onRefresh={() => loadFootball(true)}
          />
        )}

        {activeTab === 'search' && (
          <SearchView
            country={prefs.country}
            language={prefs.language}
            savedIds={savedIds}
            followedMatchIds={followedSet}
            onToggleSave={handleToggleSaveArticle}
            onShareArticle={handleShareArticle}
            onToggleFollowMatch={handleToggleFollowMatch}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            prefs={prefs}
            healthStatus={healthStatus}
            pushStatus={pushStatus}
            savedArticles={savedArticles}
            followedMatches={matches.filter((m) => followedSet.has(m.id))}
            onUpdatePrefs={(patch) => setPrefs((p) => ({ ...p, ...patch }))}
            onRequestPushPermission={handleEnableBrowserPush}
            onNavigate={handleNavigate}
            onOpenNotifications={() => setNotifOpen(true)}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0B0D11]/95 backdrop-blur-md border-t border-stone-200 dark:border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-15">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1 -right-2 min-w-[14px] h-3.5 px-1 rounded-full bg-red-600 text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <NotificationsSheet
        open={notifOpen}
        notifications={notifications}
        pushStatus={pushStatus}
        onClose={() => setNotifOpen(false)}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClearAll={() => setNotifications([])}
        onEnablePush={handleEnableBrowserPush}
        onSelectNotification={(notif) => {
          setNotifOpen(false);
          if (notif.targetTab) {
            handleNavigate(notif.targetTab);
          }
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
