import { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  RefreshCw,
  UserPlus,
  Plus,
  Gift,
  Lock,
  Unlock,
  Globe,
  Webhook,
  Calendar,
  Download,
  Sparkles,
  Send,
  FolderPlus,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  Album,
  AlbumCategory,
  FriendGroup,
  GroupIntegration,
  GroupMember,
  MemoryItem,
  SecretCollection,
  SecretEntry,
  SecretOccasion,
} from '../types';
import {
  addSecretEntry,
  createAlbum,
  createPrivateGroup,
  createSecretCollection,
  deleteGroupIntegration,
  fetchSecretEntries,
  joinGroupByInviteCode,
  revealSecretCollection,
  rotateGroupInviteCode,
  saveGroupIntegration,
  updateGroupDnsSettings,
} from '../lib/memoryService';
import { buildCalendarIcs, compressImageFile, downloadTextFile } from '../lib/imageCompression';
import { EDITORIAL_PHOTOS, getTodayMonthDay } from '../lib/sampleMemories';
import { SafePhoto } from './SafePhoto';

interface GroupsViewProps {
  user: User;
  groups: FriendGroup[];
  activeGroup: FriendGroup;
  members: GroupMember[];
  albums: Album[];
  memories: MemoryItem[];
  secrets: SecretCollection[];
  integrations: GroupIntegration[];
  onSelectGroup: (groupId: string) => void;
  onGroupCreatedOrJoined: (group: FriendGroup) => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

type GroupSubTab = 'circle' | 'albums' | 'secrets' | 'dns-integrations';

export function GroupsView({
  user,
  groups,
  activeGroup,
  members,
  albums,
  memories,
  secrets,
  integrations,
  onSelectGroup,
  onGroupCreatedOrJoined,
  onRefresh,
  onToast,
}: GroupsViewProps) {
  const [subTab, setSubTab] = useState<GroupSubTab>('circle');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [rotatingCode, setRotatingCode] = useState(false);

  // Create / Join Circle
  const [showCreateCircle, setShowCreateCircle] = useState(false);
  const [newCircleName, setNewCircleName] = useState('');
  const [newCircleDesc, setNewCircleDesc] = useState('');
  const [newCircleDns, setNewCircleDns] = useState('');
  const [seedKeepsakes, setSeedKeepsakes] = useState(true);
  const [creatingCircle, setCreatingCircle] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [joiningCircle, setJoiningCircle] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Albums
  const [showNewAlbum, setShowNewAlbum] = useState(false);
  const [albumTitle, setAlbumTitle] = useState('');
  const [albumDesc, setAlbumDesc] = useState('');
  const [albumCategory, setAlbumCategory] = useState<AlbumCategory>('trip');
  const [curatingAiAlbums, setCuratingAiAlbums] = useState(false);
  const [aiAlbumSuggestions, setAiAlbumSuggestions] = useState<
    Array<{ title: string; description: string; category: string; memoryIds: string[] }>
  >([]);

  // Secret Memories
  const [showNewSecret, setShowNewSecret] = useState(false);
  const [secTitle, setSecTitle] = useState('');
  const [secRecipient, setSecRecipient] = useState('');
  const [secRecipientUid, setSecRecipientUid] = useState('');
  const [secOccasion, setSecOccasion] = useState<SecretOccasion>('birthday');
  const [secRevealDate, setSecRevealDate] = useState(getTodayMonthDay().isoDate);
  const [secPrompt, setSecPrompt] = useState('');
  const [activeSecret, setActiveSecret] = useState<SecretCollection | null>(null);
  const [secretEntries, setSecretEntries] = useState<SecretEntry[]>([]);
  const [entryMessage, setEntryMessage] = useState('');
  const [entryPhoto, setEntryPhoto] = useState<string>(EDITORIAL_PHOTOS.polaroidCollage);
  const [submittingEntry, setSubmittingEntry] = useState(false);

  // Private DNS & Integrations
  const [dnsHostname, setDnsHostname] = useState(activeGroup.privateDnsHost);
  const [dnsVerifying, setDnsVerifying] = useState(false);
  const [dnsResult, setDnsResult] = useState<{
    verified: boolean;
    message: string;
    txtRecord?: { host: string; type: string; value: string };
    cnameRecord?: { host: string; type: string; value: string };
    resolverSnippet?: string;
  } | null>(null);

  const [webhookName, setWebhookName] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookMessage, setWebhookMessage] = useState<string | null>(null);

  const isOwner = activeGroup.ownerId === user.uid;

  useEffect(() => {
    setDnsHostname(activeGroup.privateDnsHost);
    setDnsResult(null);
    setActiveSecret(null);
  }, [activeGroup.id, activeGroup.privateDnsHost]);

