import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { getRealTimeFootball } from './server/footballService';
import { getRealTimeNews } from './server/newsService';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    const hasGNews = Boolean(process.env.GNEWS_API_KEY?.trim());
    const hasNewsApi = Boolean(process.env.NEWSAPI_KEY?.trim());
    const hasApiFootball = Boolean(process.env.API_FOOTBALL_KEY?.trim());
    const hasFootballData = Boolean(process.env.FOOTBALL_DATA_API_KEY?.trim());

    res.json({
      ok: true,
      app: "WHAT'S NEW",
      providers: {
        news: hasGNews ? 'GNews API' : hasNewsApi ? 'NewsAPI.org' : 'Global Public RSS',
        football: hasApiFootball
          ? 'API-Football v3'
          : hasFootballData
          ? 'Football-Data.org v4'
          : 'BBC Sport Live & OpenLigaDB',
      },
      configuredKeys: {
        gnews: hasGNews,
        newsapi: hasNewsApi,
        apiFootball: hasApiFootball,
        footballData: hasFootballData,
      },
    });
  });

  app.get('/api/news', async (req, res) => {
    try {
      const data = await getRealTimeNews({
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        country: typeof req.query.country === 'string' ? req.query.country : undefined,
        lang: typeof req.query.lang === 'string' ? req.query.lang : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        force: req.query.force === '1',
      });
      res.json(data);
    } catch {
      res.status(502).json({ error: 'Unable to reach live news providers.' });
    }
  });

  app.get('/api/football', async (req, res) => {
    try {
      const filter =
        typeof req.query.filter === 'string' ? req.query.filter.toLowerCase() : 'all';
      const data = await getRealTimeFootball({
        date: typeof req.query.date === 'string' ? req.query.date : undefined,
        force: req.query.force === '1',
      });

      const filteredMatches =
        filter === 'live' || filter === 'upcoming' || filter === 'completed'
          ? data.matches.filter((m) => m.status === filter)
          : data.matches;

      res.json({
        ...data,
        matches: filteredMatches,
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach live football providers.' });
    }
  });

  app.get('/api/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
      const country =
        typeof req.query.country === 'string' ? req.query.country : undefined;
      const lang = typeof req.query.lang === 'string' ? req.query.lang : undefined;

      if (!q) {
        res.json({ news: [], matches: [], query: '' });
        return;
      }

      const [newsRes, footballRes] = await Promise.all([
        getRealTimeNews({ category: 'all', country, lang, q }),
        getRealTimeFootball({}),
      ]);

      const qLower = q.toLowerCase();
      const matchingMatches = footballRes.matches.filter((m) => {
        const hay = `${m.league} ${m.stage} ${m.homeTeam.name} ${m.awayTeam.name} ${m.events
          .map((e) => e.player)
          .join(' ')}`.toLowerCase();
        return hay.includes(qLower);
      });

      res.json({
        query: q,
        news: newsRes.items,
        matches: matchingMatches,
        providers: {
          news: newsRes.provider,
          football: footballRes.provider,
        },
      });
    } catch {
      res.status(502).json({ error: 'Search request failed.' });
    }
  });

  const server = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`WHAT'S NEW server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
