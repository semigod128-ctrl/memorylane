import { useState } from 'react';
import { LogOut, Bookmark, Check, Shield, Sun, Moon } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  FriendGroup,
  MemoryItem,
  UserFavorite,
  UserPrivateAccount,
  UserProfile,
} from '../types';
import { updateUserPrivatePrefs, updateUserProfile } from '../lib/memoryService';
import type { ThemeMode } from '../lib/useTheme';
import { SafePhoto } from './SafePhoto';

interface ProfileViewProps {
  user: User;
  profile: UserProfile | null;
  privateAccount: UserPrivateAccount | null;
  groups: FriendGroup[];
  memories: MemoryItem[];
  favorites: UserFavorite[];
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
  onOpenLightbox: (memory: MemoryItem) => void;
  onSelectGroup: (groupId: string) => void;
  onProfileUpdated: () => void;
  onSignOut: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function ProfileView({
  user,
  profile,
  privateAccount,
  groups,
  memories,
  favorites,
  theme,
  onSetTheme,
  onOpenLightbox,
  onSelectGroup,
  onProfileUpdated,
  onSignOut,
  onToast,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || user.displayName || '');
  const [handle, setHandle] = useState(profile?.handle || 'memorykeeper');
  const [bio, setBio] = useState(profile?.bio || '');
  const [dnsResolver, setDnsResolver] = useState(privateAccount?.privateDnsResolver || 'memorylane.internal');
  const [notifications, setNotifications] = useState(privateAccount?.notificationsEnabled ?? true);
  const [saving, setSaving] = useState(false);

  const myMemories = memories.filter((m) => m.authorId === user.uid);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await Promise.all([
        updateUserProfile(user.uid, {
          displayName,
          handle,
          bio,
          photoURL: profile?.photoURL || user.photoURL || '',
        }),
        updateUserPrivatePrefs(user.uid, {
          email: privateAccount?.email || user.email || '',
          privateDnsResolver: dnsResolver,
          notificationsEnabled: notifications,
        }),
      ]);
      onProfileUpdated();
      onToast('Profile & private preferences saved');
    } catch {
      onToast('Could not save profile changes.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-12">
      {/* Header Card */}
      <section className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#EFEAF7] dark:bg-[#2A233D] shrink-0 flex items-center justify-center font-serif text-2xl text-[#4C3E6B] dark:text-[#E1D8F7]">
            {profile?.photoURL || user.photoURL ? (
              <SafePhoto
                src={profile?.photoURL || user.photoURL || ''}
                alt={displayName || 'Profile avatar'}
                className="w-full h-full object-cover"
              />
            ) : (
              (displayName || 'M').slice(0, 1).toUpperCase()
            )}
          </div>
          <div className="space-y-1">
            <h1 className="font-serif text-2xl md:text-3xl text-[#111114] dark:text-[#F5F3EE]">
              {profile?.displayName || user.displayName || 'Memorykeeper'}
            </h1>
            <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
              @{profile?.handle || handle} · {groups.length} private{' '}
              {groups.length === 1 ? 'circle' : 'circles'} · {favorites.length} favourites
            </p>
            {profile?.bio && <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] max-w-xl">{profile.bio}</p>}
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#DDD7CB] dark:border-[#2C2C38] text-[#111114] dark:text-[#F5F3EE] rounded-xl hover:bg-[#FAF8F4] dark:hover:bg-[#1E1E27] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </section>

      {/* Profile Editor & Isolated Private Settings */}
      <form
        onSubmit={handleSaveProfile}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        <div className="lg:col-span-7 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 space-y-4">
          <h2 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Personal Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Display Name</label>
              <input
                type="text"
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Handle</label>
              <input
                type="text"
                maxLength={40}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm font-mono text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Scrapbook Bio</label>
            <textarea
              rows={2}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] resize-none focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
            />
          </div>

          {/* Appearance Theme Toggle */}
          <div className="pt-3 border-t border-[#EFEBE3] dark:border-[#24242F] flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#111114] dark:text-[#F5F3EE]">Appearance</p>
              <p className="text-xs text-[#78716C] dark:text-[#8A8596]">Switch between Warm Cream and Midnight Dark</p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-[#F1EDE4] dark:bg-[#1B1B23] rounded-xl">
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'bg-white text-[#111114] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-[#F5F3EE]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-[#16161C] text-[#F5F3EE] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-[#F5F3EE]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
              <Shield className="w-4 h-4" />
              <span>Private Account &amp; DNS</span>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Verified Email (Private Only)</label>
              <p className="text-sm font-mono text-[#111114] dark:text-[#F5F3EE] bg-[#FAF8F4] dark:bg-[#101015] border border-[#ECE7DF] dark:border-[#252530] rounded-xl px-3.5 py-2 truncate">
                {privateAccount?.email || user.email}
              </p>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Preferred Private DNS Suffix</label>
              <input
                type="text"
                maxLength={120}
                value={dnsResolver}
                onChange={(e) => setDnsResolver(e.target.value)}
                className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm font-mono text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A9A4B3] cursor-pointer">
              <input
                type="checkbox"
                checked={notifications}
                onChange={(e) => setNotifications(e.target.checked)}
                className="accent-[#6B5B8E]"
              />
              <span>Notify me for On This Day anniversaries</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>

      {/* Saved Favourites */}
      <section className="space-y-4">
        <div className="border-b border-[#E5E0D5] dark:border-[#272732] pb-3 flex items-center justify-between">
          <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE] inline-flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-[#6B5B8E] dark:text-[#C5B8E6]" />
            <span>Favourite Photos</span>
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#78716C] dark:text-[#8A8596]">{favorites.length} saved</span>
        </div>

        {favorites.length === 0 ? (
          <p className="text-sm text-[#78716C] dark:text-[#8A8596]">
            Open any memory in the lightbox and tap the bookmark icon to keep it in your personal favourites.
          </p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {favorites.map((fav) => (
              <div
                key={fav.memoryId}
                onClick={() => {
                  const found = memories.find((m) => m.id === fav.memoryId);
                  if (found) onOpenLightbox(found);
                }}
                className="bg-white dark:bg-[#16161C] border border-[#E7E2D8] dark:border-[#272732] rounded-xl overflow-hidden cursor-pointer group"
              >
                <div className="aspect-square overflow-hidden bg-[#ECE7DF] dark:bg-[#1E1E26]">
                  <SafePhoto
                    src={fav.mediaUrl}
                    alt={fav.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-3">
                  <p className="text-xs font-mono tabular-nums text-[#78716C] dark:text-[#8A8596]">{fav.capturedDate}</p>
                  <p className="font-serif text-sm text-[#111114] dark:text-[#F5F3EE] truncate">{fav.title}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Personal Uploads Timeline */}
      <section className="space-y-4">
        <div className="border-b border-[#E5E0D5] dark:border-[#272732] pb-3 flex items-baseline justify-between">
          <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">Your Shared Frames</h2>
          <span className="text-xs font-mono tabular-nums text-[#78716C] dark:text-[#8A8596]">{myMemories.length} uploads</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {myMemories.map((m) => (
            <div
              key={m.id}
              onClick={() => onOpenLightbox(m)}
              className="bg-white dark:bg-[#16161C] border border-[#E7E2D8] dark:border-[#272732] rounded-2xl overflow-hidden cursor-pointer group"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#ECE7DF] dark:bg-[#1E1E26]">
                <SafePhoto
                  src={m.mediaUrl}
                  alt={m.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
              <div className="p-4">
                <p className="text-xs font-mono tabular-nums text-[#78716C] dark:text-[#8A8596]">{m.capturedDate}</p>
                <p className="font-serif text-base text-[#111114] dark:text-[#F5F3EE] truncate">{m.title}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Circles Shortcut */}
      <section className="space-y-3">
        <h2 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Your Private Circles</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onSelectGroup(g.id)}
              className="text-left bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-xl p-4 hover:border-[#6B5B8E] dark:hover:border-[#C5B8E6] transition-colors cursor-pointer"
            >
              <p className="font-serif text-lg text-[#111114] dark:text-[#F5F3EE]">{g.name}</p>
              <p className="text-xs font-mono text-[#78716C] dark:text-[#8A8596] mt-1 truncate">{g.privateDnsHost}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
