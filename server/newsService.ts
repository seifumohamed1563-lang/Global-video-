import crypto from 'node:crypto';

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

interface FeedSource {
  url: string;
  sourceName: string;
  category: Exclude<NewsCategory, 'all'>;
  country: string;
  language: string;
}

const VALID_CATEGORIES = new Set<NewsCategory>([
  'all',
  'world',
  'politics',
  'technology',
  'business',
  'sports',
  'entertainment',
]);

const REQUEST_HEADERS = {
  'User-Agent':
    'WhatsNewApp/1.0 (Mozilla/5.0; +https://github.com/whatsnew-global)',
  Accept:
    'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, application/json;q=0.8, */*;q=0.7',
};

// Verified real-time public RSS feeds across categories, regions, and languages
const PUBLIC_FEEDS: FeedSource[] = [
  // English — Global & Categories
  {
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    sourceName: 'BBC World',
    category: 'world',
    country: 'GLOBAL',
    language: 'en',
  },
  {
    url: 'https://www.aljazeera.com/xml/rss/all.xml',
    sourceName: 'Al Jazeera',
    category: 'world',
    country: 'GLOBAL',
    language: 'en',
  },
  {
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
    sourceName: 'NYTimes World',
    category: 'world',
    country: 'US',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/politics/rss.xml',
    sourceName: 'BBC Politics',
    category: 'politics',
    country: 'GB',
    language: 'en',
  },
  {
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Politics.xml',
    sourceName: 'NYTimes Politics',
    category: 'politics',
    country: 'US',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
    sourceName: 'BBC Technology',
    category: 'technology',
    country: 'GLOBAL',
    language: 'en',
  },
  {
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml',
    sourceName: 'NYTimes Tech',
    category: 'technology',
    country: 'US',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    sourceName: 'BBC Business',
    category: 'business',
    country: 'GLOBAL',
    language: 'en',
  },
  {
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml',
    sourceName: 'NYTimes Business',
    category: 'business',
    country: 'US',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/sport/football/rss.xml',
    sourceName: 'BBC Football',
    category: 'sports',
    country: 'GB',
    language: 'en',
  },
  {
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Sports.xml',
    sourceName: 'NYTimes Sports',
    category: 'sports',
    country: 'US',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml',
    sourceName: 'BBC Entertainment',
    category: 'entertainment',
    country: 'GLOBAL',
    language: 'en',
  },
  {
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Arts.xml',
    sourceName: 'NYTimes Culture',
    category: 'entertainment',
    country: 'US',
    language: 'en',
  },
  // Regional English feeds
  {
    url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml',
    sourceName: 'BBC Africa',
    category: 'world',
    country: 'ET',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml',
    sourceName: 'BBC Africa',
    category: 'world',
    country: 'NG',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/england/london/rss.xml',
    sourceName: 'BBC London',
    category: 'world',
    country: 'GB',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml',
    sourceName: 'BBC North America',
    category: 'world',
    country: 'US',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/world/europe/rss.xml',
    sourceName: 'BBC Europe',
    category: 'world',
    country: 'DE',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/world/europe/rss.xml',
    sourceName: 'BBC Europe',
    category: 'world',
    country: 'FR',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/world/asia/rss.xml',
    sourceName: 'BBC Asia',
    category: 'world',
    country: 'IN',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/world/asia/rss.xml',
    sourceName: 'BBC Asia',
    category: 'world',
    country: 'JP',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml',
    sourceName: 'BBC Middle East',
    category: 'world',
    country: 'AE',
    language: 'en',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/world/latin_america/rss.xml',
    sourceName: 'BBC Latin America',
    category: 'world',
    country: 'BR',
    language: 'en',
  },
  // Multilingual real-time feeds
  {
    url: 'https://www.france24.com/fr/rss',
    sourceName: 'France 24 FR',
    category: 'world',
    country: 'FR',
    language: 'fr',
  },
  {
    url: 'https://feeds.bbci.co.uk/afrique/rss.xml',
    sourceName: 'BBC Afrique',
    category: 'world',
    country: 'GLOBAL',
    language: 'fr',
  },
  {
    url: 'https://www.france24.com/es/rss',
    sourceName: 'France 24 ES',
    category: 'world',
    country: 'ES',
    language: 'es',
  },
  {
    url: 'https://feeds.bbci.co.uk/mundo/rss.xml',
    sourceName: 'BBC Mundo',
    category: 'world',
    country: 'GLOBAL',
    language: 'es',
  },
  {
    url: 'https://www.france24.com/ar/rss',
    sourceName: 'France 24 AR',
    category: 'world',
    country: 'AE',
    language: 'ar',
  },
  {
    url: 'https://feeds.bbci.co.uk/arabic/rss.xml',
    sourceName: 'BBC Arabic',
    category: 'world',
    country: 'GLOBAL',
    language: 'ar',
  },
  {
    url: 'https://rss.dw.com/rdf/rss-de-all',
    sourceName: 'Deutsche Welle DE',
    category: 'world',
    country: 'DE',
    language: 'de',
  },
  {
    url: 'https://feeds.bbci.co.uk/portuguese/rss.xml',
    sourceName: 'BBC Brasil',
    category: 'world',
    country: 'BR',
    language: 'pt',
  },
];

