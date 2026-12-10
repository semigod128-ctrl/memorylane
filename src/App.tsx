import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Home, Images, Users, Sparkles, User as UserIcon, Plus, Sun, Moon } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { useTheme } from './lib/useTheme';
import type {
  Album,
  FriendGroup,
  GroupIntegration,
  GroupMember,
  MemoryItem,
  NavTab,
  RecapDoc,
  SecretCollection,
  UserFavorite,
  UserPrivateAccount,
  UserProfile,
} from './types';
import {
  createPrivateGroup,
  ensureUserDocuments,
  fetchGroupAlbums,
  fetchGroupIntegrations,
  fetchGroupMembers,
  fetchGroupRecaps,
  fetchGroupsByRefs,
  fetchOnThisDayMemories,
  fetchSecretCollections,
  fetchUserFavorites,
  fetchUserGroupRefs,
  joinGroupByInviteCode,
} from './lib/memoryService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingGate } from './components/LandingGate';
import { HomeDashboard } from './components/HomeDashboard';
import { MemoriesTimeline } from './components/MemoriesTimeline';
import { GroupsView } from './components/GroupsView';
import { RecapsView } from './components/RecapsView';
import { ProfileView } from './components/ProfileView';
import { UploadMemoryModal } from './components/UploadMemoryModal';
import { MemoryLightbox } from './components/MemoryLightbox';
import { WrappedExperience } from './components/WrappedExperience';

