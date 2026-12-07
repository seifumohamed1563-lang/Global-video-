import { useRef, useState } from 'react';
import { Check, Film, Loader2, Music2, Radio, Upload, X } from 'lucide-react';
import { CATEGORY_TABS, CURRENT_USER } from '../data/seedVideos';
import {
  uploadGuestVideoToServer,
  uploadVideoToSupabase,
} from '../services/supabaseService';
import type { CategoryTab, Creator, VideoItem } from '../types';

type UploadCategory = Exclude<CategoryTab, 'For You'>;

const UPLOAD_CATEGORIES = CATEGORY_TABS.filter(
  (c): c is UploadCategory => c !== 'For You'
);

const STUDIO_CLIP_PRESETS = [
  {
    label: 'Photonics Cleanroom',
    videoUrl: '/videos/tech_photonics.mp4',
    posterUrl: '/src/assets/images/scene_tech_photonics_1796388727809.jpg',
    defaultCategory: 'Tech' as UploadCategory,
  },
  {
    label: 'Kyoto Modular Session',
    videoUrl: '/videos/music_modular.mp4',
    posterUrl: '/src/assets/images/scene_music_modular_1796388728794.jpg',
    defaultCategory: 'Music' as UploadCategory,
  },
  {
    label: 'Rooftop Twilight Skate',
    videoUrl: '/videos/ent_skate.mp4',
    posterUrl: '/src/assets/images/scene_ent_skate_1796388729723.jpg',
    defaultCategory: 'Entertainment' as UploadCategory,
  },
];

interface UploadViewProps {
  authUserId: string | null;
  currentProfile: Creator | null;
  onPublishVideo: (video: VideoItem) => void;
  onGoLive?: () => void;
  onCancel: () => void;
}