const cache = new Map<string, { expiresAt: number; data: NewsResponse }>();
const CACHE_TTL_MS = 60 * 1000;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function stripTags(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = decodeHtmlEntities(raw).trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function extractTag(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const re = new RegExp(
      `<(?:[a-zA-Z0-9_-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${tag}>`,
      'i'
    );
    const match = block.match(re);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return '';
}

function extractAtomLink(block: string): string {
  const linkTags = block.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
    if (hrefMatch?.[1]) {
      return hrefMatch[1];
    }
  }
  return extractTag(block, ['link', 'guid']);
}

function extractImageFromBlock(block: string): string | null {
  const mediaMatch = block.match(
    /<(?:media:thumbnail|media:content|enclosure)\b[^>]*\burl=["'](https?:\/\/[^"']+)["'][^>]*>/i
  );
  if (mediaMatch?.[1]) {
    return sanitizeHttpUrl(mediaMatch[1]);
  }
  const decoded = decodeHtmlEntities(block);
  const imgMatch = decoded.match(/<img\b[^>]*\bsrc=["'](https?:\/\/[^"']+)["']/i);
  if (imgMatch?.[1]) {
    return sanitizeHttpUrl(imgMatch[1]);
  }
  return null;
}

function parseIsoDate(raw: string): string {
  const cleaned = stripTags(raw);
  if (!cleaned) return new Date().toISOString();
  const parsed = new Date(cleaned);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString();
  return parsed.toISOString();
}

function inferCategoryFromText(
  title: string,
  summary: string,
  fallback: Exclude<NewsCategory, 'all'>
): Exclude<NewsCategory, 'all'> {
  if (fallback !== 'world') return fallback;
  const text = `${title} ${summary}`.toLowerCase();
  if (/\b(football|soccer|premier league|champions league|fifa|uefa|goal|match|tennis|nba|f1|olympic)\b/.test(text)) {
    return 'sports';
  }
  if (/\b(ai|software|apple|google|microsoft|cyber|chip|semiconductor|tech|startup|robot|space)\b/.test(text)) {
    return 'technology';
  }
  if (/\b(election|parliament|president|prime minister|senate|diplomat|treaty|sanction|minister|government)\b/.test(text)) {
    return 'politics';
  }
  if (/\b(inflation|market|stocks|bank|economy|gdp|trade|oil|tariff|imf|central bank|earnings)\b/.test(text)) {
    return 'business';
  }
  if (/\b(film|movie|music|festival|album|actor|cinema|grammy|oscar|celebrity|theatre)\b/.test(text)) {
    return 'entertainment';
  }
  return fallback;
}

function parseRssXml(xml: string, source: FeedSource): NewsArticle[] {
  const itemMatches = [
    ...(xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? []),
    ...(xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []),
  ];

  const nowMs = Date.now();
  const articles: NewsArticle[] = [];

  for (const block of itemMatches.slice(0, 22)) {
    const rawTitle = extractTag(block, ['title']);
    const title = stripTags(rawTitle);
    if (!title) continue;

    const rawUrl = extractAtomLink(block);
    const url = sanitizeHttpUrl(rawUrl);
    if (!url) continue;

    const rawDesc = extractTag(block, [
      'description',
      'summary',
      'encoded',
      'content',
    ]);
    let summary = stripTags(rawDesc);
    if (!summary) summary = title;
    if (summary.length > 260) {
      summary = `${summary.slice(0, 257).trimEnd()}...`;
    }

    const rawDate = extractTag(block, [
      'pubDate',
      'published',
      'updated',
      'date',
    ]);
    const publishedAt = parseIsoDate(rawDate);
    const ageHours = (nowMs - new Date(publishedAt).getTime()) / 3_600_000;
    const isBreaking = ageHours >= -1 && ageHours <= 6;

    const imageUrl = extractImageFromBlock(block);
    const id = `news_${crypto
      .createHash('sha1')
      .update(url)
      .digest('hex')
      .slice(0, 14)}`;

    articles.push({
      id,
      title,
      summary,
      url,
      imageUrl,
      sourceName: source.sourceName,
      category: inferCategoryFromText(title, summary, source.category),
      country: source.country,
      language: source.language,
      publishedAt,
      isBreaking,
    });
  }

  return articles;
}