function MemorylaneShell() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [groups, setGroups] = useState<FriendGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [bootstrapping, setBootstrapping] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [onThisDayMemories, setOnThisDayMemories] = useState<MemoryItem[]>([]);
  const [onThisDayLoading, setOnThisDayLoading] = useState(false);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [secrets, setSecrets] = useState<SecretCollection[]>([]);
  const [recaps, setRecaps] = useState<RecapDoc[]>([]);
  const [integrations, setIntegrations] = useState<GroupIntegration[]>([]);
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);

  // Modals & Overlays
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadDefaultPast, setUploadDefaultPast] = useState(false);
  const [lightboxMemory, setLightboxMemory] = useState<MemoryItem | null>(null);
  const [showWrapped, setShowWrapped] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Onboarding circle form (if user has 0 groups)
  const [firstCircleName, setFirstCircleName] = useState('The Inner Circle');
  const [firstCircleDesc, setFirstCircleDesc] = useState('Road trips, long dinners, and everyday frames we never want to lose.');
  const [firstCircleSeed, setFirstCircleSeed] = useState(true);
  const [firstCircleJoinCode, setFirstCircleJoinCode] = useState('');
  const [creatingFirst, setCreatingFirst] = useState(false);

  const pendingInviteCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite')?.trim().toUpperCase() || null;
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? groups[0] ?? null,
    [groups, activeGroupId]
  );

  const favoriteIds = useMemo(
    () => new Set(favorites.map((f) => f.memoryId)),
    [favorites]
  );

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load user docs & groups after sign-in
  const loadUserWorkspace = useCallback(
    async (signedInUser: User) => {
      setBootstrapping(true);
      try {
        const [{ profile: p, privateAccount: pa }, refs, favs] = await Promise.all([
          ensureUserDocuments(signedInUser),
          fetchUserGroupRefs(signedInUser.uid),
          fetchUserFavorites(signedInUser.uid),
        ]);
        setProfile(p);
        setPrivateAccount(pa);
        setFavorites(favs);

        let loadedGroups = await fetchGroupsByRefs(refs);

        // Automatically process invite link if present
        if (pendingInviteCode) {
          try {
            const joined = await joinGroupByInviteCode(signedInUser, pendingInviteCode);
            if (!loadedGroups.some((g) => g.id === joined.id)) {
              loadedGroups = [joined, ...loadedGroups];
            }
            setActiveGroupId(joined.id);
            window.history.replaceState({}, '', window.location.pathname);
            showToast(`Joined private circle "${joined.name}"`);
          } catch {
            // Let user join manually if invite expired
          }
        }

        setGroups(loadedGroups);
        setActiveGroupId((prev) =>
          prev && loadedGroups.some((g) => g.id === prev) ? prev : loadedGroups[0]?.id ?? null
        );
      } finally {
        setBootstrapping(false);
      }
    },
    [pendingInviteCode, showToast]
  );

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setProfile(null);
      setPrivateAccount(null);
      setGroups([]);
      setActiveGroupId(null);
      setMemories([]);
      setOnThisDayMemories([]);
      return;
    }
    loadUserWorkspace(user);
  }, [authReady, user, loadUserWorkspace]);

  // Refresh secondary group collections + direct On This Day Firestore query
  const refreshActiveGroupData = useCallback(
    async (groupId: string, uid: string) => {
      setOnThisDayLoading(true);
      try {
        const [otd, alb, mems, secs, recs, intgs, favs] = await Promise.all([
          fetchOnThisDayMemories(groupId, new Date()),
          fetchGroupAlbums(groupId),
          fetchGroupMembers(groupId),
          fetchSecretCollections(groupId, uid),
          fetchGroupRecaps(groupId),
          fetchGroupIntegrations(groupId),
          fetchUserFavorites(uid),
        ]);
        setOnThisDayMemories(otd);
        setAlbums(alb);
        setMembers(mems);
        setSecrets(secs);
        setRecaps(recs);
        setIntegrations(intgs);
        setFavorites(favs);
      } finally {
        setOnThisDayLoading(false);
      }
    },
    []
  );

  const activeGroupIdStable = activeGroup?.id ?? null;
  const uidStable = user?.uid ?? null;

  // Real-time Firestore listener for active circle's memories + On This Day query
  useEffect(() => {
    if (!authReady || !uidStable || !activeGroupIdStable) return;

    refreshActiveGroupData(activeGroupIdStable, uidStable);

    const path = `groups/${activeGroupIdStable}/memories`;
    const liveQuery = query(
      collection(db, 'groups', activeGroupIdStable, 'memories'),
      orderBy('capturedDate', 'desc'),
      limit(80)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MemoryItem, 'id'>),
        }));
        setMemories(list);
        // Keep lightbox synced if open
        setLightboxMemory((curr) => (curr ? list.find((m) => m.id === curr.id) ?? curr : null));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, uidStable, activeGroupIdStable, refreshActiveGroupData]);

  async function handleGoogleSignIn() {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In was interrupted.');
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    showToast('Signed out of MEMORYLANE');
  }

  async function handleCreateFirstCircle(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !firstCircleName.trim() || creatingFirst) return;
    setCreatingFirst(true);
    try {
      const created = await createPrivateGroup(user, {
        name: firstCircleName.trim(),
        description: firstCircleDesc.trim(),
        seedSampleKeepsakes: firstCircleSeed,
      });
      setGroups([created]);
      setActiveGroupId(created.id);
      showToast(`Welcome to ${created.name}`);
    } catch {
      showToast('Could not create your private circle.');
    } finally {
      setCreatingFirst(false);
    }
  }

  async function handleJoinFirstCircle(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !firstCircleJoinCode.trim() || creatingFirst) return;
    setCreatingFirst(true);
    try {
      const joined = await joinGroupByInviteCode(user, firstCircleJoinCode);
      setGroups([joined]);
      setActiveGroupId(joined.id);
      showToast(`Joined ${joined.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invite code invalid.');
    } finally {
      setCreatingFirst(false);
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0D11] flex items-center justify-center transition-colors">
        <p className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">MEMORYLANE</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingGate
        onSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        error={authError}
        pendingInviteCode={pendingInviteCode}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0D11] flex flex-col items-center justify-center gap-3 transition-colors">
        <p className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">MEMORYLANE</p>
        <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">Opening your private scrapbook...</p>
      </div>
    );
  }

  // First-time onboarding when user has no private circles yet
  if (!activeGroup) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0D11] text-[#111114] dark:text-[#F5F3EE] flex flex-col transition-colors">
        <header className="w-full max-w-[1280px] mx-auto px-6 py-5 border-b border-[#E5E0D5] dark:border-[#24242F] flex items-center justify-between gap-8">
          <span className="font-serif text-xl font-semibold whitespace-nowrap shrink-0">MEMORYLANE</span>
          <span className="text-xs font-mono text-[#78716C] dark:text-[#8A8596] hidden sm:inline">Private Circle Setup</span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-xl border border-[#DDD7CB] dark:border-[#2C2C38] bg-white/80 dark:bg-[#16161C] text-[#111114] dark:text-[#F5F3EE] hover:bg-[#F3EFE7] dark:hover:bg-[#22222C] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="text-sm font-medium text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-[#F5F3EE] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-6 py-14 space-y-10">
          <div className="space-y-3">
            <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">Welcome, {user.displayName || 'Friend'}</p>
            <h1 className="font-serif text-3xl md:text-5xl text-[#111114] dark:text-[#F5F3EE]">
              Start your first private friend circle
            </h1>
            <p className="text-sm md:text-base text-[#57534E] dark:text-[#A9A4B3] max-w-2xl">
              Every circle on MEMORYLANE is private by default with its own invite ticket and private DNS address. Create a new circle or enter an invite code from your friends.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateFirstCircle}
              className="md:col-span-7 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Create a Private Circle</h2>
              <div className="space-y-1">
                <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Circle Name</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={firstCircleName}
                  onChange={(e) => setFirstCircleName(e.target.value)}
                  className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Description</label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={firstCircleDesc}
                  onChange={(e) => setFirstCircleDesc(e.target.value)}
                  className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] resize-none focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
              </div>
              <label className="flex items-start gap-2.5 text-xs text-[#57534E] dark:text-[#A9A4B3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={firstCircleSeed}
                  onChange={(e) => setFirstCircleSeed(e.target.checked)}
                  className="mt-0.5 accent-[#6B5B8E]"
                />
                <span>
                  Pre-load 6 editorial sample keepsakes (including On This Day throwbacks from 1, 2, and 3 years ago + a Secret Birthday Box)
                </span>
              </label>
              <button
                type="submit"
                disabled={creatingFirst}
                className="w-full py-3 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer disabled:opacity-60"
              >
                {creatingFirst ? 'Creating Your Circle...' : 'Create Private Scrapbook'}
              </button>
            </form>

            <form
              onSubmit={handleJoinFirstCircle}
              className="md:col-span-5 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <h2 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Join with Invite Code</h2>
                <p className="text-sm text-[#57534E] dark:text-[#A9A4B3]">
                  Paste the private ticket shared by your circle host.
                </p>
              </div>
              <div className="space-y-3">
                <input
                  type="text"
                  value={firstCircleJoinCode}
                  onChange={(e) => setFirstCircleJoinCode(e.target.value.toUpperCase())}
                  placeholder="ML-XXXX-XXXX"
                  className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm font-mono uppercase text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
                <button
                  type="submit"
                  disabled={creatingFirst || !firstCircleJoinCode.trim()}
                  className="w-full py-3 text-sm font-medium border border-[#111114] dark:border-[#F5F3EE] text-[#111114] dark:text-[#F5F3EE] rounded-xl hover:bg-[#F3EFE7] dark:hover:bg-[#22222C] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Join Friend Circle
                </button>
              </div>
            </form>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0D11] text-[#111114] dark:text-[#F5F3EE] flex flex-col pb-20 md:pb-0 transition-colors">
      {/* STRICT 3-ZONE TOP BAR CONTRACT */}
      <header className="sticky top-0 z-30 bg-[#FAF8F4]/95 dark:bg-[#0D0D11]/95 backdrop-blur-sm border-b border-[#E7E2D8] dark:border-[#24242F] transition-colors">
        <div className="w-full max-w-[1280px] mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-serif text-xl font-semibold tracking-tight text-[#111114] dark:text-[#F5F3EE] whitespace-nowrap shrink-0 cursor-pointer"
          >
            MEMORYLANE
          </button>

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'memories', label: 'Memories' },
                { id: 'groups', label: 'Groups' },
                { id: 'recaps', label: 'Recaps' },
                { id: 'profile', label: 'Profile' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === item.id
                    ? 'text-[#111114] dark:text-[#F5F3EE] font-medium border-[#6B5B8E] dark:border-[#C5B8E6]'
                    : 'text-[#57534E] dark:text-[#A9A4B3] border-transparent hover:text-[#111114] dark:hover:text-[#F5F3EE]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Theme Toggle + Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-xl border border-[#DDD7CB] dark:border-[#2C2C38] bg-white/80 dark:bg-[#16161C] text-[#111114] dark:text-[#F5F3EE] hover:bg-[#F3EFE7] dark:hover:bg-[#22222C] transition-colors shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadDefaultPast(false);
                setShowUploadModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Memory</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-6 md:px-10 py-10 md:py-12">
        {activeTab === 'home' && (
          <HomeDashboard
            user={user}
            groups={groups}
            activeGroup={activeGroup}
            onSelectGroup={(id) => setActiveGroupId(id)}
            memories={memories}
            onThisDayMemories={onThisDayMemories}
            onThisDayLoading={onThisDayLoading}
            secrets={secrets}
            recaps={recaps}
            favoriteIds={favoriteIds}
            onOpenLightbox={(m) => setLightboxMemory(m)}
            onOpenUpload={(past = false) => {
              setUploadDefaultPast(past);
              setShowUploadModal(true);
            }}
            onOpenWrapped={() => setShowWrapped(true)}
            onNavigate={(tab) => setActiveTab(tab)}
            onRefresh={() => refreshActiveGroupData(activeGroup.id, user.uid)}
            onToast={showToast}
          />
        )}

        {activeTab === 'memories' && (
          <MemoriesTimeline
            groupName={activeGroup.name}
            memories={memories}
            albums={albums}
            favoriteIds={favoriteIds}
            onOpenLightbox={(m) => setLightboxMemory(m)}
            onOpenUpload={() => {
              setUploadDefaultPast(false);
              setShowUploadModal(true);
            }}
          />
        )}

        {activeTab === 'groups' && (
          <GroupsView
            user={user}
            groups={groups}
            activeGroup={activeGroup}
            members={members}
            albums={albums}
            memories={memories}
            secrets={secrets}
            integrations={integrations}
            onSelectGroup={(id) => setActiveGroupId(id)}
            onGroupCreatedOrJoined={(g) => {
              setGroups((prev) => (prev.some((x) => x.id === g.id) ? prev : [g, ...prev]));
              setActiveGroupId(g.id);
            }}
            onRefresh={() => {
              loadUserWorkspace(user);
              refreshActiveGroupData(activeGroup.id, user.uid);
            }}
            onToast={showToast}
          />
        )}

        {activeTab === 'recaps' && (
          <RecapsView
            user={user}
            groupId={activeGroup.id}
            groupName={activeGroup.name}
            memories={memories}
            recaps={recaps}
            onOpenWrapped={() => setShowWrapped(true)}
            onOpenLightbox={(m) => setLightboxMemory(m)}
            onRefresh={() => refreshActiveGroupData(activeGroup.id, user.uid)}
            onToast={showToast}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            user={user}
            profile={profile}
            privateAccount={privateAccount}
            groups={groups}
            memories={memories}
            favorites={favorites}
            theme={theme}
            onSetTheme={setTheme}
            onOpenLightbox={(m) => setLightboxMemory(m)}
            onSelectGroup={(id) => {
              setActiveGroupId(id);
              setActiveTab('home');
            }}
            onProfileUpdated={() => loadUserWorkspace(user)}
            onSignOut={handleSignOut}
            onToast={showToast}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="hidden md:block w-full max-w-[1280px] mx-auto px-10 py-6 border-t border-[#E7E2D8] dark:border-[#24242F] text-xs text-[#78716C] dark:text-[#8A8596]">
        <div className="flex items-center justify-between">
          <span>MEMORYLANE · {activeGroup.name}</span>
          <span>Another year, another thousand memories.</span>
        </div>
      </footer>

      {/* Mobile Compact Bottom Navigation (<= 10% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FAF8F4]/95 dark:bg-[#0D0D11]/95 backdrop-blur-sm border-t border-[#E7E2D8] dark:border-[#24242F] px-2 py-1.5 grid grid-cols-5"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'memories', label: 'Memories', icon: Images },
            { id: 'groups', label: 'Groups', icon: Users },
            { id: 'recaps', label: 'Recaps', icon: Sparkles },
            { id: 'profile', label: 'Profile', icon: UserIcon },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 text-[11px] gap-0.5 cursor-pointer ${
                active ? 'text-[#6B5B8E] dark:text-[#C5B8E6] font-medium' : 'text-[#78716C] dark:text-[#8A8596]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Upload Memory Modal */}
      {showUploadModal && (
        <UploadMemoryModal
          user={user}
          groupId={activeGroup.id}
          albums={albums}
          defaultPastOnThisDay={uploadDefaultPast}
          onClose={() => setShowUploadModal(false)}
          onCreated={() => refreshActiveGroupData(activeGroup.id, user.uid)}
          onToast={showToast}
        />
      )}

      {/* Fullscreen Lightbox */}
      {lightboxMemory && (
        <MemoryLightbox
          user={user}
          groupId={activeGroup.id}
          isGroupOwner={activeGroup.ownerId === user.uid}
          memory={lightboxMemory}
          albums={albums}
          isFavorite={favoriteIds.has(lightboxMemory.id)}
          onClose={() => setLightboxMemory(null)}
          onToggleFavoriteState={(memId, nextVal) => {
            if (nextVal) {
              setFavorites((prev) => [
                ...prev.filter((f) => f.memoryId !== memId),
                {
                  memoryId: lightboxMemory.id,
                  groupId: lightboxMemory.groupId,
                  title: lightboxMemory.title,
                  mediaUrl: lightboxMemory.mediaUrl,
                  capturedDate: lightboxMemory.capturedDate,
                },
              ]);
            } else {
              setFavorites((prev) => prev.filter((f) => f.memoryId !== memId));
            }
          }}
          onUpdated={() => refreshActiveGroupData(activeGroup.id, user.uid)}
          onDeleted={() => refreshActiveGroupData(activeGroup.id, user.uid)}
          onToast={showToast}
        />
      )}

      {/* Our Year Together / Friendship Wrapped Fullscreen Experience */}
      {showWrapped && (
        <WrappedExperience
          user={user}
          groupId={activeGroup.id}
          groupName={activeGroup.name}
          memories={memories}
          onClose={() => setShowWrapped(false)}
          onSavedRecap={() => refreshActiveGroupData(activeGroup.id, user.uid)}
          onToast={showToast}
        />
      )}

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-6 z-50 bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] text-xs font-medium px-4 py-3 rounded-xl shadow-lg border border-white/10 dark:border-black/10"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MemorylaneShell />
    </ErrorBoundary>
  );
}
