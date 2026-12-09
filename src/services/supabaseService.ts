import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type {
  CategoryTab,
  CommentItem,
  Creator,
  DirectMessage,
  InboxNotification,
  LiveChatMessage,
  LiveStreamRoom,
  NotificationType,
  SharedVideoPreview,
  VideoItem,
} from '../types';
import {
  clearGuestActivityAfterLink,
  getGuestActivity,
  type GuestUploadedClipSnapshot,
} from './guestSession';

export interface ProfileRow {
  id: string;
  handle: string;
  display_name: string;
  full_name?: string | null;
  country?: string | null;
  gender?: string | null;
  date_of_birth?: string | null;
  phone?: string | null;
  bio: string;
  avatar_url: string | null;
  avatar_color: string;
  verified: boolean;
  created_at: string;
}

interface VideoRowWithRelations {
  id: string;
  user_id: string;
  username?: string | null;
  Profile?: string | null;
  profile?: string | null;
  video_url: string;
  poster_url: string | null;
  caption: string;
  hashtags: string[];
  category: Exclude<CategoryTab, 'For You'>;
  audio_title: string;
  likes_count: number;
  comments_count: number;
  bookmarks_count: number;
  shares_count: number;
  reposts_count?: number;
  created_at: string;
  profiles: ProfileRow | null;
}

interface CommentRowWithProfile {
  id: string;
  video_id: string;
  user_id: string;
  text: string;
  likes_count: number;
  created_at: string;
  profiles: ProfileRow | null;
}

interface DirectMessageRow {
  id: string;
  thread_key: string;
  sender_id: string;
  recipient_id: string;
  text: string;
  audio_url?: string | null;
  audio_duration?: number | null;
  read_at?: string | null;
  shared_video: SharedVideoPreview | null;
  created_at: string;
}

export function isSafeMediaUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (url.startsWith('/')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return url;
    }
  } catch {
    return '';
  }
  return '';
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString();
}

export function mapProfileRowToCreator(row: ProfileRow): Creator {
  return {
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    fullName: row.full_name || row.display_name,
    country: row.country || undefined,
    gender: row.gender || undefined,
    dateOfBirth: row.date_of_birth || undefined,
    phone: row.phone || undefined,
    bio: row.bio || '',
    avatarUrl: isSafeMediaUrl(row.avatar_url) || undefined,
    avatarColor: row.avatar_color || '#2B3344',
    verified: Boolean(row.verified),
    followers: 0,
    following: 0,
  };
}

export async function ensureUserProfile(user: User): Promise<Creator | null> {
  try {
    const meta = user.user_metadata ?? {};
    const { data: existing, error: fetchError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const metaAvatarUrl =
      isSafeMediaUrl(
        (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
          (typeof meta.picture === 'string' && meta.picture.trim()) ||
          null
      ) || null;

    if (existing) {
      const row = existing as ProfileRow;
      // Backfill onboarding metadata if the trigger missed extended columns
      const needsSync =
        (!row.full_name && typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (!row.country && typeof meta.country === 'string' && meta.country.trim()) ||
        (!row.gender && typeof meta.gender === 'string' && meta.gender.trim()) ||
        (!row.date_of_birth && typeof meta.date_of_birth === 'string' && meta.date_of_birth.trim()) ||
        (!row.phone && (user.phone || typeof meta.phone === 'string')) ||
        (!row.avatar_url && Boolean(metaAvatarUrl));

      if (needsSync) {
        const { data: updated } = await supabase
          .from('profiles')
          .update({
            full_name: (meta.full_name as string) || row.display_name,
            country: (meta.country as string) || row.country || '',
            gender: (meta.gender as string) || row.gender || '',
            date_of_birth: (meta.date_of_birth as string) || row.date_of_birth || null,
            phone: user.phone || (meta.phone as string) || row.phone || '',
            avatar_url: row.avatar_url || metaAvatarUrl,
          })
          .eq('id', user.id)
          .select()
          .maybeSingle();
        if (updated) {
          return mapProfileRowToCreator(updated as ProfileRow);
        }
      }
      return mapProfileRowToCreator(row);
    }

    if (
      fetchError &&
      (fetchError.code === '42P01' || fetchError.code === 'PGRST205')
    ) {
      return null;
    }

    const anonSuffix = user.id.replace(/-/g, '').slice(0, 4).toUpperCase() || '0000';
    const fullName =
      (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta.display_name === 'string' && meta.display_name.trim()) ||
      user.email?.split('@')[0] ||
      `User_${anonSuffix}`;

    const rawBase =
      (typeof meta.handle === 'string' && meta.handle.trim()) ||
      fullName ||
      user.email?.split('@')[0] ||
      `user_${anonSuffix.toLowerCase()}`;
    const cleanedSlug = rawBase
      .replace(/^@/, '')
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '');
    const normalizedHandle = `@${cleanedSlug || `user${user.id.slice(0, 6)}`}`;

    const { data: inserted, error: insertErr } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          handle: normalizedHandle,
          display_name: fullName,
          full_name: fullName,
          country: typeof meta.country === 'string' ? meta.country : '',
          gender: typeof meta.gender === 'string' ? meta.gender : '',
          date_of_birth:
            typeof meta.date_of_birth === 'string' && meta.date_of_birth
              ? meta.date_of_birth
              : null,
          phone:
            user.phone ||
            (typeof meta.phone === 'string' ? meta.phone : ''),
          bio: '',
          avatar_url: metaAvatarUrl,
          avatar_color: '#2B3344',
        },
        { onConflict: 'id' }
      )
      .select()
      .maybeSingle();

    if (insertErr || !inserted) {
      return {
        id: user.id,
        handle: normalizedHandle,
        displayName: fullName,
        fullName,
        country: typeof meta.country === 'string' ? meta.country : undefined,
        gender: typeof meta.gender === 'string' ? meta.gender : undefined,
        dateOfBirth:
          typeof meta.date_of_birth === 'string' ? meta.date_of_birth : undefined,
        phone: user.phone || (typeof meta.phone === 'string' ? meta.phone : undefined),
        bio: '',
        avatarUrl: metaAvatarUrl || undefined,
        avatarColor: '#2B3344',
        verified: false,
        followers: 0,
        following: 0,
      };
    }

    return mapProfileRowToCreator(inserted as ProfileRow);
  } catch {
    return null;
  }
}

