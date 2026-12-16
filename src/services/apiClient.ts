import type {
  FootballMatch,
  FootballResponse,
  HealthStatus,
  NewsArticle,
  NewsCategory,
  NewsResponse,
} from '../types';

export async function fetchHealthStatus(): Promise<HealthStatus | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return (await res.json()) as HealthStatus;
  } catch {
    return null;
  }
}

export async function fetchNews(params: {
  category: NewsCategory;
  country: string;
  language: string;
  query?: string;
  force?: boolean;
}): Promise<NewsResponse> {
  const qs = new URLSearchParams({
    category: params.category,
    country: params.country,
    lang: params.language,
  });
  if (params.query?.trim()) {
    qs.set('q', params.query.trim());
  }
  if (params.force) {
    qs.set('force', '1');
  }

  const res = await fetch(`/api/news?${qs.toString()}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`News service error (${res.status})`);
  }
  return (await res.json()) as NewsResponse;
}

export async function fetchFootballMatches(params: {
  date?: string;
  filter?: 'all' | 'live' | 'upcoming' | 'completed';
  force?: boolean;
}): Promise<FootballResponse> {
  const qs = new URLSearchParams();
  if (params.date) qs.set('date', params.date);
  if (params.filter) qs.set('filter', params.filter);
  if (params.force) qs.set('force', '1');

  const res = await fetch(`/api/football?${qs.toString()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Football service error (${res.status})`);
  }
  return (await res.json()) as FootballResponse;
}

export async function searchAllContent(params: {
  query: string;
  country: string;
  language: string;
}): Promise<{
  query: string;
  news: NewsArticle[];
  matches: FootballMatch[];
  providers?: { news: string; football: string };
}> {
  const qs = new URLSearchParams({
    q: params.query.trim(),
    country: params.country,
    lang: params.language,
  });
  const res = await fetch(`/api/search?${qs.toString()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Search failed (${res.status})`);
  }
  return (await res.json()) as {
    query: string;
    news: NewsArticle[];
    matches: FootballMatch[];
    providers?: { news: string; football: string };
  };
}