async function fetchSingleFeed(source: FeedSource): Promise<NewsArticle[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(source.url, {
      headers: REQUEST_HEADERS,
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssXml(xml, source);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchFromGNews(
  apiKey: string,
  category: NewsCategory,
  country: string,
  language: string,
  query: string
): Promise<NewsArticle[] | null> {
  const gnewsTopicMap: Record<NewsCategory, string> = {
    all: 'general',
    world: 'world',
    politics: 'nation',
    technology: 'technology',
    business: 'business',
    sports: 'sports',
    entertainment: 'entertainment',
  };

  const params = new URLSearchParams({
    apikey: apiKey,
    lang: language,
    max: '20',
  });
  if (country !== 'GLOBAL') {
    params.set('country', country.toLowerCase());
  }

  const endpoint = query
    ? `https://gnews.io/api/v4/search?${params.toString()}&q=${encodeURIComponent(query)}`
    : `https://gnews.io/api/v4/top-headlines?${params.toString()}&category=${gnewsTopicMap[category]}`;

  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      articles?: Array<{
        title?: string;
        description?: string;
        url?: string;
        image?: string;
        publishedAt?: string;
        source?: { name?: string };
      }>;
    };
    if (!Array.isArray(payload.articles)) return null;

    const nowMs = Date.now();
    return payload.articles
      .map((a): NewsArticle | null => {
        const url = sanitizeHttpUrl(a.url);
        const title = (a.title || '').trim();
        if (!url || !title) return null;
        const publishedAt = parseIsoDate(a.publishedAt || '');
        const ageHours = (nowMs - new Date(publishedAt).getTime()) / 3_600_000;
        const fallbackCategory: Exclude<NewsCategory, 'all'> =
          category === 'all' ? 'world' : category;
        return {
          id: `gnews_${crypto.createHash('sha1').update(url).digest('hex').slice(0, 14)}`,
          title,
          summary: (a.description || title).trim(),
          url,
          imageUrl: sanitizeHttpUrl(a.image),
          sourceName: a.source?.name || 'GNews',
          category: fallbackCategory,
          country,
          language,
          publishedAt,
          isBreaking: ageHours >= -1 && ageHours <= 6,
        };
      })
      .filter((x): x is NewsArticle => x !== null);
  } catch {
    return null;
  }
}

async function fetchFromNewsApiOrg(
  apiKey: string,
  category: NewsCategory,
  country: string,
  language: string,
  query: string
): Promise<NewsArticle[] | null> {
  const newsApiCatMap: Record<NewsCategory, string> = {
    all: 'general',
    world: 'general',
    politics: 'general',
    technology: 'technology',
    business: 'business',
    sports: 'sports',
    entertainment: 'entertainment',
  };

  try {
    const params = new URLSearchParams({
      pageSize: '25',
      language,
    });

    let endpoint: string;
    if (query) {
      params.set('q', query);
      params.set('sortBy', 'publishedAt');
      endpoint = `https://newsapi.org/v2/everything?${params.toString()}`;
    } else {
      params.set('category', newsApiCatMap[category]);
      if (country !== 'GLOBAL' && language === 'en') {
        params.set('country', country.toLowerCase());
      } else {
        params.set('country', 'us');
      }
      endpoint = `https://newsapi.org/v2/top-headlines?${params.toString()}`;
    }

    const res = await fetch(endpoint, {
      headers: { 'X-Api-Key': apiKey },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      articles?: Array<{
        title?: string;
        description?: string;
        url?: string;
        urlToImage?: string;
        publishedAt?: string;
        source?: { name?: string };
      }>;
    };
    if (!Array.isArray(payload.articles)) return null;

    const nowMs = Date.now();
    return payload.articles
      .map((a): NewsArticle | null => {
        const url = sanitizeHttpUrl(a.url);
        const title = (a.title || '').trim();
        if (!url || !title || title === '[Removed]') return null;
        const publishedAt = parseIsoDate(a.publishedAt || '');
        const ageHours = (nowMs - new Date(publishedAt).getTime()) / 3_600_000;
        const fallbackCategory: Exclude<NewsCategory, 'all'> =
          category === 'all' ? 'world' : category;
        return {
          id: `newsapi_${crypto.createHash('sha1').update(url).digest('hex').slice(0, 14)}`,
          title,
          summary: (a.description || title).trim(),
          url,
          imageUrl: sanitizeHttpUrl(a.urlToImage),
          sourceName: a.source?.name || 'NewsAPI',
          category: inferCategoryFromText(title, a.description || '', fallbackCategory),
          country,
          language,
          publishedAt,
          isBreaking: ageHours >= -1 && ageHours <= 6,
        };
      })
      .filter((x): x is NewsArticle => x !== null);
  } catch {
    return null;
  }
}

export async function getRealTimeNews(options: {
  category?: string;
  country?: string;
  lang?: string;
  q?: string;
  force?: boolean;
}): Promise<NewsResponse> {
  const rawCategory = (options.category || 'all').toLowerCase() as NewsCategory;
  const category: NewsCategory = VALID_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'all';
  const country = (options.country || 'GLOBAL').toUpperCase().slice(0, 8);
  const language = (options.lang || 'en').toLowerCase().slice(0, 5);
  const query = (options.q || '').trim().slice(0, 120);

  const cacheKey = `${category}|${country}|${language}|${query.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (!options.force && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let items: NewsArticle[] | null = null;
  let provider = 'Global Public RSS (BBC · NYT · Al Jazeera · France24 · DW)';

  const gnewsKey = process.env.GNEWS_API_KEY?.trim();
  const newsApiKey = process.env.NEWSAPI_KEY?.trim();

  if (gnewsKey) {
    items = await fetchFromGNews(gnewsKey, category, country, language, query);
    if (items && items.length > 0) {
      provider = 'GNews Real-Time API';
    }
  }

  if ((!items || items.length === 0) && newsApiKey) {
    items = await fetchFromNewsApiOrg(
      newsApiKey,
      category,
      country,
      language,
      query
    );
    if (items && items.length > 0) {
      provider = 'NewsAPI.org Real-Time API';
    }
  }

  if (!items || items.length === 0) {
    // Select matching real-time public RSS feeds
    const langFeeds = PUBLIC_FEEDS.filter((f) => f.language === language);
    const pool = langFeeds.length > 0 ? langFeeds : PUBLIC_FEEDS.filter((f) => f.language === 'en');

    let selectedFeeds = pool;
    if (country !== 'GLOBAL') {
      const countrySpecific = pool.filter((f) => f.country === country);
      const generalGlobal = pool.filter((f) => f.country === 'GLOBAL');
      selectedFeeds =
        countrySpecific.length > 0
          ? [...countrySpecific, ...generalGlobal.slice(0, 3)]
          : pool;
    }

    if (category !== 'all' && language === 'en') {
      const catMatches = selectedFeeds.filter((f) => f.category === category);
      if (catMatches.length > 0) {
        selectedFeeds = catMatches;
      } else {
        // Pull category-specific English feeds + global feeds and filter
        selectedFeeds = PUBLIC_FEEDS.filter(
          (f) => f.language === 'en' && (f.category === category || f.category === 'world')
        );
      }
    }

    // Deduplicate feed URLs before fetching
    const uniqueFeeds = Array.from(
      new Map(selectedFeeds.map((f) => [`${f.url}|${f.category}`, f])).values()
    );

    const batches = await Promise.all(uniqueFeeds.map(fetchSingleFeed));
    const merged = batches.flat();

    // Deduplicate articles by URL
    const seenUrls = new Set<string>();
    const deduped: NewsArticle[] = [];
    for (const art of merged) {
      if (seenUrls.has(art.url)) continue;
      seenUrls.add(art.url);
      deduped.push(art);
    }

    const qLower = query.toLowerCase();
    items = deduped.filter((art) => {
      if (category !== 'all' && language === 'en' && art.category !== category) {
        // Keep exact category matches when filtering English categories
        return false;
      }
      if (qLower) {
        const hay = `${art.title} ${art.summary} ${art.sourceName}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    items.sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
  }

  const response: NewsResponse = {
    items: items.slice(0, 60),
    provider,
    fetchedAt: new Date().toISOString(),
    category,
    country,
    language,
    total: items.length,
  };

  cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: response });
  return response;
}
