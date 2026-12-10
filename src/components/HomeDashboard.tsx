import {
  ArrowRight,
  Bookmark,
  Gift,
  Heart,
  MessageCircle,
  Sparkles,
  Play,
  Plus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  FriendGroup,
  MemoryItem,
  NavTab,
  RecapDoc,
  SecretCollection,
} from '../types';
import { OnThisDayBanner } from './OnThisDayBanner';
import { SafePhoto } from './SafePhoto';

interface HomeDashboardProps {
  user: User;
  groups: FriendGroup[];
  activeGroup: FriendGroup;
  onSelectGroup: (groupId: string) => void;
  memories: MemoryItem[];
  onThisDayMemories: MemoryItem[];
  onThisDayLoading: boolean;
  secrets: SecretCollection[];
  recaps: RecapDoc[];
  favoriteIds: Set<string>;
  onOpenLightbox: (memory: MemoryItem) => void;
  onOpenUpload: (pastOnThisDay?: boolean) => void;
  onOpenWrapped: () => void;
  onNavigate: (tab: NavTab) => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export function HomeDashboard({
  user,
  groups,
  activeGroup,
  onSelectGroup,
  memories,
  onThisDayMemories,
  onThisDayLoading,
  secrets,
  recaps,
  favoriteIds,
  onOpenLightbox,
  onOpenUpload,
  onOpenWrapped,
  onNavigate,
  onRefresh,
  onToast,
}: HomeDashboardProps) {
  const firstName = (user.displayName || 'Friend').split(' ')[0];
  const recentMemories = memories.slice(0, 6);
  const latestRecap = recaps[0] ?? null;
  const upcomingSecret = secrets.find((s) => !s.isRevealed) ?? secrets[0] ?? null;

  return (
    <div className="space-y-14">
      {/* Welcome Row + Circle Switcher */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
            {activeGroup.privateDnsHost} · Private Circle
          </p>
          <h1 className="font-serif text-3xl md:text-4xl text-[#111114] dark:text-[#F5F3EE] tracking-tight">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-[#57534E] dark:text-[#A9A4B3]">
            {activeGroup.name} ·{' '}
            <span className="font-mono tabular-nums">{memories.length}</span> shared keepsakes ·{' '}
            <span className="font-mono tabular-nums">{activeGroup.memberCount}</span>{' '}
            {activeGroup.memberCount === 1 ? 'member' : 'members'}
          </p>
        </div>

        {groups.length > 1 && (
          <div className="flex items-center gap-1 p-1 bg-[#F1EDE4] dark:bg-[#1B1B23] rounded-xl overflow-x-auto max-w-full">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onSelectGroup(g.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  g.id === activeGroup.id
                    ? 'bg-white dark:bg-[#282834] text-[#111114] dark:text-[#F5F3EE] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-white'
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* DOMINANT FOCAL ANCHOR: Dedicated On This Day Banner */}
      <OnThisDayBanner
        user={user}
        groupId={activeGroup.id}
        groupName={activeGroup.name}
        memories={onThisDayMemories}
        loading={onThisDayLoading}
        onOpenLightbox={onOpenLightbox}
        onOpenPastUpload={() => onOpenUpload(true)}
        onRefresh={onRefresh}
        onToast={onToast}
      />

      {/* Editorial Pair: Our Year Together (Friendship Wrapped) + Monthly Recap / Secret Box */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-7 md:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
              <Sparkles className="w-4 h-4" />
              <span>Our Year Together · Friendship Wrapped</span>
            </div>
            <h2 className="font-serif text-2xl md:text-3xl text-[#111114] dark:text-[#F5F3EE]">
              Relive {activeGroup.name}&apos;s best chapters in motion
            </h2>
            <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] leading-relaxed max-w-xl">
              An emotional, chronological slideshow with your circle&apos;s most shared frames, funniest highlights, and editable AI storytelling — ending with &ldquo;Another year, another thousand memories.&rdquo;
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={onOpenWrapped}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Friendship Wrapped</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('recaps')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{latestRecap ? `Read "${latestRecap.title}"` : 'Explore Monthly Recaps'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#EFEAF7]/65 dark:bg-[#1E1A2B] border border-[#DFD8EC] dark:border-[#342D4B] rounded-2xl p-7 md:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono text-[#4C3E6B] dark:text-[#D5C9F0]">
              <Gift className="w-4 h-4" />
              <span>Secret Memories Vault</span>
            </div>
            {upcomingSecret ? (
              <>
                <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">{upcomingSecret.title}</h2>
                <p className="text-sm text-[#57534E] dark:text-[#B5AEC4] leading-relaxed">
                  Surprise {upcomingSecret.occasion} collection for{' '}
                  <span className="font-medium text-[#111114] dark:text-white">{upcomingSecret.recipientName}</span>{' '}
                  · Reveal scheduled for{' '}
                  <span className="font-mono tabular-nums">{upcomingSecret.revealDate}</span>.
                </p>
              </>
            ) : (
              <>
                <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">
                  Plan a secret birthday collection
                </h2>
                <p className="text-sm text-[#57534E] dark:text-[#B5AEC4] leading-relaxed">
                  Gather surprise photos and handwritten notes hidden from the recipient until their celebration day.
                </p>
              </>
            )}
          </div>
          <div>
            <button
              type="button"
              onClick={() => onNavigate('groups')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-white dark:bg-[#29233B] border border-[#D4CAE6] dark:border-[#41385D] text-[#111114] dark:text-[#F5F3EE] rounded-xl hover:bg-[#FAF8F4] dark:hover:bg-[#332C49] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{upcomingSecret ? 'Open Secret Collection' : 'Start a Secret Box'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Recent Shared Memories Bento/Masonry Grid */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4 border-b border-[#E5E0D5] dark:border-[#24242F] pb-4">
          <div>
            <h2 className="font-serif text-2xl md:text-3xl text-[#111114] dark:text-[#F5F3EE]">
              Recent Circle Keepsakes
            </h2>
            <p className="text-sm text-[#78716C] dark:text-[#8A8596] mt-1">
              Friends&apos; latest photos and throwbacks shared inside {activeGroup.name}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('memories')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111114] dark:text-[#F5F3EE] hover:text-[#6B5B8E] dark:hover:text-[#C5B8E6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Full Timeline</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {recentMemories.length === 0 ? (
          <div className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-12 text-center space-y-4">
            <h3 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Your scrapbook awaits its first frame</h3>
            <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] max-w-md mx-auto">
              Upload a photo or video to start building your circle&apos;s shared timeline and automatic monthly recaps.
            </p>
            <button
              type="button"
              onClick={() => onOpenUpload(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Upload First Memory</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {recentMemories.map((mem, idx) => (
              <article
                key={mem.id}
                onClick={() => onOpenLightbox(mem)}
                className={`group bg-white dark:bg-[#16161C] border border-[#E7E2D8] dark:border-[#272732] rounded-2xl overflow-hidden cursor-pointer transition-transform duration-200 hover:-translate-y-0.5 flex flex-col ${
                  idx === 0 ? 'md:col-span-2 lg:col-span-2' : ''
                }`}
              >
                <div
                  className={`relative overflow-hidden bg-[#ECE7DF] dark:bg-[#1E1E26] ${
                    idx === 0 ? 'aspect-[16/9]' : 'aspect-[4/3]'
                  }`}
                >
                  <SafePhoto
                    src={mem.mediaUrl}
                    alt={mem.title}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                  {favoriteIds.has(mem.id) && (
                    <div
                      aria-label="Saved in Favourites"
                      className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/55 text-white"
                    >
                      <Bookmark className="w-3.5 h-3.5 fill-current" />
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-[#78716C] dark:text-[#8A8596]">
                      <span className="font-mono tabular-nums">{mem.capturedDate}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{mem.location || mem.albumTitle || activeGroup.name}</span>
                    </div>
                    <h3 className="font-serif text-lg text-[#111114] dark:text-[#F5F3EE] group-hover:text-[#6B5B8E] dark:group-hover:text-[#C5B8E6] transition-colors">
                      {mem.title}
                    </h3>
                    {mem.caption && (
                      <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] line-clamp-2 leading-relaxed">
                        {mem.caption}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#F0ECE4] dark:border-[#24242F] text-xs text-[#78716C] dark:text-[#8A8596]">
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
        )}
      </section>
    </div>
  );
}
