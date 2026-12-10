import { useMemo, useState } from 'react';
import { Search, Heart, MessageCircle, Bookmark, Plus } from 'lucide-react';
import type { Album, MemoryItem } from '../types';
import { SafePhoto } from './SafePhoto';

interface MemoriesTimelineProps {
  groupName: string;
  memories: MemoryItem[];
  albums: Album[];
  favoriteIds: Set<string>;
  onOpenLightbox: (memory: MemoryItem) => void;
  onOpenUpload: () => void;
}

export function MemoriesTimeline({
  groupName,
  memories,
  albums,
  favoriteIds,
  onOpenLightbox,
  onOpenUpload,
}: MemoriesTimelineProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedAlbum, setSelectedAlbum] = useState<string>('all');
  const [selectedPerson, setSelectedPerson] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    memories.forEach((m) => set.add(m.year));
    return Array.from(set).sort((a, b) => b - a);
  }, [memories]);

  const availablePeople = useMemo(() => {
    const set = new Set<string>();
    memories.forEach((m) => {
      if (m.authorName) set.add(m.authorName);
      m.taggedFriends.forEach((f) => set.add(f));
    });
    return Array.from(set).sort();
  }, [memories]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return memories
      .filter((m) => {
        if (selectedYear !== 'all' && String(m.year) !== selectedYear) return false;
        if (selectedAlbum !== 'all' && m.albumId !== selectedAlbum) return false;
        if (
          selectedPerson !== 'all' &&
          m.authorName !== selectedPerson &&
          !m.taggedFriends.includes(selectedPerson)
        ) {
          return false;
        }
        if (favoritesOnly && !favoriteIds.has(m.id)) return false;
        if (!q) return true;
        const haystack = [
          m.title,
          m.caption,
          m.location,
          m.capturedDate,
          m.authorName,
          m.albumTitle,
          ...m.tags,
          ...m.taggedFriends,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => b.capturedDate.localeCompare(a.capturedDate));
  }, [memories, searchQuery, selectedYear, selectedAlbum, selectedPerson, favoritesOnly, favoriteIds]);

  const groupedByMonth = useMemo(() => {
    const map = new Map<string, { label: string; items: MemoryItem[] }>();
    for (const mem of filtered) {
      const [y, mo] = mem.capturedDate.split('-');
      const key = `${y}-${mo}`;
      if (!map.has(key)) {
        const dt = new Date(Number(y), Number(mo) - 1, 1);
        const label = dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        map.set(key, { label, items: [] });
      }
      map.get(key)!.items.push(mem);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div className="space-y-10">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">Chronological Archive · {groupName}</p>
          <h1 className="font-serif text-3xl md:text-4xl text-[#111114] dark:text-[#F5F3EE]">Smart Memories Timeline</h1>
        </div>
        <p className="text-sm font-mono tabular-nums text-[#78716C] dark:text-[#8A8596]">
          Showing {filtered.length} of {memories.length} keepsakes
        </p>
      </section>

      {/* Search & Filter Toolbar */}
      <section className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-4 md:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#78716C] dark:text-[#8A8596] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people, places, dates, or keywords..."
              className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#757082] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by album"
              value={selectedAlbum}
              onChange={(e) => setSelectedAlbum(e.target.value)}
              className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
            >
              <option value="all">All Albums</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by person"
              value={selectedPerson}
              onChange={(e) => setSelectedPerson(e.target.value)}
              className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#9E8EC4]"
            >
              <option value="all">Everyone</option>
              {availablePeople.map((person) => (
                <option key={person} value={person}>
                  {person}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => setFavoritesOnly((v) => !v)}
              className={`w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-medium rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                favoritesOnly
                  ? 'bg-[#EFEAF7] dark:bg-[#2A233D] border-[#C9BFE0] dark:border-[#4A3F6B] text-[#4C3E6B] dark:text-[#E1D8F7]'
                  : 'bg-[#FAF8F4] dark:bg-[#101015] border-[#DDD7CB] dark:border-[#2C2C38] text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-white'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${favoritesOnly ? 'fill-current' : ''}`} />
              <span>Favourites</span>
            </button>
          </div>
        </div>

        {/* Interactive Year Segmented Controls */}
        {availableYears.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
            <button
              type="button"
              onClick={() => setSelectedYear('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedYear === 'all'
                  ? 'bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114]'
                  : 'bg-[#F3EFE7] dark:bg-[#202029] text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-white'
              }`}
            >
              All Years
            </button>
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(String(yr))}
                className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedYear === String(yr)
                    ? 'bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114]'
                    : 'bg-[#F3EFE7] dark:bg-[#202029] text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-white'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Timeline Sections */}
      {groupedByMonth.length === 0 ? (
        <div className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-12 text-center space-y-4">
          <h2 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">No matching memories found</h2>
          <p className="text-sm text-[#57534E] dark:text-[#A9A4B3]">
            Try clearing a filter or upload a new photo to this circle.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedYear('all');
                setSelectedAlbum('all');
                setSelectedPerson('all');
                setFavoritesOnly(false);
              }}
              className="px-4 py-2 text-sm font-medium border border-[#DDD7CB] dark:border-[#323240] rounded-xl text-[#111114] dark:text-[#F5F3EE] hover:bg-[#F3EFE7] dark:hover:bg-[#22222C] cursor-pointer"
            >
              Reset Filters
            </button>
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Memory</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-12">
          {groupedByMonth.map(([key, section]) => (
            <section key={key} className="space-y-5">
              <div className="flex items-baseline justify-between border-b border-[#E5E0D5] dark:border-[#24242F] pb-3">
                <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">{section.label}</h2>
                <span className="text-xs font-mono tabular-nums text-[#78716C] dark:text-[#8A8596]">
                  {section.items.length} {section.items.length === 1 ? 'frame' : 'frames'}
                </span>
              </div>

              <div className="columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6">
                {section.items.map((mem) => (
                  <article
                    key={mem.id}
                    onClick={() => onOpenLightbox(mem)}
                    className="break-inside-avoid group bg-white dark:bg-[#16161C] border border-[#E7E2D8] dark:border-[#272732] rounded-2xl overflow-hidden cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div
                      className={`relative overflow-hidden bg-[#ECE7DF] dark:bg-[#1E1E26] ${
                        mem.aspectRatio === 'portrait'
                          ? 'aspect-[3/4]'
                          : mem.aspectRatio === 'square'
                          ? 'aspect-square'
                          : 'aspect-[4/3]'
                      }`}
                    >
                      <SafePhoto
                        src={mem.mediaUrl}
                        alt={mem.title}
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#78716C] dark:text-[#8A8596]">
                        <span className="font-mono tabular-nums">{mem.capturedDate}</span>
                        <span className="truncate max-w-[60%]">{mem.location || mem.albumTitle}</span>
                      </div>
                      <h3 className="font-serif text-lg text-[#111114] dark:text-[#F5F3EE] group-hover:text-[#6B5B8E] dark:group-hover:text-[#C5B8E6] transition-colors">
                        {mem.title}
                      </h3>
                      {mem.caption && (
                        <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] line-clamp-3 leading-relaxed">
                          {mem.caption}
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-2.5 border-t border-[#F2EFE8] dark:border-[#24242F] text-xs text-[#78716C] dark:text-[#8A8596]">
                        <span>{mem.authorName}</span>
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5" />
                            {mem.reactionCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="w-3.5 h-3.5" />
                            {mem.commentCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
