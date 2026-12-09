import { useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  Edit3,
  Film,
  Heart,
  LogIn,
  LogOut,
  Play,
  Plus,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatCompactCount } from '../data/seedVideos';
import { updateGuestProfile } from '../services/guestSession';
import {
  updateUserProfile,
  uploadProfileAvatarToSupabase,
} from '../services/supabaseService';
import type { Creator, VideoItem } from '../types';
import { CreatorAvatar } from './CreatorAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  authUserId: string | null;
  authEmail: string | null;
  currentProfile: Creator | null;
  videos: VideoItem[];
  followedCreatorIds: string[];
  soundMuted?: boolean;
  onToggleSoundMuted?: () => void;
  onProfileUpdated: (creator: Creator) => void;
  onRequireAuth: (reason?: string) => void;
  onSignOut: () => void;
  onSelectVideo: (videoId: string) => void;
  onOpenUpload: () => void;
  onShareProfileLink?: (creator: Creator, url: string) => void;
}

type ProfileTab = 'videos' | 'liked' | 'saved';

export function ProfileView({
  authUserId,
  authEmail,
  currentProfile,
  videos,
  followedCreatorIds,
  soundMuted = false,
  onToggleSoundMuted,
  onProfileUpdated,
  onRequireAuth,
  onSignOut,
  onSelectVideo,
  onOpenUpload,
  onShareProfileLink,
}: ProfileViewProps) {
  const editAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('videos');
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(
    currentProfile?.fullName || currentProfile?.displayName || ''
  );
  const [editHandle, setEditHandle] = useState(currentProfile?.handle ?? '');
  const [editPhone, setEditPhone] = useState(currentProfile?.phone ?? '');
  const [editBio, setEditBio] = useState(currentProfile?.bio ?? '');
  const [editAvatarFile, setEditAvatarFile] = useState<File | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(
    currentProfile?.avatarUrl ?? null
  );
  const [editError, setEditError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const activeProfileId = authUserId ?? currentProfile?.id ?? null;
  const myVideos = activeProfileId
    ? videos.filter((v) => v.creator.id === activeProfileId || v.isUserUpload)
    : [];
  const likedVideos = videos.filter((v) => v.likedByMe);
  const savedVideos = videos.filter((v) => v.bookmarkedByMe);

  const displayedVideos =
    activeTab === 'videos'
      ? myVideos
      : activeTab === 'liked'
      ? likedVideos
      : savedVideos;

  const totalUserLikes = myVideos.reduce((acc, v) => acc + v.likes, 0);

  const startEditing = () => {
    setEditName(currentProfile?.fullName || currentProfile?.displayName || '');
    setEditHandle(currentProfile?.handle ?? '');
    setEditPhone(currentProfile?.phone ?? '');
    setEditBio(currentProfile?.bio ?? '');
    setEditAvatarFile(null);
    setEditAvatarPreview(currentProfile?.avatarUrl ?? null);
    setEditError(null);
    setEditing(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setEditError(null);
    try {
      if (authUserId) {
        let nextAvatarUrl: string | null = currentProfile?.avatarUrl ?? null;
        if (editAvatarFile) {
          const { publicUrl, error: uploadErr } =
            await uploadProfileAvatarToSupabase(editAvatarFile, authUserId);
          if (uploadErr) {
            setEditError(uploadErr);
            return;
          }
          nextAvatarUrl = publicUrl;
        }

        const { creator, error } = await updateUserProfile(authUserId, {
          displayName: editName,
          handle: editHandle,
          phone: editPhone,
          bio: editBio,
          avatarUrl: nextAvatarUrl,
        });
        if (error || !creator) {
          setEditError(error ?? 'Could not update profile.');
          return;
        }
        onProfileUpdated(creator);
        setEditing(false);
        return;
      }

      const { creator, error } = updateGuestProfile({
        displayName: editName,
        handle: editHandle,
        bio: editBio,
      });
      if (error || !creator) {
        setEditError(error ?? 'Could not update guest profile.');
        return;
      }
      onProfileUpdated({
        ...creator,
        fullName: editName.trim() || creator.displayName,
        phone: editPhone.trim() || creator.phone,
        avatarUrl: editAvatarPreview || creator.avatarUrl,
      });
      setEditing(false);
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <section
      aria-label="User profile"
      className="h-full w-full overflow-y-auto bg-black text-white pb-20 lg:pb-8"
    >
      <div className="max-w-3xl mx-auto px-4 pt-4">
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/8">
          <span className="text-sm font-display font-bold tracking-tight text-white">
            Global Video
          </span>
          <div className="flex items-center gap-2">
            {onToggleSoundMuted && (
              <button
                type="button"
                onClick={onToggleSoundMuted}
                aria-label={
                  soundMuted
                    ? 'Unmute notification chime'
                    : 'Mute notification chime'
                }
                className="min-h-[36px] px-2.5 rounded-lg bg-[#12151D] border border-white/10 text-xs font-medium text-white/80 hover:text-white flex items-center gap-1.5"
              >
                {soundMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-white/45" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#00F2EA]" />
                )}
                <span className="hidden sm:inline">
                  {soundMuted ? 'Sound Off' : 'Sound On'}
                </span>
              </button>
            )}
            <PWAInstallButton compact />
            {currentProfile?.isRegistered ? (
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-white/65 hover:text-white hover:bg-white/5 flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onRequireAuth('Link your likes & videos across devices in 1 tap.')}
                className="min-h-[36px] px-3.5 rounded-lg bg-[#FF0050] hover:bg-[#e60047] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign up</span>
              </button>
            )}
          </div>
        </div>

        {/* Always-active profile (Guest User_XXXX or Signed-in User) */}
        {currentProfile && (
          <div className="flex flex-col items-center text-center">
            <CreatorAvatar
              name={currentProfile.displayName}
              handle={currentProfile.handle}
              avatarUrl={currentProfile.avatarUrl}
              color={currentProfile.avatarColor}
              size="xl"
              verified={currentProfile.verified}
            />
            <h1 className="mt-3 text-xl font-display font-bold tracking-tight">
              {currentProfile.fullName || currentProfile.displayName}
            </h1>
            <p className="text-xs font-medium text-white/55 mt-0.5">
              {currentProfile.handle}
              {currentProfile.country ? ` · ${currentProfile.country}` : ''}
              {currentProfile.phone
                ? ` · ${currentProfile.phone}`
                : authEmail || currentProfile.email
                ? ` · ${authEmail || currentProfile.email}`
                : ''}
            </p>
            {currentProfile.bio && (
              <p className="mt-2.5 text-sm text-white/75 max-w-md leading-relaxed">
                {currentProfile.bio}
              </p>
            )}

            {/* Metrics */}
            <div className="mt-5 flex items-center gap-7">
              <div>
                <div className="text-base font-display font-bold tabular-nums">
                  {formatCompactCount(followedCreatorIds.length)}
                </div>
                <div className="text-xs text-white/55">Following</div>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <div className="text-base font-display font-bold tabular-nums">
                  {formatCompactCount(myVideos.length)}
                </div>
                <div className="text-xs text-white/55">Videos</div>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <div className="text-base font-display font-bold tabular-nums">
                  {formatCompactCount(totalUserLikes)}
                </div>
                <div className="text-xs text-white/55">Likes</div>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2.5 flex-wrap justify-center">
              <button
                type="button"
                onClick={onOpenUpload}
                className="h-10 px-5 rounded-xl bg-[#FF2E54] hover:bg-[#e82449] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>New Upload</span>
              </button>
              <button
                type="button"
                onClick={startEditing}
                className="h-10 px-4 rounded-xl bg-[#181B22] hover:bg-[#222630] border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit profile</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const profileUrl = `${window.location.origin}/?profile=${encodeURIComponent(
                    currentProfile.handle
                  )}`;
                  if (
                    typeof navigator !== 'undefined' &&
                    typeof navigator.share === 'function'
                  ) {
                    try {
                      await navigator.share({
                        title: `${currentProfile.displayName} on Global Video`,
                        url: profileUrl,
                      });
                      return;
                    } catch {
                      // fallback copy
                    }
                  }
                  try {
                    await navigator.clipboard.writeText(profileUrl);
                  } catch {
                    // ignore
                  }
                  onShareProfileLink?.(currentProfile, profileUrl);
                }}
                className="h-10 px-4 rounded-xl bg-[#181B22] hover:bg-[#222630] border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5 text-[#00F2EA]" />
                <span>Share profile</span>
              </button>
            </div>

            {editing && (
              <form
                onSubmit={handleSaveProfile}
                className="mt-5 w-full max-w-md text-left p-4 rounded-2xl bg-[#111318] border border-white/15 space-y-3"
              >
                <div className="flex items-center gap-3 pb-1">
                  <CreatorAvatar
                    name={editName || currentProfile.displayName}
                    handle={editHandle || currentProfile.handle}
                    avatarUrl={editAvatarPreview || undefined}
                    color={currentProfile.avatarColor}
                    size="md"
                  />
                  <div className="flex-1 min-w-0">
                    <input
                      ref={editAvatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setEditAvatarFile(f);
                        setEditAvatarPreview(URL.createObjectURL(f));
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => editAvatarInputRef.current?.click()}
                      className="h-9 px-3 rounded-lg bg-black hover:bg-white/5 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#00F2EA]" />
                      <span>
                        {editAvatarFile ? 'Photo selected' : 'Upload profile photo'}
                      </span>
                    </button>
                    {editAvatarFile && (
                      <p className="text-[11px] text-white/50 mt-1 truncate">
                        {editAvatarFile.name}
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-white/60 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full h-10 px-3 rounded-xl bg-black border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF2E54]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/60 mb-1">
                    Handle
                  </label>
                  <input
                    type="text"
                    value={editHandle}
                    onChange={(e) => setEditHandle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-black border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF2E54]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/60 mb-1">
                    Phone
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+1 555 000 0000"
                    className="w-full h-10 px-3 rounded-xl bg-black border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF2E54]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/60 mb-1">
                    Bio
                  </label>
                  <textarea
                    rows={2}
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    placeholder="Tell viewers about yourself..."
                    className="w-full p-3 rounded-xl bg-black border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF2E54] resize-none"
                  />
                </div>
                {editError && (
                  <p className="text-xs text-[#FF2E54]">{editError}</p>
                )}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="h-9 px-3.5 rounded-lg text-xs text-white/70 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="h-9 px-4 rounded-lg bg-[#FF2E54] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{savingProfile ? 'Saving...' : 'Save'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Profile Tabs */}
        <div className="mt-7 border-b border-white/10 grid grid-cols-3">
          <ProfileTabButton
            active={activeTab === 'videos'}
            onClick={() => setActiveTab('videos')}
            icon={<Film className="w-4 h-4" />}
            label={`Videos (${myVideos.length})`}
          />
          <ProfileTabButton
            active={activeTab === 'liked'}
            onClick={() => setActiveTab('liked')}
            icon={<Heart className="w-4 h-4" />}
            label={`Liked (${likedVideos.length})`}
          />
          <ProfileTabButton
            active={activeTab === 'saved'}
            onClick={() => setActiveTab('saved')}
            icon={<Bookmark className="w-4 h-4" />}
            label={`Saved (${savedVideos.length})`}
          />
        </div>

        {/* Grid */}
        {displayedVideos.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <p className="text-sm font-medium text-white/75">
              {activeTab === 'videos'
                ? 'No uploaded videos yet'
                : activeTab === 'liked'
                ? 'No liked videos yet'
                : 'No bookmarked videos yet'}
            </p>
            <p className="text-xs text-white/45">
              {activeTab === 'videos'
                ? 'Publish your first vertical clip from Upload (+).'
                : 'Tap the heart or bookmark icon on any video in the feed.'}
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {displayedVideos.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectVideo(v.id)}
                className="relative aspect-[9/16] rounded-xl overflow-hidden bg-[#111318] border border-white/8 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
              >
                {v.posterUrl ? (
                  <img
                    src={v.posterUrl}
                    alt={v.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                ) : (
                  <video
                    src={v.videoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 to-transparent flex items-center justify-between text-[11px] font-semibold tabular-nums text-white">
                  <span className="flex items-center gap-1">
                    <Play className="w-3 h-3 fill-white" />
                    {formatCompactCount(v.likes)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

interface ProfileTabButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}

function ProfileTabButton({
  active,
  onClick,
  icon,
  label,
}: ProfileTabButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
        active ? 'text-white' : 'text-white/50 hover:text-white/80'
      }`}
    >
      {icon}
      <span>{label}</span>
      {active && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-4 right-4 h-[2px] bg-[#FF2E54] rounded-full"
        />
      )}
    </button>
  );
}