export async function updateUserProfile(
  userId: string,
  updates: {
    displayName: string;
    handle?: string;
    bio: string;
    phone?: string;
    avatarUrl?: string | null;
    country?: string;
    gender?: string;
  }
): Promise<{ creator: Creator | null; error: string | null }> {
  const fullName = updates.displayName.trim() || 'User';
  const rawHandle = (updates.handle ?? fullName)
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');
  const cleanHandle = `@${rawHandle || `user${userId.replace(/-/g, '').slice(0, 6)}`}`;

  if (updates.handle !== undefined && cleanHandle.length < 3) {
    return { creator: null, error: 'Handle must be at least 2 characters.' };
  }

  try {
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    const meta = authUser?.user_metadata ?? {};
    const fallbackAvatar =
      isSafeMediaUrl(
        updates.avatarUrl ||
          (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
          (typeof meta.picture === 'string' && meta.picture.trim()) ||
          null
      ) || null;

    const { data, error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          display_name: fullName,
          full_name: fullName,
          handle: cleanHandle,
          bio: updates.bio.trim(),
          avatar_url: fallbackAvatar,
          ...(typeof updates.phone === 'string'
            ? { phone: updates.phone.trim() }
            : {}),
          ...(typeof updates.country === 'string'
            ? { country: updates.country }
            : {}),
          ...(typeof updates.gender === 'string'
            ? { gender: updates.gender }
            : {}),
        },
        { onConflict: 'id' }
      )
      .select()
      .single();

    if (error) {
      return { creator: null, error: error.message };
    }

    return { creator: mapProfileRowToCreator(data as ProfileRow), error: null };
  } catch {
    return { creator: null, error: 'Network error while updating profile.' };
  }
}

