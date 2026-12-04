-- =============================================================================
-- global video — Supabase Schema, Triggers, Storage Bucket & RLS Policies
-- Run this complete script in your Supabase Dashboard -> SQL Editor
-- =============================================================================

-- 1. PROFILES TABLE
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique not null,
  display_name text not null,
  bio text not null default '',
  avatar_url text,
  avatar_color text not null default '#2B3344',
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable"
  on public.profiles for select
  using (true);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Automatically create a profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_handle text;
  final_handle text;
  display_val text;
begin
  base_handle := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'handle'), ''),
    '@' || regexp_replace(split_part(coalesce(new.email, 'creator'), '@', 1), '[^a-zA-Z0-9._]', '', 'g')
  );
  if left(base_handle, 1) <> '@' then
    base_handle := '@' || base_handle;
  end if;
  final_handle := lower(base_handle);

  -- Ensure uniqueness if handle already exists
  if exists (select 1 from public.profiles where handle = final_handle) then
    final_handle := final_handle || '_' || substr(new.id::text, 1, 4);
  end if;

  display_val := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(new.email, 'Creator'), '@', 1)
  );

  insert into public.profiles (id, handle, display_name, bio, avatar_color)
  values (new.id, final_handle, display_val, '', '#2B3344')
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. VIDEOS TABLE
create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_url text not null,
  poster_url text,
  caption text not null,
  hashtags text[] not null default '{}'::text[],
  category text not null check (category in ('Education', 'Entertainment', 'News', 'Music', 'Tech')),
  audio_title text not null default 'Original Sound',
  likes_count integer not null default 0,
  comments_count integer not null default 0,
  bookmarks_count integer not null default 0,
  shares_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists videos_created_at_idx on public.videos (created_at desc);
create index if not exists videos_user_id_idx on public.videos (user_id);

alter table public.videos enable row level security;

drop policy if exists "Videos are publicly readable" on public.videos;
create policy "Videos are publicly readable"
  on public.videos for select
  using (true);

drop policy if exists "Authenticated users can upload videos" on public.videos;
create policy "Authenticated users can upload videos"
  on public.videos for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Owners can update their own videos" on public.videos;
create policy "Owners can update their own videos"
  on public.videos for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owners can delete their own videos" on public.videos;
create policy "Owners can delete their own videos"
  on public.videos for delete
  to authenticated
  using (auth.uid() = user_id);

-- 3. LIKES TABLE
create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (video_id, user_id)
);

create index if not exists likes_video_id_idx on public.likes (video_id);
create index if not exists likes_user_id_idx on public.likes (user_id);

alter table public.likes enable row level security;

drop policy if exists "Likes are publicly readable" on public.likes;
create policy "Likes are publicly readable"
  on public.likes for select
  using (true);

drop policy if exists "Authenticated users can like videos" on public.likes;
create policy "Authenticated users can like videos"
  on public.likes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can unlike their own likes" on public.likes;
create policy "Users can unlike their own likes"
  on public.likes for delete
  to authenticated
  using (auth.uid() = user_id);

-- Keep videos.likes_count synced atomically
create or replace function public.sync_video_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.videos
      set likes_count = likes_count + 1
      where id = new.video_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.videos
      set likes_count = greatest(0, likes_count - 1)
      where id = old.video_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists on_like_changed on public.likes;
create trigger on_like_changed
  after insert or delete on public.likes
  for each row execute function public.sync_video_likes_count();

-- 4. COMMENTS TABLE
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null check (char_length(trim(text)) > 0 and char_length(text) <= 500),
  likes_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists comments_video_id_idx on public.comments (video_id, created_at desc);

alter table public.comments enable row level security;

drop policy if exists "Comments are publicly readable" on public.comments;
create policy "Comments are publicly readable"
  on public.comments for select
  using (true);

drop policy if exists "Authenticated users can post comments" on public.comments;
create policy "Authenticated users can post comments"
  on public.comments for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own comments" on public.comments;
create policy "Users can delete their own comments"
  on public.comments for delete
  to authenticated
  using (auth.uid() = user_id);

-- Keep videos.comments_count synced atomically
create or replace function public.sync_video_comments_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.videos
      set comments_count = comments_count + 1
      where id = new.video_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.videos
      set comments_count = greatest(0, comments_count - 1)
      where id = old.video_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists on_comment_changed on public.comments;
create trigger on_comment_changed
  after insert or delete on public.comments
  for each row execute function public.sync_video_comments_count();

-- 5. STORAGE BUCKET FOR VIDEOS
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'videos',
  'videos',
  true,
  104857600,
  array['video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public video playback" on storage.objects;
create policy "Public video playback"
  on storage.objects for select
  using (bucket_id = 'videos');

drop policy if exists "Authenticated users upload to own folder" on storage.objects;
create policy "Authenticated users upload to own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own uploaded videos" on storage.objects;
create policy "Users can delete own uploaded videos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
