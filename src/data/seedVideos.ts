import type {
  CategoryTab,
  Creator,
  DirectThread,
  InboxNotification,
  VideoItem,
} from '../types';

export const CATEGORY_TABS: CategoryTab[] = [
  'For You',
  'Education',
  'Entertainment',
  'News',
  'Music',
  'Tech',
];

export const CURRENT_USER: Creator = {
  id: 'user-me',
  handle: '@alex.mercer',
  displayName: 'Alex Mercer',
  bio: 'Visual storyteller & field sound recordist. Shooting 9:16 dispatches from Zurich and Tokyo.',
  avatarUrl: '/src/assets/images/avatar_profile_user_1796388729650.jpg',
  avatarColor: '#2B3344',
  verified: true,
  followers: 18400,
  following: 142,
};

export const SEED_CREATORS: Record<string, Creator> = {
  tech: {
    id: 'c-tech',
    handle: '@dr.lin_photonics',
    displayName: 'Dr. Marcus Lin',
    bio: 'Silicon photonics researcher breaking down optical interconnects, cleanroom fabrication, and chip physics.',
    avatarColor: '#1E3A5F',
    verified: true,
    followers: 428000,
    following: 84,
  },
  music: {
    id: 'c-music',
    handle: '@hana_modular',
    displayName: 'Hana Takahashi',
    bio: 'Analog synthesizer sessions & tape loops recorded live in Kyoto after midnight.',
    avatarColor: '#5B2E35',
    verified: true,
    followers: 892000,
    following: 215,
  },
  edu: {
    id: 'c-edu',
    handle: '@abyssal.archive',
    displayName: 'Abyssal Archive',
    bio: 'Deep-ocean expeditions, marine bioluminescence, and ROV footage below 1,500 meters.',
    avatarColor: '#163D4E',
    verified: true,
    followers: 1240000,
    following: 31,
  },
  news: {
    id: 'c-news',
    handle: '@global.dispatch',
    displayName: 'Global Dispatch',
    bio: '60-second visual briefings on urban infrastructure, transit, climate, and world affairs.',
    avatarColor: '#3A3229',
    verified: true,
    followers: 645000,
    following: 112,
  },
  ent: {
    id: 'c-ent',
    handle: '@kai.frames',
    displayName: 'Kai Mendoza',
    bio: '35mm rooftop skate reels, twilight street cinema, and handheld urban movement.',
    avatarColor: '#4A2C2A',
    verified: false,
    followers: 215000,
    following: 309,
  },
};

