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

const cache = new Map<string, { expiresAt: number; data: FootballResponse }>();
const CACHE_TTL_MS = 25 * 1000;

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDaysUtc(isoDate: string, deltaDays: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatUtcDate(d);
}

interface BbcActionItem {
  playerName?: string;
  actionType?: string;
  actions?: Array<{
    type?: string;
    timeLabel?: { value?: string };
  }>;
}

interface BbcTeam {
  fullName?: string;
  shortName?: string;
  score?: string | number;
  scoreUnconfirmed?: string | number;
  actions?: BbcActionItem[];
}

interface BbcEvent {
  id?: string;
  status?: string;
  startDateTime?: string;
  home?: BbcTeam;
  away?: BbcTeam;
  periodLabel?: { value?: string };
  statusComment?: { value?: string };
  tournament?: { disambiguatedName?: string; name?: string };
  stage?: { name?: string };
  onwardJourneyLink?: string;
  time?: { displayTimeUK?: string };
}

function parseBbcTeamEvents(
  actions: BbcActionItem[] | undefined,
  side: 'home' | 'away'
): MatchEvent[] {
  if (!Array.isArray(actions)) return [];
  const list: MatchEvent[] = [];

  for (const playerGroup of actions) {
    const player = (playerGroup.playerName || '').trim();
    if (!player) continue;
    const subActions = Array.isArray(playerGroup.actions)
      ? playerGroup.actions
      : [];

    for (const act of subActions) {
      const minute = (act.timeLabel?.value || '').trim();
      const rawType = (act.type || playerGroup.actionType || '').toLowerCase();
      let eventType: MatchEvent['type'] = 'goal';
      if (rawType.includes('red')) {
        eventType = 'red_card';
      } else if (rawType.includes('own')) {
        eventType = 'own_goal';
      } else if (rawType.includes('pen')) {
        eventType = 'penalty';
      }
      list.push({
        team: side,
        player,
        minute: minute || '•',
        type: eventType,
      });
    }
  }

  return list;
}

async function fetchBbcDate(dateStr: string, todayStr: string): Promise<FootballMatch[]> {
  const url = `https://web-cdn.api.bbci.co.uk/wc-poll-data/container/sport-data-scores-fixtures?selectedEndDate=${dateStr}&selectedStartDate=${dateStr}&todayDate=${todayStr}&urn=urn%3Abbc%3Asportsdata%3Afootball%3Atournament-collection%3Acollated`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; WhatsNewApp/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as {
      eventGroups?: Array<{
        displayLabel?: string;
        secondaryGroups?: Array<{
          displayLabel?: string;
          events?: BbcEvent[];
        }>;
      }>;
    };

    const matches: FootballMatch[] = [];
    for (const group of payload.eventGroups ?? []) {
      const groupLeague = group.displayLabel || 'Football';
      for (const sec of group.secondaryGroups ?? []) {
        const secStage = sec.displayLabel || '';
        for (const ev of sec.events ?? []) {
          if (!ev.id || !ev.home?.fullName || !ev.away?.fullName) continue;

          const rawStatus = (ev.status || '').toLowerCase();
          let status: MatchStatus = 'upcoming';
          if (rawStatus === 'postevent' || rawStatus.includes('post')) {
            status = 'completed';
          } else if (
            rawStatus === 'midevent' ||
            rawStatus.includes('mid') ||
            rawStatus.includes('live') ||
            rawStatus.includes('inplay')
          ) {
            status = 'live';
          }

          const parseScore = (t?: BbcTeam): number | null => {
            if (status === 'upcoming') return null;
            const raw = t?.score ?? t?.scoreUnconfirmed;
            if (raw === undefined || raw === null || raw === '') return null;
            const n = Number(raw);
            return Number.isFinite(n) ? n : null;
          };

          const statusLabel =
            ev.periodLabel?.value ||
            ev.statusComment?.value ||
            (status === 'upcoming'
              ? ev.time?.displayTimeUK
                ? `${ev.time.displayTimeUK} UTC`
                : 'Scheduled'
              : status === 'completed'
              ? 'FT'
              : 'LIVE');

          const events = [
            ...parseBbcTeamEvents(ev.home.actions, 'home'),
            ...parseBbcTeamEvents(ev.away.actions, 'away'),
          ].sort((a, b) => parseInt(a.minute, 10) - parseInt(b.minute, 10));

          matches.push({
            id: ev.id,
            league:
              ev.tournament?.disambiguatedName ||
              ev.tournament?.name ||
              groupLeague,
            stage: ev.stage?.name || secStage,
            status,
            statusLabel,
            kickoffIso: ev.startDateTime || `${dateStr}T12:00:00Z`,
            homeTeam: {
              name: ev.home.fullName,
              shortName: ev.home.shortName || ev.home.fullName,
              logoUrl: null,
              score: parseScore(ev.home),
            },
            awayTeam: {
              name: ev.away.fullName,
              shortName: ev.away.shortName || ev.away.fullName,
              logoUrl: null,
              score: parseScore(ev.away),
            },
            events,
            matchUrl: ev.onwardJourneyLink
              ? `https://www.bbc.com${ev.onwardJourneyLink}`
              : null,
          });
        }
      }
    }
    return matches;
  } catch {
    return [];
  }
}