  useEffect(() => {
    if (!activeSecret) {
      setSecretEntries([]);
      return;
    }
    fetchSecretEntries(activeGroup.id, activeSecret.id)
      .then(setSecretEntries)
      .catch(() => setSecretEntries([]));
  }, [activeGroup.id, activeSecret?.id]);

  function handleCopyInviteLink() {
    const url = `${window.location.origin}/?invite=${activeGroup.inviteCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedInvite(true);
    onToast('Private invite link copied to clipboard');
    setTimeout(() => setCopiedInvite(false), 2200);
  }

  async function handleRotateInvite() {
    if (!isOwner || rotatingCode) return;
    setRotatingCode(true);
    try {
      await rotateGroupInviteCode(user, activeGroup);
      onToast('Invite code rotated — previous links deactivated');
      onRefresh();
    } catch {
      onToast('Could not rotate invite code.');
    } finally {
      setRotatingCode(false);
    }
  }

  async function handleCreateCircle(e: React.FormEvent) {
    e.preventDefault();
    if (!newCircleName.trim() || creatingCircle) return;
    setCreatingCircle(true);
    try {
      const created = await createPrivateGroup(user, {
        name: newCircleName.trim(),
        description: newCircleDesc.trim(),
        privateDnsHost: newCircleDns.trim() || undefined,
        seedSampleKeepsakes: seedKeepsakes,
      });
      setNewCircleName('');
      setNewCircleDesc('');
      setNewCircleDns('');
      setShowCreateCircle(false);
      onGroupCreatedOrJoined(created);
      onToast(`Created private circle "${created.name}"`);
    } catch {
      onToast('Could not create private circle.');
    } finally {
      setCreatingCircle(false);
    }
  }

  async function handleJoinCircle(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCode.trim() || joiningCircle) return;
    setJoiningCircle(true);
    setJoinError(null);
    try {
      const joined = await joinGroupByInviteCode(user, joinCode);
      setJoinCode('');
      onGroupCreatedOrJoined(joined);
      onToast(`Joined "${joined.name}"`);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Unable to join with that invite code.');
    } finally {
      setJoiningCircle(false);
    }
  }

  async function handleCreateAlbum(e: React.FormEvent) {
    e.preventDefault();
    if (!albumTitle.trim()) return;
    try {
      await createAlbum(user, activeGroup.id, {
        title: albumTitle.trim(),
        description: albumDesc.trim(),
        category: albumCategory,
        coverImage: memories[0]?.mediaUrl || EDITORIAL_PHOTOS.rooftopDinner,
      });
      setAlbumTitle('');
      setAlbumDesc('');
      setShowNewAlbum(false);
      onToast('Shared album created');
      onRefresh();
    } catch {
      onToast('Could not create album.');
    }
  }

  async function handleAiCurateAlbums() {
    if (memories.length < 2) {
      onToast('Upload at least 2 memories to group into AI albums');
      return;
    }
    setCuratingAiAlbums(true);
    try {
      const resp = await fetch('/api/ai/curate-albums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memories }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI album grouping failed');
      setAiAlbumSuggestions(Array.isArray(data.albums) ? data.albums : []);
      onToast('AI suggested event albums — save any you want');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI grouping unavailable.');
    } finally {
      setCuratingAiAlbums(false);
    }
  }

  async function handleAcceptAiAlbum(suggestion: {
    title: string;
    description: string;
    category: string;
    memoryIds: string[];
  }) {
    const firstMatch = memories.find((m) => suggestion.memoryIds.includes(m.id));
    const validCat: AlbumCategory = ['trip', 'party', 'birthday', 'college', 'everyday', 'ai-curated'].includes(
      suggestion.category
    )
      ? (suggestion.category as AlbumCategory)
      : 'ai-curated';

    await createAlbum(user, activeGroup.id, {
      title: suggestion.title,
      description: suggestion.description,
      category: validCat,
      coverImage: firstMatch?.mediaUrl || EDITORIAL_PHOTOS.coastalRoadtrip,
    });
    setAiAlbumSuggestions((prev) => prev.filter((a) => a.title !== suggestion.title));
    onToast(`Album "${suggestion.title}" saved to circle`);
    onRefresh();
  }

  async function handleCreateSecret(e: React.FormEvent) {
    e.preventDefault();
    if (!secTitle.trim() || !secRecipient.trim()) return;
    try {
      const created = await createSecretCollection(user, activeGroup.id, {
        title: secTitle.trim(),
        recipientName: secRecipient.trim(),
        recipientUserId: secRecipientUid.trim(),
        occasion: secOccasion,
        revealDate: secRevealDate,
        notePrompt: secPrompt.trim() || `Leave a surprise photo and note for ${secRecipient.trim()}.`,
        coverImage: EDITORIAL_PHOTOS.polaroidCollage,
      });
      setSecTitle('');
      setSecRecipient('');
      setSecRecipientUid('');
      setSecPrompt('');
      setShowNewSecret(false);
      setActiveSecret(created);
      onToast(`Secret collection created for ${created.recipientName}`);
      onRefresh();
    } catch {
      onToast('Could not create secret collection.');
    }
  }

  async function handleSecretPhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 800, 180000);
      setEntryPhoto(compressed.dataUrl);
    } catch {
      onToast('Could not process photo.');
    }
  }

  async function handleAddSecretEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSecret || !entryMessage.trim() || submittingEntry) return;
    setSubmittingEntry(true);
    try {
      const added = await addSecretEntry(user, activeGroup.id, activeSecret.id, entryMessage, entryPhoto);
      setSecretEntries((prev) => [added, ...prev]);
      setEntryMessage('');
      onToast('Surprise note sealed inside collection');
    } catch {
      onToast('Could not add secret note.');
    } finally {
      setSubmittingEntry(false);
    }
  }

  async function handleRevealSecret(secret: SecretCollection) {
    try {
      await revealSecretCollection(activeGroup.id, secret.id);
      setActiveSecret({ ...secret, isRevealed: true });
      onToast(`Unlocked "${secret.title}" for ${secret.recipientName}!`);
      onRefresh();
    } catch {
      onToast('Only the creator or circle host can unlock this collection.');
    }
  }

  async function handleVerifyPrivateDns(e: React.FormEvent) {
    e.preventDefault();
    if (!dnsHostname.trim() || dnsVerifying) return;
    setDnsVerifying(true);
    try {
      const resp = await fetch('/api/integrations/dns-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostname: dnsHostname.trim(), groupId: activeGroup.id }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'DNS verification failed');
      setDnsResult(data);
      if (isOwner) {
        await updateGroupDnsSettings(activeGroup.id, data.hostname, Boolean(data.verified));
        await saveGroupIntegration(user, activeGroup.id, {
          type: 'private_dns',
          name: `Private DNS · ${data.hostname}`,
          endpoint: `https://${data.hostname}`,
          dnsHostname: data.hostname,
          dnsRecordType: 'TXT',
          dnsRecordValue: data.txtRecord?.value || '',
          enabled: Boolean(data.verified),
        });
        onRefresh();
      }
      onToast(data.verified ? 'Private DNS configuration verified' : 'DNS records generated — add TXT to verify');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'DNS check failed.');
    } finally {
      setDnsVerifying(false);
    }
  }

  async function handleSaveAndTestWebhook(e: React.FormEvent) {
    e.preventDefault();
    if (!webhookUrl.trim() || testingWebhook) return;
    setTestingWebhook(true);
    setWebhookMessage(null);
    try {
      const resp = await fetch('/api/integrations/webhook-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: webhookUrl.trim(), groupName: activeGroup.name }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Webhook test failed');
      setWebhookMessage(data.message);
      if (isOwner) {
        await saveGroupIntegration(user, activeGroup.id, {
          type: 'webhook',
          name: webhookName.trim() || 'Circle Webhook',
          endpoint: webhookUrl.trim(),
          dnsHostname: '',
          dnsRecordType: 'NONE',
          dnsRecordValue: '',
          enabled: true,
        });
        setWebhookName('');
        setWebhookUrl('');
        onRefresh();
      }
      onToast('Webhook integration saved');
    } catch (err) {
      setWebhookMessage(err instanceof Error ? err.message : 'Webhook test failed.');
    } finally {
      setTestingWebhook(false);
    }
  }

  function handleDownloadCalendarIcs() {
    const ics = buildCalendarIcs(activeGroup.name, memories, secrets);
    downloadTextFile(
      `${activeGroup.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-memorylane.ics`,
      ics,
      'text/calendar;charset=utf-8'
    );
    onToast('ICS calendar feed downloaded');
  }

  function handleExportArchiveBackup() {
    const archive = {
      exportedAt: new Date().toISOString(),
      platform: 'MEMORYLANE',
      circle: {
        id: activeGroup.id,
        name: activeGroup.name,
        privateDnsHost: activeGroup.privateDnsHost,
      },
      albums,
      memories,
      secrets,
    };
    downloadTextFile(
      `memorylane-backup-${activeGroup.id}.json`,
      JSON.stringify(archive, null, 2),
      'application/json'
    );
    onToast('Full circle backup archive downloaded');
  }

  return (
    <div className="space-y-10">
      {/* Header + Sub-Navigation Tabs */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
            Private by Default · {activeGroup.privateDnsHost}
          </p>
          <h1 className="font-serif text-3xl md:text-4xl text-[#111114] dark:text-[#F5F3EE]">{activeGroup.name}</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A9A4B3]">{activeGroup.description || 'Invite-only friend scrapbook.'}</p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F1EDE4] dark:bg-[#1B1B23] rounded-xl overflow-x-auto">
          {(
            [
              { id: 'circle', label: 'Circle & Invites' },
              { id: 'albums', label: `Albums (${albums.length})` },
              { id: 'secrets', label: `Secret Memories (${secrets.length})` },
              { id: 'dns-integrations', label: 'Private DNS & Integrations' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === t.id
                  ? 'bg-white dark:bg-[#16161C] text-[#111114] dark:text-[#F5F3EE] shadow-xs'
                  : 'text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-[#F5F3EE]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* SUBTAB 1: CIRCLE, INVITES & MEMBERS */}
      {subTab === 'circle' && (
        <div className="space-y-10">
          {/* Circle Switcher + Create / Join */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Private Invitation Link</h2>
                  <p className="text-xs text-[#78716C] dark:text-[#8A8596] mt-0.5">
                    Only friends with this active code can enter {activeGroup.name}
                  </p>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    onClick={handleRotateInvite}
                    disabled={rotatingCode}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B5B8E] dark:text-[#C5B8E6] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${rotatingCode ? 'animate-spin' : ''}`} />
                    <span>Rotate Code</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="flex-1 bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-3 font-mono text-sm text-[#111114] dark:text-[#F5F3EE] flex items-center justify-between gap-2">
                  <span className="truncate">{activeGroup.inviteCode}</span>
                  <span className="text-xs text-[#78716C] dark:text-[#8A8596] shrink-0">Active</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedInvite ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedInvite ? 'Copied Link' : 'Copy Invite Link'}</span>
                </button>
              </div>

              {/* Switch Circles */}
              <div className="pt-4 border-t border-[#EFEBE3] dark:border-[#24242F] space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-mono text-[#78716C] dark:text-[#8A8596]">Your Private Circles ({groups.length})</p>
                  <button
                    type="button"
                    onClick={() => setShowCreateCircle((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#111114] dark:text-[#F5F3EE] hover:text-[#6B5B8E] dark:hover:text-[#C5B8E6] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Circle</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {groups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onSelectGroup(g.id)}
                      className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                        g.id === activeGroup.id
                          ? 'bg-[#EFEAF7]/60 dark:bg-[#2A233D]/70 border-[#C9BFE0] dark:border-[#534678]'
                          : 'bg-[#FAF8F4] dark:bg-[#101015] border-[#E7E2D8] dark:border-[#272732] hover:border-[#CCC5B8] dark:hover:border-[#3A3A4A]'
                      }`}
                    >
                      <p className="font-medium text-sm text-[#111114] dark:text-[#F5F3EE] truncate">{g.name}</p>
                      <p className="text-xs font-mono text-[#78716C] dark:text-[#8A8596] truncate mt-0.5">
                        {g.privateDnsHost} · {g.memberCount}m
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Join a Friend's Circle */}
            <div className="lg:col-span-5 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
                  <UserPlus className="w-4 h-4" />
                  <span>Join via Ticket</span>
                </div>
                <h2 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Enter an Invite Code</h2>
                <p className="text-sm text-[#57534E] dark:text-[#A9A4B3]">
                  Have a code from a friend? Paste it below to unlock their private scrapbook feed.
                </p>
              </div>
              <form onSubmit={handleJoinCircle} className="space-y-3">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ML-XXXX-XXXX"
                  maxLength={32}
                  className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm font-mono uppercase text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
                {joinError && <p className="text-xs text-[#9F1239] dark:text-[#FDA4AF]">{joinError}</p>}
                <button
                  type="submit"
                  disabled={joiningCircle || !joinCode.trim()}
                  className="w-full py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {joiningCircle ? 'Joining Circle...' : 'Join Private Circle'}
                </button>
              </form>
            </div>
          </div>

          {/* Inline Create Circle Drawer */}
          {showCreateCircle && (
            <form
              onSubmit={handleCreateCircle}
              className="bg-white dark:bg-[#16161C] border border-[#D8D1C4] dark:border-[#2F2F3D] rounded-2xl p-6 space-y-4"
            >
              <h3 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Create a New Private Friend Circle</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={newCircleName}
                  onChange={(e) => setNewCircleName(e.target.value)}
                  placeholder="Circle name (e.g., Sunday Supper Club)"
                  className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={newCircleDns}
                  onChange={(e) => setNewCircleDns(e.target.value)}
                  placeholder="Private DNS (e.g., supper.memorylane.internal)"
                  className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm font-mono text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
                <input
                  type="text"
                  maxLength={300}
                  value={newCircleDesc}
                  onChange={(e) => setNewCircleDesc(e.target.value)}
                  placeholder="Short description of this circle"
                  className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A9A4B3] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedKeepsakes}
                    onChange={(e) => setSeedKeepsakes(e.target.checked)}
                    className="rounded border-[#CCC5B8] dark:border-[#3A3A4A] accent-[#6B5B8E]"
                  />
                  <span>Include starter editorial keepsakes &amp; On This Day examples</span>
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCreateCircle(false)}
                    className="text-xs text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-[#F5F3EE] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingCircle}
                    className="px-5 py-2 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer"
                  >
                    {creatingCircle ? 'Creating...' : 'Create Circle'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* 3-Column Editorial Member Profiles */}
          <section className="space-y-4">
            <div className="border-b border-[#E5E0D5] dark:border-[#272732] pb-3 flex items-baseline justify-between">
              <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">Circle Members</h2>
              <span className="text-xs font-mono tabular-nums text-[#78716C] dark:text-[#8A8596]">{members.length} active</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {members.map((m) => (
                <div
                  key={m.userId}
                  className="bg-white dark:bg-[#16161C] border border-[#E7E2D8] dark:border-[#272732] rounded-2xl p-5 flex items-center gap-4"
                >
                  <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#EFEAF7] dark:bg-[#2A233D] shrink-0 flex items-center justify-center font-serif text-lg text-[#4C3E6B] dark:text-[#E1D8F7]">
                    {m.photoURL ? (
                      <SafePhoto src={m.photoURL} alt={m.displayName} className="w-full h-full object-cover" />
                    ) : (
                      m.displayName.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-[#111114] dark:text-[#F5F3EE] truncate">{m.displayName}</p>
                    <p className="text-xs text-[#78716C] dark:text-[#8A8596] mt-0.5">
                      {m.role === 'owner' ? 'Circle Host' : 'Invited Member'} ·{' '}
                      <span className="font-mono tabular-nums">
                        {memories.filter((mem) => mem.authorId === m.userId).length} frames
                      </span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 2: SHARED ALBUMS + AI AUTO-GROUPING */}
      {subTab === 'albums' && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">Shared Albums</h2>
              <p className="text-sm text-[#78716C] dark:text-[#8A8596]">
                Organize trips, birthdays, college life, and everyday moments together
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleAiCurateAlbums}
                disabled={curatingAiAlbums}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#EFEAF7] dark:bg-[#2A233D] text-[#4C3E6B] dark:text-[#E1D8F7] rounded-xl hover:bg-[#E4DCF2] dark:hover:bg-[#352C4C] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>{curatingAiAlbums ? 'Grouping with AI...' : 'AI Auto-Group Albums'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewAlbum((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4" />
                <span>New Album</span>
              </button>
            </div>
          </div>

          {showNewAlbum && (
            <form
              onSubmit={handleCreateAlbum}
              className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
            >
              <div className="md:col-span-4 space-y-1">
                <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Album Title</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={albumTitle}
                  onChange={(e) => setAlbumTitle(e.target.value)}
                  placeholder="Summer Coastal Drive"
                  className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
              </div>
              <div className="md:col-span-3 space-y-1">
                <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Category</label>
                <select
                  value={albumCategory}
                  onChange={(e) => setAlbumCategory(e.target.value as AlbumCategory)}
                  className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                >
                  <option value="trip">Trip</option>
                  <option value="party">Party</option>
                  <option value="birthday">Birthday</option>
                  <option value="college">College Life</option>
                  <option value="everyday">Everyday Moments</option>
                </select>
              </div>
              <div className="md:col-span-3 space-y-1">
                <label className="text-xs text-[#78716C] dark:text-[#8A8596]">Description</label>
                <input
                  type="text"
                  maxLength={300}
                  value={albumDesc}
                  onChange={(e) => setAlbumDesc(e.target.value)}
                  placeholder="Short note about this chapter"
                  className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full py-2 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer"
                >
                  Save Album
                </button>
              </div>
            </form>
          )}

          {aiAlbumSuggestions.length > 0 && (
            <div className="bg-[#EFEAF7]/60 dark:bg-[#241E36]/70 border border-[#D8CEE8] dark:border-[#3D325B] rounded-2xl p-6 space-y-4">
              <p className="text-xs font-mono text-[#4C3E6B] dark:text-[#E1D8F7]">AI Suggested Event Albums (Editable &amp; Optional)</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {aiAlbumSuggestions.map((s, idx) => (
                  <div key={idx} className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-xl p-4 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
                        {s.category} · {s.memoryIds.length} matching frames
                      </p>
                      <h3 className="font-serif text-lg text-[#111114] dark:text-[#F5F3EE] mt-1">{s.title}</h3>
                      <p className="text-xs text-[#57534E] dark:text-[#A9A4B3] mt-1">{s.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAcceptAiAlbum(s)}
                      className="self-start px-3.5 py-1.5 text-xs font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-lg hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer"
                    >
                      Create This Album
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {albums.map((alb) => {
              const count = memories.filter((m) => m.albumId === alb.id).length;
              return (
                <div
                  key={alb.id}
                  className="bg-white dark:bg-[#16161C] border border-[#E7E2D8] dark:border-[#272732] rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[16/10] bg-[#ECE7DF] dark:bg-[#1E1E26] overflow-hidden">
                    <SafePhoto src={alb.coverImage} alt={alb.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-5 space-y-1.5">
                    <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
                      {alb.category} · <span className="tabular-nums">{count}</span>{' '}
                      {count === 1 ? 'memory' : 'memories'}
                    </p>
                    <h3 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">{alb.title}</h3>
                    <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] line-clamp-2">{alb.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 3: SECRET MEMORIES (SURPRISE BIRTHDAY VAULT) */}
      {subTab === 'secrets' && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">Secret Memories Vault</h2>
              <p className="text-sm text-[#78716C] dark:text-[#8A8596]">
                Surprise photo &amp; note collections concealed from the recipient by Firestore rules until unlocked
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewSecret((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Gift className="w-4 h-4" />
              <span>Plan Secret Collection</span>
            </button>
          </div>

          {showNewSecret && (
            <form
              onSubmit={handleCreateSecret}
              className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 space-y-4"
            >
              <h3 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Create a Surprise Keepsake Box</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={secTitle}
                  onChange={(e) => setSecTitle(e.target.value)}
                  placeholder="Collection title (e.g., Maya's 25th Birthday Box)"
                  className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={secRecipient}
                  onChange={(e) => setSecRecipient(e.target.value)}
                  placeholder="Recipient's name (e.g., Maya)"
                  className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
                <select
                  value={secRecipientUid}
                  onChange={(e) => setSecRecipientUid(e.target.value)}
                  className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                >
                  <option value="">Hide from circle member (optional)</option>
                  {members
                    .filter((m) => m.userId !== user.uid)
                    .map((m) => (
                      <option key={m.userId} value={m.userId}>
                        Hide from {m.displayName} until reveal
                      </option>
                    ))}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={secOccasion}
                    onChange={(e) => setSecOccasion(e.target.value as SecretOccasion)}
                    className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                  >
                    <option value="birthday">Birthday</option>
                    <option value="anniversary">Anniversary</option>
                    <option value="graduation">Graduation</option>
                    <option value="farewell">Farewell</option>
                    <option value="surprise">Surprise</option>
                  </select>
                  <input
                    type="date"
                    value={secRevealDate}
                    onChange={(e) => setSecRevealDate(e.target.value)}
                    className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums text-[#111114] dark:text-[#F5F3EE] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                  />
                </div>
              </div>
              <input
                type="text"
                maxLength={240}
                value={secPrompt}
                onChange={(e) => setSecPrompt(e.target.value)}
                placeholder="Prompt for friends (e.g., Drop your favorite photo and a birthday wish!)"
                className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewSecret(false)}
                  className="text-xs text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-[#F5F3EE] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer"
                >
                  Create Secret Box
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-4">
              {secrets.map((sec) => (
                <div
                  key={sec.id}
                  onClick={() => setActiveSecret(sec)}
                  className={`p-5 rounded-2xl border cursor-pointer transition-colors space-y-2 ${
                    activeSecret?.id === sec.id
                      ? 'bg-[#EFEAF7]/65 dark:bg-[#2A233D]/70 border-[#C2B6DC] dark:border-[#534678]'
                      : 'bg-white dark:bg-[#16161C] border-[#E5E0D5] dark:border-[#272732] hover:border-[#CCC5B8] dark:hover:border-[#3A3A4A]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#6B5B8E] dark:text-[#C5B8E6] inline-flex items-center gap-1.5">
                      {sec.isRevealed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      {sec.isRevealed ? 'Revealed' : 'Sealed Surprise'}
                    </span>
                    <span className="tabular-nums text-[#78716C] dark:text-[#8A8596]">{sec.revealDate}</span>
                  </div>
                  <h3 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">{sec.title}</h3>
                  <p className="text-xs text-[#57534E] dark:text-[#A9A4B3]">
                    For {sec.recipientName} · {sec.occasion}
                  </p>
                </div>
              ))}
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 space-y-6">
              {!activeSecret ? (
                <div className="py-12 text-center space-y-2">
                  <Gift className="w-6 h-6 text-[#6B5B8E] dark:text-[#C5B8E6] mx-auto" />
                  <p className="font-serif text-lg text-[#111114] dark:text-[#F5F3EE]">Select a secret box to contribute</p>
                  <p className="text-xs text-[#78716C] dark:text-[#8A8596]">
                    Add candid frames and heartfelt notes before the reveal date.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFEBE3] dark:border-[#24242F] pb-4">
                    <div>
                      <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
                        Surprise for {activeSecret.recipientName} · Reveal {activeSecret.revealDate}
                      </p>
                      <h3 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE] mt-1">{activeSecret.title}</h3>
                      <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] mt-1">{activeSecret.notePrompt}</p>
                    </div>
                    {!activeSecret.isRevealed && (activeSecret.createdBy === user.uid || isOwner) && (
                      <button
                        type="button"
                        onClick={() => handleRevealSecret(activeSecret)}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#6B5B8E] text-white rounded-xl hover:bg-[#5A4C7B] cursor-pointer whitespace-nowrap"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unlock &amp; Reveal Now</span>
                      </button>
                    )}
                  </div>

                  {/* Contribute Form */}
                  <form onSubmit={handleAddSecretEntry} className="space-y-3 bg-[#FAF8F4] dark:bg-[#101015] p-4 rounded-xl border border-[#ECE7DF] dark:border-[#252530]">
                    <textarea
                      rows={2}
                      required
                      maxLength={600}
                      value={entryMessage}
                      onChange={(e) => setEntryMessage(e.target.value)}
                      placeholder={`Write your secret note for ${activeSecret.recipientName}...`}
                      className="w-full bg-white dark:bg-[#16161C] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] resize-none focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[#57534E] dark:text-[#A9A4B3] hover:text-[#111114] dark:hover:text-[#F5F3EE] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Attach surprise photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleSecretPhotoPick}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={submittingEntry || !entryMessage.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-lg hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{submittingEntry ? 'Sealing...' : 'Add to Secret Box'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Secret Entries */}
                  <div className="space-y-4">
                    <p className="text-xs font-mono text-[#78716C] dark:text-[#8A8596]">
                      Sealed Contributions ({secretEntries.length})
                    </p>
                    {secretEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-4 bg-[#FAF8F4] dark:bg-[#101015] border border-[#ECE7DF] dark:border-[#252530] rounded-xl p-4"
                      >
                        {entry.mediaUrl && (
                          <div className="sm:col-span-4 aspect-[4/3] rounded-lg overflow-hidden bg-[#ECE7DF] dark:bg-[#1E1E26]">
                            <SafePhoto src={entry.mediaUrl} alt={entry.authorName} className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className={entry.mediaUrl ? 'sm:col-span-8 space-y-1.5' : 'sm:col-span-12 space-y-1.5'}>
                          <p className="text-xs font-medium text-[#6B5B8E] dark:text-[#C5B8E6]">From {entry.authorName}</p>
                          <p className="text-sm text-[#111114] dark:text-[#F5F3EE] leading-relaxed">{entry.message}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 4: PRIVATE DNS & INTEGRATIONS */}
      {subTab === 'dns-integrations' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Private DNS Zone Config */}
            <div className="lg:col-span-7 bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 space-y-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
                  <Globe className="w-4 h-4" />
                  <span>Private DNS Routing</span>
                </div>
                <h2 className="font-serif text-2xl text-[#111114] dark:text-[#F5F3EE]">Private DNS Hostname</h2>
                <p className="text-sm text-[#57534E] dark:text-[#A9A4B3]">
                  Bind this circle to an internal split-DNS zone (such as <span className="font-mono">.internal</span> or <span className="font-mono">.ts.net</span>) or verify a custom private domain via TXT &amp; CNAME records.
                </p>
              </div>

              <form onSubmit={handleVerifyPrivateDns} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={dnsHostname}
                  onChange={(e) => setDnsHostname(e.target.value)}
                  maxLength={120}
                  placeholder="our-circle.memorylane.internal"
                  className="flex-1 bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-4 py-2.5 text-sm font-mono text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                />
                <button
                  type="submit"
                  disabled={dnsVerifying}
                  className="px-5 py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {dnsVerifying ? 'Checking DNS...' : 'Verify & Save DNS'}
                </button>
              </form>

              {dnsResult && (
                <div className="bg-[#FAF8F4] dark:bg-[#101015] border border-[#E5E0D5] dark:border-[#272732] rounded-xl p-4 space-y-3 text-xs">
                  <p className={`font-medium ${dnsResult.verified ? 'text-[#166534] dark:text-[#86EFAC]' : 'text-[#6B5B8E] dark:text-[#C5B8E6]'}`}>
                    {dnsResult.verified ? 'Verified · ' : 'Pending Propagation · '}
                    {dnsResult.message}
                  </p>
                  {dnsResult.cnameRecord && (
                    <div className="font-mono bg-white dark:bg-[#16161C] border border-[#ECE7DF] dark:border-[#252530] text-[#111114] dark:text-[#F5F3EE] rounded-lg p-3 space-y-1 overflow-x-auto">
                      <p>
                        {dnsResult.cnameRecord.type} · {dnsResult.cnameRecord.host} → {dnsResult.cnameRecord.value}
                      </p>
                      {dnsResult.txtRecord && (
                        <p>
                          {dnsResult.txtRecord.type} · {dnsResult.txtRecord.host} → {dnsResult.txtRecord.value}
                        </p>
                      )}
                    </div>
                  )}
                  {dnsResult.resolverSnippet && (
                    <pre className="font-mono bg-[#111114] dark:bg-[#0B0B0F] border border-transparent dark:border-[#272732] text-[#EFEAF7] rounded-lg p-3 overflow-x-auto text-[11px]">
                      {dnsResult.resolverSnippet}
                    </pre>
                  )}
                </div>
              )}
            </div>

            {/* Outbound Webhooks + Calendar + Backup */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
                    <Webhook className="w-4 h-4" />
                    <span>Group Notifications</span>
                  </div>
                  <h3 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Webhook Integration</h3>
                  <p className="text-xs text-[#57534E] dark:text-[#A9A4B3]">
                    Connect Discord, Slack, or a private HTTPS endpoint for On This Day alerts and new uploads.
                  </p>
                </div>
                <form onSubmit={handleSaveAndTestWebhook} className="space-y-3">
                  <input
                    type="text"
                    value={webhookName}
                    onChange={(e) => setWebhookName(e.target.value)}
                    placeholder="Channel label (e.g., Friend Group Discord)"
                    maxLength={80}
                    className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                  />
                  <input
                    type="url"
                    required
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://discord.com/api/webhooks/..."
                    maxLength={300}
                    className="w-full bg-[#FAF8F4] dark:bg-[#101015] border border-[#DDD7CB] dark:border-[#2C2C38] rounded-xl px-3.5 py-2 text-sm font-mono text-[#111114] dark:text-[#F5F3EE] placeholder:text-[#78716C] dark:placeholder:text-[#6E6A7A] focus:outline-none focus:border-[#6B5B8E] dark:focus:border-[#C5B8E6]"
                  />
                  {webhookMessage && <p className="text-xs text-[#6B5B8E] dark:text-[#C5B8E6]">{webhookMessage}</p>}
                  <button
                    type="submit"
                    disabled={testingWebhook}
                    className="w-full py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {testingWebhook ? 'Testing Delivery...' : 'Test & Connect Webhook'}
                  </button>
                </form>
              </div>

              <div className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-6 space-y-4">
                <h3 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Calendar Sync &amp; Vault Backup</h3>
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={handleDownloadCalendarIcs}
                    className="inline-flex items-center justify-between px-4 py-3 text-sm bg-[#FAF8F4] dark:bg-[#101015] border border-[#E5E0D5] dark:border-[#272732] rounded-xl hover:border-[#6B5B8E] dark:hover:border-[#C5B8E6] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5 font-medium text-[#111114] dark:text-[#F5F3EE]">
                      <Calendar className="w-4 h-4 text-[#6B5B8E] dark:text-[#C5B8E6]" />
                      Export On This Day &amp; Birthdays (.ics)
                    </span>
                    <Download className="w-4 h-4 text-[#78716C] dark:text-[#8A8596]" />
                  </button>

                  <button
                    type="button"
                    onClick={handleExportArchiveBackup}
                    className="inline-flex items-center justify-between px-4 py-3 text-sm bg-[#FAF8F4] dark:bg-[#101015] border border-[#E5E0D5] dark:border-[#272732] rounded-xl hover:border-[#6B5B8E] dark:hover:border-[#C5B8E6] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5 font-medium text-[#111114] dark:text-[#F5F3EE]">
                      <Download className="w-4 h-4 text-[#6B5B8E] dark:text-[#C5B8E6]" />
                      Download Circle Archive Backup (.json)
                    </span>
                    <span className="text-xs font-mono text-[#78716C] dark:text-[#8A8596]">{memories.length} items</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Active Saved Integrations List */}
          {integrations.length > 0 && (
            <section className="space-y-3">
              <h3 className="font-serif text-xl text-[#111114] dark:text-[#F5F3EE]">Connected Circle Integrations</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {integrations.map((intg) => (
                  <div
                    key={intg.id}
                    className="bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-xl p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-[#6B5B8E] dark:text-[#C5B8E6]">
                        {intg.type} · {intg.enabled ? 'Enabled' : 'Pending'}
                      </p>
                      <p className="font-medium text-sm text-[#111114] dark:text-[#F5F3EE] truncate">{intg.name}</p>
                      <p className="text-xs font-mono text-[#78716C] dark:text-[#8A8596] truncate">
                        {intg.dnsHostname || intg.endpoint}
                      </p>
                    </div>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteGroupIntegration(activeGroup.id, intg.id);
                          onToast('Integration removed');
                          onRefresh();
                        }}
                        className="text-xs text-[#9F1239] dark:text-[#FDA4AF] hover:underline shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