export const SEED_VIDEOS: VideoItem[] = [
  {
    id: 'vid-tech-1',
    videoUrl: '/videos/tech_photonics.mp4',
    posterUrl: '/src/assets/images/scene_tech_photonics_1796388727809.jpg',
    creator: SEED_CREATORS.tech,
    caption:
      'Inside the cleanroom: routing laser light directly across silicon photonic waveguides at 400Gbps with near-zero heat.',
    hashtags: ['photonics', 'semiconductors', 'tech'],
    categories: ['Tech', 'Education'],
    audioTitle: 'Cleanroom Harmonic Pulse — Dr. Marcus Lin',
    postedAt: '2h ago',
    likes: 148200,
    commentsCount: 3,
    bookmarks: 21400,
    shares: 8940,
    reposts: 1240,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    comments: [
      {
        id: 'cm-1',
        authorHandle: '@elena.optics',
        authorName: 'Elena Vance',
        authorColor: '#2D4059',
        text: 'Copper interconnects hitting the thermal wall is why co-packaged optics are taking over data centers.',
        createdAt: '42m ago',
        likes: 412,
      },
      {
        id: 'cm-2',
        authorHandle: '@samir_build',
        authorName: 'Samir Patel',
        authorColor: '#3E4E3A',
        text: 'That alignment jig tolerance must be sub-micron. Incredible clarity.',
        createdAt: '1h ago',
        likes: 129,
      },
      {
        id: 'cm-3',
        authorHandle: '@nora.k',
        authorName: 'Nora Klein',
        authorColor: '#4A3548',
        text: 'Wait until optical switching replaces top-of-rack copper entirely.',
        createdAt: '1h ago',
        likes: 64,
      },
    ],
  },
  {
    id: 'vid-music-2',
    videoUrl: '/videos/music_modular.mp4',
    posterUrl: '/src/assets/images/scene_music_modular_1796388728794.jpg',
    creator: SEED_CREATORS.music,
    caption:
      'Patching a three-voice warm analog chord loop on the walnut Eurorack before rain hits the studio roof.',
    hashtags: ['modularsynth', 'kyoto', 'analogmusic'],
    categories: ['Music', 'Entertainment'],
    audioTitle: 'Kyoto Midnight Patch (Original Tape) — Hana Takahashi',
    postedAt: '5h ago',
    likes: 284500,
    commentsCount: 3,
    bookmarks: 47900,
    shares: 19200,
    reposts: 4380,
    likedByMe: true,
    bookmarkedByMe: true,
    repostedByMe: false,
    comments: [
      {
        id: 'cm-4',
        authorHandle: '@jules.tape',
        authorName: 'Jules Moreau',
        authorColor: '#4E3B31',
        text: 'Those glowing VU meters and warm fifths hit straight in the chest.',
        createdAt: '18m ago',
        likes: 830,
      },
      {
        id: 'cm-5',
        authorHandle: '@mika.waves',
        authorName: 'Mika Sato',
        authorColor: '#29465B',
        text: 'Is that reel-to-reel on the right feeding back into the delay module?',
        createdAt: '2h ago',
        likes: 205,
      },
      {
        id: 'cm-6',
        authorHandle: '@theo.synth',
        authorName: 'Theo Ross',
        authorColor: '#39324B',
        text: 'Need a full 10-minute ambient recording of this patch.',
        createdAt: '4h ago',
        likes: 91,
      },
    ],
  },
  {
    id: 'vid-edu-3',
    videoUrl: '/videos/edu_deepsea.mp4',
    posterUrl: '/src/assets/images/scene_edu_deepsea_1796388729207.jpg',
    creator: SEED_CREATORS.edu,
    caption:
      'At 1,800 meters depth, sunlight vanishes completely. Here is how midnight-zone hydrozoans signal using cold bioluminescence.',
    hashtags: ['deepsea', 'marinebiology', 'science'],
    categories: ['Education'],
    audioTitle: 'Bathypelagic Resonance — Abyssal Archive',
    postedAt: '8h ago',
    likes: 519400,
    commentsCount: 2,
    bookmarks: 93200,
    shares: 41600,
    reposts: 9120,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    comments: [
      {
        id: 'cm-7',
        authorHandle: '@claire.bio',
        authorName: 'Dr. Claire Wu',
        authorColor: '#1E4645',
        text: 'Luciferin-luciferase reaction efficiency is nearly 98%—virtually zero wasted thermal energy.',
        createdAt: '3h ago',
        likes: 1240,
      },
      {
        id: 'cm-8',
        authorHandle: '@omar.dive',
        authorName: 'Omar Hassan',
        authorColor: '#2B3A4A',
        text: 'The detail on those translucent radial canals is unreal.',
        createdAt: '5h ago',
        likes: 318,
      },
    ],
  },
  {
    id: 'vid-news-4',
    videoUrl: '/videos/news_transit.mp4',
    posterUrl: '/src/assets/images/scene_news_transit_1796388729717.jpg',
    creator: SEED_CREATORS.news,
    caption:
      'Tokyo Bay elevated transit corridor begins automated overnight freight & passenger trials across 14 waterfront stations.',
    hashtags: ['tokyo', 'transit', 'worldnews'],
    categories: ['News', 'Tech'],
    audioTitle: 'Evening Corridor Field Audio — Global Dispatch',
    postedAt: '1d ago',
    likes: 96300,
    commentsCount: 2,
    bookmarks: 11200,
    shares: 14800,
    reposts: 2190,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    comments: [
      {
        id: 'cm-9',
        authorHandle: '@kenji.urban',
        authorName: 'Kenji Watanabe',
        authorColor: '#3B3B4F',
        text: 'Running off-peak automated light freight on existing elevated rail cuts highway truck traffic dramatically.',
        createdAt: '6h ago',
        likes: 519,
      },
      {
        id: 'cm-10',
        authorHandle: '@maya.city',
        authorName: 'Maya Lindqvist',
        authorColor: '#4B3621',
        text: 'Every dense coastal city should be studying this timetable model.',
        createdAt: '12h ago',
        likes: 204,
      },
    ],
  },
  {
    id: 'vid-ent-5',
    videoUrl: '/videos/ent_skate.mp4',
    posterUrl: '/src/assets/images/scene_ent_skate_1796388729723.jpg',
    creator: SEED_CREATORS.ent,
    caption:
      'Last five minutes of golden hour above the skyline before the rooftop floodlights drop.',
    hashtags: ['skateboarding', 'streetfilm', 'goldenhour'],
    categories: ['Entertainment'],
    audioTitle: 'Sodium Vapor Groove — Kai Mendoza',
    postedAt: '2d ago',
    likes: 173900,
    commentsCount: 2,
    bookmarks: 18600,
    shares: 7420,
    reposts: 1680,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    comments: [
      {
        id: 'cm-11',
        authorHandle: '@devon.35mm',
        authorName: 'Devon Brooks',
        authorColor: '#4A2E2B',
        text: 'That camera angle right as the streetlamps flicker on is pure cinema.',
        createdAt: '1d ago',
        likes: 342,
      },
      {
        id: 'cm-12',
        authorHandle: '@sofia.sk8',
        authorName: 'Sofia Alvarez',
        authorColor: '#2E4053',
        text: 'Cleanest carve on a concrete quarter transition.',
        createdAt: '1d ago',
        likes: 118,
      },
    ],
  },
];

