export type NavTab = 'home' | 'news' | 'sports' | 'search' | 'profile';

export type NewsCategory =
  | 'all'
  | 'world'
  | 'politics'
  | 'technology'
  | 'business'
  | 'sports'
  | 'entertainment';

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  url: string;
  imageUrl: string | null;
  sourceName: string;
  category: Exclude<NewsCategory, 'all'>;
  country: string;
  language: string;
  publishedAt: string;
  isBreaking: boolean;
}

export interface NewsResponse {
  items: NewsArticle[];
  provider: string;
  fetchedAt: string;
  category: NewsCategory;
  country: string;
  language: string;
  total: number;
}

export type MatchStatus = 'live' | 'upcoming' | 'completed';

export interface MatchEvent {
  team: 'home' | 'away';
  player: string;
  minute: string;
  type: 'goal' | 'penalty' | 'own_goal' | 'red_card';
}

export interface FootballTeam {
  name: string;
  shortName: string;
  logoUrl: string | null;
  score: number | null;
}

export interface FootballMatch {
  id: string;
  league: string;
  stage: string;
  status: MatchStatus;
  statusLabel: string;
  kickoffIso: string;
  homeTeam: FootballTeam;
  awayTeam: FootballTeam;
  events: MatchEvent[];
  matchUrl: string | null;
}

export interface FootballResponse {
  matches: FootballMatch[];
  provider: string;
  fetchedAt: string;
  date: string;
  counts: {
    live: number;
    upcoming: number;
    completed: number;
  };
}

export interface AppNotification {
  id: string;
  kind: 'breaking' | 'goal' | 'match_live' | 'full_time' | 'system';
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
  linkUrl?: string;
  targetTab?: NavTab;
}

export interface HealthStatus {
  ok: boolean;
  app: string;
  providers: {
    news: string;
    football: string;
  };
  configuredKeys: {
    gnews: boolean;
    newsapi: boolean;
    apiFootball: boolean;
    footballData: boolean;
  };
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  country: string;
  language: string;
  autoRefresh: boolean;
  soundEnabled: boolean;
  browserPushEnabled: boolean;
  notifyGoals: boolean;
  notifyBreaking: boolean;
}

export interface CountryOption {
  code: string;
  label: string;
}

export interface LanguageOption {
  code: string;
  label: string;
}
