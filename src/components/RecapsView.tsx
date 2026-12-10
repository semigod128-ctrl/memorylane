import { useMemo, useState } from 'react';
import { Sparkles, Play, Save, Shuffle, Check, LayoutGrid } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AiRecapResult, MemoryItem, RecapDoc, RecapPeriodType } from '../types';
import { saveRecapDoc } from '../lib/memoryService';
import { SafePhoto } from './SafePhoto';

interface RecapsViewProps {
  user: User;
  groupId: string;
  groupName: string;
  memories: MemoryItem[];
  recaps: RecapDoc[];
  onOpenWrapped: () => void;
  onOpenLightbox: (memory: MemoryItem) => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export function RecapsView({
  user,
  groupId,
  groupName,
  memories,
  recaps,
  onOpenWrapped,
  onOpenLightbox,
  onRefresh,
  onToast,
}: RecapsViewProps) {
  const [periodType, setPeriodType] = useState<RecapPeriodType>('monthly');
  const [generating, setGenerating] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftNarrative, setDraftNarrative] = useState('');
  const [draftQuote, setDraftQuote] = useState('');
  const [draftHighlightIds, setDraftHighlightIds] = useState<string[]>([]);
  const [editingRecapId, setEditingRecapId] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [collageLayout, setCollageLayout] = useState<'editorial' | 'grid' | 'strip'>('editorial');
  const [throwbackSeed, setThrowbackSeed] = useState(0);

  const analytics = useMemo(() => {
    const dayCounts = new Map<string, number>();
    let topMemory = memories[0] ?? null;
    for (const m of memories) {
      dayCounts.set(m.capturedDate, (dayCounts.get(m.capturedDate) || 0) + 1);
      if (
        topMemory &&
        m.reactionCount + m.commentCount > topMemory.reactionCount + topMemory.commentCount
      ) {
        topMemory = m;
      }
    }
    const mostActiveDay = Array.from(dayCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    const throwback =
      memories.length > 0 ? memories[throwbackSeed % memories.length] : null;
    return {
      mostActiveDay: mostActiveDay ? `${mostActiveDay[0]} (${mostActiveDay[1]} frames)` : '—',
      topMemory,
      throwback,
    };
  }, [memories, throwbackSeed]);

  const periodLabel = useMemo(() => {
    const now = new Date();
    if (periodType === 'weekly') return 'Weekly Highlights';
    if (periodType === 'monthly') {
      return `Your Month in Memories · ${now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`;
    }
    if (periodType === 'yearly') return `Year in Review · ${now.getFullYear()}`;
    return `Friendship Wrapped · ${now.getFullYear()}`;
  }, [periodType]);

  async function handleGenerateAiRecap() {
    if (memories.length === 0) {
      onToast('Upload at least one memory first.');
      return;
    }
    setGenerating(true);
    try {
      const resp = await fetch('/api/ai/recap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupName,
          periodType,
          periodLabel,
          memories,
        }),
      });
      const data = (await resp.json()) as AiRecapResult & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not generate AI recap');
      setEditingRecapId(undefined);
      setDraftTitle(data.title || periodLabel);
      setDraftSubtitle(data.subtitle || '');
      setDraftNarrative(data.narrative || '');
      setDraftQuote(data.topQuote || '');
      setDraftHighlightIds(
        Array.isArray(data.highlightMemoryIds) && data.highlightMemoryIds.length > 0
          ? data.highlightMemoryIds
          : memories.slice(0, 4).map((m) => m.id)
      );
      onToast('AI drafted your memory story — edit any text before saving');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI recap generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveRecap(e: React.FormEvent) {
    e.preventDefault();
    if (!draftTitle.trim() || !draftNarrative.trim()) return;
    setSaving(true);
    try {
      await saveRecapDoc(user, groupId, {
        id: editingRecapId,
        periodType,
        periodLabel,
        title: draftTitle.trim(),
        subtitle: draftSubtitle.trim(),
        narrative: draftNarrative.trim(),
        highlightMemoryIds:
          draftHighlightIds.length > 0 ? draftHighlightIds : memories.slice(0, 4).map((m) => m.id),
        topQuote: draftQuote.trim(),
      });
      onToast(editingRecapId ? 'Recap changes saved' : 'Memory recap published to circle');
      onRefresh();
    } catch {
      onToast('Could not save recap.');
    } finally {
      setSaving(false);
    }
  }

