import { useState, useRef } from 'react';
import { X, Upload, Sparkles, Calendar, Image as ImageIcon, Film, ZoomIn } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Album, MemoryItem } from '../types';
import { compressImageFile, extractVideoPoster, upscaleImageAsset } from '../lib/imageCompression';
import { createMemory } from '../lib/memoryService';
import { EDITORIAL_PHOTOS, getTodayMonthDay } from '../lib/sampleMemories';

interface UploadMemoryModalProps {
  user: User;
  groupId: string;
  albums: Album[];
  defaultPastOnThisDay?: boolean;
  onClose: () => void;
  onCreated: (memory: MemoryItem) => void;
  onToast: (msg: string) => void;
}

const PRESET_PRINTS = [
  { label: 'Coastal Sunset', url: EDITORIAL_PHOTOS.coastalRoadtrip, ratio: 'landscape' as const },
  { label: 'Rooftop Dinner', url: EDITORIAL_PHOTOS.rooftopDinner, ratio: 'landscape' as const },
  { label: 'Kyoto Rain Walk', url: EDITORIAL_PHOTOS.kyotoWalk, ratio: 'portrait' as const },
  { label: 'Morning Coffee', url: EDITORIAL_PHOTOS.coffeeMorning, ratio: 'landscape' as const },
  { label: 'Alpine Campfire', url: EDITORIAL_PHOTOS.mountainCampfire, ratio: 'landscape' as const },
  { label: 'Film Prints', url: EDITORIAL_PHOTOS.polaroidCollage, ratio: 'portrait' as const },
];

