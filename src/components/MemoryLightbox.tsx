import { useEffect, useState } from 'react';
import {
  X,
  Heart,
  Laugh,
  Sparkles,
  Flame,
  Wine,
  Bookmark,
  Download,
  Trash2,
  Pencil,
  Send,
  Check,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import { upscaleImageAsset, type UpscaleResult } from '../lib/imageCompression';
import type { User } from 'firebase/auth';
import type {
  Album,
  MemoryComment,
  MemoryItem,
  MemoryReaction,
  ReactionEmoji,
} from '../types';
import {
  addMemoryComment,
  deleteMemory,
  fetchMemoryComments,
  fetchMemoryReactions,
  toggleFavoriteMemory,
  toggleMemoryReaction,
  updateMemoryDetails,
} from '../lib/memoryService';
import { SafePhoto } from './SafePhoto';

interface MemoryLightboxProps {
  user: User;
  groupId: string;
  isGroupOwner: boolean;
  memory: MemoryItem;
  albums: Album[];
  isFavorite: boolean;
  onClose: () => void;
  onToggleFavoriteState: (memoryId: string, nextVal: boolean) => void;
  onUpdated: () => void;
  onDeleted: (memoryId: string) => void;
  onToast: (msg: string) => void;
}

const REACTION_OPTIONS: Array<{ id: ReactionEmoji; label: string; icon: typeof Heart }> = [
  { id: 'heart', label: 'Love', icon: Heart },
  { id: 'laugh', label: 'Laugh', icon: Laugh },
  { id: 'sparkle', label: 'Magic', icon: Sparkles },
  { id: 'nostalgia', label: 'Nostalgia', icon: Flame },
  { id: 'toast', label: 'Toast', icon: Wine },
];

export function MemoryLightbox({
  user,
  groupId,
  isGroupOwner,
  memory,
  albums,
  isFavorite,
  onClose,
  onToggleFavoriteState,
  onUpdated,
  onDeleted,
  onToast,
}: MemoryLightboxProps) {
  const [comments, setComments] = useState<MemoryComment[]>([]);
  const [reactions, setReactions] = useState<MemoryReaction[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(memory.title);
  const [editCaption, setEditCaption] = useState(memory.caption);
  const [editLocation, setEditLocation] = useState(memory.location);
  const [editAlbumId, setEditAlbumId] = useState(memory.albumId);
  const [editFriends, setEditFriends] = useState(memory.taggedFriends.join(', '));
  const [editTags, setEditTags] = useState(memory.tags.join(', '));
  const [savingEdit, setSavingEdit] = useState(false);
  const [rewritingAi, setRewritingAi] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [upscaling, setUpscaling] = useState(false);
  const [upscaleResult, setUpscaleResult] = useState<UpscaleResult | null>(null);
  const [showOriginalCompare, setShowOriginalCompare] = useState(false);

  const canModify = memory.authorId === user.uid || isGroupOwner;
  const myReaction = reactions.find((r) => r.userId === user.uid)?.emoji ?? null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchMemoryComments(groupId, memory.id),
      fetchMemoryReactions(groupId, memory.id),
    ])
      .then(([cmts, rxns]) => {
        if (!cancelled) {
          setComments(cmts);
          setReactions(rxns);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [groupId, memory.id]);

  async function handleReaction(emoji: ReactionEmoji) {
    try {
      await toggleMemoryReaction(user, groupId, memory.id, emoji);
      const next = await fetchMemoryReactions(groupId, memory.id);
      setReactions(next);
      onUpdated();
    } catch {
      onToast('Could not update reaction.');
    }
  }

  async function handleFavorite() {
    try {
      const nextVal = await toggleFavoriteMemory(user, memory, isFavorite);
      onToggleFavoriteState(memory.id, nextVal);
      onToast(nextVal ? 'Saved to your Favourites' : 'Removed from Favourites');
    } catch {
      onToast('Could not update favourites.');
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentInput.trim() || sendingComment) return;
    setSendingComment(true);
    try {
      const created = await addMemoryComment(user, groupId, memory.id, commentInput.trim(), false);
      setComments((prev) => [...prev, created]);
      setCommentInput('');
      onUpdated();
    } catch {
      onToast('Could not post comment.');
    } finally {
      setSendingComment(false);
    }
  }

  async function handleAiRewrite() {
    setRewritingAi(true);
    try {
      const resp = await fetch('/api/ai/caption', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: `${editTitle}. ${editCaption}`,
          location: editLocation,
          capturedDate: memory.capturedDate,
          friends: editFriends.split(',').map((f) => f.trim()).filter(Boolean),
          imageDataUrl: memory.mediaUrl.startsWith('data:image/') ? memory.mediaUrl : undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI rewrite failed');
      if (data.title) setEditTitle(String(data.title));
      if (data.caption) setEditCaption(String(data.caption));
      if (Array.isArray(data.tags)) setEditTags(data.tags.join(', '));
      onToast('AI suggested a fresh caption — review and save');
    } catch {
      onToast('AI caption service unavailable right now.');
    } finally {
      setRewritingAi(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setSavingEdit(true);
    try {
      const alb = albums.find((a) => a.id === editAlbumId);
      await updateMemoryDetails(groupId, memory.id, {
        title: editTitle,
        caption: editCaption,
        location: editLocation,
        albumId: alb?.id || '',
        albumTitle: alb?.title || '',
        tags: editTags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean),
        taggedFriends: editFriends.split(',').map((f) => f.trim()).filter(Boolean),
        aiCaptionGenerated: memory.aiCaptionGenerated,
      });
      setEditing(false);
      onUpdated();
      onToast('Memory details updated');
    } catch {
      onToast('Could not save changes.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteMemory(groupId, memory.id);
      onDeleted(memory.id);
      onToast('Memory permanently deleted');
      onClose();
    } catch {
      onToast('Could not delete memory.');
      setDeleting(false);
    }
  }

  async function handleUpscale(factor: 2 | 4) {
    if (upscaling) return;
    setUpscaling(true);
    try {
      const res = await upscaleImageAsset(memory.mediaUrl, factor);
      setUpscaleResult(res);
      setShowOriginalCompare(false);
      onToast(
        `Upscaled ${factor}× (${res.originalWidth}×${res.originalHeight} → ${res.upscaledWidth}×${res.upscaledHeight})`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not upscale image.');
    } finally {
      setUpscaling(false);
    }
  }

  function handleDownload(useUpscaled = false) {
    const a = document.createElement('a');
    a.href = useUpscaled && upscaleResult ? upscaleResult.dataUrl : memory.mediaUrl;
    const suffix = useUpscaled && upscaleResult ? `-${upscaleResult.scaleFactor}x-upscaled` : '';
    a.download = `${memory.capturedDate}-${memory.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}${suffix}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  const displayedPhotoUrl =
    upscaleResult && !showOriginalCompare ? upscaleResult.dataUrl : memory.mediaUrl;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={memory.title}
      onClick={onClose}
    >
      <div
        className="bg-[#FAF8F4] dark:bg-[#121218] rounded-2xl overflow-hidden max-w-6xl w-full max-h-[90vh] grid grid-cols-1 lg:grid-cols-12 border border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: High-Res Media Frame */}
        <div className="lg:col-span-7 bg-[#0E0E11] relative flex items-center justify-center min-h-[280px] max-h-[50vh] lg:max-h-[90vh]">
          <SafePhoto
            src={displayedPhotoUrl}
            alt={memory.title}
            className="w-full h-full object-contain max-h-[50vh] lg:max-h-[90vh]"
          />
          {upscaleResult && (
            <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 bg-black/75 backdrop-blur-xs text-white px-4 py-2.5 rounded-xl text-xs">
              <span className="font-mono tabular-nums text-[#D8CEF0]">
                {showOriginalCompare
                  ? `Original · ${upscaleResult.originalWidth}×${upscaleResult.originalHeight}`
                  : `${upscaleResult.scaleFactor}× Upscaled · ${upscaleResult.upscaledWidth}×${upscaleResult.upscaledHeight}`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOriginalCompare((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                >
                  {showOriginalCompare ? 'Show Upscaled' : 'Compare Original'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#EFEAF7] text-[#111114] font-medium hover:bg-white cursor-pointer"
                >
                  Download {upscaleResult.scaleFactor}× Print
                </button>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lightbox"
            className="lg:hidden absolute top-4 right-4 p-2 rounded-lg bg-black/65 text-white hover:bg-black cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Right: Editorial Details, Reactions & Comments */}
        <div className="lg:col-span-5 flex flex-col max-h-[45vh] lg:max-h-[90vh] bg-[#FAF8F4] dark:bg-[#121218]">
          {/* Header */}
          <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#24242F] flex items-center justify-between gap-3 bg-white dark:bg-[#16161C]">
            <div className="min-w-0">
              <p className="text-xs font-mono tabular-nums text-[#6B5B8E] dark:text-[#C5B8E6] truncate">
                {memory.capturedDate} {memory.location ? `· ${memory.location}` : ''}
              </p>
              <p className="text-xs text-[#78716C] dark:text-[#8A8596] truncate">
                Shared by {memory.authorName}
                {memory.albumTitle ? ` · ${memory.albumTitle}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleFavorite}
                aria-label={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
                className={`p-2 rounded-lg transition-colors cursor-pointer ${
                  isFavorite
                    ? 'text-[#6B5B8E] dark:text-[#D5C9F0] bg-[#EFEAF7] dark:bg-[#2A233D]'
                    : 'text-[#57534E] dark:text-[#A9A4B3] hover:bg-[#F3EFE7] dark:hover:bg-[#22222C]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => handleDownload(false)}
                aria-label="Download memory"
                className="p-2 rounded-lg text-[#57534E] dark:text-[#A9A4B3] hover:bg-[#F3EFE7] dark:hover:bg-[#22222C] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
              {canModify && (
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  aria-label="Edit memory details"
                  className="p-2 rounded-lg text-[#57534E] dark:text-[#A9A4B3] hover:bg-[#F3EFE7] dark:hover:bg-[#22222C] transition-colors cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close viewer"
                className="hidden lg:inline-flex p-2 rounded-lg text-[#57534E] dark:text-[#A9A4B3] hover:bg-[#F3EFE7] dark:hover:bg-[#22222C] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {editing ? (
              <form onSubmit={handleSaveEdit} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#57534E] dark:text-[#A9A4B3]">Edit Keepsake</span>
                  <button
                    type="button"
                    onClick={handleAiRewrite}
                    disabled={rewritingAi}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B5B8E] dark:text-[#C5B8E6] hover:underline cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{rewritingAi ? 'Drafting...' : 'AI Rewrite'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={120}
                  className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE]"
                />
                <textarea
                  rows={3}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  maxLength={1000}
                  className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE]"
                />
                <input
                  type="text"
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  maxLength={120}
                  placeholder="Location"
                  className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE]"
                />
                <select
                  value={editAlbumId}
                  onChange={(e) => setEditAlbumId(e.target.value)}
                  className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE]"
                >
                  <option value="">No album</option>
                  {albums.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editFriends}
                  onChange={(e) => setEditFriends(e.target.value)}
                  placeholder="Tagged friends (comma separated)"
                  className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE]"
                />
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="Keywords (comma separated)"
                  className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE]"
                />
                <div className="flex items-center justify-between pt-1">
                  {confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDelete}
                        disabled={deleting}
                        className="px-3 py-1.5 text-xs font-medium bg-[#9F1239] text-white rounded-lg cursor-pointer"
                      >
                        {deleting ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="text-xs text-[#57534E] dark:text-[#A9A4B3] cursor-pointer"
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1 text-xs text-[#9F1239] dark:text-[#FDA4AF] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Memory</span>
                    </button>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="px-3 py-1.5 text-xs text-[#57534E] dark:text-[#A9A4B3] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savingEdit ? 'Saving...' : 'Save'}</span>
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE] leading-snug">{memory.title}</h2>
                {memory.caption && (
                  <p className="text-sm text-[#3F3D3A] dark:text-[#CFCBD6] leading-relaxed">{memory.caption}</p>
                )}
                {(memory.taggedFriends.length > 0 || memory.tags.length > 0) && (
                  <div className="text-xs text-[#78716C] dark:text-[#8A8596] space-y-1 pt-1">
                    {memory.taggedFriends.length > 0 && (
                      <p>With {memory.taggedFriends.join(' · ')}</p>
                    )}
                    {memory.tags.length > 0 && (
                      <p className="font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">{memory.tags.join(' / ')}</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Image Upscale Studio */}
            <div className="pt-4 border-t border-[#E5E0D5] dark:border-[#24242F] flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 text-xs text-[#57534E] dark:text-[#A9A4B3]">
                <ZoomIn className="w-3.5 h-3.5 text-[#6B5B8E] dark:text-[#C5B8E6]" />
                <span>Print Upscale &amp; Clarity</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={upscaling}
                  onClick={() => handleUpscale(2)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                    upscaleResult?.scaleFactor === 2
                      ? 'bg-[#EFEAF7] dark:bg-[#2A233D] border-[#C9BFE0] dark:border-[#4A3F6B] text-[#4C3E6B] dark:text-[#E1D8F7] font-medium'
                      : 'bg-white dark:bg-[#1B1B23] border-[#DDD7CB] dark:border-[#2C2C38] text-[#111114] dark:text-[#F5F3EE] hover:bg-[#F3EFE7] dark:hover:bg-[#252530]'
                  }`}
                >
                  {upscaling ? 'Upscaling...' : 'Upscale 2×'}
                </button>
                <button
                  type="button"
                  disabled={upscaling}
                  onClick={() => handleUpscale(4)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                    upscaleResult?.scaleFactor === 4
                      ? 'bg-[#EFEAF7] dark:bg-[#2A233D] border-[#C9BFE0] dark:border-[#4A3F6B] text-[#4C3E6B] dark:text-[#E1D8F7] font-medium'
                      : 'bg-white dark:bg-[#1B1B23] border-[#DDD7CB] dark:border-[#2C2C38] text-[#111114] dark:text-[#F5F3EE] hover:bg-[#F3EFE7] dark:hover:bg-[#252530]'
                  }`}
                >
                  {upscaling ? 'Upscaling...' : 'Upscale 4×'}
                </button>
              </div>
            </div>

            {/* Reaction Bar */}
            <div className="pt-4 border-t border-[#E5E0D5] dark:border-[#24242F] space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[#78716C] dark:text-[#8A8596]">
                <span>React to this moment</span>
                <span className="font-mono tabular-nums">{reactions.length} reactions</span>
              </div>
              <div className="flex items-center gap-1.5 p-1 bg-[#F3EFE7] dark:bg-[#1C1C24] rounded-xl">
                {REACTION_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = myReaction === opt.id;
                  const count = reactions.filter((r) => r.emoji === opt.id).length;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleReaction(opt.id)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#2B2B38] text-[#111114] dark:text-[#F5F3EE] shadow-xs'
                          : 'text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-white'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#6B5B8E] dark:text-[#C5B8E6]' : ''}`} />
                      <span className="hidden sm:inline">{opt.label}</span>
                      {count > 0 && <span className="font-mono tabular-nums text-[11px]">{count}</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Comments & Reminiscing Thread */}
            <div className="pt-4 border-t border-[#E5E0D5] dark:border-[#24242F] space-y-3">
              <p className="text-xs font-mono text-[#78716C] dark:text-[#8A8596]">
                Notes &amp; Comments ({comments.length})
              </p>
              {comments.length === 0 ? (
                <p className="text-sm text-[#78716C] dark:text-[#8A8596]">
                  No notes yet. Leave the first memory note for your circle.
                </p>
              ) : (
                <div className="space-y-3">
                  {comments.map((c) => (
                    <div
                      key={c.id}
                      className="bg-white dark:bg-[#16161C] border border-[#EAE5DC] dark:border-[#272732] rounded-xl px-4 py-3 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#111114] dark:text-[#F5F3EE]">{c.authorName}</span>
                        {c.isReminisce && (
                          <span className="font-mono text-[11px] text-[#6B5B8E] dark:text-[#C5B8E6]">On This Day</span>
                        )}
                      </div>
                      <p className="text-sm text-[#3F3D3A] dark:text-[#CFCBD6] leading-relaxed">{c.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Comment Composer */}
          <form
            onSubmit={handleAddComment}
            className="p-4 border-t border-[#E5E0D5] dark:border-[#24242F] bg-white dark:bg-[#16161C] flex items-center gap-2"
          >
            <input
              type="text"
              maxLength={500}
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="Add a comment or memory note..."
              className="flex-1 bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#757082] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
            />
            <button
              type="submit"
              disabled={sendingComment || !commentInput.trim()}
              aria-label="Post comment"
              className="p-2.5 bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
