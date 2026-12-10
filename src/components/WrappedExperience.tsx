import { useEffect, useMemo, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Sparkles,
  Check,
  Save,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { User } from 'firebase/auth';
import type { AiRecapResult, MemoryItem } from '../types';
import { saveRecapDoc } from '../lib/memoryService';
import { SafePhoto } from './SafePhoto';

interface WrappedExperienceProps {
  user: User;
  groupId: string;
  groupName: string;
  memories: MemoryItem[];
  onClose: () => void;
  onSavedRecap: () => void;
  onToast: (msg: string) => void;
}

const TOTAL_SLIDES = 6;

export function WrappedExperience({
  user,
  groupId,
  groupName,
  memories,
  onClose,
  onSavedRecap,
  onToast,
}: WrappedExperienceProps) {
  const [slide, setSlide] = useState(0);
  const [slideshowIndex, setSlideshowIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [aiResult, setAiResult] = useState<AiRecapResult | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [editableQuote, setEditableQuote] = useState('');
  const [editableNarrative, setEditableNarrative] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const currentYear = new Date().getFullYear();

  const stats = useMemo(() => {
    const sortedChrono = [...memories].sort((a, b) => a.capturedDate.localeCompare(b.capturedDate));
    const mostShared = [...memories]
      .sort((a, b) => b.reactionCount + b.commentCount - (a.reactionCount + a.commentCount))
      .slice(0, 3);

    const dayCounts = new Map<string, number>();
    const authorCounts = new Map<string, number>();
    const locationCounts = new Map<string, number>();
    let totalReactions = 0;
    let totalComments = 0;

    for (const m of memories) {
      totalReactions += m.reactionCount;
      totalComments += m.commentCount;
      dayCounts.set(m.capturedDate, (dayCounts.get(m.capturedDate) || 0) + 1);
      authorCounts.set(m.authorName, (authorCounts.get(m.authorName) || 0) + 1);
      if (m.location) locationCounts.set(m.location, (locationCounts.get(m.location) || 0) + 1);
    }

    const busiestDay =
      Array.from(dayCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || `${currentYear}-09-22`;
    const topContributor =
      Array.from(authorCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      user.displayName ||
      'Your Circle';
    const topLocation =
      Array.from(locationCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Everywhere Together';

    return {
      sortedChrono,
      mostShared,
      busiestDay,
      topContributor,
      topLocation,
      totalReactions,
      totalComments,
      locationsCount: locationCounts.size,
    };
  }, [memories, currentYear, user.displayName]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
      if (e.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (slide !== 4 || !isPlaying || stats.sortedChrono.length <= 1) return;
    const timer = setInterval(() => {
      setSlideshowIndex((i) => (i + 1) % stats.sortedChrono.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [slide, isPlaying, stats.sortedChrono.length]);

  async function handleGenerateAiStory() {
    if (memories.length === 0) return;
    setLoadingAi(true);
    try {
      const resp = await fetch('/api/ai/recap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupName,
          periodType: 'wrapped',
          periodLabel: `Our Year Together ${currentYear}`,
          memories,
        }),
      });
      const data = (await resp.json()) as AiRecapResult & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not craft Wrapped story');
      setAiResult(data);
      setEditableQuote(data.topQuote || '');
      setEditableNarrative(data.narrative || '');
      onToast('Friendship Wrapped narrative crafted — edit any line you like');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI service unavailable.');
    } finally {
      setLoadingAi(false);
    }
  }

  async function handleSaveWrapped() {
    setSaving(true);
    try {
      await saveRecapDoc(user, groupId, {
        periodType: 'wrapped',
        periodLabel: `Our Year Together · ${currentYear}`,
        title: aiResult?.title || `Our Year Together: ${groupName}`,
        subtitle: aiResult?.subtitle || `${memories.length} memories across ${stats.locationsCount || 1} unforgettable places`,
        narrative:
          editableNarrative.trim() ||
          `From ${stats.topLocation} to late-night dinners, ${groupName} captured ${memories.length} keepsakes worth revisiting for years to come.`,
        highlightMemoryIds: stats.mostShared.map((m) => m.id),
        topQuote: editableQuote.trim() || 'Another year, another thousand memories.',
      });
      setSaved(true);
      onSavedRecap();
      onToast('Friendship Wrapped saved to your circle recaps');
    } catch {
      onToast('Could not save Friendship Wrapped.');
    } finally {
      setSaving(false);
    }
  }

  const slideshowMemory = stats.sortedChrono[slideshowIndex % Math.max(1, stats.sortedChrono.length)];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D0D11] text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Our Year Together — Friendship Wrapped"
    >
      {/* Top Progress Bars + Close */}
      <div className="w-full max-w-5xl mx-auto px-6 pt-6 pb-4 space-y-4">
        <div className="grid grid-cols-6 gap-2">
          {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSlide(idx)}
              aria-label={`Go to slide ${idx + 1}`}
              className="h-1.5 rounded-full overflow-hidden bg-white/15 cursor-pointer"
            >
              <div
                className={`h-full transition-all duration-300 ${
                  idx <= slide ? 'bg-[#D8CEF0] w-full' : 'w-0'
                }`}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between text-xs font-mono text-white/70">
          <span>
            OUR YEAR TOGETHER · {groupName} · {currentYear}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Friendship Wrapped"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Main Slide Canvas */}
      <div className="flex-1 w-full max-w-5xl mx-auto px-6 py-4 flex items-center justify-center overflow-y-auto">
        <AnimatePresence mode="wait">
          {slide === 0 && (
            <motion.div
              key="slide-0"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.35 }}
              className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            >
              <div className="lg:col-span-6 space-y-6">
                <p className="text-xs font-mono tracking-wider text-[#D8CEF0]">
                  Friendship Wrapped · Annual Keepsake
                </p>
                <h1 className="font-serif text-4xl md:text-6xl leading-[1.06] text-white">
                  Our Year Together
                </h1>
                <p className="text-base text-white/75 leading-relaxed">
                  Every late-night toast, spontaneous road trip, and quiet Sunday morning captured by{' '}
                  <span className="text-white font-medium">{groupName}</span> — woven into one living scrapbook.
                </p>
                <button
                  type="button"
                  onClick={() => setSlide(1)}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#FAF8F4] text-[#111114] rounded-xl hover:bg-[#EFEAF7] transition-colors cursor-pointer"
                >
                  <span>Begin the Story</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="lg:col-span-6 aspect-[4/3] rounded-2xl overflow-hidden bg-white/5 border border-white/10">
                <SafePhoto
                  src={stats.mostShared[0]?.mediaUrl || ''}
                  alt={stats.mostShared[0]?.title || groupName}
                  className="w-full h-full object-cover"
                />
              </div>
            </motion.div>
          )}

          {slide === 1 && (
            <motion.div
              key="slide-1"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.35 }}
              className="w-full space-y-10"
            >
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-mono text-[#D8CEF0]">Chapter 01 · By the Numbers</p>
                <h2 className="font-serif text-3xl md:text-5xl text-white">
                  The rhythm of your friendship
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white/6 border border-white/10 rounded-2xl p-6 space-y-2">
                  <p className="text-xs text-white/60">Memories Kept</p>
                  <p className="font-serif text-4xl tabular-nums text-white">{memories.length}</p>
                  <p className="text-xs text-white/50">Shared privately</p>
                </div>
                <div className="bg-white/6 border border-white/10 rounded-2xl p-6 space-y-2">
                  <p className="text-xs text-white/60">Most Active Day</p>
                  <p className="font-mono text-2xl tabular-nums text-[#D8CEF0]">{stats.busiestDay}</p>
                  <p className="text-xs text-white/50">Peak sharing date</p>
                </div>
                <div className="bg-white/6 border border-white/10 rounded-2xl p-6 space-y-2">
                  <p className="text-xs text-white/60">Reactions &amp; Notes</p>
                  <p className="font-serif text-4xl tabular-nums text-white">
                    {stats.totalReactions + stats.totalComments}
                  </p>
                  <p className="text-xs text-white/50">Shared laughs &amp; love</p>
                </div>
                <div className="bg-white/6 border border-white/10 rounded-2xl p-6 space-y-2">
                  <p className="text-xs text-white/60">Top Storyteller</p>
                  <p className="font-serif text-2xl text-white truncate">{stats.topContributor}</p>
                  <p className="text-xs text-white/50">Most frames contributed</p>
                </div>
              </div>
            </motion.div>
          )}

          {slide === 2 && (
            <motion.div
              key="slide-2"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.35 }}
              className="w-full space-y-8"
            >
              <div className="space-y-2">
                <p className="text-xs font-mono text-[#D8CEF0]">Chapter 02 · Most Shared &amp; Loved</p>
                <h2 className="font-serif text-3xl md:text-4xl text-white">
                  The frames everyone came back to
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {stats.mostShared.map((m, idx) => (
                  <div
                    key={m.id}
                    className="bg-white/6 border border-white/10 rounded-2xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[4/3] overflow-hidden">
                      <SafePhoto src={m.mediaUrl} alt={m.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-5 space-y-1.5">
                      <p className="text-xs font-mono text-[#D8CEF0]">
                        0{idx + 1}. {m.capturedDate}
                      </p>
                      <h3 className="font-serif text-xl text-white">{m.title}</h3>
                      <p className="text-xs text-white/70 line-clamp-2">{m.caption}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {slide === 3 && (
            <motion.div
              key="slide-3"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.35 }}
              className="w-full space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-mono text-[#D8CEF0]">
                    Chapter 03 · Friendship Wrapped Awards &amp; Story
                  </p>
                  <h2 className="font-serif text-3xl md:text-4xl text-white">
                    {aiResult?.title || `${groupName}'s Highlights`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateAiStory}
                  disabled={loadingAi}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#EFEAF7] text-[#111114] rounded-xl hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{loadingAi ? 'Crafting with AI...' : 'Generate AI Wrapped Story'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white/6 border border-white/10 rounded-2xl p-6 space-y-4">
                  <label className="text-xs font-mono text-white/60 block">
                    Editable Year-End Narrative
                  </label>
                  <textarea
                    rows={5}
                    value={
                      editableNarrative ||
                      `This year took ${groupName} from ${stats.topLocation} to quiet evenings that felt timeless. Across ${memories.length} shared frames, every toast and spontaneous detour became part of your shared archive.`
                    }
                    onChange={(e) => setEditableNarrative(e.target.value)}
                    className="w-full bg-black/35 border border-white/15 rounded-xl p-4 text-sm text-white/90 leading-relaxed focus:outline-none focus:border-[#D8CEF0]"
                  />
                  <input
                    type="text"
                    value={editableQuote}
                    onChange={(e) => setEditableQuote(e.target.value)}
                    placeholder="Add a favorite inside joke or quote of the year..."
                    className="w-full bg-black/35 border border-white/15 rounded-xl px-4 py-2.5 text-sm font-serif italic text-[#D8CEF0] focus:outline-none focus:border-[#D8CEF0]"
                  />
                </div>

                <div className="lg:col-span-5 space-y-3">
                  {(
                    aiResult?.superlatives || [
                      {
                        label: 'Chief Memory Keeper',
                        winner: stats.topContributor,
                        note: 'Always caught the candid frame right before everyone burst out laughing.',
                      },
                      {
                        label: 'Signature Destination',
                        winner: stats.topLocation,
                        note: 'The backdrop to your circle’s most revisited stories.',
                      },
                      {
                        label: 'Unforgettable Date',
                        winner: stats.busiestDay,
                        note: 'The single day your camera rolls refused to stop.',
                      },
                    ]
                  ).map((award, idx) => (
                    <div
                      key={idx}
                      className="bg-white/6 border border-white/10 rounded-2xl p-4 space-y-1"
                    >
                      <p className="text-xs font-mono text-[#D8CEF0]">{award.label}</p>
                      <p className="font-serif text-lg text-white">{award.winner}</p>
                      <p className="text-xs text-white/70">{award.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {slide === 4 && (
            <motion.div
              key="slide-4"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.35 }}
              className="w-full space-y-5"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-[#D8CEF0]">
                    Chapter 04 · Chronological Slideshow
                  </p>
                  <h2 className="font-serif text-2xl md:text-3xl text-white">
                    {slideshowMemory?.title || 'Moments in Sequence'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white/10 hover:bg-white/20 rounded-xl text-white cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
              </div>

              <div className="relative aspect-[16/9] max-h-[56vh] w-full rounded-2xl overflow-hidden bg-black border border-white/10">
                {slideshowMemory && (
                  <motion.div
                    key={slideshowMemory.id}
                    initial={{ opacity: 0, scale: 1.04 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.8 }}
                    className="w-full h-full"
                  >
                    <SafePhoto
                      src={slideshowMemory.mediaUrl}
                      alt={slideshowMemory.title}
                      className="w-full h-full object-cover"
                    />
                  </motion.div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-6 flex items-end justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <p className="text-xs font-mono text-[#D8CEF0]">
                      {slideshowMemory?.capturedDate} · {slideshowMemory?.location || groupName}
                    </p>
                    <p className="text-sm text-white/90">{slideshowMemory?.caption}</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-white/75 shrink-0">
                    {(slideshowIndex % Math.max(1, stats.sortedChrono.length)) + 1} /{' '}
                    {Math.max(1, stats.sortedChrono.length)}
                  </span>
                </div>
              </div>
            </motion.div>
          )}

          {slide === 5 && (
            <motion.div
              key="slide-5"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="w-full max-w-2xl text-center space-y-8 py-8"
            >
              <p className="text-xs font-mono tracking-widest text-[#D8CEF0]">
                {groupName} · {currentYear}
              </p>
              <h2 className="font-serif text-4xl md:text-6xl leading-[1.12] text-white">
                Another year, another thousand memories.
              </h2>
              <p className="text-base text-white/70 leading-relaxed">
                Thank you for capturing the ordinary afternoons, the loud tables, and the quiet miles together. Your digital home is ready for the next chapter.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={handleSaveWrapped}
                  disabled={saving || saved}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#EFEAF7] text-[#111114] rounded-xl hover:bg-white transition-colors cursor-pointer disabled:opacity-70"
                >
                  {saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  <span>{saved ? 'Saved to Circle Recaps' : saving ? 'Saving...' : 'Save Keepsake Recap'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-3 text-sm font-medium bg-white/10 text-white rounded-xl hover:bg-white/20 transition-colors cursor-pointer"
                >
                  Return to Scrapbook
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Navigation Controls */}
      <div className="w-full max-w-5xl mx-auto px-6 py-5 border-t border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setSlide((s) => Math.max(0, s - 1))}
          disabled={slide === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm text-white/80 hover:text-white disabled:opacity-30 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>

        <span className="text-xs font-mono tabular-nums text-white/55">
          {slide + 1} / {TOTAL_SLIDES}
        </span>

        <button
          type="button"
          onClick={() => setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1))}
          disabled={slide === TOTAL_SLIDES - 1}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm text-white/80 hover:text-white disabled:opacity-30 cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
