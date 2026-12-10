import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  Album,
  AlbumCategory,
  FriendGroup,
  GroupIntegration,
  GroupMember,
  IntegrationType,
  MemoryComment,
  MemoryItem,
  MemoryReaction,
  ReactionEmoji,
  RecapDoc,
  RecapPeriodType,
  SecretCollection,
  SecretEntry,
  SecretOccasion,
  UserFavorite,
  UserGroupRef,
  UserPrivateAccount,
  UserProfile,
} from '../types';
import { buildStarterSeedPayload, EDITORIAL_PHOTOS, getTodayMonthDay } from './sampleMemories';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `id_${Date.now()}`;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return sanitizeId(`${prefix}_${Date.now().toString(36)}_${rand}`);
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `ML-${pick(4)}-${pick(4)}`;
}

function cleanStringList(items: string[], maxItems = 10): string[] {
  return items
    .map((s) => s.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeHandle(user: User): string {
  const base = (user.email?.split('@')[0] || user.displayName || 'friend')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 28);
  return base || `member_${user.uid.slice(0, 6)}`;
}

export async function ensureUserDocuments(user: User): Promise<{
  profile: UserProfile;
  privateAccount: UserPrivateAccount;
}> {
  const profileRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'account');

  try {
    const [profileSnap, privateSnap] = await Promise.all([getDoc(profileRef), getDoc(privateRef)]);

    let profile: UserProfile;
    if (!profileSnap.exists()) {
      const payload = {
        displayName: (user.displayName || 'Memorykeeper').slice(0, 80),
        handle: sanitizeHandle(user),
        photoURL: (user.photoURL || '').slice(0, 500),
        bio: 'Collecting quiet mornings, late-night laughter, and road trips worth keeping.',
        updatedAt: serverTimestamp(),
      };
      await setDoc(profileRef, payload);
      profile = { uid: user.uid, ...payload, updatedAt: undefined };
    } else {
      profile = { uid: user.uid, ...(profileSnap.data() as Omit<UserProfile, 'uid'>) };
    }

    let privateAccount: UserPrivateAccount;
    if (!privateSnap.exists()) {
      const privPayload = {
        email: (user.email || '').slice(0, 160),
        privateDnsResolver: 'memorylane.internal',
        notificationsEnabled: true,
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateRef, privPayload);
      privateAccount = { ...privPayload, updatedAt: undefined };
    } else {
      privateAccount = privateSnap.data() as UserPrivateAccount;
    }

    return { profile, privateAccount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName: string; handle: string; bio: string; photoURL: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, 80) || 'Friend',
      handle:
        updates.handle
          .trim()
          .replace(/[^a-zA-Z0-9_.-]/g, '')
          .slice(0, 40) || 'friend',
      bio: updates.bio.trim().slice(0, 240),
      photoURL: updates.photoURL.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserPrivatePrefs(
  uid: string,
  updates: { email: string; privateDnsResolver: string; notificationsEnabled: boolean }
): Promise<void> {
  const path = `users/${uid}/private/account`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      email: updates.email.slice(0, 160),
      privateDnsResolver: updates.privateDnsResolver.trim().slice(0, 120),
      notificationsEnabled: updates.notificationsEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserGroupRefs(uid: string): Promise<UserGroupRef[]> {
  const path = `users/${uid}/groupRefs`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'groupRefs'), limit(30)));
    return snap.docs.map((d) => d.data() as UserGroupRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchGroupsByRefs(refs: UserGroupRef[]): Promise<FriendGroup[]> {
  const results: FriendGroup[] = [];
  for (const ref of refs) {
    try {
      const snap = await getDoc(doc(db, 'groups', ref.groupId));
      if (snap.exists()) {
        results.push({ id: snap.id, ...(snap.data() as Omit<FriendGroup, 'id'>) });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `groups/${ref.groupId}`);
    }
  }
  return results;
}

export async function createPrivateGroup(
  user: User,
  input: {
    name: string;
    description: string;
    coverImage?: string;
    privateDnsHost?: string;
    seedSampleKeepsakes?: boolean;
  }
): Promise<FriendGroup> {
  const groupId = generateSafeId('circle');
  const inviteCode = generateInviteCode();
  const cleanName = input.name.trim().slice(0, 80) || 'Our Private Circle';
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'circle';
  const privateDnsHost = (input.privateDnsHost?.trim() || `${slug}.memorylane.internal`).slice(0, 120);
  const coverImage = (input.coverImage || EDITORIAL_PHOTOS.coastalRoadtrip).slice(0, 500);

  const batch = writeBatch(db);
  const groupRef = doc(db, 'groups', groupId);
  const memberRef = doc(db, 'groups', groupId, 'members', user.uid);
  const inviteRef = doc(db, 'groupInvites', inviteCode);
  const userGroupRef = doc(db, 'users', user.uid, 'groupRefs', groupId);

  const groupData = {
    name: cleanName,
    description: input.description.trim().slice(0, 300),
    coverImage,
    ownerId: user.uid,
    inviteCode,
    privateDnsHost,
    dnsVerified: privateDnsHost.endsWith('.internal'),
    memberCount: 1,
    memoryCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(groupRef, groupData);
  batch.set(memberRef, {
    userId: user.uid,
    displayName: (user.displayName || 'Circle Host').slice(0, 80),
    photoURL: (user.photoURL || '').slice(0, 500),
    role: 'owner',
    inviteCode,
    joinedAt: serverTimestamp(),
  });
  batch.set(inviteRef, {
    groupId,
    groupName: cleanName,
    createdBy: user.uid,
    active: true,
    createdAt: serverTimestamp(),
  });
  batch.set(userGroupRef, {
    groupId,
    groupName: cleanName,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}`);
  }

  if (input.seedSampleKeepsakes) {
    await seedCircleKeepsakes(user, groupId, cleanName, privateDnsHost);
  }

  return {
    id: groupId,
    ...groupData,
    memoryCount: input.seedSampleKeepsakes ? 6 : 0,
    createdAt: undefined,
    updatedAt: undefined,
  };
}

export async function seedCircleKeepsakes(
  user: User,
  groupId: string,
  groupName: string,
  privateDnsHost: string
): Promise<void> {
  const payload = buildStarterSeedPayload(new Date());
  const batch = writeBatch(db);
  const albumIdMap = new Map<string, { id: string; title: string }>();

  for (const alb of payload.albums) {
    const albumId = generateSafeId('alb');
    albumIdMap.set(alb.key, { id: albumId, title: alb.title });
    batch.set(doc(db, 'groups', groupId, 'albums', albumId), {
      groupId,
      title: alb.title.slice(0, 80),
      description: alb.description.slice(0, 300),
      category: alb.category,
      coverImage: alb.coverImage.slice(0, 500),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const mem of payload.memories) {
    const memoryId = generateSafeId('mem');
    const albumMeta = albumIdMap.get(mem.albumKey);
    const [yr, mo, dy] = mem.capturedDate.split('-');
    batch.set(doc(db, 'groups', groupId, 'memories', memoryId), {
      groupId,
      albumId: albumMeta?.id || '',
      albumTitle: albumMeta?.title || '',
      authorId: user.uid,
      authorName: (user.displayName || 'You').slice(0, 80),
      authorAvatar: (user.photoURL || '').slice(0, 500),
      mediaUrl: mem.mediaUrl,
      mediaType: 'photo',
      aspectRatio: mem.aspectRatio,
      title: mem.title.slice(0, 120),
      caption: mem.caption.slice(0, 1000),
      location: mem.location.slice(0, 120),
      capturedDate: mem.capturedDate,
      monthDay: `${mo}-${dy}`,
      year: Number(yr),
      tags: cleanStringList(mem.tags, 10),
      taggedFriends: cleanStringList(mem.taggedFriends, 10),
      reactionCount: 4,
      commentCount: 0,
      isThrowbackShared: false,
      aiCaptionGenerated: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const secretId = generateSafeId('secret');
  batch.set(doc(db, 'groups', groupId, 'secretCollections', secretId), {
    groupId,
    title: payload.secretCollection.title,
    recipientName: payload.secretCollection.recipientName,
    recipientUserId: '',
    occasion: payload.secretCollection.occasion,
    revealDate: payload.secretCollection.revealDate,
    isRevealed: false,
    coverImage: payload.secretCollection.coverImage,
    notePrompt: payload.secretCollection.notePrompt,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const dnsIntId = generateSafeId('int');
  batch.set(doc(db, 'groups', groupId, 'integrations', dnsIntId), {
    groupId,
    type: 'private_dns',
    name: `${groupName} Private DNS`,
    endpoint: `https://${privateDnsHost}`,
    dnsHostname: privateDnsHost,
    dnsRecordType: 'CNAME',
    dnsRecordValue: 'gateway.memorylane.internal',
    enabled: true,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'groups', groupId), {
    memoryCount: increment(payload.memories.length),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    // Add starter note inside secret collection now that parent exists
    const entryId = generateSafeId('entry');
    await setDoc(doc(db, 'groups', groupId, 'secretCollections', secretId, 'entries', entryId), {
      authorId: user.uid,
      authorName: (user.displayName || 'Circle Host').slice(0, 80),
      message: payload.secretCollection.starterNote,
      mediaUrl: EDITORIAL_PHOTOS.coastalRoadtrip,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${groupId}/memories`);
  }
}

export async function joinGroupByInviteCode(user: User, rawCode: string): Promise<FriendGroup> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (code.length < 6) {
    throw new Error('Enter a valid invite code (for example ML-XXXX-XXXX).');
  }

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'groupInvites', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `groupInvites/${code}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('Invite code not found. Ask your circle host for a fresh invite link.');
  }

  const invite = inviteSnap.data() as { groupId: string; groupName: string; active: boolean };
  if (!invite.active) {
    throw new Error('This invite link has been paused by the circle host.');
  }

  const groupId = invite.groupId;
  const existingMember = await getDoc(doc(db, 'groups', groupId, 'members', user.uid)).catch(() => null);
  if (existingMember?.exists()) {
    const groupSnap = await getDoc(doc(db, 'groups', groupId));
    return { id: groupSnap.id, ...(groupSnap.data() as Omit<FriendGroup, 'id'>) };
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', groupId, 'members', user.uid), {
    userId: user.uid,
    displayName: (user.displayName || 'Friend').slice(0, 80),
    photoURL: (user.photoURL || '').slice(0, 500),
    role: 'member',
    inviteCode: code,
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid, 'groupRefs', groupId), {
    groupId,
    groupName: invite.groupName.slice(0, 80),
    role: 'member',
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groups', groupId), {
    memberCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const groupSnap = await getDoc(doc(db, 'groups', groupId));
    return { id: groupSnap.id, ...(groupSnap.data() as Omit<FriendGroup, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${groupId}/members/${user.uid}`);
  }
}

export async function rotateGroupInviteCode(user: User, group: FriendGroup): Promise<string> {
  const nextCode = generateInviteCode();
  const batch = writeBatch(db);
  batch.set(doc(db, 'groupInvites', nextCode), {
    groupId: group.id,
    groupName: group.name.slice(0, 80),
    createdBy: user.uid,
    active: true,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groups', group.id), {
    inviteCode: nextCode,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    // Deactivate old code if present
    if (group.inviteCode && group.inviteCode !== nextCode) {
      await updateDoc(doc(db, 'groupInvites', group.inviteCode), { active: false }).catch(() => {});
    }
    return nextCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${group.id}`);
  }
}

export async function updateGroupDnsSettings(
  groupId: string,
  privateDnsHost: string,
  dnsVerified: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'groups', groupId), {
      privateDnsHost: privateDnsHost.trim().slice(0, 120),
      dnsVerified,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}`);
  }
}

// ==================== ON THIS DAY DIRECT FIRESTORE QUERY ====================
export async function fetchOnThisDayMemories(groupId: string, targetDate = new Date()): Promise<MemoryItem[]> {
  const { monthDay, year } = getTodayMonthDay(targetDate);
  const path = `groups/${groupId}/memories`;
  try {
    const q = query(
      collection(db, 'groups', groupId, 'memories'),
      where('monthDay', '==', monthDay),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MemoryItem, 'id'>) }))
      .filter((m) => m.year < year)
      .sort((a, b) => b.year - a.year);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMemory(
  user: User,
  groupId: string,
  input: {
    title: string;
    caption: string;
    location: string;
    capturedDate: string;
    mediaUrl: string;
    mediaType: 'photo' | 'video';
    aspectRatio: 'landscape' | 'portrait' | 'square';
    albumId: string;
    albumTitle: string;
    tags: string[];
    taggedFriends: string[];
    aiCaptionGenerated: boolean;
  }
): Promise<MemoryItem> {
  const memoryId = generateSafeId('mem');
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(input.capturedDate)
    ? input.capturedDate
    : getTodayMonthDay().isoDate;
  const [yr, mo, dy] = safeDate.split('-');

  const payload = {
    groupId,
    albumId: input.albumId.slice(0, 128),
    albumTitle: input.albumTitle.slice(0, 80),
    authorId: user.uid,
    authorName: (user.displayName || 'Friend').slice(0, 80),
    authorAvatar: (user.photoURL || '').slice(0, 500),
    mediaUrl: input.mediaUrl.slice(0, 250000),
    mediaType: input.mediaType,
    aspectRatio: input.aspectRatio,
    title: input.title.trim().slice(0, 120) || 'Untitled Memory',
    caption: input.caption.trim().slice(0, 1000),
    location: input.location.trim().slice(0, 120),
    capturedDate: safeDate,
    monthDay: `${mo}-${dy}`,
    year: Number(yr),
    tags: cleanStringList(input.tags, 10),
    taggedFriends: cleanStringList(input.taggedFriends, 10),
    reactionCount: 0,
    commentCount: 0,
    isThrowbackShared: false,
    aiCaptionGenerated: input.aiCaptionGenerated,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', groupId, 'memories', memoryId), payload);
  batch.update(doc(db, 'groups', groupId), {
    memoryCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { id: memoryId, ...payload, createdAt: undefined, updatedAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/memories/${memoryId}`);
  }
}

export async function updateMemoryDetails(
  groupId: string,
  memoryId: string,
  updates: {
    title: string;
    caption: string;
    location: string;
    albumId: string;
    albumTitle: string;
    tags: string[];
    taggedFriends: string[];
    aiCaptionGenerated: boolean;
  }
): Promise<void> {
  const path = `groups/${groupId}/memories/${memoryId}`;
  try {
    await updateDoc(doc(db, 'groups', groupId, 'memories', memoryId), {
      title: updates.title.trim().slice(0, 120) || 'Untitled Memory',
      caption: updates.caption.trim().slice(0, 1000),
      location: updates.location.trim().slice(0, 120),
      albumId: updates.albumId.slice(0, 128),
      albumTitle: updates.albumTitle.slice(0, 80),
      tags: cleanStringList(updates.tags, 10),
      taggedFriends: cleanStringList(updates.taggedFriends, 10),
      aiCaptionGenerated: updates.aiCaptionGenerated,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function shareThrowbackToGroup(
  user: User,
  groupId: string,
  memory: MemoryItem,
  note?: string
): Promise<void> {
  const path = `groups/${groupId}/memories/${memory.id}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId, 'memories', memory.id), {
    isThrowbackShared: true,
    commentCount: increment(note?.trim() ? 1 : 0),
    updatedAt: serverTimestamp(),
  });

  if (note && note.trim()) {
    const commentId = generateSafeId('rem');
    batch.set(doc(db, 'groups', groupId, 'memories', memory.id, 'comments', commentId), {
      memoryId: memory.id,
      authorId: user.uid,
      authorName: (user.displayName || 'Friend').slice(0, 80),
      text: note.trim().slice(0, 500),
      isReminisce: true,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMemory(groupId: string, memoryId: string): Promise<void> {
  const path = `groups/${groupId}/memories/${memoryId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'memories', memoryId));
  batch.update(doc(db, 'groups', groupId), {
    memoryCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchMemoryComments(groupId: string, memoryId: string): Promise<MemoryComment[]> {
  const path = `groups/${groupId}/memories/${memoryId}/comments`;
  try {
    const snap = await getDocs(
      query(collection(db, 'groups', groupId, 'memories', memoryId, 'comments'), orderBy('createdAt', 'asc'), limit(60))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemoryComment, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addMemoryComment(
  user: User,
  groupId: string,
  memoryId: string,
  text: string,
  isReminisce = false
): Promise<MemoryComment> {
  const commentId = generateSafeId('cmt');
  const cleanText = text.trim().slice(0, 500);
  const batch = writeBatch(db);
  const payload = {
    memoryId,
    authorId: user.uid,
    authorName: (user.displayName || 'Friend').slice(0, 80),
    text: cleanText,
    isReminisce,
    createdAt: serverTimestamp(),
  };

  batch.set(doc(db, 'groups', groupId, 'memories', memoryId, 'comments', commentId), payload);
  batch.update(doc(db, 'groups', groupId, 'memories', memoryId), {
    commentCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { id: commentId, ...payload, createdAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/memories/${memoryId}/comments/${commentId}`);
  }
}

export async function fetchMemoryReactions(groupId: string, memoryId: string): Promise<MemoryReaction[]> {
  const path = `groups/${groupId}/memories/${memoryId}/reactions`;
  try {
    const snap = await getDocs(query(collection(db, 'groups', groupId, 'memories', memoryId, 'reactions'), limit(60)));
    return snap.docs.map((d) => d.data() as MemoryReaction);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleMemoryReaction(
  user: User,
  groupId: string,
  memoryId: string,
  emoji: ReactionEmoji
): Promise<'added' | 'updated' | 'removed'> {
  const reactionRef = doc(db, 'groups', groupId, 'memories', memoryId, 'reactions', user.uid);
  const memoryRef = doc(db, 'groups', groupId, 'memories', memoryId);

  try {
    const existing = await getDoc(reactionRef);
    const batch = writeBatch(db);

    if (existing.exists()) {
      const currentEmoji = (existing.data() as MemoryReaction).emoji;
      if (currentEmoji === emoji) {
        batch.delete(reactionRef);
        batch.update(memoryRef, { reactionCount: increment(-1), updatedAt: serverTimestamp() });
        await batch.commit();
        return 'removed';
      } else {
        batch.update(reactionRef, { emoji, createdAt: serverTimestamp() });
        await batch.commit();
        return 'updated';
      }
    } else {
      batch.set(reactionRef, {
        userId: user.uid,
        userName: (user.displayName || 'Friend').slice(0, 80),
        emoji,
        createdAt: serverTimestamp(),
      });
      batch.update(memoryRef, { reactionCount: increment(1), updatedAt: serverTimestamp() });
      await batch.commit();
      return 'added';
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${groupId}/memories/${memoryId}/reactions/${user.uid}`);
  }
}

export async function toggleFavoriteMemory(user: User, memory: MemoryItem, isCurrentlyFav: boolean): Promise<boolean> {
  const favRef = doc(db, 'users', user.uid, 'favorites', memory.id);
  try {
    if (isCurrentlyFav) {
      await deleteDoc(favRef);
      return false;
    } else {
      await setDoc(favRef, {
        memoryId: memory.id,
        groupId: memory.groupId,
        title: memory.title.slice(0, 120),
        mediaUrl: memory.mediaUrl.slice(0, 250000),
        capturedDate: memory.capturedDate,
        savedAt: serverTimestamp(),
      });
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/favorites/${memory.id}`);
  }
}

export async function fetchUserFavorites(uid: string): Promise<UserFavorite[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'favorites'), limit(60)));
    return snap.docs.map((d) => d.data() as UserFavorite);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/favorites`);
  }
}

export async function createAlbum(
  user: User,
  groupId: string,
  input: { title: string; description: string; category: AlbumCategory; coverImage: string }
): Promise<Album> {
  const albumId = generateSafeId('alb');
  const payload = {
    groupId,
    title: input.title.trim().slice(0, 80) || 'New Album',
    description: input.description.trim().slice(0, 300),
    category: input.category,
    coverImage: (input.coverImage || EDITORIAL_PHOTOS.polaroidCollage).slice(0, 500),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'groups', groupId, 'albums', albumId), payload);
    return { id: albumId, ...payload, createdAt: undefined, updatedAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/albums/${albumId}`);
  }
}

export async function fetchGroupMembers(groupId: string): Promise<GroupMember[]> {
  try {
    const snap = await getDocs(query(collection(db, 'groups', groupId, 'members'), limit(60)));
    return snap.docs.map((d) => d.data() as GroupMember);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `groups/${groupId}/members`);
  }
}

export async function fetchGroupAlbums(groupId: string): Promise<Album[]> {
  try {
    const snap = await getDocs(query(collection(db, 'groups', groupId, 'albums'), limit(40)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Album, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `groups/${groupId}/albums`);
  }
}

export async function fetchSecretCollections(groupId: string, uid: string): Promise<SecretCollection[]> {
  const path = `groups/${groupId}/secretCollections`;
  try {
    // Two rule-enforced queries: unrevealed secrets not targeting current user + revealed secrets
    const [hiddenForOthers, revealed] = await Promise.all([
      getDocs(
        query(collection(db, 'groups', groupId, 'secretCollections'), where('recipientUserId', '!=', uid), limit(30))
      ),
      getDocs(
        query(collection(db, 'groups', groupId, 'secretCollections'), where('isRevealed', '==', true), limit(30))
      ),
    ]);
    const map = new Map<string, SecretCollection>();
    for (const d of [...hiddenForOthers.docs, ...revealed.docs]) {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<SecretCollection, 'id'>) });
    }
    return Array.from(map.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSecretCollection(
  user: User,
  groupId: string,
  input: {
    title: string;
    recipientName: string;
    recipientUserId: string;
    occasion: SecretOccasion;
    revealDate: string;
    notePrompt: string;
    coverImage: string;
  }
): Promise<SecretCollection> {
  const collectionId = generateSafeId('secret');
  const payload = {
    groupId,
    title: input.title.trim().slice(0, 100) || 'Birthday Surprise',
    recipientName: input.recipientName.trim().slice(0, 80) || 'Friend',
    recipientUserId: input.recipientUserId.trim().slice(0, 128),
    occasion: input.occasion,
    revealDate: /^\d{4}-\d{2}-\d{2}$/.test(input.revealDate) ? input.revealDate : getTodayMonthDay().isoDate,
    isRevealed: false,
    coverImage: (input.coverImage || EDITORIAL_PHOTOS.polaroidCollage).slice(0, 500),
    notePrompt: input.notePrompt.trim().slice(0, 240),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'groups', groupId, 'secretCollections', collectionId), payload);
    return { id: collectionId, ...payload, createdAt: undefined, updatedAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/secretCollections/${collectionId}`);
  }
}

export async function revealSecretCollection(groupId: string, collectionId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'groups', groupId, 'secretCollections', collectionId), {
      isRevealed: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/secretCollections/${collectionId}`);
  }
}

export async function fetchSecretEntries(groupId: string, collectionId: string): Promise<SecretEntry[]> {
  const path = `groups/${groupId}/secretCollections/${collectionId}/entries`;
  try {
    const snap = await getDocs(
      query(collection(db, 'groups', groupId, 'secretCollections', collectionId, 'entries'), orderBy('createdAt', 'desc'), limit(40))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SecretEntry, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addSecretEntry(
  user: User,
  groupId: string,
  collectionId: string,
  message: string,
  mediaUrl: string
): Promise<SecretEntry> {
  const entryId = generateSafeId('entry');
  const payload = {
    authorId: user.uid,
    authorName: (user.displayName || 'Friend').slice(0, 80),
    message: message.trim().slice(0, 600),
    mediaUrl: mediaUrl.slice(0, 250000),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'groups', groupId, 'secretCollections', collectionId, 'entries', entryId), payload);
    return { id: entryId, ...payload, createdAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/secretCollections/${collectionId}/entries/${entryId}`);
  }
}

export async function fetchGroupRecaps(groupId: string): Promise<RecapDoc[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'groups', groupId, 'recaps'), orderBy('createdAt', 'desc'), limit(20))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RecapDoc, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `groups/${groupId}/recaps`);
  }
}

export async function saveRecapDoc(
  user: User,
  groupId: string,
  input: {
    id?: string;
    periodType: RecapPeriodType;
    periodLabel: string;
    title: string;
    subtitle: string;
    narrative: string;
    highlightMemoryIds: string[];
    topQuote: string;
  }
): Promise<RecapDoc> {
  const recapId = input.id || generateSafeId('recap');
  const ref = doc(db, 'groups', groupId, 'recaps', recapId);
  try {
    if (input.id) {
      await updateDoc(ref, {
        title: input.title.trim().slice(0, 120) || 'Memory Recap',
        subtitle: input.subtitle.trim().slice(0, 240),
        narrative: input.narrative.trim().slice(0, 3000) || 'A chapter worth remembering.',
        highlightMemoryIds: cleanStringList(input.highlightMemoryIds, 12),
        topQuote: input.topQuote.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });
      return {
        id: recapId,
        groupId,
        periodType: input.periodType,
        periodLabel: input.periodLabel,
        title: input.title,
        subtitle: input.subtitle,
        narrative: input.narrative,
        highlightMemoryIds: cleanStringList(input.highlightMemoryIds, 12),
        topQuote: input.topQuote,
        createdBy: user.uid,
      };
    } else {
      const payload = {
        groupId,
        periodType: input.periodType,
        periodLabel: input.periodLabel.trim().slice(0, 60) || 'Recent',
        title: input.title.trim().slice(0, 120) || 'Memory Recap',
        subtitle: input.subtitle.trim().slice(0, 240),
        narrative: input.narrative.trim().slice(0, 3000) || 'A chapter worth remembering.',
        highlightMemoryIds: cleanStringList(input.highlightMemoryIds, 12),
        topQuote: input.topQuote.trim().slice(0, 240),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      return { id: recapId, ...payload, createdAt: undefined, updatedAt: undefined };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${groupId}/recaps/${recapId}`);
  }
}

export async function fetchGroupIntegrations(groupId: string): Promise<GroupIntegration[]> {
  try {
    const snap = await getDocs(query(collection(db, 'groups', groupId, 'integrations'), limit(20)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupIntegration, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `groups/${groupId}/integrations`);
  }
}

export async function saveGroupIntegration(
  user: User,
  groupId: string,
  input: {
    id?: string;
    type: IntegrationType;
    name: string;
    endpoint: string;
    dnsHostname: string;
    dnsRecordType: 'CNAME' | 'TXT' | 'A' | 'SRV' | 'NONE';
    dnsRecordValue: string;
    enabled: boolean;
  }
): Promise<GroupIntegration> {
  const integrationId = input.id || generateSafeId('int');
  const ref = doc(db, 'groups', groupId, 'integrations', integrationId);
  try {
    if (input.id) {
      await updateDoc(ref, {
        name: input.name.trim().slice(0, 80) || 'Integration',
        endpoint: input.endpoint.trim().slice(0, 300),
        dnsHostname: input.dnsHostname.trim().slice(0, 120),
        dnsRecordType: input.dnsRecordType,
        dnsRecordValue: input.dnsRecordValue.trim().slice(0, 240),
        enabled: input.enabled,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        groupId,
        type: input.type,
        name: input.name.trim().slice(0, 80) || 'Integration',
        endpoint: input.endpoint.trim().slice(0, 300),
        dnsHostname: input.dnsHostname.trim().slice(0, 120),
        dnsRecordType: input.dnsRecordType,
        dnsRecordValue: input.dnsRecordValue.trim().slice(0, 240),
        enabled: input.enabled,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: integrationId,
      groupId,
      ...input,
      createdBy: user.uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${groupId}/integrations/${integrationId}`);
  }
}

export async function deleteGroupIntegration(groupId: string, integrationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'groups', groupId, 'integrations', integrationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/integrations/${integrationId}`);
  }
}