export function UploadMemoryModal({
  user,
  groupId,
  albums,
  defaultPastOnThisDay = false,
  onClose,
  onCreated,
  onToast,
}: UploadMemoryModalProps) {
  const today = getTodayMonthDay();
  const initialDate = defaultPastOnThisDay
    ? `${today.year - 1}-${today.monthDay}`
    : today.isoDate;

  const [mediaUrl, setMediaUrl] = useState<string>(EDITORIAL_PHOTOS.coastalRoadtrip);
  const [mediaType, setMediaType] = useState<'photo' | 'video'>('photo');
  const [aspectRatio, setAspectRatio] = useState<'landscape' | 'portrait' | 'square'>('landscape');
  const [compressionNote, setCompressionNote] = useState<string>('');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [capturedDate, setCapturedDate] = useState(initialDate);
  const [albumId, setAlbumId] = useState(albums[0]?.id || '');
  const [tagsInput, setTagsInput] = useState('');
  const [friendsInput, setFriendsInput] = useState('');
  const [aiGenerated, setAiGenerated] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [upscalingPreview, setUpscalingPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      if (file.type.startsWith('video/')) {
        const poster = await extractVideoPoster(file);
        setMediaUrl(poster.dataUrl);
        setMediaType('video');
        setAspectRatio(poster.aspectRatio);
        setCompressionNote(
          `Video poster extracted · ${(poster.compressedBytes / 1024).toFixed(0)} KB optimized`
        );
      } else {
        const result = await compressImageFile(file);
        setMediaUrl(result.dataUrl);
        setMediaType('photo');
        setAspectRatio(result.aspectRatio);
        const origKb = Math.max(1, Math.round(result.originalBytes / 1024));
        const compKb = Math.max(1, Math.round(result.compressedBytes / 1024));
        setCompressionNote(`Optimized ${origKb} KB → ${compKb} KB (${result.width}×${result.height})`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process media file.');
    }
  }

  async function handleUpscaleBeforeUpload() {
    if (upscalingPreview || mediaType === 'video') return;
    setUpscalingPreview(true);
    setError(null);
    try {
      const upscaled = await upscaleImageAsset(mediaUrl, 2, 0.45);
      // Re-fit to safe Firestore document budget while preserving crisp detail
      const blob = await (await fetch(upscaled.dataUrl)).blob();
      const file = new File([blob], 'upscaled.jpg', { type: 'image/jpeg' });
      const optimized = await compressImageFile(file, 1280, 230000);
      setMediaUrl(optimized.dataUrl);
      setAspectRatio(optimized.aspectRatio);
      setCompressionNote(
        `Upscaled & enhanced 2× (${upscaled.originalWidth}×${upscaled.originalHeight} → ${optimized.width}×${optimized.height})`
      );
      onToast('Photo upscaled and sharpened for upload');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upscale photo.');
    } finally {
      setUpscalingPreview(false);
    }
  }

  async function handleGenerateAiCaption() {
    setGeneratingAi(true);
    setError(null);
    try {
      const resp = await fetch('/api/ai/caption', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: title || caption || 'Candid moment shared with close friends',
          location,
          capturedDate,
          friends: friendsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          imageDataUrl: mediaUrl.startsWith('data:image/') ? mediaUrl : undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI caption request failed.');
      if (data.title) setTitle(String(data.title).slice(0, 120));
      if (data.caption) setCaption(String(data.caption).slice(0, 1000));
      if (Array.isArray(data.tags)) setTagsInput(data.tags.join(', '));
      setAiGenerated(true);
      onToast('AI title & caption drafted — edit freely before saving');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach AI caption service.');
    } finally {
      setGeneratingAi(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Give this memory a short title.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const selectedAlbum = albums.find((a) => a.id === albumId);
      const created = await createMemory(user, groupId, {
        title: title.trim(),
        caption: caption.trim(),
        location: location.trim(),
        capturedDate,
        mediaUrl,
        mediaType,
        aspectRatio,
        albumId: selectedAlbum?.id || '',
        albumTitle: selectedAlbum?.title || '',
        tags: tagsInput
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        taggedFriends: friendsInput
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean),
        aiCaptionGenerated: aiGenerated,
      });
      onCreated(created);
      onToast('Memory added to your private circle');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save memory.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Add Memory"
    >
      <div className="bg-[#FAF8F4] dark:bg-[#121218] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl max-w-4xl w-full overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#24242F] flex items-center justify-between bg-white dark:bg-[#16161C]">
          <div>
            <h2 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Add a New Keepsake</h2>
            <p className="text-xs text-[#78716C] dark:text-[#8A8596]">
              Photos are automatically compressed for fast, private circle loading
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload modal"
            className="p-2 rounded-lg text-[#57534E] dark:text-[#A9A4B3] hover:bg-[#F3EFE7] dark:hover:bg-[#22222C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6">
          {/* Left: Media Preview & Picker */}
          <div className="lg:col-span-5 space-y-4">
            <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#ECE7DF] dark:bg-[#1E1E26] border border-[#E5E0D5] dark:border-[#272732]">
              <img
                src={mediaUrl}
                alt="Memory preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {mediaType === 'video' && (
                <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-black/70 text-white text-xs font-mono inline-flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5" />
                  <span>Video Frame</span>
                </div>
              )}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleFileSelect}
              className="hidden"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-medium bg-white dark:bg-[#1B1B23] border border-[#DDD7CB] dark:border-[#2C2C38] text-[#111114] dark:text-[#F5F3EE] rounded-xl hover:bg-[#F3EFE7] dark:hover:bg-[#252530] transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Photo / Video</span>
              </button>
              <button
                type="button"
                onClick={handleUpscaleBeforeUpload}
                disabled={upscalingPreview || mediaType === 'video'}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium bg-[#EFEAF7] dark:bg-[#2A233D] text-[#4C3E6B] dark:text-[#E1D8F7] rounded-xl hover:bg-[#E4DCF2] dark:hover:bg-[#362D4E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <ZoomIn className="w-4 h-4" />
                <span>{upscalingPreview ? 'Upscaling...' : 'Upscale 2×'}</span>
              </button>
            </div>

            {compressionNote && (
              <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">{compressionNote}</p>
            )}

            <div className="space-y-2">
              <p className="text-xs text-[#78716C] dark:text-[#8A8596] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Or select a 35mm print from studio roll</span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                {PRESET_PRINTS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setMediaUrl(p.url);
                      setMediaType('photo');
                      setAspectRatio(p.ratio);
                      setCompressionNote('');
                    }}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      mediaUrl === p.url ? 'border-[#6B5B8E] dark:border-[#C5B8E6]' : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={p.url}
                      alt={p.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Editorial Details & AI Assist */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <label className="text-xs font-medium text-[#57534E] dark:text-[#A9A4B3]">Memory Details</label>
              <button
                type="button"
                onClick={handleGenerateAiCaption}
                disabled={generatingAi}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#EFEAF7] dark:bg-[#2A233D] text-[#4C3E6B] dark:text-[#E1D8F7] rounded-lg hover:bg-[#E4DCF2] dark:hover:bg-[#362D4E] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{generatingAi ? 'Writing with AI...' : 'AI Draft Title & Caption'}</span>
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Give this moment a title (e.g., Sunset on Highway 1)"
                className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
              />

              <textarea
                rows={3}
                maxLength={1000}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write the story behind this frame (AI drafts are always editable)..."
                className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4] resize-none"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Date Taken</label>
                    <button
                      type="button"
                      onClick={() => setCapturedDate(`${today.year - 1}-${today.monthDay}`)}
                      className="text-[11px] font-mono text-[#6B5B8E] dark:text-[#C5B8E6] hover:underline cursor-pointer"
                    >
                      Set to 1 yr ago today
                    </button>
                  </div>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#78716C] dark:text-[#8A8596] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={capturedDate}
                      onChange={(e) => setCapturedDate(e.target.value)}
                      className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl pl-9 pr-3 py-2 text-sm font-mono tabular-nums text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Location (optional)</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Big Sur, Kyoto, Rooftop..."
                    className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Shared Album</label>
                  <select
                    value={albumId}
                    onChange={(e) => setAlbumId(e.target.value)}
                    className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
                  >
                    <option value="">Unfiled Timeline</option>
                    {albums.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Tag Friends (comma separated)</label>
                  <input
                    type="text"
                    value={friendsInput}
                    onChange={(e) => setFriendsInput(e.target.value)}
                    placeholder="Maya, Liam, Elena"
                    className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Keywords / Tags (comma separated)</label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="roadtrip, sunset, birthday"
                  className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-[#9F1239] dark:text-[#FDA4AF]" role="alert">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-sm font-medium text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving Keepsake...' : 'Save to Circle'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