export function UploadView({
  authUserId,
  currentProfile,
  onPublishVideo,
  onGoLive,
  onCancel,
}: UploadViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeCreator = currentProfile ?? CURRENT_USER;

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedVideoUrl, setSelectedVideoUrl] = useState<string>(
    STUDIO_CLIP_PRESETS[0].videoUrl
  );
  const [selectedPosterUrl, setSelectedPosterUrl] = useState<string>(
    STUDIO_CLIP_PRESETS[0].posterUrl
  );
  const [customFileName, setCustomFileName] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [hashtagsRaw, setHashtagsRaw] = useState('vlog, vertical');
  const [category, setCategory] = useState<UploadCategory>('Tech');
  const [audioTitle, setAudioTitle] = useState(
    `Original Sound — ${activeCreator.displayName}`
  );
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isSupportedExt = /\.(mp4|m4v|webm|mov|qt)$/i.test(file.name);
    if (!file.type.startsWith('video/') && !isSupportedExt) {
      setErrorMsg('Please select a valid MP4, MOV, or WebM video file.');
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setErrorMsg('Video file must be under 100 MB.');
      return;
    }
    setErrorMsg(null);
    const objectUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setSelectedVideoUrl(objectUrl);
    setSelectedPosterUrl('');
    setCustomFileName(file.name);
  };

  const handleSelectPreset = (preset: (typeof STUDIO_CLIP_PRESETS)[number]) => {
    setErrorMsg(null);
    setSelectedFile(null);
    setSelectedVideoUrl(preset.videoUrl);
    setSelectedPosterUrl(preset.posterUrl);
    setCustomFileName(null);
    setCategory(preset.defaultCategory);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanedCaption =
      caption.trim() || 'New vertical clip captured straight to the feed.';
    const parsedTags = hashtagsRaw
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 5);
    const tags = parsedTags.length > 0 ? parsedTags : [category.toLowerCase()];
    const trackTitle =
      audioTitle.trim() || `Original Sound — ${activeCreator.displayName}`;

    setUploading(true);
    try {
      let fileToUpload = selectedFile;
      if (!fileToUpload) {
        const resp = await fetch(selectedVideoUrl);
        const blob = await resp.blob();
        fileToUpload = new File([blob], 'studio-clip.mp4', {
          type: 'video/mp4',
        });
      }

      if (authUserId) {
        const remoteRes = await uploadVideoToSupabase({
          file: fileToUpload,
          userId: authUserId,
          creator: activeCreator,
          caption: cleanedCaption,
          hashtags: tags,
          category,
          audioTitle: trackTitle,
        });
        if (remoteRes.video) {
          onPublishVideo(remoteRes.video);
          return;
        }
        if (remoteRes.error) {
          setErrorMsg(remoteRes.error);
          return;
        }
      }

      const guestRes = await uploadGuestVideoToServer({
        file: fileToUpload,
        creator: activeCreator,
        caption: cleanedCaption,
        hashtags: tags,
        category,
        audioTitle: trackTitle,
      });

      if (guestRes.error || !guestRes.video) {
        setErrorMsg(guestRes.error ?? 'Failed to upload video.');
        return;
      }
      onPublishVideo(guestRes.video);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not upload video. Please try another clip.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <section
      aria-label="Create and upload video"
      className="h-full w-full overflow-y-auto bg-black text-white pb-24 lg:pb-10"
    >
      <div className="max-w-3xl mx-auto px-4 pt-4">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div>
            <h1 className="text-lg font-display font-bold tracking-tight">
              Upload Video
            </h1>
            <p className="text-xs text-white/55">
              Posting as {activeCreator.displayName} ({activeCreator.handle})
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close upload studio"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {onGoLive && (
          <div className="mt-4 p-3.5 rounded-2xl bg-[#11131C] border border-[#FF0050]/35 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#FF0050] text-white flex items-center justify-center shrink-0">
                <Radio className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-display font-bold text-white truncate">
                  Broadcast Real-Time Live Video
                </div>
                <div className="text-xs text-white/60 truncate">
                  Stream from your camera with live chat and viewer counts
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoLive}
              className="h-10 px-4 rounded-xl bg-[#FF0050] hover:bg-[#e60047] text-white text-xs font-bold shrink-0 whitespace-nowrap transition-colors"
            >
              Go LIVE
            </button>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-start"
        >
          {/* Left: Live vertical preview + file picker */}
          <div className="md:col-span-5 space-y-3">
            <div className="relative aspect-[9/16] max-h-[380px] mx-auto rounded-2xl overflow-hidden bg-[#111318] border border-white/10">
              <video
                key={selectedVideoUrl}
                src={selectedVideoUrl}
                poster={selectedPosterUrl || undefined}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 to-transparent">
                <span className="text-xs font-medium text-white/85 truncate block">
                  {customFileName ? customFileName : 'Studio preview clip'}
                </span>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/*"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-11 rounded-xl bg-[#181B22] hover:bg-[#222630] border border-white/15 flex items-center justify-center gap-2 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54]"
            >
              <Upload className="w-4 h-4" />
              <span>Choose video from device</span>
            </button>

            <div className="pt-1">
              <span className="text-xs text-white/55 block mb-2">
                Or test with a sample reel
              </span>
              <div className="flex flex-wrap gap-1.5">
                {STUDIO_CLIP_PRESETS.map((preset) => {
                  const selected =
                    !customFileName && selectedVideoUrl === preset.videoUrl;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                        selected
                          ? 'bg-white text-black'
                          : 'bg-[#111318] text-white/75 border border-white/10 hover:text-white'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Metadata fields */}
          <div className="md:col-span-7 space-y-4">
            <div>
              <label
                htmlFor="upload-caption"
                className="block text-xs font-semibold text-white/70 mb-1.5"
              >
                Caption
              </label>
              <textarea
                id="upload-caption"
                rows={3}
                maxLength={220}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Describe what viewers are watching..."
                className="w-full p-3 rounded-xl bg-[#111318] border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#FF2E54] resize-none"
              />
              <div className="mt-1 text-right text-[11px] text-white/45 tabular-nums">
                {caption.length}/220
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-white/70 mb-2">
                Channel Category
              </span>
              <div className="flex flex-wrap gap-2">
                {UPLOAD_CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`min-h-[40px] px-3.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                        active
                          ? 'bg-[#FF2E54] text-white font-semibold'
                          : 'bg-[#111318] text-white/75 border border-white/10 hover:text-white'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="upload-hashtags"
                className="block text-xs font-semibold text-white/70 mb-1.5"
              >
                Hashtags
              </label>
              <input
                id="upload-hashtags"
                type="text"
                value={hashtagsRaw}
                onChange={(e) => setHashtagsRaw(e.target.value)}
                placeholder="e.g. photonics, kyoto, behindthescenes"
                className="w-full h-11 px-3.5 rounded-xl bg-[#111318] border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#FF2E54]"
              />
            </div>

            <div>
              <label
                htmlFor="upload-audio"
                className="block text-xs font-semibold text-white/70 mb-1.5"
              >
                Audio Track Title
              </label>
              <div className="relative">
                <Music2 className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="upload-audio"
                  type="text"
                  value={audioTitle}
                  onChange={(e) => setAudioTitle(e.target.value)}
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#111318] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF2E54]"
                />
              </div>
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="text-xs text-[#FF2E54] bg-[#FF2E54]/10 border border-[#FF2E54]/25 rounded-xl px-3.5 py-2.5"
              >
                {errorMsg}
              </p>
            )}

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={uploading}
                className="h-12 px-5 rounded-xl bg-[#181B22] hover:bg-[#222630] border border-white/10 text-sm font-medium text-white/85 transition-colors disabled:opacity-50"
              >
                Discard
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="flex-1 h-12 rounded-xl bg-[#FF2E54] hover:bg-[#e82449] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-lg shadow-[#FF2E54]/20"
              >
                {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {uploading ? 'Uploading video...' : 'Post to Feed'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