export async function uploadProfileAvatarToSupabase(
  file: File,
  userId: string
): Promise<{ publicUrl: string | null; error: string | null }> {
  const isImageExt = /\.(png|jpe?g|webp|gif|avif|heic|heif)$/i.test(file.name);
  if (!file.type.startsWith('image/') && !isImageExt) {
    return {
      publicUrl: null,
      error: 'Please choose a valid image file (PNG, JPG, WebP, or GIF).',
    };
  }
  if (file.size > 10 * 1024 * 1024) {
    return {
      publicUrl: null,
      error: 'Profile image must be under 10 MB.',
    };
  }

  const ext =
    file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const filePath = `${userId}/${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

  try {
    const { error: uploadErr } = await supabase.storage
      .from('avatars')
      .upload(filePath, file, {
        contentType: file.type || 'image/jpeg',
        upsert: true,
      });

    if (uploadErr) {
      return {
        publicUrl: null,
        error: `Avatar upload failed ("avatars" bucket): ${uploadErr.message}`,
      };
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
    return {
      publicUrl: data?.publicUrl || null,
      error: null,
    };
  } catch (err) {
    return {
      publicUrl: null,
      error:
        err instanceof Error
          ? `Avatar upload failed: ${err.message}`
          : 'Network error while uploading avatar.',
    };
  }
}

export async function fetchCreatorDirectory(
  excludeUserId?: string
): Promise<Creator[]> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);
    if (error || !data) return [];
    return (data as ProfileRow[])
      .filter((r) => !excludeUserId || r.id !== excludeUserId)
      .map(mapProfileRowToCreator);
  } catch {
    return [];
  }
}

export async function fetchCreatorByHandleOrId(
  identifier: string
): Promise<Creator | null> {
  try {
    const trimmed = identifier.trim();
    if (!trimmed) return null;
    const isHandle = trimmed.startsWith('@');
    const normalizedHandle = isHandle ? trimmed.toLowerCase() : `@${trimmed.toLowerCase()}`;

    const { data: byHandle } = await supabase
      .from('profiles')
      .select('*')
      .eq('handle', normalizedHandle)
      .maybeSingle();
    if (byHandle) return mapProfileRowToCreator(byHandle as ProfileRow);

    const { data: byId } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', trimmed)
      .maybeSingle();
    if (byId) return mapProfileRowToCreator(byId as ProfileRow);

    return null;
  } catch {
    return null;
  }
}

function hydrateVideoRows(
  rows: VideoRowWithRelations[],
  commentsByVideo: Map<string, CommentItem[]>,
  likedSet: Set<string>,
  repostedSet: Set<string>,
  currentUserId?: string
): VideoItem[] {
  return rows
    .filter((r) => Boolean(isSafeMediaUrl(r.video_url)))
    .map((r) => {
      const creator: Creator = r.profiles
        ? mapProfileRowToCreator(r.profiles)
        : {
            id: r.user_id,
            handle: '@creator',
            displayName: 'Creator',
            bio: '',
            avatarColor: '#2B3344',
            verified: false,
            followers: 0,
            following: 0,
          };

      const videoComments = commentsByVideo.get(r.id) ?? [];

      const resolvedUsername =
        (typeof r.username === 'string' && r.username.trim()) ||
        r.profiles?.full_name?.trim() ||
        r.profiles?.display_name?.trim() ||
        'User';

      const resolvedProfileAvatar =
        isSafeMediaUrl(
          (typeof r.Profile === 'string' && r.Profile.trim()) ||
            (typeof r.profile === 'string' && r.profile.trim()) ||
            r.profiles?.avatar_url ||
            null
        ) || null;

      return {
        id: r.id,
        videoUrl: isSafeMediaUrl(r.video_url),
        posterUrl: isSafeMediaUrl(r.poster_url),
        username: resolvedUsername,
        Profile: resolvedProfileAvatar,
        creator: {
          ...creator,
          avatarUrl: resolvedProfileAvatar || creator.avatarUrl,
        },
        caption: r.caption,
        hashtags: Array.isArray(r.hashtags) ? r.hashtags : [],
        categories: [r.category],
        audioTitle: r.audio_title || `Original Sound — ${creator.displayName}`,
        postedAt: formatRelativeTime(r.created_at),
        createdAtIso: r.created_at,
        likes: r.likes_count ?? 0,
        commentsCount: Math.max(r.comments_count ?? 0, videoComments.length),
        bookmarks: r.bookmarks_count ?? 0,
        shares: r.shares_count ?? 0,
        reposts: r.reposts_count ?? 0,
        likedByMe: likedSet.has(r.id),
        bookmarkedByMe: false,
        repostedByMe: repostedSet.has(r.id),
        comments: videoComments,
        isUserUpload: currentUserId ? r.user_id === currentUserId : false,
        isRemote: true,
      };
    });
}

export async function fetchRemoteVideos(currentUserId?: string): Promise<{
  videos: VideoItem[];
  schemaReady: boolean;
  error: string | null;
}> {
  try {
    const fetchVideosTableRows = async () => {
      const ordered = await supabase
        .from('Videos')
        .select('*')
        .order('id', { ascending: false })
        .limit(50);

      if (!ordered.error) {
        return ordered;
      }

      return supabase.from('Videos').select('*').limit(50);
    };

    const [
      { data: videoRows, error: videosErr },
      { data: legacyRows, error: legacyErr },
    ] = await Promise.all([
      supabase
        .from('videos')
        .select('*, profiles (*)')
        .order('created_at', { ascending: false })
        .limit(50),
      fetchVideosTableRows(),
    ]);

    const errorParts: string[] = [];
    if (legacyErr) {
      errorParts.push(`"Videos" table error: ${legacyErr.message}`);
    }
    if (videosErr && videosErr.code !== '42P01' && videosErr.code !== 'PGRST205') {
      errorParts.push(`"videos" table error: ${videosErr.message}`);
    }

    if (videosErr && legacyErr) {
      const missingSchema =
        (videosErr.code === '42P01' || videosErr.code === 'PGRST205') &&
        (legacyErr.code === '42P01' || legacyErr.code === 'PGRST205');
      return {
        videos: [],
        schemaReady: !missingSchema,
        error: errorParts.join(' | ') || legacyErr.message || videosErr.message,
      };
    }

    const rows = (videoRows ?? []) as VideoRowWithRelations[];
    const rowsByUrl = new Map<string, VideoRowWithRelations>();
    rows.forEach((r) => {
      if (r.video_url && !rowsByUrl.has(r.video_url)) {
        rowsByUrl.set(r.video_url, r);
      }
    });

    let commentsByVideo = new Map<string, CommentItem[]>();
    let likedSet = new Set<string>();
    let repostedSet = new Set<string>();

    if (rows.length > 0) {
      const videoIds = rows.map((r) => r.id);
      const { data: commentRows } = await supabase
        .from('comments')
        .select('*, profiles (*)')
        .in('video_id', videoIds)
        .order('created_at', { ascending: false });

      if (currentUserId) {
        const [{ data: likeRows }, { data: repostRows }] = await Promise.all([
          supabase
            .from('likes')
            .select('video_id')
            .eq('user_id', currentUserId)
            .in('video_id', videoIds),
          supabase
            .from('reposts')
            .select('video_id')
            .eq('user_id', currentUserId)
            .in('video_id', videoIds),
        ]);
        likedSet = new Set(
          (likeRows ?? []).map((l: { video_id: string }) => l.video_id)
        );
        repostedSet = new Set(
          (repostRows ?? []).map((r: { video_id: string }) => r.video_id)
        );
      }

      ((commentRows ?? []) as CommentRowWithProfile[]).forEach((c) => {
        const profile = c.profiles;
        const item: CommentItem = {
          id: c.id,
          authorHandle: profile?.handle ?? '@user',
          authorName: profile?.display_name ?? 'Creator',
          authorColor: profile?.avatar_color ?? '#2B3344',
          text: c.text,
          createdAt: formatRelativeTime(c.created_at),
          likes: c.likes_count ?? 0,
          likedByMe: false,
        };
        const existing = commentsByVideo.get(c.video_id) ?? [];
        existing.push(item);
        commentsByVideo.set(c.video_id, existing);
      });
    }

    const hydratedById = new Map<string, VideoItem>();
    hydrateVideoRows(
      rows,
      commentsByVideo,
      likedSet,
      repostedSet,
      currentUserId
    ).forEach((item) => {
      hydratedById.set(item.id, item);
    });

    const seenUrls = new Set<string>();
    const videosTableItems: VideoItem[] = (
      (legacyRows ?? []) as Array<{
        id?: string | number;
        video_url?: string | null;
        username?: string | null;
        Profile?: string | null;
        profile?: string | null;
        avatar_url?: string | null;
        created_at?: string;
        caption?: string | null;
      }>
    )
      .filter((lr) => {
        const safe = isSafeMediaUrl(lr.video_url);
        if (!safe || seenUrls.has(safe)) return false;
        seenUrls.add(safe);
        return true;
      })
      .map((lr, idx) => {
        const safeUrl = isSafeMediaUrl(lr.video_url);
        const matchedRow = rowsByUrl.get(safeUrl);
        const matchedItem = matchedRow ? hydratedById.get(matchedRow.id) : undefined;
        const freshIso = new Date(Date.now() - idx * 1000).toISOString();
        const rowUsername =
          (typeof lr.username === 'string' && lr.username.trim()) ||
          matchedItem?.username ||
          'User';
        const rowAvatar =
          isSafeMediaUrl(
            (typeof lr.Profile === 'string' && lr.Profile.trim()) ||
              (typeof lr.profile === 'string' && lr.profile.trim()) ||
              (typeof lr.avatar_url === 'string' && lr.avatar_url.trim()) ||
              matchedItem?.Profile ||
              null
          ) || null;

        if (matchedItem) {
          return {
            ...matchedItem,
            username: rowUsername,
            Profile: rowAvatar,
            creator: {
              ...matchedItem.creator,
              avatarUrl: rowAvatar || matchedItem.creator.avatarUrl,
            },
            createdAtIso: matchedItem.createdAtIso || freshIso,
          };
        }

        return {
          id: `legacy-${lr.id ?? idx}`,
          videoUrl: safeUrl,
          posterUrl: '',
          username: rowUsername,
          Profile: rowAvatar,
          creator: {
            id: 'community-uploader',
            handle: '@community',
            displayName: rowUsername,
            bio: 'Shared via Global Video',
            avatarUrl: rowAvatar || undefined,
            avatarColor: '#2B3344',
            verified: false,
            followers: 0,
            following: 0,
          },
          caption: lr.caption?.trim() || 'Uploaded to Global Video',
          hashtags: ['globalvideo'],
          categories: ['Entertainment'],
          audioTitle: `Original Sound — ${rowUsername}`,
          postedAt: lr.created_at
            ? formatRelativeTime(lr.created_at)
            : 'Recently',
          createdAtIso: lr.created_at || freshIso,
          likes: 0,
          commentsCount: 0,
          bookmarks: 0,
          shares: 0,
          reposts: 0,
          likedByMe: false,
          bookmarkedByMe: false,
          repostedByMe: false,
          comments: [],
          isUserUpload: false,
          isRemote: true,
        };
      });

    const remainingHydrated = Array.from(hydratedById.values()).filter(
      (item) => !seenUrls.has(item.videoUrl)
    );

    return {
      videos: [...videosTableItems, ...remainingHydrated],
      schemaReady: true,
      error: errorParts.length > 0 ? errorParts.join(' | ') : null,
    };
  } catch (err) {
    return {
      videos: [],
      schemaReady: false,
      error:
        err instanceof Error
          ? `Failed to load videos from Supabase: ${err.message}`
          : 'Failed to load videos from Supabase.',
    };
  }
}

export async function fetchVideoById(
  videoId: string,
  currentUserId?: string
): Promise<VideoItem | null> {
  try {
    const { data, error } = await supabase
      .from('videos')
      .select('*, profiles (*)')
      .eq('id', videoId)
      .maybeSingle();

    if (error || !data) return null;

    const { data: commentRows } = await supabase
      .from('comments')
      .select('*, profiles (*)')
      .eq('video_id', videoId)
      .order('created_at', { ascending: false });

    const likedSet = new Set<string>();
    const repostedSet = new Set<string>();
    if (currentUserId) {
      const [{ data: likeRow }, { data: repostRow }] = await Promise.all([
        supabase
          .from('likes')
          .select('video_id')
          .eq('user_id', currentUserId)
          .eq('video_id', videoId)
          .maybeSingle(),
        supabase
          .from('reposts')
          .select('video_id')
          .eq('user_id', currentUserId)
          .eq('video_id', videoId)
          .maybeSingle(),
      ]);
      if (likeRow) likedSet.add(videoId);
      if (repostRow) repostedSet.add(videoId);
    }

    const commentsByVideo = new Map<string, CommentItem[]>();
    const list = ((commentRows ?? []) as CommentRowWithProfile[]).map((c) => ({
      id: c.id,
      authorHandle: c.profiles?.handle ?? '@user',
      authorName: c.profiles?.display_name ?? 'Creator',
      authorColor: c.profiles?.avatar_color ?? '#2B3344',
      text: c.text,
      createdAt: formatRelativeTime(c.created_at),
      likes: c.likes_count ?? 0,
      likedByMe: false,
    }));
    commentsByVideo.set(videoId, list);

    const hydrated = hydrateVideoRows(
      [data as VideoRowWithRelations],
      commentsByVideo,
      likedSet,
      repostedSet,
      currentUserId
    );
    return hydrated[0] ?? null;
  } catch {
    return null;
  }
}

export async function uploadVideoToSupabase(params: {
  file: File;
  userId: string;
  creator: Creator;
  caption: string;
  hashtags: string[];
  category: Exclude<CategoryTab, 'For You'>;
  audioTitle: string;
}): Promise<{ video: VideoItem | null; error: string | null }> {
  const { file, userId, creator, caption, hashtags, category, audioTitle } =
    params;

  const ext =
    file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';

  const extToMime: Record<string, string> = {
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    qt: 'video/quicktime',
  };

  const resolvedMime =
    file.type && ['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)
      ? file.type
      : extToMime[ext] || (file.type.startsWith('video/') ? 'video/mp4' : '');

  if (!resolvedMime) {
    return {
      video: null,
      error: 'Unsupported format. Please upload an MP4, WebM, or MOV video file.',
    };
  }
  if (file.size > 100 * 1024 * 1024) {
    return {
      video: null,
      error: 'Video file must be under 100 MB.',
    };
  }

  const cleanPrefix = userId ? `${userId}/` : '';
  const filePath = `${cleanPrefix}${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

  try {
    let {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      const anonRes = await supabase.auth
        .signInAnonymously({
          options: {
            data: {
              full_name: creator.displayName,
              display_name: creator.displayName,
              handle: creator.handle,
            },
          },
        })
        .catch(() => null);
      authUser = anonRes?.data?.user ?? null;
    }

    const resolvedUserId =
      authUser?.id || (UUID_REGEX.test(userId) ? userId : '');

    const ensuredProfile = authUser
      ? await ensureUserProfile(authUser).catch(() => null)
      : null;

    const storagePath = resolvedUserId
      ? `${resolvedUserId}/${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 8)}.${ext}`
      : filePath;

    const { error: uploadErr } = await supabase.storage
      .from('videos')
      .upload(storagePath, file, {
        contentType: resolvedMime,
        upsert: false,
      });

    if (uploadErr) {
      return {
        video: null,
        error: `Upload error ("videos" bucket): ${uploadErr.message}`,
      };
    }

    const { data: publicUrlData } = supabase.storage
      .from('videos')
      .getPublicUrl(storagePath);

    const publicVideoUrl = publicUrlData.publicUrl;

    const fullName =
      typeof authUser?.user_metadata?.full_name === 'string'
        ? authUser.user_metadata.full_name.trim()
        : '';
    const emailName = authUser?.email ? authUser.email.split('@')[0]?.trim() : '';
    const resolvedUsername = fullName || emailName || 'User';

    const metaAvatar =
      (typeof authUser?.user_metadata?.avatar_url === 'string' &&
        authUser.user_metadata.avatar_url.trim()) ||
      (typeof authUser?.user_metadata?.picture === 'string' &&
        authUser.user_metadata.picture.trim()) ||
      null;
    const profileAvatar =
      isSafeMediaUrl(
        ensuredProfile?.avatarUrl || creator.avatarUrl || metaAvatar
      ) || null;

    let { error: videosTableErr } = await supabase
      .from('Videos')
      .insert([
        {
          video_url: publicVideoUrl,
          username: resolvedUsername,
          profile: profileAvatar,
          avatar_url: profileAvatar,
        },
      ]);

    if (videosTableErr && videosTableErr.code === '42703') {
      const retryVideos = await supabase
        .from('Videos')
        .insert([{ video_url: publicVideoUrl, username: resolvedUsername }]);
      videosTableErr = retryVideos.error;
    }

    if (videosTableErr) {
      return {
        video: null,
        error: `Database insert error ("Videos" table): ${videosTableErr.message}`,
      };
    }

    let insertedRow: VideoRowWithRelations | null = null;
    if (resolvedUserId) {
      const { data: metaRow, error: metaErr } = await supabase
        .from('videos')
        .insert({
          user_id: resolvedUserId,
          video_url: publicVideoUrl,
          username: resolvedUsername,
          Profile: profileAvatar,
          caption,
          hashtags,
          category,
          audio_title: audioTitle,
        })
        .select('*, profiles (*)')
        .maybeSingle();

      if (!metaErr && metaRow) {
        insertedRow = metaRow as VideoRowWithRelations;
      } else if (metaErr) {
        // Fallback if `videos` table does not yet have `username` or `Profile` columns
        const { data: profileOnlyRow, error: profileOnlyErr } = await supabase
          .from('videos')
          .insert({
            user_id: resolvedUserId,
            video_url: publicVideoUrl,
            Profile: profileAvatar,
            caption,
            hashtags,
            category,
            audio_title: audioTitle,
          })
          .select('*, profiles (*)')
          .maybeSingle();

        if (!profileOnlyErr && profileOnlyRow) {
          insertedRow = profileOnlyRow as VideoRowWithRelations;
        } else {
          const { data: fallbackRow } = await supabase
            .from('videos')
            .insert({
              user_id: resolvedUserId,
              video_url: publicVideoUrl,
              caption,
              hashtags,
              category,
              audio_title: audioTitle,
            })
            .select('*, profiles (*)')
            .maybeSingle();
          insertedRow = (fallbackRow as VideoRowWithRelations | null) ?? null;
        }
      }
    }

    const hydratedCreator = insertedRow?.profiles
      ? mapProfileRowToCreator(insertedRow.profiles)
      : creator;

    return {
      video: {
        id: insertedRow?.id ?? `legacy-${Date.now()}`,
        videoUrl: publicVideoUrl,
        posterUrl: '',
        username: resolvedUsername,
        Profile: profileAvatar,
        creator: {
          ...hydratedCreator,
          avatarUrl: profileAvatar || hydratedCreator.avatarUrl,
        },
        caption: insertedRow?.caption ?? caption,
        hashtags: insertedRow?.hashtags ?? hashtags,
        categories: [insertedRow?.category ?? category],
        audioTitle: insertedRow?.audio_title ?? audioTitle,
        postedAt: 'Just now',
        createdAtIso: insertedRow?.created_at ?? new Date().toISOString(),
        likes: 0,
        commentsCount: 0,
        bookmarks: 0,
        shares: 0,
        reposts: 0,
        likedByMe: false,
        bookmarkedByMe: false,
        repostedByMe: false,
        comments: [],
        isUserUpload: true,
        isRemote: true,
      },
      error: null,
    };
  } catch (err) {
    return {
      video: null,
      error:
        err instanceof Error
          ? `Upload failed: ${err.message}`
          : 'Network error while uploading video. Please try again.',
    };
  }
}

export async function uploadGuestVideoToServer(params: {
  file: File;
  creator: Creator;
  caption: string;
  hashtags: string[];
  category: Exclude<CategoryTab, 'For You'>;
  audioTitle: string;
}): Promise<{ video: VideoItem | null; error: string | null }> {
  const { file, creator, caption, hashtags, category, audioTitle } = params;
  const ext =
    file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';

  if (file.size > 100 * 1024 * 1024) {
    return { video: null, error: 'Video file must be under 100 MB.' };
  }

  try {
    const resp = await fetch('/api/videos/upload', {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'video/mp4',
        'X-File-Ext': ext,
      },
      body: file,
    });

    const data = (await resp.json().catch(() => ({}))) as {
      videoUrl?: string;
      error?: string;
    };

    if (!resp.ok || !data.videoUrl) {
      return {
        video: null,
        error: data.error ?? 'Could not upload video.',
      };
    }

    const nowIso = new Date().toISOString();
    return {
      video: {
        id: `vid-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        videoUrl: data.videoUrl,
        posterUrl: '',
        creator,
        caption,
        hashtags,
        categories: [category],
        audioTitle,
        postedAt: 'Just now',
        createdAtIso: nowIso,
        likes: 0,
        commentsCount: 0,
        bookmarks: 0,
        shares: 0,
        reposts: 0,
        likedByMe: false,
        bookmarkedByMe: false,
        repostedByMe: false,
        comments: [],
        isUserUpload: true,
        isRemote: true,
      },
      error: null,
    };
  } catch {
    return {
      video: null,
      error: 'Network error while uploading video. Please try again.',
    };
  }
}

export async function persistLikeToggle(
  videoId: string,
  userId: string,
  shouldLike: boolean
): Promise<{ error: string | null }> {
  try {
    if (shouldLike) {
      const { error } = await supabase
        .from('likes')
        .upsert(
          { video_id: videoId, user_id: userId },
          { onConflict: 'video_id,user_id', ignoreDuplicates: true }
        );
      return { error: error ? error.message : null };
    } else {
      const { error } = await supabase
        .from('likes')
        .delete()
        .match({ video_id: videoId, user_id: userId });
      return { error: error ? error.message : null };
    }
  } catch {
    return { error: 'Network error while saving like.' };
  }
}

export async function persistRepostToggle(
  videoId: string,
  userId: string,
  shouldRepost: boolean
): Promise<{ error: string | null }> {
  try {
    if (shouldRepost) {
      const { error } = await supabase
        .from('reposts')
        .upsert(
          { video_id: videoId, user_id: userId },
          { onConflict: 'video_id,user_id', ignoreDuplicates: true }
        );
      return { error: error ? error.message : null };
    } else {
      const { error } = await supabase
        .from('reposts')
        .delete()
        .match({ video_id: videoId, user_id: userId });
      return { error: error ? error.message : null };
    }
  } catch {
    return { error: 'Network error while saving repost.' };
  }
}

export async function persistShareIncrement(videoId: string): Promise<void> {
  try {
    await supabase.rpc('increment_video_share', { target_video_id: videoId });
  } catch {
    // Non-fatal if RPC not installed yet
  }
}

export async function persistComment(
  videoId: string,
  userId: string,
  text: string,
  fallbackCreator: Creator
): Promise<{ comment: CommentItem | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('comments')
      .insert({
        video_id: videoId,
        user_id: userId,
        text,
      })
      .select('*, profiles (*)')
      .single();

    if (error || !data) {
      return {
        comment: null,
        error: error?.message ?? 'Failed to post comment.',
      };
    }

    const row = data as CommentRowWithProfile;
    const profile = row.profiles;
    return {
      comment: {
        id: row.id,
        authorHandle: profile?.handle ?? fallbackCreator.handle,
        authorName: profile?.display_name ?? fallbackCreator.displayName,
        authorColor: profile?.avatar_color ?? fallbackCreator.avatarColor,
        text: row.text,
        createdAt: 'Just now',
        likes: row.likes_count ?? 0,
        likedByMe: false,
      },
      error: null,
    };
  } catch {
    return {
      comment: null,
      error: 'Network error while posting comment.',
    };
  }
}

export function makePairThreadKey(userA: string, userB: string): string {
  return [userA, userB].sort().join('__');
}

export async function uploadVoiceNote(
  blob: Blob,
  senderId: string
): Promise<string | null> {
  try {
    const ext = blob.type.includes('mp4')
      ? 'm4a'
      : blob.type.includes('ogg')
      ? 'ogg'
      : 'webm';

    if (UUID_REGEX.test(senderId)) {
      const storagePath = `${senderId}/voice-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from('videos')
        .upload(storagePath, blob, {
          contentType: blob.type || 'audio/webm',
          upsert: false,
        });
      if (!error) {
        const { data } = supabase.storage
          .from('videos')
          .getPublicUrl(storagePath);
        if (data?.publicUrl) return data.publicUrl;
      }
    }

    const resp = await fetch('/api/media/voice', {
      method: 'POST',
      headers: {
        'Content-Type': blob.type || 'audio/webm',
        'x-file-ext': ext,
      },
      body: blob,
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { audioUrl?: string };
    return json.audioUrl ?? null;
  } catch {
    return null;
  }
}

export async function persistDirectMessage(params: {
  senderId: string;
  recipientId: string;
  text: string;
  audioUrl?: string;
  audioDurationSec?: number;
  sharedVideo?: SharedVideoPreview;
}): Promise<DirectMessage | null> {
  const { senderId, recipientId, text, audioUrl, audioDurationSec, sharedVideo } =
    params;
  if (!UUID_REGEX.test(senderId) || !UUID_REGEX.test(recipientId)) {
    return null;
  }

  try {
    const threadKey = makePairThreadKey(senderId, recipientId);
    const { data, error } = await supabase
      .from('direct_messages')
      .insert({
        thread_key: threadKey,
        sender_id: senderId,
        recipient_id: recipientId,
        text,
        audio_url: audioUrl ?? null,
        audio_duration: audioDurationSec ?? null,
        shared_video: sharedVideo ?? null,
      })
      .select('*')
      .single();

    if (error || !data) return null;
    const row = data as DirectMessageRow;
    const d = new Date(row.created_at);
    return {
      id: row.id,
      sender: 'me',
      senderId: row.sender_id,
      text: row.text,
      time: `${String(d.getHours()).padStart(2, '0')}:${String(
        d.getMinutes()
      ).padStart(2, '0')}`,
      audioUrl: row.audio_url ?? undefined,
      audioDurationSec: row.audio_duration ?? undefined,
      status: row.read_at ? 'read' : 'sent',
      readAt: row.read_at ?? undefined,
      sharedVideo: row.shared_video ?? undefined,
    };
  } catch {
    return null;
  }
}

export async function markDirectMessagesReadInSupabase(
  threadKey: string,
  readerId: string
): Promise<void> {
  if (!UUID_REGEX.test(readerId)) return;
  try {
    await supabase
      .from('direct_messages')
      .update({ read_at: new Date().toISOString() })
      .eq('thread_key', threadKey)
      .eq('recipient_id', readerId)
      .is('read_at', null);
  } catch {
    // Ignore if column/table isn't provisioned yet
  }
}

export async function fetchUserDirectMessages(userId: string): Promise<
  Array<{
    id: string;
    threadKey: string;
    senderId: string;
    recipientId: string;
    text: string;
    audioUrl?: string;
    audioDurationSec?: number;
    readAt?: string;
    sharedVideo?: SharedVideoPreview;
    createdAt: string;
  }>
> {
  try {
    const { data, error } = await supabase
      .from('direct_messages')
      .select('*')
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
      .order('created_at', { ascending: true })
      .limit(200);
    if (error || !data) return [];
    return (data as DirectMessageRow[]).map((row) => ({
      id: row.id,
      threadKey: row.thread_key,
      senderId: row.sender_id,
      recipientId: row.recipient_id,
      text: row.text,
      audioUrl: row.audio_url ?? undefined,
      audioDurationSec: row.audio_duration ?? undefined,
      readAt: row.read_at ?? undefined,
      sharedVideo: row.shared_video ?? undefined,
      createdAt: row.created_at,
    }));
  } catch {
    return [];
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchUserFollows(userId: string): Promise<string[]> {
  if (!UUID_REGEX.test(userId)) return [];
  try {
    const { data, error } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', userId);
    if (error || !data) return [];
    return (data as Array<{ following_id: string }>).map((r) => r.following_id);
  } catch {
    return [];
  }
}

export async function persistFollowToggle(
  followerId: string,
  followingId: string,
  shouldFollow: boolean
): Promise<{ error: string | null }> {
  if (
    !UUID_REGEX.test(followerId) ||
    !UUID_REGEX.test(followingId) ||
    followerId === followingId
  ) {
    return { error: null };
  }

  try {
    if (shouldFollow) {
      const { error } = await supabase
        .from('follows')
        .upsert(
          { follower_id: followerId, following_id: followingId },
          { onConflict: 'follower_id,following_id', ignoreDuplicates: true }
        );
      return { error: error ? error.message : null };
    } else {
      const { error } = await supabase
        .from('follows')
        .delete()
        .match({ follower_id: followerId, following_id: followingId });
      return { error: error ? error.message : null };
    }
  } catch {
    return { error: 'Network error while updating follow status.' };
  }
}

interface NotificationRow {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  actor_handle: string;
  actor_name: string;
  actor_color: string;
  type: NotificationType;
  message: string;
  video_id: string | null;
  comment_id: string | null;
  thread_key: string | null;
  poster_url: string | null;
  read: boolean;
  created_at: string;
}

function mapNotificationRow(row: NotificationRow): InboxNotification {
  return {
    id: row.id,
    type: row.type,
    actorId: row.actor_id ?? undefined,
    actorHandle: row.actor_handle || '@creator',
    actorName: row.actor_name || 'Creator',
    actorColor: row.actor_color || '#2B3344',
    message: row.message,
    timestamp: formatRelativeTime(row.created_at),
    unread: !row.read,
    videoId: row.video_id ?? undefined,
    commentId: row.comment_id ?? undefined,
    threadId: row.thread_key ?? undefined,
    posterUrl: isSafeMediaUrl(row.poster_url) || undefined,
  };
}

export async function fetchUserNotifications(
  userId: string
): Promise<InboxNotification[]> {
  if (!UUID_REGEX.test(userId)) return [];
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error || !data) return [];
    return (data as NotificationRow[]).map(mapNotificationRow);
  } catch {
    return [];
  }
}

export async function markNotificationsRead(
  userId: string,
  notificationId?: string
): Promise<void> {
  if (!UUID_REGEX.test(userId)) return;
  try {
    let query = supabase
      .from('notifications')
      .update({ read: true })
      .eq('recipient_id', userId);
    if (notificationId && UUID_REGEX.test(notificationId)) {
      query = query.eq('id', notificationId);
    } else {
      query = query.eq('read', false);
    }
    await query;
  } catch {
    // Non-fatal if notifications table isn't created yet
  }
}

export async function linkGuestActivityToAccount(params: {
  user: User;
  guestProfile: Creator;
}): Promise<{ linkedLikes: number; linkedVideos: number }> {
  const { user, guestProfile } = params;
  const activity = getGuestActivity();

  const hasActivity =
    activity.likedVideoIds.length > 0 ||
    activity.repostedVideoIds.length > 0 ||
    activity.followedCreatorIds.length > 0 ||
    activity.uploadedVideos.length > 0;

  // Always preserve customized guest display name/bio if not set on the new user
  if (
    guestProfile.displayName &&
    !guestProfile.displayName.startsWith('User_')
  ) {
    const cleanHandle = guestProfile.handle.startsWith('@')
      ? guestProfile.handle
      : `@${guestProfile.handle}`;
    await updateUserProfile(user.id, {
      displayName: guestProfile.displayName,
      handle: cleanHandle,
      bio: guestProfile.bio || '',
    }).catch(() => {});
  }

  if (!hasActivity) {
    return { linkedLikes: 0, linkedVideos: 0 };
  }

  let linkedLikes = 0;
  let linkedVideos = 0;

  for (const videoId of activity.likedVideoIds) {
    if (UUID_REGEX.test(videoId)) {
      const { error } = await persistLikeToggle(videoId, user.id, true);
      if (!error) linkedLikes += 1;
    }
  }

  for (const videoId of activity.repostedVideoIds) {
    if (UUID_REGEX.test(videoId)) {
      await persistRepostToggle(videoId, user.id, true).catch(() => {});
    }
  }

  for (const creatorId of activity.followedCreatorIds) {
    if (UUID_REGEX.test(creatorId) && creatorId !== user.id) {
      await persistFollowToggle(user.id, creatorId, true).catch(() => {});
    }
  }

  const origin =
    typeof window !== 'undefined' ? window.location.origin : '';

  const migrateClip = async (clip: GuestUploadedClipSnapshot) => {
    const resolvedUrl = clip.videoUrl.startsWith('/')
      ? `${origin}${clip.videoUrl}`
      : clip.videoUrl;
    const { error } = await supabase.from('videos').insert({
      user_id: user.id,
      video_url: resolvedUrl,
      poster_url: clip.posterUrl || null,
      caption: clip.caption,
      hashtags: clip.hashtags,
      category: clip.category,
      audio_title: clip.audioTitle,
    });
    if (!error) linkedVideos += 1;
  };

  for (const clip of activity.uploadedVideos) {
    await migrateClip(clip).catch(() => {});
  }

  clearGuestActivityAfterLink();
  return { linkedLikes, linkedVideos };
}

export function subscribeToSupabaseRealtime(callbacks: {
  currentUserId?: string | null;
  onVideoInserted?: (video: VideoItem) => void;
  onVideoCountsUpdated?: (payload: {
    id: string;
    likes_count: number;
    comments_count: number;
    shares_count: number;
    reposts_count?: number;
  }) => void;
  onCommentInserted?: (videoId: string, comment: CommentItem) => void;
  onDirectMessageInserted?: (row: {
    id: string;
    threadKey: string;
    senderId: string;
    recipientId: string;
    text: string;
    audioUrl?: string;
    audioDurationSec?: number;
    readAt?: string;
    sharedVideo?: SharedVideoPreview;
    createdAt: string;
  }) => void;
  onDirectMessageUpdated?: (row: {
    id: string;
    threadKey: string;
    readAt?: string;
  }) => void;
  onNotificationInserted?: (notification: InboxNotification) => void;
}) {
  try {
    const channel = supabase
      .channel('global-video-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'Videos' },
        (payload) => {
          const row = payload.new as {
            id?: string | number;
            video_url?: string | null;
            username?: string | null;
            Profile?: string | null;
            profile?: string | null;
            avatar_url?: string | null;
            created_at?: string;
          };
          const safeUrl = isSafeMediaUrl(row?.video_url);
          if (!safeUrl) return;
          const rowUsername =
            (typeof row.username === 'string' && row.username.trim()) || 'User';
          const rowAvatar =
            isSafeMediaUrl(
              (typeof row.Profile === 'string' && row.Profile.trim()) ||
                (typeof row.profile === 'string' && row.profile.trim()) ||
                (typeof row.avatar_url === 'string' && row.avatar_url.trim()) ||
                null
            ) || null;
          callbacks.onVideoInserted?.({
            id: `legacy-${row.id ?? Date.now()}`,
            videoUrl: safeUrl,
            posterUrl: '',
            username: rowUsername,
            Profile: rowAvatar,
            creator: {
              id: 'community-uploader',
              handle: '@community',
              displayName: rowUsername,
              bio: 'Shared via Global Video',
              avatarUrl: rowAvatar || undefined,
              avatarColor: '#2B3344',
              verified: false,
              followers: 0,
              following: 0,
            },
            caption: 'Uploaded to Global Video',
            hashtags: ['globalvideo'],
            categories: ['Entertainment'],
            audioTitle: `Original Sound — ${rowUsername}`,
            postedAt: 'Just now',
            createdAtIso: row.created_at ?? new Date().toISOString(),
            likes: 0,
            commentsCount: 0,
            bookmarks: 0,
            shares: 0,
            reposts: 0,
            likedByMe: false,
            bookmarkedByMe: false,
            repostedByMe: false,
            comments: [],
            isUserUpload: false,
            isRemote: true,
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'videos' },
        async (payload) => {
          const r = payload.new as { id?: string };
          if (!r?.id) return;
          const full = await fetchVideoById(
            r.id,
            callbacks.currentUserId ?? undefined
          );
          if (full) {
            callbacks.onVideoInserted?.(full);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'videos' },
        (payload) => {
          const r = payload.new as {
            id: string;
            likes_count: number;
            comments_count: number;
            shares_count: number;
            reposts_count?: number;
          };
          if (r?.id) {
            callbacks.onVideoCountsUpdated?.(r);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'comments' },
        async (payload) => {
          const row = payload.new as {
            id: string;
            video_id: string;
            user_id: string;
            text: string;
            likes_count: number;
            created_at: string;
          };
          if (!row?.id) return;
          const { data: prof } = await supabase
            .from('profiles')
            .select('handle, display_name, avatar_color')
            .eq('id', row.user_id)
            .maybeSingle();
          callbacks.onCommentInserted?.(row.video_id, {
            id: row.id,
            authorHandle: prof?.handle ?? '@creator',
            authorName: prof?.display_name ?? 'Creator',
            authorColor: prof?.avatar_color ?? '#2B3344',
            text: row.text,
            createdAt: 'Just now',
            likes: row.likes_count ?? 0,
            likedByMe: false,
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages' },
        (payload) => {
          const row = payload.new as DirectMessageRow;
          if (!row?.id) return;
          callbacks.onDirectMessageInserted?.({
            id: row.id,
            threadKey: row.thread_key,
            senderId: row.sender_id,
            recipientId: row.recipient_id,
            text: row.text,
            audioUrl: row.audio_url ?? undefined,
            audioDurationSec: row.audio_duration ?? undefined,
            readAt: row.read_at ?? undefined,
            sharedVideo: row.shared_video ?? undefined,
            createdAt: row.created_at,
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'direct_messages' },
        (payload) => {
          const row = payload.new as DirectMessageRow;
          if (!row?.id) return;
          callbacks.onDirectMessageUpdated?.({
            id: row.id,
            threadKey: row.thread_key,
            readAt: row.read_at ?? undefined,
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload) => {
          const row = payload.new as NotificationRow;
          if (!row?.id) return;
          if (
            callbacks.currentUserId &&
            row.recipient_id !== callbacks.currentUserId
          ) {
            return;
          }
          callbacks.onNotificationInserted?.(mapNotificationRow(row));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel).catch(() => {});
    };
  } catch {
    return () => {};
  }
}

interface LiveStreamRow {
  id: string;
  host_id: string;
  host_handle: string;
  host_name: string;
  host_color: string;
  title: string;
  status: 'live' | 'ended';
  viewer_count: number;
  likes_count: number;
  started_at: string;
}

interface LiveCommentRow {
  id: string;
  stream_id: string;
  user_id: string | null;
  author_handle: string;
  author_name: string;
  author_color: string;
  text: string;
  created_at: string;
}

export async function createSupabaseLiveStream(params: {
  id?: string;
  hostId: string;
  creator: Creator;
  title: string;
}): Promise<LiveStreamRoom | null> {
  if (!UUID_REGEX.test(params.hostId)) return null;
  try {
    const { data, error } = await supabase
      .from('live_streams')
      .insert({
        ...(params.id && UUID_REGEX.test(params.id) ? { id: params.id } : {}),
        host_id: params.hostId,
        host_handle: params.creator.handle,
        host_name: params.creator.displayName,
        host_color: params.creator.avatarColor,
        title: params.title.trim(),
        status: 'live',
        viewer_count: 1,
      })
      .select('*')
      .single();
    if (error || !data) return null;
    const row = data as LiveStreamRow;
    return {
      id: row.id,
      hostId: row.host_id,
      hostHandle: row.host_handle,
      hostName: row.host_name,
      hostColor: row.host_color,
      title: row.title,
      viewerCount: row.viewer_count,
      likesCount: row.likes_count,
      startedAt: row.started_at,
      status: row.status,
    };
  } catch {
    return null;
  }
}

export async function endSupabaseLiveStream(streamId: string): Promise<void> {
  if (!UUID_REGEX.test(streamId)) return;
  try {
    await supabase
      .from('live_streams')
      .update({ status: 'ended', ended_at: new Date().toISOString() })
      .eq('id', streamId);
  } catch {
    // Non-fatal
  }
}

export async function fetchActiveSupabaseLiveStreams(): Promise<LiveStreamRoom[]> {
  try {
    const { data, error } = await supabase
      .from('live_streams')
      .select('*')
      .eq('status', 'live')
      .order('started_at', { ascending: false })
      .limit(30);
    if (error || !data) return [];
    return (data as LiveStreamRow[]).map((row) => ({
      id: row.id,
      hostId: row.host_id,
      hostHandle: row.host_handle,
      hostName: row.host_name,
      hostColor: row.host_color,
      title: row.title,
      viewerCount: Math.max(1, row.viewer_count),
      likesCount: row.likes_count ?? 0,
      startedAt: row.started_at,
      status: row.status,
    }));
  } catch {
    return [];
  }
}

export async function fetchLiveStreamComments(
  streamId: string
): Promise<LiveChatMessage[]> {
  if (!UUID_REGEX.test(streamId)) return [];
  try {
    const { data, error } = await supabase
      .from('live_comments')
      .select('*')
      .eq('stream_id', streamId)
      .order('created_at', { ascending: true })
      .limit(100);
    if (error || !data) return [];
    return (data as LiveCommentRow[]).map((row) => ({
      id: row.id,
      streamId: row.stream_id,
      authorId: row.user_id ?? 'viewer',
      authorHandle: row.author_handle,
      authorName: row.author_name,
      authorColor: row.author_color,
      text: row.text,
      createdAt: row.created_at,
    }));
  } catch {
    return [];
  }
}

export async function persistLiveStreamComment(params: {
  streamId: string;
  userId: string | null;
  creator: Creator;
  text: string;
}): Promise<LiveChatMessage | null> {
  if (!UUID_REGEX.test(params.streamId)) return null;
  try {
    const { data, error } = await supabase
      .from('live_comments')
      .insert({
        stream_id: params.streamId,
        user_id: params.userId && UUID_REGEX.test(params.userId) ? params.userId : null,
        author_handle: params.creator.handle,
        author_name: params.creator.displayName,
        author_color: params.creator.avatarColor,
        text: params.text.trim(),
      })
      .select('*')
      .single();
    if (error || !data) return null;
    const row = data as LiveCommentRow;
    return {
      id: row.id,
      streamId: row.stream_id,
      authorId: row.user_id ?? params.creator.id,
      authorHandle: row.author_handle,
      authorName: row.author_name,
      authorColor: row.author_color,
      text: row.text,
      createdAt: row.created_at,
    };
  } catch {
    return null;
  }
}

export function subscribeToLiveStreamRoom(
  streamId: string,
  callbacks: {
    onComment?: (comment: LiveChatMessage) => void;
    onHeart?: (color: string) => void;
    onEnded?: () => void;
    onViewerCount?: (count: number) => void;
  }
): { sendHeart: (color: string) => void; unsubscribe: () => void } {
  try {
    const channel = supabase.channel(`live-room:${streamId}`, {
      config: { presence: { key: `viewer-${Math.random().toString(36).slice(2, 8)}` } },
    });

    if (UUID_REGEX.test(streamId)) {
      channel.on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'live_comments',
          filter: `stream_id=eq.${streamId}`,
        },
        (payload) => {
          const row = payload.new as LiveCommentRow;
          if (!row?.id) return;
          callbacks.onComment?.({
            id: row.id,
            streamId: row.stream_id,
            authorId: row.user_id ?? 'viewer',
            authorHandle: row.author_handle,
            authorName: row.author_name,
            authorColor: row.author_color,
            text: row.text,
            createdAt: row.created_at,
          });
        }
      );

      channel.on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'live_streams',
          filter: `id=eq.${streamId}`,
        },
        (payload) => {
          const row = payload.new as LiveStreamRow;
          if (row?.status === 'ended') {
            callbacks.onEnded?.();
          }
        }
      );
    }

    channel
      .on('broadcast', { event: 'heart' }, (payload) => {
        const color =
          typeof payload.payload?.color === 'string'
            ? payload.payload.color
            : '#FF0050';
        callbacks.onHeart?.(color);
      })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const count = Object.keys(state).length;
        if (count > 0) callbacks.onViewerCount?.(count);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ joinedAt: Date.now() }).catch(() => {});
        }
      });

    return {
      sendHeart: (color: string) => {
        channel
          .send({
            type: 'broadcast',
            event: 'heart',
            payload: { color },
          })
          .catch(() => {});
      },
      unsubscribe: () => {
        supabase.removeChannel(channel).catch(() => {});
      },
    };
  } catch {
    return {
      sendHeart: () => {},
      unsubscribe: () => {},
    };
  }
}
