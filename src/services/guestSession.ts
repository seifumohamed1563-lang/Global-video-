import type { Creator } from '../types';

const GUEST_STORAGE_KEY = 'gv_guest_profile_v1';

const GUEST_SWATCHES = [
  '#1E3A5F',
  '#5B2E35',
  '#163D4E',
  '#3A3229',
  '#4A2C2A',
  '#2B3344',
];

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
          bio: parsed.bio ?? 'Global Video creator',
          avatarColor: parsed.avatarColor || '#2B3344',
          verified: false,
          followers: 0,
          following: 0,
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