export const SEED_INBOX: InboxNotification[] = [
  {
    id: 'notif-1',
    type: 'like',
    actorHandle: '@hana_modular',
    actorName: 'Hana Takahashi',
    actorColor: '#5B2E35',
    message: 'liked your comment on Kyoto Midnight Patch',
    timestamp: '14m',
    unread: true,
    videoId: 'vid-music-2',
    posterUrl: '/src/assets/images/scene_music_modular_1796388728794.jpg',
  },
  {
    id: 'notif-2',
    type: 'follow',
    actorHandle: '@dr.lin_photonics',
    actorName: 'Dr. Marcus Lin',
    actorColor: '#1E3A5F',
    message: 'started following your dispatches',
    timestamp: '2h',
    unread: true,
  },
  {
    id: 'notif-3',
    type: 'comment',
    actorHandle: '@kai.frames',
    actorName: 'Kai Mendoza',
    actorColor: '#4A2C2A',
    message: 'replied: "Shooting the next rooftop set on 50fps!"',
    timestamp: '5h',
    unread: false,
    videoId: 'vid-ent-5',
    posterUrl: '/src/assets/images/scene_ent_skate_1796388729723.jpg',
  },
];

export const SEED_THREADS: DirectThread[] = [
  {
    id: 'th-1',
    creatorHandle: '@hana_modular',
    creatorName: 'Hana Takahashi',
    creatorColor: '#5B2E35',
    lastActive: '12m',
    unread: true,
    messages: [
      {
        id: 'm-1',
        sender: 'them',
        text: 'Thanks for saving the Kyoto synth loop! Sending over the raw stems later tonight.',
        time: '21:14',
      },
    ],
  },
  {
    id: 'th-2',
    creatorHandle: '@dr.lin_photonics',
    creatorName: 'Dr. Marcus Lin',
    creatorColor: '#1E3A5F',
    lastActive: '3h',
    unread: false,
    messages: [
      {
        id: 'm-2',
        sender: 'me',
        text: 'Would love to collaborate on a 45-second visual breakdown of wafer dicing.',
        time: '16:40',
      },
      {
        id: 'm-3',
        sender: 'them',
        text: 'Count me in — let us schedule a cleanroom macro shoot next week.',
        time: '17:02',
      },
    ],
  },
];

export function getTrendingScore(video: VideoItem): number {
  const engagement =
    video.likes +
    video.commentsCount * 3 +
    video.shares * 4 +
    video.reposts * 5 +
    video.bookmarks * 2;

  if (video.isRemote) {
    const createdMs = video.createdAtIso ? Date.parse(video.createdAtIso) : 0;
    const recencyScore = Number.isFinite(createdMs)
      ? Math.floor(createdMs / 1000)
      : 0;
    return 10_000_000_000 + recencyScore + engagement * 100;
  }

  return engagement;
}

export function sortVideosByTrending(list: VideoItem[]): VideoItem[] {
  return [...list].sort((a, b) => getTrendingScore(b) - getTrendingScore(a));
}

export function formatCompactCount(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(value);
}