  function loadRecapIntoEditor(r: RecapDoc) {
    setEditingRecapId(r.id);
    setPeriodType(r.periodType);
    setDraftTitle(r.title);
    setDraftSubtitle(r.subtitle);
    setDraftNarrative(r.narrative);
    setDraftQuote(r.topQuote);
    setDraftHighlightIds(r.highlightMemoryIds);
  }

  const collageMemories = useMemo(() => {
    const picked = memories.filter((m) => draftHighlightIds.includes(m.id));
    return (picked.length > 0 ? picked : memories).slice(0, 4);
  }, [memories, draftHighlightIds]);

  return (
    <div className="space-y-12">
      {/* Header + Our Year Together Spotlight */}
      <section className="rounded-2xl bg-[#111114] dark:bg-[#14141B] dark:border dark:border-[#272732] text-white p-8 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <p className="text-xs font-mono text-[#D8CEF0]">
            Automatic Recaps &amp; Friendship Wrapped · {groupName}
          </p>
          <h1 className="font-serif text-3xl md:text-5xl leading-[1.1] text-white">
            Our Year Together
          </h1>
          <p className="text-sm md:text-base text-white/75 leading-relaxed max-w-xl">
            Experience your circle&apos;s funniest moments, adventures, most active sharing days, and chronological slideshow in a full-screen interactive story.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenWrapped}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#FAF8F4] text-[#111114] rounded-xl hover:bg-[#EFEAF7] transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Launch Friendship Wrapped</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-left">
          <div className="bg-white/8 border border-white/10 rounded-xl p-4 space-y-1">
            <p className="text-xs text-white/60">Most Active Day</p>
            <p className="font-mono text-sm tabular-nums text-[#D8CEF0]">{analytics.mostActiveDay}</p>
          </div>
          <div className="bg-white/8 border border-white/10 rounded-xl p-4 space-y-1">
            <p className="text-xs text-white/60">Saved Stories</p>
            <p className="font-serif text-2xl tabular-nums text-white">{recaps.length}</p>
          </div>
          {analytics.throwback && (
            <div
              onClick={() => onOpenLightbox(analytics.throwback!)}
              className="col-span-2 bg-white/8 border border-white/10 rounded-xl p-3 flex items-center gap-3 cursor-pointer hover:bg-white/12 transition-colors"
            >
              <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0">
                <SafePhoto
                  src={analytics.throwback.mediaUrl}
                  alt={analytics.throwback.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-mono text-[#D8CEF0]">Random Throwback</p>
                <p className="text-sm font-medium text-white truncate">{analytics.throwback.title}</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setThrowbackSeed((s) => s + 1);
                }}
                aria-label="Shuffle throwback"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* AI Story Studio & Editable Recap Composer */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 md:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#F1EDE4] dark:bg-[#1B1B23] rounded-xl">
              {(['weekly', 'monthly', 'yearly', 'wrapped'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriodType(p)}
                  className={`px-3 py-1.5 text-xs font-medium capitalize rounded-lg transition-colors cursor-pointer ${
                    periodType === p
                      ? 'bg-white dark:bg-[#16161C] text-[#111114] dark:text-[#F5F3EE] shadow-xs'
                      : 'text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-[#F5F3EE]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleGenerateAiRecap}
              disabled={generating}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#EFEAF7] dark:bg-[#2A233D] text-[#4C3E6B] dark:text-[#E1D8F7] rounded-xl hover:bg-[#E4DCF2] dark:hover:bg-[#352C4C] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{generating ? 'Drafting Story...' : 'AI Generate Story'}</span>
            </button>
          </div>

          <form onSubmit={handleSaveRecap} className="space-y-4">
            <p className="text-xs font-mono text-[#78716C] dark:text-[#8A8596]">{periodLabel} · Fully Editable</p>
            <input
              type="text"
              required
              maxLength={120}
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="Recap headline (e.g., Golden Evenings & Rainy Lanterns)"
              className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-base font-serif text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
            />
            <input
              type="text"
              maxLength={240}
              value={draftSubtitle}
              onChange={(e) => setDraftSubtitle(e.target.value)}
              placeholder="Short editorial subtitle..."
              className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
            />
            <textarea
              rows={5}
              required
              maxLength={3000}
              value={draftNarrative}
              onChange={(e) => setDraftNarrative(e.target.value)}
              placeholder="Click 'AI Generate Story' above or write your own monthly scrapbook narrative..."
              className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-3 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] leading-relaxed focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
            />
            <input
              type="text"
              maxLength={240}
              value={draftQuote}
              onChange={(e) => setDraftQuote(e.target.value)}
              placeholder="Pull-quote or circle inside joke..."
              className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2 text-sm italic font-serif text-[#4C3E6B] dark:text-[#E1D8F7] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
            />
            <div className="flex items-center justify-end gap-3 pt-1">
              {editingRecapId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingRecapId(undefined);
                    setDraftTitle('');
                    setDraftSubtitle('');
                    setDraftNarrative('');
                    setDraftQuote('');
                  }}
                  className="text-xs text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-[#F5F3EE] cursor-pointer"
                >
                  Start Fresh
                </button>
              )}
              <button
                type="submit"
                disabled={saving || !draftTitle.trim() || !draftNarrative.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                <span>{saving ? 'Saving...' : editingRecapId ? 'Update Recap' : 'Save Recap Card'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Live Photo Collage Preview */}
        <div className="lg:col-span-5 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
              <LayoutGrid className="w-4 h-4" />
              <span>Keepsake Collage</span>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F1EDE4] dark:bg-[#1B1B23] rounded-lg">
              {(['editorial', 'grid', 'strip'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCollageLayout(mode)}
                  className={`px-2.5 py-1 text-[11px] capitalize rounded-md cursor-pointer ${
                    collageLayout === mode
                      ? 'bg-white dark:bg-[#16161C] text-[#111114] dark:text-[#F5F3EE] font-medium'
                      : 'text-[#57534E] dark:text-[#A9A4B3]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#EAE5DC] dark:border-[#252530] rounded-xl p-4 space-y-3">
            <div
              className={
                collageLayout === 'editorial'
                  ? 'grid grid-cols-2 gap-2'
                  : collageLayout === 'grid'
                  ? 'grid grid-cols-2 gap-2'
                  : 'flex flex-col gap-2'
              }
            >
              {collageMemories.map((m, i) => (
                <div
                  key={m.id}
                  onClick={() => onOpenLightbox(m)}
                  className={`rounded-lg overflow-hidden bg-[#ECE7DF] dark:bg-[#1E1E26] cursor-pointer ${
                    collageLayout === 'editorial' && i === 0
                      ? 'col-span-2 aspect-[16/9]'
                      : collageLayout === 'strip'
                      ? 'aspect-[21/9]'
                      : 'aspect-square'
                  }`}
                >
                  <SafePhoto src={m.mediaUrl} alt={m.title} className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
            <div className="pt-2 space-y-1">
              <p className="font-serif text-lg text-[#111114] dark:text-[#F5F3EE]">
                {draftTitle || `${groupName} · ${periodLabel}`}
              </p>
              <p className="text-xs text-[#78716C] dark:text-[#8A8596] italic">
                {draftQuote || 'Another year, another thousand memories.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Saved Circle Recaps */}
      {recaps.length > 0 && (
        <section className="space-y-5">
          <div className="border-b border-[#E5E0D5] dark:border-[#272732] pb-3 flex items-baseline justify-between">
            <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">Saved Circle Recaps</h2>
            <span className="text-xs font-mono tabular-nums text-[#78716C] dark:text-[#8A8596]">{recaps.length} chapters</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {recaps.map((r) => (
              <article
                key={r.id}
                className="bg-white dark:bg-[#16161C] border border-[#E7E2D8] dark:border-[#272732] rounded-2xl p-6 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
                    {r.periodType} · {r.periodLabel}
                  </p>
                  <h3 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">{r.title}</h3>
                  {r.subtitle && <p className="text-xs text-[#78716C] dark:text-[#8A8596]">{r.subtitle}</p>}
                  <p className="text-sm text-[#3F3D3A] dark:text-[#D1CCD9] leading-relaxed line-clamp-4">{r.narrative}</p>
                  {r.topQuote && (
                    <p className="text-sm font-serif italic text-[#6B5B8E] dark:text-[#C5B8E6] pt-1">&ldquo;{r.topQuote}&rdquo;</p>
                  )}
                </div>
                <div className="pt-3 border-t border-[#F0ECE4] dark:border-[#24242F] flex justify-end">
                  <button
                    type="button"
                    onClick={() => loadRecapIntoEditor(r)}
                    className="text-xs font-medium text-[#111114] dark:text-[#F5F3EE] hover:text-[#6B5B8E] dark:hover:text-[#C5B8E6] cursor-pointer"
                  >
                    Edit Story →
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