async function fetchOpenLigaDbBundesliga(): Promise<FootballMatch[]> {
  try {
    const res = await fetch('https://api.openligadb.de/getmatchdata/bl1', {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      matchID: number;
      leagueName?: string;
      matchDateTimeUTC?: string;
      matchIsFinished?: boolean;
      group?: { groupName?: string };
      team1?: { teamName?: string; shortName?: string; teamIconUrl?: string };
      team2?: { teamName?: string; shortName?: string; teamIconUrl?: string };
      matchResults?: Array<{
        resultTypeID?: number;
        pointsTeam1?: number;
        pointsTeam2?: number;
      }>;
      goals?: Array<{
        scoreTeam1?: number;
        scoreTeam2?: number;
        matchMinute?: number;
        goalGetterName?: string;
        isPenalty?: boolean;
        isOwnGoal?: boolean;
      }>;
    }>;
    if (!Array.isArray(data)) return [];

    const nowMs = Date.now();
    return data.slice(0, 12).map((m) => {
      const kickoff = m.matchDateTimeUTC || new Date().toISOString();
      const kickoffMs = new Date(kickoff).getTime();
      const finished = Boolean(m.matchIsFinished);
      const isLive =
        !finished && kickoffMs <= nowMs && nowMs - kickoffMs < 2.5 * 3_600_000;
      const status: MatchStatus = finished
        ? 'completed'
        : isLive
        ? 'live'
        : 'upcoming';

      const finalResult =
        m.matchResults?.find((r) => r.resultTypeID === 2) ||
        m.matchResults?.[m.matchResults.length - 1];

      const events: MatchEvent[] = [];
      let prev1 = 0;
      let prev2 = 0;
      for (const g of m.goals ?? []) {
        const s1 = g.scoreTeam1 ?? prev1;
        const s2 = g.scoreTeam2 ?? prev2;
        const team: 'home' | 'away' = s1 > prev1 ? 'home' : 'away';
        prev1 = s1;
        prev2 = s2;
        events.push({
          team,
          player: g.goalGetterName || 'Goal',
          minute: g.matchMinute ? `${g.matchMinute}'` : '•',
          type: g.isOwnGoal ? 'own_goal' : g.isPenalty ? 'penalty' : 'goal',
        });
      }

      const elapsedMin = Math.max(
        1,
        Math.min(90, Math.round((nowMs - kickoffMs) / 60_000))
      );

      return {
        id: `oldb_${m.matchID}`,
        league: m.leagueName || 'Bundesliga',
        stage: m.group?.groupName || '',
        status,
        statusLabel: finished
          ? 'FT'
          : isLive
          ? `${elapsedMin}'`
          : kickoff.slice(11, 16) + ' UTC',
        kickoffIso: kickoff,
        homeTeam: {
          name: m.team1?.teamName || 'Home',
          shortName: m.team1?.shortName || m.team1?.teamName || 'Home',
          logoUrl: m.team1?.teamIconUrl || null,
          score:
            status === 'upcoming'
              ? null
              : finalResult?.pointsTeam1 ?? prev1,
        },
        awayTeam: {
          name: m.team2?.teamName || 'Away',
          shortName: m.team2?.shortName || m.team2?.teamName || 'Away',
          logoUrl: m.team2?.teamIconUrl || null,
          score:
            status === 'upcoming'
              ? null
              : finalResult?.pointsTeam2 ?? prev2,
        },
        events,
        matchUrl: 'https://www.bundesliga.com/',
      };
    });
  } catch {
    return [];
  }
}

async function fetchApiFootball(
  apiKey: string,
  dateStr: string
): Promise<FootballMatch[] | null> {
  try {
    const res = await fetch(
      `https://v3.football.api-sports.io/fixtures?date=${dateStr}`,
      {
        headers: { 'x-apisports-key': apiKey },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      response?: Array<{
        fixture?: {
          id?: number;
          date?: string;
          status?: { short?: string; elapsed?: number | null };
        };
        league?: { name?: string; round?: string };
        teams?: {
          home?: { name?: string; logo?: string };
          away?: { name?: string; logo?: string };
        };
        goals?: { home?: number | null; away?: number | null };
      }>;
    };
    if (!Array.isArray(payload.response)) return null;

    const liveShorts = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE']);
    const doneShorts = new Set(['FT', 'AET', 'PEN']);

    return payload.response.slice(0, 80).map((r) => {
      const short = (r.fixture?.status?.short || 'NS').toUpperCase();
      const status: MatchStatus = liveShorts.has(short)
        ? 'live'
        : doneShorts.has(short)
        ? 'completed'
        : 'upcoming';

      const statusLabel =
        status === 'live' && r.fixture?.status?.elapsed
          ? `${r.fixture.status.elapsed}'`
          : short === 'NS' && r.fixture?.date
          ? `${r.fixture.date.slice(11, 16)} UTC`
          : short;

      return {
        id: `apifb_${r.fixture?.id ?? Math.random()}`,
        league: r.league?.name || 'Football',
        stage: r.league?.round || '',
        status,
        statusLabel,
        kickoffIso: r.fixture?.date || `${dateStr}T12:00:00Z`,
        homeTeam: {
          name: r.teams?.home?.name || 'Home',
          shortName: r.teams?.home?.name || 'Home',
          logoUrl: r.teams?.home?.logo || null,
          score: r.goals?.home ?? null,
        },
        awayTeam: {
          name: r.teams?.away?.name || 'Away',
          shortName: r.teams?.away?.name || 'Away',
          logoUrl: r.teams?.away?.logo || null,
          score: r.goals?.away ?? null,
        },
        events: [],
        matchUrl: null,
      };
    });
  } catch {
    return null;
  }
}

async function fetchFootballDataOrg(
  apiKey: string,
  dateFrom: string,
  dateTo: string
): Promise<FootballMatch[] | null> {
  try {
    const res = await fetch(
      `https://api.football-data.org/v4/matches?dateFrom=${dateFrom}&dateTo=${dateTo}`,
      {
        headers: { 'X-Auth-Token': apiKey },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      matches?: Array<{
        id?: number;
        utcDate?: string;
        status?: string;
        stage?: string;
        competition?: { name?: string };
        homeTeam?: { name?: string; shortName?: string; crest?: string };
        awayTeam?: { name?: string; shortName?: string; crest?: string };
        score?: {
          fullTime?: { home?: number | null; away?: number | null };
        };
      }>;
    };
    if (!Array.isArray(payload.matches)) return null;

    return payload.matches.slice(0, 80).map((m) => {
      const s = (m.status || '').toUpperCase();
      const status: MatchStatus =
        s === 'IN_PLAY' || s === 'PAUSED' || s === 'LIVE'
          ? 'live'
          : s === 'FINISHED'
          ? 'completed'
          : 'upcoming';

      return {
        id: `fbdata_${m.id ?? Math.random()}`,
        league: m.competition?.name || 'Football',
        stage: m.stage || '',
        status,
        statusLabel:
          status === 'live'
            ? 'LIVE'
            : status === 'completed'
            ? 'FT'
            : (m.utcDate || '').slice(11, 16) + ' UTC',
        kickoffIso: m.utcDate || `${dateFrom}T12:00:00Z`,
        homeTeam: {
          name: m.homeTeam?.name || 'Home',
          shortName: m.homeTeam?.shortName || m.homeTeam?.name || 'Home',
          logoUrl: m.homeTeam?.crest || null,
          score: m.score?.fullTime?.home ?? null,
        },
        awayTeam: {
          name: m.awayTeam?.name || 'Away',
          shortName: m.awayTeam?.shortName || m.awayTeam?.name || 'Away',
          logoUrl: m.awayTeam?.crest || null,
          score: m.score?.fullTime?.away ?? null,
        },
        events: [],
        matchUrl: null,
      };
    });
  } catch {
    return null;
  }
}

export async function getRealTimeFootball(options: {
  date?: string;
  force?: boolean;
}): Promise<FootballResponse> {
  const todayStr = formatUtcDate(new Date());
  const dateStr =
    options.date && /^\d{4}-\d{2}-\d{2}$/.test(options.date)
      ? options.date
      : todayStr;

  const cached = cache.get(dateStr);
  if (!options.force && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let matches: FootballMatch[] | null = null;
  let provider = 'BBC Sport Live & OpenLigaDB';

  const apiFootballKey = process.env.API_FOOTBALL_KEY?.trim();
  const footballDataKey = process.env.FOOTBALL_DATA_API_KEY?.trim();

  if (apiFootballKey) {
    matches = await fetchApiFootball(apiFootballKey, dateStr);
    if (matches && matches.length > 0) {
      provider = 'API-Football v3 Real-Time';
    }
  }

  if ((!matches || matches.length === 0) && footballDataKey) {
    matches = await fetchFootballDataOrg(
      footballDataKey,
      addDaysUtc(dateStr, -1),
      addDaysUtc(dateStr, 1)
    );
    if (matches && matches.length > 0) {
      provider = 'Football-Data.org v4 Real-Time';
    }
  }

  if (!matches || matches.length === 0) {
    // Query yesterday, selected date, and tomorrow in parallel so Live, Upcoming, and Completed tabs are always populated with real matches
    const yesterdayStr = addDaysUtc(dateStr, -1);
    const tomorrowStr = addDaysUtc(dateStr, 1);

    const [todayMatches, yesterdayMatches, tomorrowMatches, bundesligaMatches] =
      await Promise.all([
        fetchBbcDate(dateStr, todayStr),
        fetchBbcDate(yesterdayStr, todayStr),
        fetchBbcDate(tomorrowStr, todayStr),
        fetchOpenLigaDbBundesliga(),
      ]);

    const dedupMap = new Map<string, FootballMatch>();
    for (const m of [
      ...todayMatches,
      ...yesterdayMatches,
      ...tomorrowMatches,
      ...bundesligaMatches,
    ]) {
      if (!dedupMap.has(m.id)) {
        dedupMap.set(m.id, m);
      }
    }
    matches = Array.from(dedupMap.values());
  }

  // Sort: live first, then upcoming (soonest first), then completed (most recent first)
  const priority: Record<MatchStatus, number> = {
    live: 0,
    upcoming: 1,
    completed: 2,
  };
  matches.sort((a, b) => {
    if (priority[a.status] !== priority[b.status]) {
      return priority[a.status] - priority[b.status];
    }
    if (a.status === 'completed') {
      return (
        new Date(b.kickoffIso).getTime() - new Date(a.kickoffIso).getTime()
      );
    }
    return new Date(a.kickoffIso).getTime() - new Date(b.kickoffIso).getTime();
  });

  const counts = {
    live: matches.filter((m) => m.status === 'live').length,
    upcoming: matches.filter((m) => m.status === 'upcoming').length,
    completed: matches.filter((m) => m.status === 'completed').length,
  };

  const response: FootballResponse = {
    matches,
    provider,
    fetchedAt: new Date().toISOString(),
    date: dateStr,
    counts,
  };

  cache.set(dateStr, { expiresAt: Date.now() + CACHE_TTL_MS, data: response });
  return response;
}
