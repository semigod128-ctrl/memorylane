import { useEffect, useState } from 'react';
import {
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  MessageCircleHeart,
  Send,
  Share2,
  Check,
  Plus,
  Maximize2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { MemoryComment, MemoryItem } from '../types';
import {
  addMemoryComment,
  fetchMemoryComments,
  shareThrowbackToGroup,
} from '../lib/memoryService';
import { getTodayMonthDay } from '../lib/sampleMemories';
import { SafePhoto } from './SafePhoto';

interface OnThisDayBannerProps {
  user: User;
  groupId: string;
  groupName: string;
  memories: MemoryItem[];
  loading: boolean;
  onOpenLightbox: (memory: MemoryItem) => void;
  onOpenPastUpload: () => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export function OnThisDayBanner({
  user,
  groupId,
  groupName,
  memories,
  loading,
  onOpenLightbox,
  onOpenPastUpload,
  onRefresh,
  onToast,
}: OnThisDayBannerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [showReminisceBox, setShowReminisceBox] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [submittingNote, setSubmittingNote] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [sharedIds, setSharedIds] = useState<Record<string, boolean>>({});
  const [reminisceNotes, setReminisceNotes] = useState<MemoryComment[]>([]);

  const { readableDay, year: currentYear } = getTodayMonthDay();
  const safeIndex = memories.length > 0 ? Math.min(activeIndex, memories.length - 1) : 0;
  const activeMemory = memories[safeIndex] ?? null;

  useEffect(() => {
    setActiveIndex(0);
  }, [groupId]);

  useEffect(() => {
    if (!activeMemory) {
      setReminisceNotes([]);
      return;
    }
    let cancelled = false;
    fetchMemoryComments(groupId, activeMemory.id)
      .then((list) => {
        if (!cancelled) {
          setReminisceNotes(list.slice(-3));
        }
      })
      .catch(() => {
        if (!cancelled) setReminisceNotes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [groupId, activeMemory?.id]);

  async function handleShareToGroup() {
    if (!activeMemory || sharing) return;
    setSharing(true);
    try {
      const yearsAgo = Math.max(1, currentYear - activeMemory.year);
      await shareThrowbackToGroup(
        user,
        groupId,
        activeMemory,
        `Shared this On This Day throwback from ${yearsAgo} ${yearsAgo === 1 ? 'year' : 'years'} ago with ${groupName}.`
      );
      setSharedIds((prev) => ({ ...prev, [activeMemory.id]: true }));
      const updatedComments = await fetchMemoryComments(groupId, activeMemory.id);
      setReminisceNotes(updatedComments.slice(-3));
      onToast(`Throwback shared to ${groupName}`);
      onRefresh();
    } catch {
      onToast('Could not share throwback right now.');
    } finally {
      setSharing(false);
    }
  }

  async function handleAddReminisce(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMemory || !noteText.trim() || submittingNote) return;
    setSubmittingNote(true);
    try {
      const created = await addMemoryComment(user, groupId, activeMemory.id, noteText.trim(), true);
      setReminisceNotes((prev) => [...prev.slice(-2), created]);
      setNoteText('');
      onToast('Reminisce note added to memory');
      onRefresh();
    } catch {
      onToast('Could not save your note.');
    } finally {
      setSubmittingNote(false);
    }
  }

  if (loading) {
    return (
      <section
        aria-label="On This Day"
        className="w-full rounded-2xl bg-[#111114] text-white p-8 md:p-10 animate-pulse"
      >
        <div className="h-4 w-40 bg-white/15 rounded mb-4" />
        <div className="h-8 w-80 bg-white/15 rounded mb-3" />
        <div className="h-48 w-full bg-white/10 rounded-xl" />
      </section>
    );
  }

  if (!activeMemory) {
    return (
      <section
        aria-label="On This Day"
        className="w-full rounded-2xl bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] p-8 md:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6"
      >
        <div className="space-y-2 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
            <CalendarHeart className="w-4 h-4" />
            <span>On This Day · {readableDay}</span>
          </div>
          <h2 className="font-serif text-2xl md:text-3xl text-[#111114] dark:text-[#F5F3EE]">
            No past-year keepsakes for {readableDay} yet
          </h2>
          <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] leading-relaxed">
            Upload a photo taken on {readableDay} in an earlier year and MEMORYLANE will resurface it right here every anniversary so your circle can reminisce.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenPastUpload}
          className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add a Past {readableDay} Memory</span>
        </button>
      </section>
    );
  }

  const yearsAgo = Math.max(1, currentYear - activeMemory.year);
  const alreadyShared = activeMemory.isThrowbackShared || sharedIds[activeMemory.id];

  return (
    <section
      aria-label="On This Day"
      className="relative w-full rounded-2xl overflow-hidden bg-[#111114] dark:border dark:border-[#272732] text-white"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Editorial Photography Showcase */}
        <div className="lg:col-span-7 relative min-h-[320px] lg:min-h-[430px] overflow-hidden bg-[#1B1B20] group">
          <SafePhoto
            src={activeMemory.mediaUrl}
            alt={activeMemory.title}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/15" />

          {/* Top Bar Inside Photo */}
          <div className="absolute top-5 left-6 right-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-mono tracking-wide text-white/95">
              <CalendarHeart className="w-4 h-4 text-[#D8CEF0]" />
              <span>
                On This Day · {yearsAgo} {yearsAgo === 1 ? 'Year' : 'Years'} Ago · {readableDay}, {activeMemory.year}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onOpenLightbox(activeMemory)}
              aria-label="Inspect full memory"
              className="p-2 rounded-lg bg-black/45 hover:bg-black/70 text-white transition-colors cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          {/* Bottom Photo Overlay Info & Carousel Switcher */}
          <div className="absolute bottom-5 left-6 right-6 flex items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-white/80">
                {activeMemory.location || groupName} · Shared by {activeMemory.authorName}
              </p>
              <h2 className="font-serif text-2xl md:text-3xl text-white leading-tight">
                {activeMemory.title}
              </h2>
            </div>

            {memories.length > 1 && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono tabular-nums text-white/85 mr-1">
                  {safeIndex + 1} / {memories.length}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => (i - 1 + memories.length) % memories.length)}
                  aria-label="Previous On This Day memory"
                  className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => (i + 1) % memories.length)}
                  aria-label="Next On This Day memory"
                  className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Editorial Reminisce Panel */}
        <div className="lg:col-span-5 p-6 md:p-8 flex flex-col justify-between gap-6 bg-[#141418]">
          <div className="space-y-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#C8BFE0]">
              <span>Throwback Vault</span>
              <span className="tabular-nums">{activeMemory.capturedDate}</span>
            </div>

            <p className="text-sm md:text-[15px] text-white/85 leading-relaxed">
              &ldquo;{activeMemory.caption || 'A cherished moment captured with your circle.'}&rdquo;
            </p>

            {activeMemory.taggedFriends.length > 0 && (
              <p className="text-xs text-white/60">
                With {activeMemory.taggedFriends.join(' · ')}
              </p>
            )}

            {/* Quick Year Selector Tabs when multiple past years match */}
            {memories.length > 1 && (
              <div className="flex items-center gap-1.5 pt-1 overflow-x-auto">
                {memories.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      idx === safeIndex
                        ? 'bg-[#EFEAF7] text-[#111114] font-medium'
                        : 'bg-white/10 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {m.year}
                  </button>
                ))}
              </div>
            )}

            {/* Recent Reminisce Notes */}
            {reminisceNotes.length > 0 && (
              <div className="pt-4 border-t border-white/10 space-y-2.5">
                <p className="text-xs font-mono text-white/55">Recent reminiscences</p>
                {reminisceNotes.map((note) => (
                  <div key={note.id} className="text-xs text-white/80 leading-relaxed">
                    <span className="font-medium text-[#D8CEF0]">{note.authorName}: </span>
                    <span>{note.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Actions: Share to Group & Reminisce */}
          <div className="space-y-3 pt-4 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleShareToGroup}
                disabled={sharing}
                className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                  alreadyShared
                    ? 'bg-[#6B5B8E] text-white hover:bg-[#5D4E7E]'
                    : 'bg-[#FAF8F4] text-[#111114] hover:bg-[#ECE7DF]'
                }`}
              >
                {alreadyShared ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                <span>{sharing ? 'Sharing...' : alreadyShared ? 'Shared to Circle' : 'Share to Group'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowReminisceBox((v) => !v)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-white/10 text-white rounded-xl hover:bg-white/15 transition-colors whitespace-nowrap cursor-pointer"
              >
                <MessageCircleHeart className="w-4 h-4 text-[#D8CEF0]" />
                <span>Reminisce</span>
              </button>
            </div>

            {showReminisceBox && (
              <form onSubmit={handleAddReminisce} className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  maxLength={500}
                  placeholder={`Drop a throwback note for ${groupName}...`}
                  className="flex-1 bg-white/10 border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#D8CEF0]"
                />
                <button
                  type="submit"
                  disabled={submittingNote || !noteText.trim()}
                  aria-label="Send reminisce note"
                  className="p-2.5 bg-[#EFEAF7] text-[#111114] rounded-xl hover:bg-white transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
