import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type {
  CategoryTab,
  CommentItem,
  Creator,
  DirectMessage,
  InboxNotification,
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

    if (existing) {
      const row = existing as ProfileRow;
      // Backfill onboarding metadata if the trigger missed extended columns
      const needsSync =
        (!row.full_name && typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (!row.country && typeof meta.country === 'string' && meta.country.trim()) ||
        (!row.gender && typeof meta.gender === 'string' && meta.gender.trim()) ||
        (!row.date_of_birth && typeof meta.date_of_birth === 'string' && meta.date_of_birth.trim()) ||
        (!row.phone && (user.phone || typeof meta.phone === 'string'));

      if (needsSync) {
        const { data: updated } = await supabase
          .from('profiles')
          .update({
            full_name: (meta.full_name as string) || row.display_name,
            country: (meta.country as string) || row.country || '',
            gender: (meta.gender as string) || row.gender || '',
            date_of_birth: (meta.date_of_birth as string) || row.date_of_birth || null,
            phone: user.phone || (meta.phone as string) || row.phone || '',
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
    handle: string;
    bio: string;
    country?: string;
    gender?: string;
  }
): Promise<{ creator: Creator | null; error: string | null }> {
  const cleanHandle =
    '@' +
    updates.handle
      .trim()
      .replace(/^@/, '')
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '');

  if (cleanHandle.length < 3) {
    return { creator: null, error: 'Handle must be at least 2 characters.' };
  }

  try {
    const payload: Record<string, string> = {
      display_name: updates.displayName.trim() || 'Creator',
      full_name: updates.displayName.trim() || 'Creator',
      handle: cleanHandle,
      bio: updates.bio.trim(),
    };
    if (typeof updates.country === 'string') {
      payload.country = updates.country;
    }
    if (typeof updates.gender === 'string') {
      payload.gender = updates.gender;
    }

    const { data, error } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', userId)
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

      return {
        id: r.id,
        videoUrl: isSafeMediaUrl(r.video_url),
        posterUrl: isSafeMediaUrl(r.poster_url),
        creator,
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
}> {
  try {
    const { data: videoRows, error: videosErr } = await supabase
      .from('videos')
      .select('*, profiles (*)')
      .order('created_at', { ascending: false })
      .limit(50);

    if (videosErr) {
      const missingSchema =
        videosErr.code === '42P01' || videosErr.code === 'PGRST205';
      return { videos: [], schemaReady: !missingSchema };
    }

    const rows = (videoRows ?? []) as VideoRowWithRelations[];
    if (rows.length === 0) {
      return { videos: [], schemaReady: true };
    }

    const videoIds = rows.map((r) => r.id);

    const { data: commentRows } = await supabase
      .from('comments')
      .select('*, profiles (*)')
      .in('video_id', videoIds)
      .order('created_at', { ascending: false });

    let likedSet = new Set<string>();
    let repostedSet = new Set<string>();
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

    const commentsByVideo = new Map<string, CommentItem[]>();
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

    const hydrated = hydrateVideoRows(
      rows,
      commentsByVideo,
      likedSet,
      repostedSet,
      currentUserId
    );
    return { videos: hydrated, schemaReady: true };
  } catch {
    return { videos: [], schemaReady: false };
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

  const filePath = `${userId}/${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

  try {
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    if (!authUser) {
      return {
        video: null,
        error: 'Your session has expired. Please log in again to upload.',
      };
    }

    // Guarantee profile row exists before inserting into videos (foreign key)
    await ensureUserProfile(authUser);

    const { error: uploadErr } = await supabase.storage
      .from('videos')
      .upload(filePath, file, {
        contentType: resolvedMime,
        upsert: false,
      });

    if (uploadErr) {
      return {
        video: null,
        error: `Storage upload failed: ${uploadErr.message}`,
      };
    }

    const { data: publicUrlData } = supabase.storage
      .from('videos')
      .getPublicUrl(filePath);

    const publicVideoUrl = publicUrlData.publicUrl;

    const { data: insertedRow, error: insertErr } = await supabase
      .from('videos')
      .insert({
        user_id: userId,
        video_url: publicVideoUrl,
        caption,
        hashtags,
        category,
        audio_title: audioTitle,
      })
      .select('*, profiles (*)')
      .single();

    if (insertErr || !insertedRow) {
      return {
        video: null,
        error: insertErr
          ? `Could not publish video record: ${insertErr.message}`
          : 'Failed to save video metadata.',
      };
    }

    const row = insertedRow as VideoRowWithRelations;
    const hydratedCreator = row.profiles
      ? mapProfileRowToCreator(row.profiles)
      : creator;

    return {
      video: {
        id: row.id,
        videoUrl: publicVideoUrl,
        posterUrl: '',
        creator: hydratedCreator,
        caption: row.caption,
        hashtags: row.hashtags ?? hashtags,
        categories: [row.category],
        audioTitle: row.audio_title,
        postedAt: 'Just now',
        createdAtIso: row.created_at,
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

export async function persistDirectMessage(params: {
  senderId: string;
  recipientId: string;
  text: string;
  sharedVideo?: SharedVideoPreview;
}): Promise<DirectMessage | null> {
  const { senderId, recipientId, text, sharedVideo } = params;
  // Only persist to Supabase when both IDs look like real UUIDs
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRe.test(senderId) || !uuidRe.test(recipientId)) {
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
      sharedVideo: row.shared_video ?? undefined,
    };
  } catch {
    return null;
  }
}

export async function fetchUserDirectMessages(userId: string): Promise<
  Array<{
    id: string;
    threadKey: string;
    senderId: string;
    recipientId: string;
    text: string;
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
    sharedVideo?: SharedVideoPreview;
    createdAt: string;
  }) => void;
  onNotificationInserted?: (notification: InboxNotification) => void;
}) {
  try {
    const channel = supabase
      .channel('global-video-realtime')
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
            sharedVideo: row.shared_video ?? undefined,
            createdAt: row.created_at,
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
