import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { CategoryTab, CommentItem, Creator, VideoItem } from '../types';

export interface ProfileRow {
  id: string;
  handle: string;
  display_name: string;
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
    const { data: existing, error: fetchError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (existing) {
      return mapProfileRowToCreator(existing as ProfileRow);
    }

    if (
      fetchError &&
      (fetchError.code === '42P01' || fetchError.code === 'PGRST205')
    ) {
      return null;
    }

    const meta = user.user_metadata ?? {};
    const rawBase =
      (typeof meta.handle === 'string' && meta.handle.trim()) ||
      user.email?.split('@')[0] ||
      'creator';
    const normalizedHandle =
      '@' +
      rawBase
        .replace(/^@/, '')
        .toLowerCase()
        .replace(/[^a-z0-9._]/g, '');
    const displayName =
      (typeof meta.display_name === 'string' && meta.display_name.trim()) ||
      user.email?.split('@')[0] ||
      'Creator';

    const { data: inserted, error: insertErr } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          handle: normalizedHandle,
          display_name: displayName,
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
        displayName,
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
  updates: { displayName: string; handle: string; bio: string }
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
    const { data, error } = await supabase
      .from('profiles')
      .update({
        display_name: updates.displayName.trim() || 'Creator',
        handle: cleanHandle,
        bio: updates.bio.trim(),
      })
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

  // Fetch comments for loaded videos
  const { data: commentRows } = await supabase
    .from('comments')
    .select('*, profiles (*)')
    .in('video_id', videoIds)
    .order('created_at', { ascending: false });

  // Fetch current user's likes
  let likedSet = new Set<string>();
  if (currentUserId) {
    const { data: likeRows } = await supabase
      .from('likes')
      .select('video_id')
      .eq('user_id', currentUserId)
      .in('video_id', videoIds);
    likedSet = new Set((likeRows ?? []).map((l: { video_id: string }) => l.video_id));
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

  const hydrated: VideoItem[] = rows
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
        likes: r.likes_count ?? 0,
        commentsCount: Math.max(r.comments_count ?? 0, videoComments.length),
        bookmarks: r.bookmarks_count ?? 0,
        shares: r.shares_count ?? 0,
        likedByMe: likedSet.has(r.id),
        bookmarkedByMe: false,
        comments: videoComments,
        isUserUpload: currentUserId ? r.user_id === currentUserId : false,
        isRemote: true,
      };
    });

  return { videos: hydrated, schemaReady: true };
  } catch {
    return { videos: [], schemaReady: false };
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

  const allowedTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
  if (!allowedTypes.includes(file.type)) {
    return {
      video: null,
      error: 'Unsupported format. Please upload MP4, WebM, or MOV video.',
    };
  }
  if (file.size > 100 * 1024 * 1024) {
    return {
      video: null,
      error: 'Video file must be under 100 MB.',
    };
  }

  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
  const filePath = `${userId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

  try {
    const { error: uploadErr } = await supabase.storage
      .from('videos')
      .upload(filePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      return { video: null, error: uploadErr.message };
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
        error: insertErr?.message ?? 'Failed to save video metadata.',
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
        likes: 0,
        commentsCount: 0,
        bookmarks: 0,
        shares: 0,
        likedByMe: false,
        bookmarkedByMe: false,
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
