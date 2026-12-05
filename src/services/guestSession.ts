import type { CategoryTab, Creator, VideoItem } from '../types';

const GUEST_STORAGE_KEY = 'gv_guest_profile_v1';
const GUEST_ACTIVITY_KEY = 'gv_guest_activity_v1';

const GUEST_SWATCHES = [
  '#1E3A5F',
  '#5B2E35',
  '#163D4E',
  '#3A3229',
  '#4A2C2A',
  '#2B3344',
];

export interface GuestUploadedClipSnapshot {
  localId: string;
  videoUrl: string;
  posterUrl: string;
  caption: string;
  hashtags: string[];
  category: Exclude<CategoryTab, 'For You'>;
  audioTitle: string;
  createdAtIso: string;
}

export interface GuestActivitySnapshot {
  likedVideoIds: string[];
  repostedVideoIds: string[];
  bookmarkedVideoIds: string[];
  followedCreatorIds: string[];
  uploadedVideos: GuestUploadedClipSnapshot[];
}

function emptyGuestActivity(): GuestActivitySnapshot {
  return {
    likedVideoIds: [],
    repostedVideoIds: [],
    bookmarkedVideoIds: [],
    followedCreatorIds: [],
    uploadedVideos: [],
  };
}

function generateRandomFourDigits(): number {
  return Math.floor(1000 + Math.random() * 9000);
}

export function getOrCreateGuestProfile(): Creator {
  if (typeof window === 'undefined') {
    return {
      id: 'guest-1000',
      handle: '@user_1000',
      displayName: 'User_1000',
      fullName: 'User_1000',
      bio: 'Global Video creator',
      avatarColor: '#2B3344',
      verified: false,
      followers: 0,
      following: 0,
      isRegistered: false,
    };
  }

  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Creator>;
      if (parsed && typeof parsed.id === 'string' && parsed.displayName) {
        return {
          id: parsed.id,
          handle: parsed.handle || '@user_guest',
          displayName: parsed.displayName,
          fullName: parsed.fullName || parsed.displayName,
          phone: parsed.phone,
          email: parsed.email,
          isRegistered: Boolean(parsed.isRegistered),
          bio: parsed.bio ?? 'Global Video creator',
          avatarColor: parsed.avatarColor || '#2B3344',
          verified: Boolean(parsed.verified),
          followers: parsed.followers ?? 0,
          following: parsed.following ?? 0,
        };
      }
    }
  } catch {
    // Ignore storage read errors and generate a fresh profile
  }

  const code = generateRandomFourDigits();
  const guest: Creator = {
    id: `guest-${code}`,
    handle: `@user_${code}`,
    displayName: `User_${code}`,
    fullName: `User_${code}`,
    bio: 'Global Video creator',
    avatarColor: GUEST_SWATCHES[code % GUEST_SWATCHES.length],
    verified: false,
    followers: 0,
    following: 0,
    isRegistered: false,
  };

  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(guest));
  } catch {
    // Ignore storage quota errors
  }

  return guest;
}

export function updateGuestProfile(updates: {
  displayName: string;
  handle: string;
  bio: string;
}): { creator: Creator | null; error: string | null } {
  const current = getOrCreateGuestProfile();
  const cleanName = updates.displayName.trim() || current.displayName;
  const cleanHandleSlug = updates.handle
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');

  if (cleanHandleSlug.length < 2) {
    return { creator: null, error: 'Handle must be at least 2 characters.' };
  }

  const updated: Creator = {
    ...current,
    displayName: cleanName,
    fullName: cleanName,
    handle: `@${cleanHandleSlug}`,
    bio: updates.bio.trim(),
  };

  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage write errors
  }

  return { creator: updated, error: null };
}

export function registerQuickLocalProfile(params: {
  displayName: string;
  handle: string;
  email?: string;
  phone?: string;
}): Creator {
  const current = getOrCreateGuestProfile();
  const cleanName = params.displayName.trim() || current.displayName;
  const slug =
    params.handle
      .trim()
      .replace(/^@/, '')
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '') ||
    current.handle.replace(/^@/, '');

  const updated: Creator = {
    ...current,
    displayName: cleanName,
    fullName: cleanName,
    handle: `@${slug}`,
    email: params.email || current.email,
    phone: params.phone || current.phone,
    isRegistered: true,
  };

  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage write errors
  }

  return updated;
}

export function getGuestActivity(): GuestActivitySnapshot {
  if (typeof window === 'undefined') {
    return emptyGuestActivity();
  }
  try {
    const raw = window.localStorage.getItem(GUEST_ACTIVITY_KEY);
    if (!raw) return emptyGuestActivity();
    const parsed = JSON.parse(raw) as Partial<GuestActivitySnapshot>;
    return {
      likedVideoIds: Array.isArray(parsed.likedVideoIds)
        ? parsed.likedVideoIds
        : [],
      repostedVideoIds: Array.isArray(parsed.repostedVideoIds)
        ? parsed.repostedVideoIds
        : [],
      bookmarkedVideoIds: Array.isArray(parsed.bookmarkedVideoIds)
        ? parsed.bookmarkedVideoIds
        : [],
      followedCreatorIds: Array.isArray(parsed.followedCreatorIds)
        ? parsed.followedCreatorIds
        : [],
      uploadedVideos: Array.isArray(parsed.uploadedVideos)
        ? parsed.uploadedVideos
        : [],
    };
  } catch {
    return emptyGuestActivity();
  }
}

function saveGuestActivity(next: GuestActivitySnapshot) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_ACTIVITY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
}

export function recordGuestLike(videoId: string, active: boolean) {
  const act = getGuestActivity();
  const set = new Set(act.likedVideoIds);
  if (active) set.add(videoId);
  else set.delete(videoId);
  saveGuestActivity({ ...act, likedVideoIds: Array.from(set) });
}

export function recordGuestRepost(videoId: string, active: boolean) {
  const act = getGuestActivity();
  const set = new Set(act.repostedVideoIds);
  if (active) set.add(videoId);
  else set.delete(videoId);
  saveGuestActivity({ ...act, repostedVideoIds: Array.from(set) });
}

export function recordGuestBookmark(videoId: string, active: boolean) {
  const act = getGuestActivity();
  const set = new Set(act.bookmarkedVideoIds);
  if (active) set.add(videoId);
  else set.delete(videoId);
  saveGuestActivity({ ...act, bookmarkedVideoIds: Array.from(set) });
}

export function recordGuestFollow(creatorId: string, active: boolean) {
  const act = getGuestActivity();
  const set = new Set(act.followedCreatorIds);
  if (active) set.add(creatorId);
  else set.delete(creatorId);
  saveGuestActivity({ ...act, followedCreatorIds: Array.from(set) });
}

export function recordGuestVideoUpload(video: VideoItem) {
  const act = getGuestActivity();
  if (act.uploadedVideos.some((v) => v.localId === video.id)) return;
  const entry: GuestUploadedClipSnapshot = {
    localId: video.id,
    videoUrl: video.videoUrl,
    posterUrl: video.posterUrl,
    caption: video.caption,
    hashtags: video.hashtags,
    category: video.categories[0] ?? 'Entertainment',
    audioTitle: video.audioTitle,
    createdAtIso: video.createdAtIso || new Date().toISOString(),
  };
  saveGuestActivity({
    ...act,
    uploadedVideos: [entry, ...act.uploadedVideos].slice(0, 20),
  });
}

export function clearGuestActivityAfterLink() {
  saveGuestActivity(emptyGuestActivity());
}
